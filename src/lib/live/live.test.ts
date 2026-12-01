import { EndSensitivity, Modality, type LiveServerMessage, type Session } from "@google/genai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, handleLiveTokenGet } from "@/app/api/live-token/route";
import { GeminiConfigError } from "@/lib/gemini/client";
import { IpRateLimiter } from "@/lib/gemini/rate-limit";
import { computeBarHeight } from "@/components/session/VoiceDock";
import {
  buildEphemeralTokenConfig,
  buildLiveConnectConfig,
  DEFAULT_LIVE_MODEL,
  DEFAULT_LIVE_VOICE,
  DEFAULT_SILENCE_DURATION_MS,
  getLiveModelName,
} from "./config";
import { LiveSession } from "./LiveSession";
import {
  base64ToInt16,
  computeRmsLevel,
  downsampleFloat32,
  float32ToInt16,
  int16ToBase64,
  int16ToFloat32,
  Pcm16Chunker,
  TARGET_CHUNK_SAMPLES,
} from "./pcm";
import { createLiveEphemeralToken } from "./token";
import { LIVE_TOOL_NAMES } from "./tools";
import { useLiveStore } from "@/store/live-store";

describe("Live API config & ephemeral token constraints", () => {
  it("builds LiveConnectConfig with AUDIO modality, LOW end-of-speech sensitivity, and tools", () => {
    const cfg = buildLiveConnectConfig({
      voiceName: "Fenrir",
      resumptionHandle: "resume-abc",
    });

    expect(cfg.responseModalities).toEqual([Modality.AUDIO]);
    expect(cfg.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName).toBe("Fenrir");
    expect(cfg.inputAudioTranscription).toEqual({});
    expect(cfg.outputAudioTranscription).toEqual({});
    expect(cfg.contextWindowCompression).toEqual({ slidingWindow: {} });
    expect(cfg.sessionResumption).toEqual({ handle: "resume-abc" });
    expect(cfg.realtimeInputConfig?.automaticActivityDetection).toEqual({
      endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
      silenceDurationMs: DEFAULT_SILENCE_DURATION_MS,
    });

    const firstTool = cfg.tools?.[0] as
      { functionDeclarations?: Array<{ name?: string }> } | undefined;
    const declarations = firstTool?.functionDeclarations ?? [];
    expect(declarations.map((d) => d.name)).toEqual(LIVE_TOOL_NAMES);
  });

  it("builds single-use ephemeral token config expiring in 30m with 1m new session window", () => {
    const fixedNow = new Date("2026-12-01T10:00:00.000Z");
    const tokenCfg = buildEphemeralTokenConfig({
      now: fixedNow,
      model: "gemini-3.8-live",
      voiceName: DEFAULT_LIVE_VOICE,
    });

    expect(tokenCfg.uses).toBe(1);
    expect(tokenCfg.expireTime).toBe("2026-12-01T10:30:00.000Z");
    expect(tokenCfg.newSessionExpireTime).toBe("2026-12-01T10:01:00.000Z");
    expect(tokenCfg.liveConnectConstraints?.model).toBe("gemini-3.8-live");
    expect(tokenCfg.liveConnectConstraints?.config?.responseModalities).toEqual([Modality.AUDIO]);
  });

  it("reads GEMINI_LIVE_MODEL with fallback default", () => {
    expect(getLiveModelName({ NODE_ENV: "test" })).toBe(DEFAULT_LIVE_MODEL);
    expect(getLiveModelName({ NODE_ENV: "test", GEMINI_LIVE_MODEL: "gemini-live-custom" })).toBe(
      "gemini-live-custom",
    );
  });
});

