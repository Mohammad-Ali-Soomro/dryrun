import { GoogleGenAI, type AuthToken } from "@google/genai";
import { GeminiConfigError } from "@/lib/gemini/client";
import {
  buildEphemeralTokenConfig,
  DEFAULT_LIVE_VOICE,
  getLiveModelName,
  type BuildAuthTokenOptions,
} from "./config";

export interface LiveTokenResult {
  token: string;
  model: string;
  voiceName: string;
  expireTime: string;
  newSessionExpireTime: string;
}

export interface AuthTokenCreator {
  create(config: ReturnType<typeof buildEphemeralTokenConfig>): Promise<AuthToken>;
}

/**
 * Create a short-lived, single-use ephemeral token locked to GEMINI_LIVE_MODEL
 * and our LiveConnectConfig constraints. Never callable from the browser.
 */
export async function createLiveEphemeralToken(
  options: BuildAuthTokenOptions & {
    apiKey?: string;
    tokenCreator?: AuthTokenCreator;
  } = {},
): Promise<LiveTokenResult> {
  if (typeof window !== "undefined") {
    throw new GeminiConfigError("Live ephemeral tokens can only be created on the server.");
  }

  const model = options.model?.trim() || getLiveModelName();
  const voiceName = options.voiceName?.trim() || DEFAULT_LIVE_VOICE;
  const tokenConfig = buildEphemeralTokenConfig({
    ...options,
    model,
    voiceName,
  });

  let creator = options.tokenCreator;
  if (!creator) {
    const key = options.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
    if (!key) {
      throw new GeminiConfigError("GEMINI_API_KEY is not configured on the server.");
    }
    const ai = new GoogleGenAI({
      apiKey: key,
      httpOptions: { apiVersion: "v1alpha" },
    });
    creator = {
      create: (config) => ai.authTokens.create({ config }),
    };
  }

  const created = await creator.create(tokenConfig);
  const token = created.name?.trim();
  if (!token) {
    throw new Error("Gemini Live returned an empty ephemeral token.");
  }

  return {
    token,
    model,
    voiceName,
    expireTime: tokenConfig.expireTime ?? new Date(Date.now() + 30 * 60_000).toISOString(),
    newSessionExpireTime:
      tokenConfig.newSessionExpireTime ?? new Date(Date.now() + 60_000).toISOString(),
  };
}
