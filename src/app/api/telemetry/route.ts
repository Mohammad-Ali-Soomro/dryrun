import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRateLimiter, getClientIp } from "@/lib/gemini/rate-limit";
import { resolveQuotaUserKey } from "@/lib/live/quota";
import { getSupabaseServerAdmin } from "@/lib/supabase/server-admin";

const metricSchema = z.object({
  metric: z.enum([
    "time_to_first_audio",
    "tool_call_to_first_pixel",
    "interruption_latency",
    "verify_latency",
  ]),
  valueMs: z.number().min(0).max(600_000),
  sessionId: z.string().max(120).nullable().optional(),
  userKey: z.string().max(120).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  timestampIso: z.string().optional(),
});

const batchSchema = z.object({
  events: z.array(metricSchema).min(1).max(50),
});

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  const headers = { "x-request-id": requestId, "Cache-Control": "no-store" };

  const ip = getClientIp(request);
  const rate = apiRateLimiter.check(ip);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limited.", requestId }, { status: 429, headers });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON.", requestId }, { status: 400, headers });
  }

  const parsed = batchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid telemetry payload.", issues: parsed.error.issues, requestId },
      { status: 400, headers },
    );
  }

  const defaultUserKey = resolveQuotaUserKey(request, null);
  if (process.env.NODE_ENV !== "production") {
    for (const ev of parsed.data.events) {
      console.info(
        JSON.stringify({
          level: "info",
          kind: "telemetry_metric",
          requestId,
          metric: ev.metric,
          valueMs: ev.valueMs,
          sessionId: ev.sessionId ?? null,
        }),
      );
    }
    return NextResponse.json(
      { accepted: parsed.data.events.length, sink: "console", requestId },
      { status: 202, headers },
    );
  }

  const admin = getSupabaseServerAdmin();
  if (!admin) {
    return NextResponse.json(
      { accepted: parsed.data.events.length, sink: "noop", requestId },
      { status: 202, headers },
    );
  }

  const rows = parsed.data.events.map((ev) => ({
    user_key: ev.userKey || defaultUserKey,
    session_id: ev.sessionId ?? null,
    metric_name: ev.metric,
    value_ms: ev.valueMs,
    metadata: ev.metadata ?? {},
    created_at: ev.timestampIso ?? new Date().toISOString(),
  }));

  const { error } = await admin.from("telemetry_metrics").insert(rows);
  if (error) {
    console.warn(
      JSON.stringify({ level: "warn", requestId, route: "/api/telemetry", error: error.message }),
    );
    return NextResponse.json(
      { accepted: 0, sink: "supabase_error", requestId },
      { status: 202, headers },
    );
  }

  return NextResponse.json(
    { accepted: rows.length, sink: "supabase", requestId },
    { status: 201, headers },
  );
}
