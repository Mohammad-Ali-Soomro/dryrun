import { GoogleGenAI, type AuthToken } from "@google/genai";
import {
  GeminiConfigError,
  GeminiModelUnavailableError,
  isModelUnavailableError,
} from "@/lib/gemini/client";
import {
  buildEphemeralTokenConfig,
  DEFAULT_LIVE_VOICE,
  getLiveModelCandidates,
  type BuildAuthTokenOptions,
} from "./config";

export interface LiveTokenResult {
  token: string;
  model: string;
  voiceName: string;
  expireTime: string;
  newSessionExpireTime: string;
  liveBaseUrl?: string;
  fallbackFromModel?: string;
}

export interface AuthTokenCreator {
  create(config: ReturnType<typeof buildEphemeralTokenConfig>): Promise<AuthToken>;
}

/**
 * Create a short-lived, single-use ephemeral token locked to GEMINI_LIVE_MODEL
 * (auto-falling back through configured fallback Live model ids on unavailability).
 * Never callable from the browser.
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

  const voiceName = options.voiceName?.trim() || DEFAULT_LIVE_VOICE;
  const fakeLiveUrl = process.env.DRYRUN_FAKE_LIVE_URL?.trim();
  const candidates = getLiveModelCandidates(process.env, options.model);
  const primaryModel = candidates[0]!;

  if (fakeLiveUrl && !options.tokenCreator) {
    const tokenConfig = buildEphemeralTokenConfig({
      ...options,
      model: primaryModel,
      voiceName,
    });
    return {
      token: `auth_tokens/fake-live-${crypto.randomUUID().slice(0, 8)}`,
      model: primaryModel,
      voiceName,
      expireTime: tokenConfig.expireTime ?? new Date(Date.now() + 30 * 60_000).toISOString(),
      newSessionExpireTime:
        tokenConfig.newSessionExpireTime ?? new Date(Date.now() + 60_000).toISOString(),
      liveBaseUrl: fakeLiveUrl,
    };
  }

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

  const attempted: string[] = [];
  for (const model of candidates) {
    attempted.push(model);
    const tokenConfig = buildEphemeralTokenConfig({
      ...options,
      model,
      voiceName,
    });

    try {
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
        ...(model !== primaryModel ? { fallbackFromModel: primaryModel } : {}),
      };
    } catch (err) {
      if (isModelUnavailableError(err) && model !== candidates.at(-1)) {
        continue;
      }
      if (isModelUnavailableError(err)) {
        throw new GeminiModelUnavailableError(
          `All configured Gemini Live models unavailable (${attempted.join(", ")}).`,
          attempted,
        );
      }
      throw err;
    }
  }

  throw new GeminiModelUnavailableError(
    `All configured Gemini Live models unavailable (${attempted.join(", ")}).`,
    attempted,
  );
}
