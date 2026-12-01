import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTOSAVE_DEBOUNCE_MS,
  flushPendingSessionSave,
  scheduleIncrementalSessionSave,
  usePersistenceStore,
} from "@/store/persistence-store";
import {
  computeMasteryUpdate,
  computeStudyStreakDays,
  formatStudyDuration,
  selectWeakTopics,
} from "./mastery";
import {
  computeReplayDurationMs,
  createSampleReplaySession,
  formatReplayClock,
  getActiveSubtitleAtTime,
  getOpsUpToTime,
} from "./replay";

describe("Mastery calculation, recency decay, streak & weak topics", () => {
  it("weights verdict, hints used, attempts, and recency accurately", () => {
    const firstPass = computeMasteryUpdate({
      previousMastery: 0,
      lastSeenIso: null,
      verdict: "correct",
      hintsUsed: 0,
      attempts: 1,
    });
    expect(firstPass).toBe(100);

    const hintedPartial = computeMasteryUpdate({
      previousMastery: 0,
      lastSeenIso: null,
      verdict: "partial",
      hintsUsed: 2,
      attempts: 2,
    });
    // 60 - 24 - 8 = 28
    expect(hintedPartial).toBe(28);

    const nowMs = Date.parse("2026-12-01T12:00:00.000Z");
    const recentBlend = computeMasteryUpdate({
      previousMastery: 80,
      lastSeenIso: "2026-12-01T10:00:00.000Z",
      verdict: "correct",
      hintsUsed: 1,
      attempts: 1,
      nowMs,
    });
    const staleBlend = computeMasteryUpdate({
      previousMastery: 80,
      lastSeenIso: "2026-10-15T10:00:00.000Z",
      verdict: "correct",
      hintsUsed: 1,
      attempts: 1,
      nowMs,
    });
    expect(recentBlend).toBeGreaterThan(staleBlend);
  });

  it("computes consecutive study streaks and sorts weakest topics first", () => {
    const streak = computeStudyStreakDays(
      ["2026-11-29", "2026-11-30", "2026-12-01", "2026-11-20"],
      "2026-12-01",
    );
    expect(streak).toBe(3);

    const yesterdayStreak = computeStudyStreakDays(["2026-11-29", "2026-11-30"], "2026-12-01");
    expect(yesterdayStreak).toBe(2);

    const weak = selectWeakTopics(
      [
        {
          topicId: "avl-rotations",
          mastery: 78,
          attemptsCount: 3,
          hintsTotal: 1,
          studySeconds: 200,
          lastSeen: "2026-12-01T10:00:00.000Z",
        },
        {
          topicId: "dijkstra-shortest-path",
          mastery: 35,
          attemptsCount: 2,
          hintsTotal: 3,
          studySeconds: 150,
          lastSeen: "2026-12-01T10:00:00.000Z",
        },
      ],
      2,
      Date.parse("2026-12-01T12:00:00.000Z"),
    );
    expect(weak[0]?.topicId).toBe("dijkstra-shortest-path");
    expect(formatStudyDuration(3725)).toBe("1h 2m");
  });
});

describe("Session replay timeline slicing & synced subtitles", () => {
  it("slices boardOps and selects active subtitle cleanly for scrubbed timestamps", () => {
    const dijkstra = createSampleReplaySession("dijkstra-dry-run");
    const dur = computeReplayDurationMs(dijkstra.boardOps, dijkstra.transcript);
    expect(dur).toBeGreaterThan(10_000);
    expect(formatReplayClock(65_000)).toBe("01:05");

    const opsAtZero = getOpsUpToTime(dijkstra.boardOps, 0);
    expect(opsAtZero).toHaveLength(1);
    const opsAt5s = getOpsUpToTime(dijkstra.boardOps, 5000);
    expect(opsAt5s).toHaveLength(3);

    expect(getActiveSubtitleAtTime(dijkstra.transcript, 0)?.id).toBe("dj-1");
    expect(getActiveSubtitleAtTime(dijkstra.transcript, 4500)?.id).toBe("dj-2");
    expect(getActiveSubtitleAtTime(dijkstra.transcript, 12000)?.id).toBe("dj-4");

    const quicksort = createSampleReplaySession("quicksort-lomuto");
    expect(getActiveSubtitleAtTime(quicksort.transcript, 3000)?.id).toBe("tr-2");
    expect(getActiveSubtitleAtTime(quicksort.transcript, 12000)?.id).toBe("tr-4");
  });
});

describe("Guest mode persistence & 3s debounced incremental session save", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    usePersistenceStore.getState().clearAllLocal();
    usePersistenceStore.getState().setUser(null);
  });

  afterEach(() => {
    flushPendingSessionSave();
    vi.useRealTimers();
  });

  it("debounces session saves by 3s and flushes immediately on tab close", async () => {
    const base = createSampleReplaySession("guest-sess-1");
    scheduleIncrementalSessionSave(base);

    // Before 3000ms elapses, session is still buffered in debounce
    expect(usePersistenceStore.getState().sessions).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS);
    expect(usePersistenceStore.getState().sessions).toHaveLength(1);
    expect(usePersistenceStore.getState().sessions[0]?.id).toBe("guest-sess-1");

    // Scheduling another update and flushing immediately saves right away
    scheduleIncrementalSessionSave({ ...base, score: 92 });
    flushPendingSessionSave();
    await Promise.resolve();
    expect(usePersistenceStore.getState().sessions[0]?.score).toBe(92);
  });

  it("tracks guest attempts and topic mastery locally before sign-in", async () => {
    await usePersistenceStore.getState().recordAttemptAndMastery({
      sessionId: "guest-sess-2",
      topicId: "dijkstra-shortest-path",
      stepId: "step-1",
      verdict: "incorrect",
      hintsUsed: 2,
      attempts: 2,
      studySecondsDelta: 45,
    });

    const prog = usePersistenceStore.getState().progress;
    expect(prog).toHaveLength(1);
    expect(prog[0]?.topicId).toBe("dijkstra-shortest-path");
    expect(prog[0]?.mastery).toBe(0); // 20 - 24 - 8 clamped to 0
    expect(usePersistenceStore.getState().totalStudySeconds).toBe(45);

    // Simulating sign-in exposes pending guest count for import
    usePersistenceStore.getState().setUser({
      id: "user-123",
      email: "student@giki.edu.pk",
      displayName: "Ali",
      avatarUrl: null,
    });
    expect(usePersistenceStore.getState().getPendingGuestCount()).toBe(1);
  });
});
