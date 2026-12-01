import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { handleLiveTokenGet } from "@/app/api/live-token/route";
import {
  GeminiInvalidPlanError,
  isModelUnavailableError,
  isSchemaOrJsonError,
} from "@/lib/gemini/client";
import { IpRateLimiter } from "@/lib/gemini/rate-limit";
import { handleGeminiApiPost } from "@/lib/gemini/route-handler";
import {
  clearRecentTelemetryMetrics,
  getRecentTelemetryMetrics,
  markToolBlockRendered,
  markToolCallEnqueued,
  recordTelemetryMetric,
} from "@/lib/telemetry/instrumentation";
import { useLiveStore } from "@/store/live-store";
import { classifyLiveOrApiError } from "./errors";
import { LiveSession } from "./LiveSession";
import { LiveQuotaManager } from "./quota";
import { IDLE_DISCONNECT_SECONDS, MAX_LIVE_SESSION_SECONDS } from "./quota-constants";
import { createLiveEphemeralToken } from "./token";

describe("Cost guards: max session duration, 90s idle timeout, and daily quota", () => {
  beforeEach(() => {
    useLiveStore.getState().resetSessionState();
    clearRecentTelemetryMetrics();
  });

  it("refuses token minting once a user hits daily live minutes quota", async () => {
    const quotaManager = new LiveQuotaManager();
    const rateLimiter = new IpRateLimiter(20, 60_000);
    const deps = {
      rateLimiter,
      quotaManager,
      createToken: async () => ({
        token: "auth_tokens/within-quota",
        model: "gemini-3.8-live",
        voiceName: "Charon",
        expireTime: new Date().toISOString(),
        newSessionExpireTime: new Date().toISOString(),
      }),
    };

    const req = () =>
      new Request("http://localhost:3000/api/live-token?userId=student-42", {
        headers: { "x-forwarded-for": "198.51.100.2" },
      });

    const first = await handleLiveTokenGet(req(), deps);
    expect(first.status).toBe(200);

    // Exhaust 30-minute daily quota across two sessions (1200s + 600s = 1800s)
    await quotaManager.recordUsage("user:student-42", 1200, { persistToSupabase: false });
    await quotaManager.recordUsage("user:student-42", 600, { persistToSupabase: false });

    const refused = await handleLiveTokenGet(req(), deps);
    expect(refused.status).toBe(429);
    const payload = (await refused.json()) as {
      code: string;
      fallbackSuggested: boolean;
      quota: { exceeded: boolean };
    };
    expect(payload.code).toBe("QUOTA_EXCEEDED");
    expect(payload.fallbackSuggested).toBe(true);
    expect(payload.quota.exceeded).toBe(true);
  });

  it("disconnects cleanly after 90s idle with friendly tap-to-continue state", async () => {
    let clockMs = 1_000_000;
    const closeSpy = vi.fn();
    const live = new LiveSession({
      now: () => clockMs,
      fetchToken: async () => ({
        token: "auth_tokens/test",
        model: "gemini-3.8-live",
        voiceName: "Charon",
        expireTime: new Date().toISOString(),
        newSessionExpireTime: new Date().toISOString(),
      }),
      connectSdk: async () =>
        ({
          sendRealtimeInput: vi.fn(),
          sendClientContent: vi.fn(),
          sendToolResponse: vi.fn(),
          close: closeSpy,
        }) as unknown as import("@google/genai").Session,
    });

    await live.connectWithoutMic();
    expect(live.isConnected).toBe(true);

    clockMs += (IDLE_DISCONNECT_SECONDS + 1) * 1000;
    const outcome = await live.evaluateWatchdog(clockMs);
    expect(outcome).toBe("idle_timeout");
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(useLiveStore.getState().idleDisconnected).toBe(true);
  });

  it("disconnects at 20-minute cap and switches to text-only fallback mode", async () => {
    let clockMs = 2_000_000;
    const closeSpy = vi.fn();
    const quotaSpy = vi.fn(async () => {});
    const live = new LiveSession({
      now: () => clockMs,
      reportQuotaDelta: quotaSpy,
      fetchToken: async () => ({
        token: "auth_tokens/test-cap",
        model: "gemini-3.8-live",
        voiceName: "Charon",
        expireTime: new Date().toISOString(),
        newSessionExpireTime: new Date().toISOString(),
      }),
      connectSdk: async () =>
        ({
          sendRealtimeInput: vi.fn(),
          sendClientContent: vi.fn(),
          sendToolResponse: vi.fn(),
          close: closeSpy,
        }) as unknown as import("@google/genai").Session,
    });

    await live.connectWithoutMic();

    // Keep activity fresh while crossing 20-minute threshold
    live.markActivity(clockMs + (MAX_LIVE_SESSION_SECONDS - 5) * 1000);
    clockMs += MAX_LIVE_SESSION_SECONDS * 1000;

    const outcome = await live.evaluateWatchdog(clockMs);
    expect(outcome).toBe("max_duration");
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(useLiveStore.getState().errorCode).toBe("session_max_reached");
    expect(useLiveStore.getState().textFallbackMode).toBe(true);
    expect(quotaSpy).toHaveBeenCalled();
  });
});

