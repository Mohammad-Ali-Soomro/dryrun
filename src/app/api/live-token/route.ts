import { NextResponse } from "next/server";
import { z } from "zod";
import { GeminiConfigError } from "@/lib/gemini/client";
import { apiRateLimiter, getClientIp, type IpRateLimiter } from "@/lib/gemini/rate-limit";
import { createLiveEphemeralToken, type LiveTokenResult } from "@/lib/live/token";

const querySchema = z.object({
  voice: z.string().trim().min(1).max(40).optional(),
  resumptionHandle: z.string().trim().min(1).max(512).optional(),
});

export interface LiveTokenRouteDeps {
  rateLimiter?: IpRateLimiter;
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
      { error: "Rate limit exceeded. Please try again shortly.", requestId },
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
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid query parameters.", issues: parsed.error.issues, requestId },
      { status: 400, headers: baseHeaders },
    );
  }

  try {
    const createFn = deps.createToken ?? createLiveEphemeralToken;
    const result = await createFn({
      voiceName: parsed.data.voice,
      resumptionHandle: parsed.data.resumptionHandle,
    });
    return NextResponse.json({ ...result, requestId }, { status: 200, headers: baseHeaders });
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        requestId,
        route: "/api/live-token",
        error: err instanceof Error ? err.message : String(err),
      }),
    );

    if (err instanceof GeminiConfigError) {
      return NextResponse.json(
        { error: err.message, requestId },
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
