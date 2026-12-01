import type { VerifyResponse } from "@/lib/gemini/schemas";
import type { TopicProgressRecord } from "./types";

const VERDICT_BASE_SCORE: Record<VerifyResponse["verdict"], number> = {
  correct: 100,
  partial: 60,
  incorrect: 20,
  unreadable: 15,
};

export interface MasteryUpdateInput {
  previousMastery: number;
  lastSeenIso: string | null;
  verdict: VerifyResponse["verdict"];
  hintsUsed: number;
  attempts: number;
  nowMs?: number;
}

/**
 * Computes updated topic mastery (0..100) weighted by verdict quality,
 * hints used, attempts needed, and recency decay (30-day exponential half-life).
 */
export function computeMasteryUpdate(input: MasteryUpdateInput): number {
  const nowMs = input.nowMs ?? Date.now();
  const baseScore = VERDICT_BASE_SCORE[input.verdict];
  const hintPenalty = Math.min(45, Math.max(0, input.hintsUsed) * 12);
  const attemptPenalty = Math.min(20, Math.max(0, input.attempts - 1) * 8);
  const attemptPerformance = Math.max(0, Math.min(100, baseScore - hintPenalty - attemptPenalty));

  const prev = Math.max(0, Math.min(100, input.previousMastery));
  if (!input.lastSeenIso || prev === 0) {
    return Math.round(attemptPerformance);
  }

  const lastSeenMs = Date.parse(input.lastSeenIso);
  const daysElapsed = Number.isFinite(lastSeenMs)
    ? Math.max(0, (nowMs - lastSeenMs) / 86_400_000)
    : 0;

  // Exponential decay over 30-day time constant so stale topics need fresh revision
  const recencyDecay = Math.exp(-daysElapsed / 30);
  const decayedPrev = prev * recencyDecay;

  const blended = decayedPrev * 0.55 + attemptPerformance * 0.45;
  return Math.max(0, Math.min(100, Math.round(blended)));
}

/**
 * Counts consecutive study days up to today (or yesterday if not studied yet today).
 */
export function computeStudyStreakDays(
  studyDateKeys: readonly string[],
  todayIsoDate = new Date().toISOString().slice(0, 10),
): number {
  if (studyDateKeys.length === 0) return 0;

  const uniqueDates = new Set(studyDateKeys.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  if (uniqueDates.size === 0) return 0;

  const todayMs = Date.parse(`${todayIsoDate}T00:00:00.000Z`);
  if (!Number.isFinite(todayMs)) return 0;

  const dayKey = (offsetDays: number) =>
    new Date(todayMs - offsetDays * 86_400_000).toISOString().slice(0, 10);

  let startOffset = 0;
  if (!uniqueDates.has(dayKey(0))) {
    if (!uniqueDates.has(dayKey(1))) {
      return 0;
    }
    startOffset = 1;
  }

  let streak = 0;
  while (uniqueDates.has(dayKey(startOffset + streak))) {
    streak += 1;
  }
  return streak;
}

/**
 * Applies recency decay to compute effective current mastery for ranking weak topics.
 */
export function computeEffectiveMastery(
  record: Pick<TopicProgressRecord, "mastery" | "lastSeen">,
  nowMs = Date.now(),
): number {
  const lastSeenMs = Date.parse(record.lastSeen);
  const daysElapsed = Number.isFinite(lastSeenMs)
    ? Math.max(0, (nowMs - lastSeenMs) / 86_400_000)
    : 0;
  return Math.round(record.mastery * Math.exp(-daysElapsed / 30));
}

export function selectWeakTopics(
  progressList: readonly TopicProgressRecord[],
  limit = 5,
  nowMs = Date.now(),
): TopicProgressRecord[] {
  return [...progressList]
    .sort((a, b) => computeEffectiveMastery(a, nowMs) - computeEffectiveMastery(b, nowMs))
    .slice(0, limit);
}

export function formatStudyDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return `${minutes}m`;
  }
  return `${safe}s`;
}
