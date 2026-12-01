import { GoogleGenAI, type ContentListUnion } from "@google/genai";
import type { z } from "zod";
import { zodToGeminiJsonSchema } from "./schemas";

export const DEFAULT_GEMINI_TEXT_MODEL = "gemini-3.8-flash";
export const FALLBACK_GEMINI_TEXT_MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"] as const;
export const GEMINI_TIMEOUT_MS = 20_000;

export interface StructuredGenerateParams<T> {
  schema: z.ZodType<T>;
  contents: ContentListUnion;
  systemInstruction: string;
  requestId: string;
  route: string;
  taskLabel?: string;
}

export interface GeminiClient {
  generateStructured<T>(params: StructuredGenerateParams<T>, signal?: AbortSignal): Promise<T>;
}

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigError";
  }
}

export class GeminiTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiTimeoutError";
  }
}

export class GeminiModelUnavailableError extends Error {
  public readonly attemptedModels: string[];

  constructor(message: string, attemptedModels: string[] = []) {
    super(message);
    this.name = "GeminiModelUnavailableError";
    this.attemptedModels = attemptedModels;
  }
}

export class GeminiInvalidPlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiInvalidPlanError";
  }
}

export function getGeminiTextModel(): string {
  const configured = process.env.GEMINI_TEXT_MODEL?.trim();
  return configured || DEFAULT_GEMINI_TEXT_MODEL;
}

export function getGeminiTextModelCandidates(env: NodeJS.ProcessEnv = process.env): string[] {
  const primary = env.GEMINI_TEXT_MODEL?.trim() || DEFAULT_GEMINI_TEXT_MODEL;
  const extraRaw = env.GEMINI_TEXT_FALLBACK_MODELS?.trim() || "";
  const extra = extraRaw
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  return Array.from(new Set([primary, ...extra, ...FALLBACK_GEMINI_TEXT_MODELS]));
}

export function isModelUnavailableError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? "")).toLowerCase();
  return (
    msg.includes("not found") ||
    msg.includes("404") ||
    msg.includes("503") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("not supported") ||
    msg.includes("overloaded")
  );
}

export function isSchemaOrJsonError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = err instanceof Error ? err.name : "";
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    name === "ZodError" ||
    err instanceof SyntaxError ||
    msg.includes("json") ||
    msg.includes("schema") ||
    msg.includes("unexpected token") ||
    msg.includes("empty structured response")
  );
}

export class LiveGeminiClient implements GeminiClient {
  private readonly ai: GoogleGenAI;
  private readonly model: string;
  private readonly fallbackModels: string[];

  constructor(apiKey?: string, model?: string) {
    if (typeof window !== "undefined") {
      throw new GeminiConfigError("LiveGeminiClient must never be instantiated in the browser.");
    }
    const key = apiKey ?? process.env.GEMINI_API_KEY?.trim();
    if (!key) {
      throw new GeminiConfigError("GEMINI_API_KEY is not configured on the server.");
    }
    this.ai = new GoogleGenAI({ apiKey: key });
    this.model = model ?? getGeminiTextModel();
    this.fallbackModels = Array.from(new Set([this.model, ...getGeminiTextModelCandidates()]));
  }

  public async generateStructured<T>(
    params: StructuredGenerateParams<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    const attempted: string[] = [];
    let lastUnavailableErr: unknown = null;

    for (const candidateModel of this.fallbackModels) {
      attempted.push(candidateModel);
      try {
        const response = await this.ai.models.generateContent({
          model: candidateModel,
          contents: params.contents,
          config: {
            systemInstruction: params.systemInstruction,
            responseMimeType: "application/json",
            responseJsonSchema: zodToGeminiJsonSchema(params.schema),
            abortSignal: signal,
          },
        });

        const text = response.text?.trim();
        if (!text) {
          throw new Error("Gemini returned an empty structured response.");
        }

        const parsedJson = JSON.parse(text) as unknown;
        return params.schema.parse(parsedJson);
      } catch (err) {
        if (isModelUnavailableError(err) && candidateModel !== this.fallbackModels.at(-1)) {
          lastUnavailableErr = err;
          console.warn(
            JSON.stringify({
              level: "warn",
              requestId: params.requestId,
              route: params.route,
              status: "model_fallback",
              failedModel: candidateModel,
              nextModel: this.fallbackModels[this.fallbackModels.indexOf(candidateModel) + 1],
            }),
          );
          continue;
        }
        if (isModelUnavailableError(err)) {
          throw new GeminiModelUnavailableError(
            `All configured Gemini text models unavailable (${attempted.join(", ")}).`,
            attempted,
          );
        }
        throw err;
      }
    }

    throw new GeminiModelUnavailableError(
      lastUnavailableErr instanceof Error
        ? lastUnavailableErr.message
        : `All configured Gemini text models unavailable (${attempted.join(", ")}).`,
      attempted,
    );
  }
}

let testClientOverride: GeminiClient | null = null;

export function setGeminiClientForTesting(client: GeminiClient | null): void {
  testClientOverride = client;
}

export function getGeminiClient(): GeminiClient {
  if (testClientOverride) {
    return testClientOverride;
  }
  return new LiveGeminiClient();
}

export async function generateStructuredWithRetry<T>(
  client: GeminiClient,
  params: StructuredGenerateParams<T>,
  timeoutMs = GEMINI_TIMEOUT_MS,
): Promise<T> {
  const maxAttempts = 2; // 1 initial attempt + 1 retry
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const start = Date.now();

    try {
      const result = await client.generateStructured(params, controller.signal);
      clearTimeout(timer);
      console.info(
        JSON.stringify({
          level: "info",
          requestId: params.requestId,
          route: params.route,
          attempt,
          model: getGeminiTextModel(),
          durationMs: Date.now() - start,
          status: "ok",
        }),
      );
      return result;
    } catch (err) {
      clearTimeout(timer);
      const aborted = controller.signal.aborted;
      lastError = aborted
        ? new GeminiTimeoutError(`Gemini request timed out after ${timeoutMs}ms`)
        : err;

      console.warn(
        JSON.stringify({
          level: "warn",
          requestId: params.requestId,
          route: params.route,
          attempt,
          model: getGeminiTextModel(),
          durationMs: Date.now() - start,
          status: aborted ? "timeout" : "error",
          error: lastError instanceof Error ? lastError.message : String(lastError),
        }),
      );

      if (err instanceof GeminiConfigError || err instanceof GeminiModelUnavailableError) {
        throw err;
      }
    }
  }

  if (isSchemaOrJsonError(lastError)) {
    throw new GeminiInvalidPlanError(
      lastError instanceof Error
        ? `Invalid structured JSON after retry: ${lastError.message}`
        : "Invalid structured JSON response after retry.",
    );
  }

  throw lastError;
}
