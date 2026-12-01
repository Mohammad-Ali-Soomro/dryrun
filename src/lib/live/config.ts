import {
  EndSensitivity,
  Modality,
  type CreateAuthTokenConfig,
  type LiveConnectConfig,
} from "@google/genai";
import { LIVE_TOOL_DECLARATIONS } from "./tools";

export const DEFAULT_LIVE_MODEL = "gemini-3.8-live";
export const DEFAULT_LIVE_VOICE = "Charon";

export const AVAILABLE_CALM_MALE_VOICES = [
  { id: "Charon", label: "Charon (Calm, steady)" },
  { id: "Fenrir", label: "Fenrir (Warm, clear)" },
  { id: "Orus", label: "Orus (Crisp, academic)" },
  { id: "Puck", label: "Puck (Conversational)" },
] as const;

export type LiveVoiceName = (typeof AVAILABLE_CALM_MALE_VOICES)[number]["id"] | (string & {});

export const TOKEN_EXPIRE_MINUTES = 30;
export const NEW_SESSION_WINDOW_MINUTES = 1;
export const DEFAULT_SILENCE_DURATION_MS = 700;

export const DEFAULT_TUTOR_SYSTEM_INSTRUCTION = `You are "Ustad", an encouraging, exam-focused CS and AI tutor for Pakistani university undergraduates on DryRun.
Speak natural Pakistani Urdu (Roman Urdu / conversational Urdu) mixed smoothly with standard English technical terms — NEVER translate technical terms like stack, pointer, recursion, array, graph, vertex, edge, deadlock, cache, O(n log n), DP, or SQL.
Explain step by step while keeping the pace clear and conversational. Wait briefly when the student pauses to think, and ask the student to try the next step when appropriate.`;

export interface BuildLiveConfigOptions {
  voiceName?: LiveVoiceName;
  systemInstruction?: string;
  resumptionHandle?: string | null;
  silenceDurationMs?: number;
}

export function getLiveModelName(env: NodeJS.ProcessEnv = process.env): string {
  return env.GEMINI_LIVE_MODEL?.trim() || DEFAULT_LIVE_MODEL;
}

/**
 * Build the LiveConnectConfig used both for server-side ephemeral token constraints
 * and client-side Live API WebSocket connection.
 */
export function buildLiveConnectConfig(options: BuildLiveConfigOptions = {}): LiveConnectConfig {
  const voiceName = options.voiceName?.trim() || DEFAULT_LIVE_VOICE;
  const silenceDurationMs = options.silenceDurationMs ?? DEFAULT_SILENCE_DURATION_MS;

  const config: LiveConnectConfig = {
    responseModalities: [Modality.AUDIO],
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName,
        },
      },
    },
    systemInstruction: options.systemInstruction?.trim() || DEFAULT_TUTOR_SYSTEM_INSTRUCTION,
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    contextWindowCompression: {
      slidingWindow: {},
    },
    sessionResumption: options.resumptionHandle ? { handle: options.resumptionHandle } : {},
    realtimeInputConfig: {
      automaticActivityDetection: {
        endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
        silenceDurationMs,
      },
    },
    tools: [
      {
        functionDeclarations: LIVE_TOOL_DECLARATIONS,
      },
    ],
  };

  return config;
}

export interface BuildAuthTokenOptions extends BuildLiveConfigOptions {
  model?: string;
  now?: Date;
}

/**
 * Build a single-use ephemeral auth token config locked to the Live model
 * and DryRun's LiveConnectConfig constraints.
 */
export function buildEphemeralTokenConfig(
  options: BuildAuthTokenOptions = {},
): CreateAuthTokenConfig {
  const now = options.now ?? new Date();
  const expireTime = new Date(now.getTime() + TOKEN_EXPIRE_MINUTES * 60_000).toISOString();
  const newSessionExpireTime = new Date(
    now.getTime() + NEW_SESSION_WINDOW_MINUTES * 60_000,
  ).toISOString();

  return {
    uses: 1,
    expireTime,
    newSessionExpireTime,
    liveConnectConstraints: {
      model: options.model?.trim() || getLiveModelName(),
      config: buildLiveConnectConfig(options),
    },
  };
}