describe("Model auto-fallback & structured Error UX", () => {
  it("falls back automatically to next configured Live model when primary is unavailable", async () => {
    const attempted: string[] = [];
    const res = await createLiveEphemeralToken({
      tokenCreator: {
        create: async (config) => {
          const model = config.liveConnectConstraints?.model ?? "";
          attempted.push(model);
          if (attempted.length === 1) {
            throw new Error("404 Requested model not found");
          }
          return { name: "auth_tokens/fallback-live-ok" };
        },
      },
    });

    expect(attempted.length).toBe(2);
    expect(res.token).toBe("auth_tokens/fallback-live-ok");
    expect(res.fallbackFromModel).toBe(attempted[0]);
    expect(res.model).toBe(attempted[1]);
  });

  it("classifies mic_denied, offline, rate_limited, and invalid_plan_json consistently", () => {
    expect(
      classifyLiveOrApiError(Object.assign(new Error("Denied"), { name: "NotAllowedError" })).code,
    ).toBe("mic_denied");
    expect(
      classifyLiveOrApiError(new Error("TypeError: Failed to fetch"), { isOffline: true }).code,
    ).toBe("offline");
    expect(
      classifyLiveOrApiError(new Error("429 Too Many Requests"), {
        statusCode: 429,
        retryAfterSeconds: 12,
      }),
    ).toMatchObject({
      code: "rate_limited",
      retryAfterSeconds: 12,
    });
    expect(classifyLiveOrApiError(new Error("INVALID_PLAN_JSON"), { statusCode: 422 }).code).toBe(
      "invalid_plan_json",
    );
    expect(isModelUnavailableError(new Error("404 model not supported"))).toBe(true);
    expect(
      isModelUnavailableError(
        new Error(
          '{"code":503,"status":"UNAVAILABLE","message":"This model is currently experiencing high demand"}',
        ),
      ),
    ).toBe(true);
    expect(isSchemaOrJsonError(new SyntaxError("Unexpected token"))).toBe(true);
  });

  it("returns HTTP 422 INVALID_PLAN_JSON from handleGeminiApiPost when retry fails schema", async () => {
    const req = new Request("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.88" },
      body: JSON.stringify({ ok: true }),
    });
    const response: NextResponse = await handleGeminiApiPost(
      req,
      "/api/plan",
      z.object({ ok: z.boolean() }),
      async () => {
        throw new GeminiInvalidPlanError("Schema validation failed twice.");
      },
    );

    expect(response.status).toBe(422);
    const body = (await response.json()) as { code: string };
    expect(body.code).toBe("INVALID_PLAN_JSON");
  });
});

describe("Performance instrumentation metrics", () => {
  it("records tool_call_to_first_pixel and explicit latency metrics", () => {
    clearRecentTelemetryMetrics();
    markToolCallEnqueued("block-101");
    const elapsed = markToolBlockRendered("block-101", "dijkstra-dry-run");
    expect(elapsed).not.toBeNull();
    expect(elapsed!).toBeGreaterThan(0);

    recordTelemetryMetric("verify_latency", 142, { sessionId: "dijkstra-dry-run" });
    const events = getRecentTelemetryMetrics();
    expect(events.map((e) => e.metric)).toEqual(["tool_call_to_first_pixel", "verify_latency"]);
  });
});
