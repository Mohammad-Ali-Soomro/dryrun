import { getClientIp } from "@/lib/gemini/rate-limit";
import { getSupabaseServerAdmin } from "@/lib/supabase/server-admin";

export const MAX_LIVE_SESSION_SECONDS = 20 * 60; // 1200s = 20 minutes
export const IDLE_DISCONNECT_SECONDS = 90;
export const DEFAULT_DAILY_LIVE_QUOTA_MINUTES = 30;

export interface LiveQuotaSnapshot {
  userKey: string;
  usageDate: string;
  usedSeconds: number;
  limitSeconds: number;
  remainingSeconds: number;
  exceeded: boolean;
}

export function getDailyLiveQuotaSeconds(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.DAILY_LIVE_QUOTA_MINUTES?.trim();
  const parsed = raw ? Number(raw) : DEFAULT_DAILY_LIVE_QUOTA_MINUTES;
  const minutes = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_DAILY_LIVE_QUOTA_MINUTES;
  return Math.round(minutes * 60);
}

export function getUtcDateKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Derive a stable server-side quota key from authenticated user id, anonymous guest id,
 * or client IP address.
 */
export function resolveQuotaUserKey(request: Request, explicitUserKey?: string | null): string {
  const headerUser = request.headers.get("x-dryrun-user-id")?.trim();
  const candidate = explicitUserKey?.trim() || headerUser;
  if (candidate && /^[a-zA-Z0-9:_-]{3,80}$/.test(candidate)) {
    return candidate.startsWith("user:") || candidate.startsWith("guest:")
      ? candidate
      : `user:${candidate}`;
  }
  return `ip:${getClientIp(request)}`;
}

export class LiveQuotaManager {
  private readonly usage = new Map<string, number>();

  private keyFor(userKey: string, dateKey: string): string {
    return `${userKey}::${dateKey}`;
  }

  public async getSnapshot(
    userKey: string,
    opts: { limitSeconds?: number; now?: Date; persistToSupabase?: boolean } = {},
  ): Promise<LiveQuotaSnapshot> {
    const dateKey = getUtcDateKey(opts.now);
    const limitSeconds = opts.limitSeconds ?? getDailyLiveQuotaSeconds();
    const mapKey = this.keyFor(userKey, dateKey);
    let usedSeconds = this.usage.get(mapKey) ?? 0;

    if (opts.persistToSupabase !== false) {
      const admin = getSupabaseServerAdmin();
      if (admin) {
        try {
          const { data } = await admin
            .from("live_usage_daily")
            .select("used_seconds")
            .eq("user_key", userKey)
            .eq("usage_date", dateKey)
            .maybeSingle();
          if (data && typeof data.used_seconds === "number") {
            usedSeconds = Math.max(usedSeconds, data.used_seconds);
            this.usage.set(mapKey, usedSeconds);
          }
        } catch {
          // Keep in-memory accounting if DB query fails.
        }
      }
    }

    const remainingSeconds = Math.max(0, limitSeconds - usedSeconds);
    return {
      userKey,
      usageDate: dateKey,
      usedSeconds,
      limitSeconds,
      remainingSeconds,
      exceeded: usedSeconds >= limitSeconds,
    };
  }

  public async recordUsage(
    userKey: string,
    deltaSeconds: number,
    opts: { limitSeconds?: number; now?: Date; persistToSupabase?: boolean } = {},
  ): Promise<LiveQuotaSnapshot> {
    const safeDelta = Math.max(0, Math.min(MAX_LIVE_SESSION_SECONDS, Math.round(deltaSeconds)));
    const current = await this.getSnapshot(userKey, opts);
    const nextUsed = current.usedSeconds + safeDelta;
    this.usage.set(this.keyFor(userKey, current.usageDate), nextUsed);

    if (safeDelta > 0 && opts.persistToSupabase !== false) {
      const admin = getSupabaseServerAdmin();
      if (admin) {
        try {
          await admin.from("live_usage_daily").upsert(
            {
              user_key: userKey,
              usage_date: current.usageDate,
              used_seconds: nextUsed,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_key,usage_date" },
          );
        } catch {
          // Do not fail user session if Supabase telemetry write hits transient error.
        }
      }
    }

    const limitSeconds = current.limitSeconds;
    const remainingSeconds = Math.max(0, limitSeconds - nextUsed);
    return {
      userKey,
      usageDate: current.usageDate,
      usedSeconds: nextUsed,
      limitSeconds,
      remainingSeconds,
      exceeded: nextUsed >= limitSeconds,
    };
  }

  public reset(): void {
    this.usage.clear();
  }
}

export const sharedLiveQuotaManager = new LiveQuotaManager();
