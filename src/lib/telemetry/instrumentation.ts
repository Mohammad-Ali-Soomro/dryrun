export type TelemetryMetricName =
  "time_to_first_audio" | "tool_call_to_first_pixel" | "interruption_latency" | "verify_latency";

export interface TelemetryMetricEvent {
  metric: TelemetryMetricName;
  valueMs: number;
  sessionId?: string | null;
  userKey?: string | null;
  metadata?: Record<string, unknown>;
  timestampIso: string;
}

const pendingQueue: TelemetryMetricEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const recentMetrics: TelemetryMetricEvent[] = [];
const pendingToolTimestamps = new Map<string, number>();

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export function markToolCallEnqueued(blockId: string): void {
  pendingToolTimestamps.set(blockId, nowMs());
}

export function markToolBlockRendered(blockId: string, sessionId?: string | null): number | null {
  const startedAt = pendingToolTimestamps.get(blockId);
  if (startedAt === undefined) return null;
  pendingToolTimestamps.delete(blockId);
  const elapsed = Math.max(0.5, nowMs() - startedAt);
  recordTelemetryMetric("tool_call_to_first_pixel", elapsed, {
    sessionId,
    metadata: { blockId },
  });
  return elapsed;
}

export function getRecentTelemetryMetrics(): readonly TelemetryMetricEvent[] {
  return recentMetrics;
}

export function clearRecentTelemetryMetrics(): void {
  recentMetrics.length = 0;
  pendingQueue.length = 0;
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

export function recordTelemetryMetric(
  metric: TelemetryMetricName,
  valueMs: number,
  opts: {
    sessionId?: string | null;
    userKey?: string | null;
    metadata?: Record<string, unknown>;
    skipRemote?: boolean;
  } = {},
): TelemetryMetricEvent {
  const safeValue = Math.max(0, Math.round(valueMs * 100) / 100);
  const event: TelemetryMetricEvent = {
    metric,
    valueMs: safeValue,
    sessionId: opts.sessionId ?? null,
    userKey: opts.userKey ?? null,
    metadata: opts.metadata,
    timestampIso: new Date().toISOString(),
  };

  recentMetrics.push(event);
  if (recentMetrics.length > 100) {
    recentMetrics.shift();
  }

  if (process.env.NODE_ENV !== "production") {
    console.info("[DryRun Telemetry]", event);
  }

  if (
    !opts.skipRemote &&
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    navigator.onLine !== false &&
    process.env.NODE_ENV === "production"
  ) {
    pendingQueue.push(event);
    scheduleFlush();
  }

  return event;
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushTelemetryQueue();
  }, 1500);
}

export async function flushTelemetryQueue(): Promise<void> {
  if (pendingQueue.length === 0 || typeof fetch === "undefined") return;
  const batch = pendingQueue.splice(0, 25);
  try {
    await fetch("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: batch }),
      keepalive: true,
    });
  } catch {
    // Telemetry is best-effort and must never break tutor UX.
  }
}
