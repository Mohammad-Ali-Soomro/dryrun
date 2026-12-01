import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRateLimiter, getClientIp } from "@/lib/gemini/rate-limit";
import { resolveQuotaUserKey, sharedLiveQuotaManager } from "@/lib/live/quota";

const postSchema = z.object({
  userId: z.string().trim().min(1).max(80).optional(),
  deltaSeconds: z.number().int().min(0).max(1200),
});

export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  const headers = { "x-request-id": requestId, "Cache-Control": "no-store" };
  const url = new URL(request.url);
  const userId = url.searchParams.get("userId");
  const userKey = resolveQuotaUserKey(request, userId);
  const quota = await sharedLiveQuotaManager.getSnapshot(userKey);
  return NextResponse.json({ quota, requestId }, { status: 200, headers });
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  const headers = { "x-request-id": requestId, "Cache-Control": "no-store" };

  const ip = getClientIp(request);
  const rate = apiRateLimiter.check(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded.", code: "RATE_LIMITED", requestId },
      { status: 429, headers },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON.", requestId }, { status: 400, headers });
  }

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid quota payload.", issues: parsed.error.issues, requestId },
      { status: 400, headers },
    );
  }

  const userKey = resolveQuotaUserKey(request, parsed.data.userId);
  const quota = await sharedLiveQuotaManager.recordUsage(userKey, parsed.data.deltaSeconds);
  return NextResponse.json({ quota, requestId }, { status: 200, headers });
}