describe("Ephemeral token service & GET /api/live-token", () => {
  it("mints token with injected tokenCreator and throws GeminiConfigError when key missing", async () => {
    const createMock = vi.fn(async () => ({ name: "auth_tokens/mock-ephemeral-123" }));
    const res = await createLiveEphemeralToken({
      voiceName: "Orus",
      tokenCreator: { create: createMock },
    });

    expect(res.token).toBe("auth_tokens/mock-ephemeral-123");
    expect(res.voiceName).toBe("Orus");
    expect(createMock).toHaveBeenCalledTimes(1);

    const originalKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    await expect(createLiveEphemeralToken({ apiKey: "" })).rejects.toBeInstanceOf(
      GeminiConfigError,
    );
    if (originalKey !== undefined) {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });

  it("enforces per-IP rate limiting and sets no-store + x-request-id headers", async () => {
    const limiter = new IpRateLimiter(2, 60_000);
    const deps = {
      rateLimiter: limiter,
      createToken: async ({ voiceName }: { voiceName?: string }) => ({
        token: "auth_tokens/ephemeral-ok",
        model: "gemini-3.8-live",
        voiceName: voiceName ?? "Charon",
        expireTime: "2026-12-01T10:30:00.000Z",
        newSessionExpireTime: "2026-12-01T10:01:00.000Z",
      }),
    };

    const req = () =>
      new Request("http://localhost:3000/api/live-token?voice=Fenrir", {
        headers: { "x-forwarded-for": "203.0.113.10" },
      });

    const r1 = await handleLiveTokenGet(req(), deps);
    expect(r1.status).toBe(200);
    expect(r1.headers.get("cache-control")).toBe("no-store");
    expect(r1.headers.get("x-request-id")).toBeTruthy();
    const body1 = (await r1.json()) as { token: string; voiceName: string };
    expect(body1.token).toBe("auth_tokens/ephemeral-ok");
    expect(body1.voiceName).toBe("Fenrir");

    const r2 = await handleLiveTokenGet(req(), deps);
    expect(r2.status).toBe(200);

    const r3 = await handleLiveTokenGet(req(), deps);
    expect(r3.status).toBe(429);
    expect(r3.headers.get("retry-after")).toBe("60");
  });

  it("returns 503 when GEMINI_API_KEY is unset on default GET handler", async () => {
    const originalKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    const response = await GET(
      new Request("http://localhost:3000/api/live-token", {
        headers: { "x-forwarded-for": "198.51.100.77" },
      }),
    );
    expect(response.status).toBe(503);
    if (originalKey !== undefined) {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });
});

describe("PCM16 audio math & chunker", () => {
  it("downsamples 48kHz to 16kHz preserving approximate DC amplitude", () => {
    const src = new Float32Array(480).fill(0.5);
    const down = downsampleFloat32(src, 48_000, 16_000);
    expect(down.length).toBe(160);
    expect(down[0]).toBeCloseTo(0.5, 4);
    expect(down[159]).toBeCloseTo(0.5, 4);
  });

  it("roundtrips Float32 -> Int16 -> Base64 -> Int16 -> Float32", () => {
    const original = new Float32Array([-0.75, -0.25, 0, 0.25, 0.75]);
    const int16 = float32ToInt16(original);
    const b64 = int16ToBase64(int16);
    const decodedInt16 = base64ToInt16(b64);
    const decodedFloat = int16ToFloat32(decodedInt16);

    expect(decodedFloat.length).toBe(original.length);
    for (let i = 0; i < original.length; i += 1) {
      expect(decodedFloat[i]).toBeCloseTo(original[i]!, 3);
    }
  });

  it("accumulates fixed 512-sample chunks (32ms @ 16kHz) and flushes remainder", () => {
    const chunker = new Pcm16Chunker(TARGET_CHUNK_SAMPLES);
    const input = new Int16Array(1100).fill(1200);
    const emitted = chunker.push(input);
    expect(emitted).toHaveLength(2);
    expect(emitted[0]!.length).toBe(512);
    expect(emitted[1]!.length).toBe(512);

    const remainder = chunker.flush();
    expect(remainder?.length).toBe(76);
    expect(chunker.flush()).toBeNull();
  });

  it("computes clamped RMS speech levels and waveform bar heights", () => {
    expect(computeRmsLevel(new Float32Array(0))).toBe(0);
    const quiet = new Float32Array(128).fill(0.05);
    expect(computeRmsLevel(quiet)).toBeCloseTo(0.2, 3);
    expect(computeBarHeight(1.0, 0.5, false)).toBe(6);
    expect(computeBarHeight(1.0, 0.5, true)).toBe(17);
  });
});

describe("LiveSession & Zustand live store orchestration", () => {
  beforeEach(() => {
    useLiveStore.getState().resetSessionState();
  });

  function createMockSession() {
    const sentToolResponses: unknown[] = [];
    const sentClientContent: unknown[] = [];
    let closed = false;
    const mockSession: Session = {
      sendClientContent: vi.fn((params) => {
        sentClientContent.push(params);
      }),
      sendRealtimeInput: vi.fn(),
      sendToolResponse: vi.fn((params) => {
        sentToolResponses.push(params);
      }),
      close: vi.fn(() => {
        closed = true;
      }),
      get isClosed() {
        return closed;
      },
    } as unknown as Session;

    return { mockSession, sentToolResponses, sentClientContent };
  }

  it("tracks transcripts, TTFA latency, interrupted barge-in, tool calls, and goAway reconnect", async () => {
    let clock = 1000;
    const connectCalls: Array<{ apiKey: string; resumption?: string }> = [];
    const first = createMockSession();
    const second = createMockSession();

    const live = new LiveSession({
      voiceName: "Charon",
      now: () => clock,
      fetchToken: async ({ voiceName, resumptionHandle }) => ({
        token: resumptionHandle ? "ephemeral-reconnect-2" : "ephemeral-init-1",
        model: "gemini-3.8-live",
        voiceName,
        expireTime: "2026-12-01T10:30:00.000Z",
        newSessionExpireTime: "2026-12-01T10:01:00.000Z",
      }),
      connectSdk: async ({ apiKey, config }) => {
        connectCalls.push({
          apiKey,
          resumption: config.sessionResumption?.handle,
        });
        return connectCalls.length === 1 ? first.mockSession : second.mockSession;
      },
    });

    await live.connectWithoutMic("Charon");
    expect(useLiveStore.getState().status).toBe("listening");
    expect(connectCalls[0]).toEqual({ apiKey: "ephemeral-init-1", resumption: undefined });

    // User sends text turn at t=1000
    live.sendTextTurn("Dijkstra explain karein");
    expect(useLiveStore.getState().status).toBe("thinking");

    // Server returns session resumption handle + audio chunk at t=1285
    clock = 1285;
    const audioBase64 = int16ToBase64(new Int16Array([1000, -1000, 1500, -1500]));
    await live.handleServerMessage({
      sessionResumptionUpdate: {
        newHandle: "handle-xyz-99",
        resumable: true,
      },
      serverContent: {
        outputTranscription: { text: "Chalo Dijkstra trace karte hain.", finished: true },
        modelTurn: {
          parts: [
            {
              inlineData: {
                data: audioBase64,
                mimeType: "audio/pcm;rate=24000",
              },
            },
          ],
        },
      },
    } as LiveServerMessage);

    expect(useLiveStore.getState().resumptionHandle).toBe("handle-xyz-99");
    expect(useLiveStore.getState().ttfaMs).toBe(285);
    expect(useLiveStore.getState().status).toBe("speaking");

    // Barge-in interrupted event immediately resets status to listening & outputLevel=0
    await live.handleServerMessage({
      serverContent: { interrupted: true },
    } as LiveServerMessage);
    expect(useLiveStore.getState().status).toBe("listening");
    expect(useLiveStore.getState().outputLevel).toBe(0);

    // Tool call logs invocation and acknowledges via sendToolResponse
    await live.handleServerMessage({
      toolCall: {
        functionCalls: [
          {
            id: "call_1",
            name: "run_trace",
            args: { algorithm: "dijkstra", inputJson: "{}" },
          },
        ],
      },
    } as unknown as LiveServerMessage);

    expect(useLiveStore.getState().toolLogs).toHaveLength(1);
    expect(useLiveStore.getState().toolLogs[0]?.name).toBe("run_trace");
    expect(first.sentToolResponses).toHaveLength(1);

    // goAway triggers transparent reconnect with stored resumption handle
    await live.handleServerMessage({
      goAway: { timeLeft: "10s" },
    } as LiveServerMessage);
    await vi.waitFor(() => expect(connectCalls).toHaveLength(2));
    expect(connectCalls[1]).toEqual({
      apiKey: "ephemeral-reconnect-2",
      resumption: "handle-xyz-99",
    });
    expect(useLiveStore.getState().reconnectCount).toBe(1);
    expect(useLiveStore.getState().status).toBe("listening");

    await live.stop();
    expect(useLiveStore.getState().status).toBe("idle");
  });
});
