import { NextResponse } from "next/server";
import { z } from "zod";
import { GeminiConfigError, GeminiModelUnavailableError } from "@/lib/gemini/client";
import { apiRateLimiter, getClientIp, type IpRateLimiter } from "@/lib/gemini/rate-limit";
import { LiveQuotaManager, resolveQuotaUserKey, sharedLiveQuotaManager } from "@/lib/live/quota";
import { createLiveEphemeralToken, type LiveTokenResult } from "@/lib/live/token";

const querySchema = z.object({
  voice: z.string().trim().min(1).max(40).optional(),
  resumptionHandle: z.string().trim().min(1).max(512).optional(),
  userId: z.string().trim().min(1).max(80).optional(),
});

export interface LiveTokenRouteDeps {
  rateLimiter?: IpRateLimiter;
  quotaManager?: LiveQuotaManager;
  createToken?: (opts: {
    voiceName?: string;
    resumptionHandle?: string;
  }) => Promise<LiveTokenResult>;
}

export async function handleLiveTokenGet(
  request: Request,
  deps: LiveTokenRouteDeps = {},
): Promise<NextResponse> {
  const requestId = crypto.randomUUID();
  const baseHeaders = {
    "x-request-id": requestId,
    "Cache-Control": "no-store",
  };

  const limiter = deps.rateLimiter ?? apiRateLimiter;
  const ip = getClientIp(request);
  const rate = limiter.check(ip);

  if (!rate.allowed) {
    console.warn(
      JSON.stringify({ level: "warn", requestId, route: "/api/live-token", ip, status: 429 }),
    );
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Please try again shortly.",
        code: "RATE_LIMITED",
        retryAfterSeconds: rate.retryAfterSeconds,
        requestId,
      },
      {
        status: 429,
        headers: { ...baseHeaders, "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    voice: url.searchParams.get("voice") ?? undefined,
    resumptionHandle: url.searchParams.get("resumptionHandle") ?? undefined,
    userId: url.searchParams.get("userId") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid query parameters.", issues: parsed.error.issues, requestId },
      { status: 400, headers: baseHeaders },
    );
  }

  const quotaManager = deps.quotaManager ?? sharedLiveQuotaManager;
  const userKey = resolveQuotaUserKey(request, parsed.data.userId);
  const quota = await quotaManager.getSnapshot(userKey);

  if (quota.exceeded) {
    console.warn(
      JSON.stringify({
        level: "warn",
        requestId,
        route: "/api/live-token",
        userKey,
        status: 429,
        code: "QUOTA_EXCEEDED",
      }),
    );
    return NextResponse.json(
      {
        error:
          "Daily live voice quota exceeded. Continue in Text + Browser Voice mode with full whiteboard animations.",
        code: "QUOTA_EXCEEDED",
        quota,
        fallbackSuggested: true,
        requestId,
      },
      { status: 429, headers: baseHeaders },
    );
  }

  try {
    const createFn = deps.createToken ?? createLiveEphemeralToken;
    const result = await createFn({
      voiceName: parsed.data.voice,
      resumptionHandle: parsed.data.resumptionHandle,
    });
    return NextResponse.json(
      { ...result, quota, requestId },
      { status: 200, headers: baseHeaders },
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        requestId,
        route: "/api/live-token",
        error: err instanceof Error ? err.message : String(err),
      }),
    );

    if (err instanceof GeminiConfigError || err instanceof GeminiModelUnavailableError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err instanceof GeminiModelUnavailableError ? "MODEL_UNAVAILABLE" : "CONFIG_ERROR",
          requestId,
        },
        { status: 503, headers: baseHeaders },
      );
    }

    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to create Gemini Live token.",
        requestId,
      },
      { status: 502, headers: baseHeaders },
    );
  }
}

export async function GET(request: Request) {
  return handleLiveTokenGet(request);
}
