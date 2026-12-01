"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  CloudUpload,
  Flame,
  Play,
  RotateCcw,
  Target,
} from "lucide-react";
import { AuthStatusPill } from "@/components/session/AuthStatusPill";
import { DryRunLogo } from "@/components/ui/DryRunLogo";
import { getTopicById } from "@/lib/curriculum";
import {
  computeEffectiveMastery,
  computeStudyStreakDays,
  formatStudyDuration,
  selectWeakTopics,
} from "@/lib/supabase/mastery";
import { cn } from "@/lib/utils";
import { usePersistenceStore } from "@/store/persistence-store";

export function ProgressDashboard() {
  const user = usePersistenceStore((s) => s.user);
  const sessions = usePersistenceStore((s) => s.sessions);
  const progress = usePersistenceStore((s) => s.progress);
  const studyDates = usePersistenceStore((s) => s.studyDates);
  const totalStudySeconds = usePersistenceStore((s) => s.totalStudySeconds);
  const getPendingGuestCount = usePersistenceStore((s) => s.getPendingGuestCount);
  const importGuestDataToAccount = usePersistenceStore((s) => s.importGuestDataToAccount);
  const dismissGuestImport = usePersistenceStore((s) => s.dismissGuestImport);
  const importInProgress = usePersistenceStore((s) => s.importInProgress);

  const streakDays = useMemo(() => computeStudyStreakDays(studyDates), [studyDates]);
  const weakTopics = useMemo(() => selectWeakTopics(progress, 5), [progress]);

  const avgMastery = useMemo(() => {
    if (progress.length === 0) return 0;
    const sum = progress.reduce((acc, item) => acc + computeEffectiveMastery(item), 0);
    return Math.round(sum / progress.length);
  }, [progress]);

  const weakestTopic = weakTopics[0];
  const weakestTopicMeta = weakestTopic ? getTopicById(weakestTopic.topicId) : undefined;
  const reviseTopicId = weakestTopic?.topicId ?? "dijkstra-shortest-path";
  const reviseTitle = weakestTopicMeta?.title ?? "Dijkstra's Single-Source Shortest Path";
  const pendingGuestCount = getPendingGuestCount();

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--chrome)] text-[var(--text)]">
      <header className="border-b border-[var(--chrome-border)] bg-[var(--chrome)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <DryRunLogo />
          <div className="flex items-center gap-2.5">
            <AuthStatusPill redirectPath="/progress" />
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-lime)]/60"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Home
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Mastery &amp; Study Progress
            </h1>
            <p className="mt-1 text-sm text-[var(--muted-ink)]">
              {user
                ? `Synced to ${user.displayName ?? user.email}`
                : "Guest Mode: saved locally in your browser until you sign in with Google."}
            </p>
          </div>
        </div>

        {/* Guest Import Offer Banner */}
        {user && pendingGuestCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--accent-lime)]/50 bg-[var(--accent-lime)]/10 p-4">
            <div>
              <p className="text-sm font-semibold text-[var(--text)]">
                Import your guest study history?
              </p>
              <p className="text-xs text-[var(--muted-ink)]">
                You have {pendingGuestCount} local sessions/attempts waiting to sync to your Google
                account.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={dismissGuestImport}
                className="rounded-full border border-[var(--chrome-border)] px-3.5 py-1.5 text-xs font-medium text-[var(--muted-ink)]"
              >
                Dismiss
              </button>
              <button
                type="button"
                disabled={importInProgress}
                onClick={() => void importGuestDataToAccount()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 py-1.5 text-xs font-semibold text-[var(--chrome)]"
              >
                <CloudUpload className="size-3.5" />
                Import to Account
              </button>
            </div>
          </div>
        )}

        {/* Top KPI Cards */}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4">
            <dt className="flex items-center gap-1.5 text-xs text-[var(--muted-ink)]">
              <Flame className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
              Study Streak
            </dt>
            <dd className="mt-2 font-mono text-2xl font-bold">{streakDays}d</dd>
          </div>

          <div className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4">
            <dt className="flex items-center gap-1.5 text-xs text-[var(--muted-ink)]">
              <Clock className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
              Time Studied
            </dt>
            <dd className="mt-2 font-mono text-2xl font-bold">
              {formatStudyDuration(totalStudySeconds)}
            </dd>
          </div>

          <div className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4">
            <dt className="flex items-center gap-1.5 text-xs text-[var(--muted-ink)]">
              <Target className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
              Avg Mastery
            </dt>
            <dd className="mt-2 font-mono text-2xl font-bold text-[var(--accent-lime)]">
              {avgMastery}%
            </dd>
          </div>

          <div className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4">
            <dt className="text-xs text-[var(--muted-ink)]">Saved Sessions</dt>
            <dd className="mt-2 font-mono text-2xl font-bold">{sessions.length}</dd>
          </div>
        </dl>

        {/* Weakest Topic Spotlight + "Revise this" */}
        <section className="flex flex-col justify-between gap-4 rounded-[14px] border border-[var(--accent-lime)]/40 bg-[var(--chrome-2)] p-5 sm:flex-row sm:items-center">
          <div>
            <span className="rounded-full bg-[var(--accent-lime)]/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-lime)]">
              {weakestTopic ? "Weakest Topic" : "Recommended Start"}
            </span>
            <h2 className="mt-2 text-lg font-semibold text-[var(--text)]">{reviseTitle}</h2>
            <p className="mt-1 text-xs text-[var(--muted-ink)]">
              {weakestTopic
                ? `Effective mastery: ${computeEffectiveMastery(weakestTopic)}% · ${weakestTopic.attemptsCount} attempts · ${weakestTopic.hintsTotal} hints used`
                : "Start with a high-yield 10-mark trace session to build your mastery baseline."}
            </p>
          </div>

          <Link
            href={`/session/${reviseTopicId}?problem=0`}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--accent-lime)] px-5 text-sm font-semibold text-[var(--chrome)] transition-opacity hover:opacity-90"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Revise this
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </section>

        {/* Weak Topics Mastery List */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-5 lg:col-span-5">
            <h2 className="text-sm font-semibold">Topic Mastery (Verdict · Hints · Recency)</h2>
            {weakTopics.length === 0 ? (
              <p className="mt-4 text-xs text-[var(--muted-ink)]">
                Complete practice steps in any session to track topic mastery percentages here.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {weakTopics.map((item) => {
                  const meta = getTopicById(item.topicId);
                  const eff = computeEffectiveMastery(item);
                  return (
                    <li
                      key={item.topicId}
                      className="rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-[var(--text)]">
                          {meta?.title ?? item.topicId}
                        </span>
                        <span className="font-mono font-semibold text-[var(--accent-lime)]">
                          {eff}%
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--chrome-2)]">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            eff >= 75
                              ? "bg-[var(--correct)]"
                              : eff >= 45
                                ? "bg-[#FBBF24]"
                                : "bg-[var(--wrong)]",
                          )}
                          style={{ width: `${eff}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--muted-ink)]">
                        <span>
                          {item.attemptsCount} checks · {item.hintsTotal} hints
                        </span>
                        <Link
                          href={`/session/${item.topicId}?problem=0`}
                          className="font-semibold text-[var(--accent-lime)] hover:underline"
                        >
                          Revise
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Saved Sessions with Replay Links */}
          <div className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Saved Sessions &amp; Replay</h2>
              <Link
                href="/session/dijkstra-dry-run/replay"
                className="text-xs font-medium text-[var(--accent-lime)] hover:underline"
              >
                Demo Replay
              </Link>
            </div>

            {sessions.length === 0 ? (
              <p className="mt-4 text-xs text-[var(--muted-ink)]">
                Sessions auto-save every 3 seconds as Ustad writes on the board. Try a session or
                preview the demo replay above.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {sessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="flex flex-col justify-between gap-3 rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[var(--accent-lime)]/15 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--accent-lime)]">
                          {sess.mode}
                        </span>
                        <span className="truncate text-sm font-medium text-[var(--text)]">
                          {sess.title}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[var(--muted-ink)]">
                        {sess.boardOps.length} ops · {sess.transcript.length} subtitles ·{" "}
                        {sess.syncedToCloud ? "Cloud synced" : "Local guest"}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/session/${sess.id}/replay`}
                        className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-lime)] px-3 text-xs font-semibold text-[var(--chrome)]"
                      >
                        <Play className="size-3 fill-current" />
                        Replay
                      </Link>
                      <Link
                        href={`/session/${sess.id}`}
                        className="inline-flex h-8 items-center rounded-full border border-[var(--chrome-border)] px-3 text-xs font-medium text-[var(--text)] hover:border-[var(--accent-lime)]/60"
                      >
                        Resume
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
