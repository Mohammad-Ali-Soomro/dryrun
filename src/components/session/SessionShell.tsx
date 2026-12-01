"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clock, History, ListChecks, Settings } from "lucide-react";
import { Board } from "@/components/board/Board";
import { PenToolbar } from "@/components/board/PenToolbar";
import { TypedAnswerBox } from "@/components/board/TypedAnswerBox";
import type { BoardOp } from "@/lib/board/ops";
import type { PracticeTryFrequency } from "@/lib/exam/practice-machine";
import { getSharedLiveSession } from "@/lib/live/LiveSession";
import {
  continuePracticeLoop,
  openPracticeTryStep,
  requestPracticeHint,
  revealPracticeStep,
} from "@/lib/live/practice-actions";
import type { SessionContextPayload } from "@/lib/live/prompt";
import type { TimelineBoardOp, TimelineTranscriptItem } from "@/lib/supabase/types";
import { useBoardStore } from "@/store/board-store";
import { useLiveStore } from "@/store/live-store";
import { flushPendingSessionSave, scheduleIncrementalSessionSave } from "@/store/persistence-store";
import { useSessionStore } from "@/store/session-store";
import { useStrokeStore } from "@/store/stroke-store";
import { VoiceDock } from "@/components/session/VoiceDock";
import { ErrorRecoveryBanner } from "@/components/session/ErrorRecoveryBanner";
import { SubtitleBar } from "@/components/session/SubtitleBar";
import { StepsDrawer } from "@/components/session/StepsDrawer";
import { FeedbackSheet } from "@/components/session/FeedbackSheet";
import type { SessionMockData, SubtitleLanguage, VoiceStatus } from "@/lib/curriculum/mock-data";

interface SessionShellProps {
  session: SessionMockData;
  initialBoardOps?: BoardOp[];
  initialSessionContext?: SessionContextPayload;
}

const VOICE_STATUS_ORDER: VoiceStatus[] = ["Listening", "Ustad is speaking", "Your turn"];

export function SessionShell({
  session,
  initialBoardOps,
  initialSessionContext,
}: SessionShellProps) {
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>("Listening");
  const [subtitleLang, setSubtitleLang] = useState<SubtitleLanguage>("urdu");
  const [desktopDrawerOpen, setDesktopDrawerOpen] = useState(true);
  const [overlayStepsOpen, setOverlayStepsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [feedbackVariant, setFeedbackVariant] = useState<"correct" | "wrong" | null>(null);
  const typedFallbackOpen = useStrokeStore((s) => s.typedFallbackOpen);

  const practicePhase = useSessionStore((s) => s.phase);
  const hintLevel = useSessionStore((s) => s.hintLevel);
  const activeHintText = useSessionStore((s) => s.activeHintText);
  const lastVerifyResult = useSessionStore((s) => s.lastVerifyResult);
  const expectedStep = useSessionStore((s) => s.expectedStep);
  const practiceSettings = useSessionStore((s) => s.settings);
  const overallScore = useSessionStore((s) => s.overallScore);
  const totalAttempts = useSessionStore((s) => s.totalAttempts);
  const totalHints = useSessionStore((s) => s.totalHints);
  const setTryFrequency = useSessionStore((s) => s.setTryFrequency);
  const setWatchOnly = useSessionStore((s) => s.setWatchOnly);

  const boardOps = useBoardStore((s) => s.ops);
  const liveSubtitles = useLiveStore((s) => s.subtitles);
  const sessionStartedAtRef = useRef<number>(Date.now());
  const sessionCreatedIsoRef = useRef<string>(new Date().toISOString());
  const timelineOpsRef = useRef<TimelineBoardOp[]>([]);
  const timelineTranscriptRef = useRef<TimelineTranscriptItem[]>([]);

  useEffect(() => {
    if (initialBoardOps && initialBoardOps.length > 0) {
      useBoardStore.getState().applyInstant(initialBoardOps);
    }
    if (initialSessionContext) {
      getSharedLiveSession().injectSessionContext(initialSessionContext);
    }
    if (typeof window !== "undefined") {
      const guestId = window.localStorage.getItem("dryrun-guest-id");
      const query = guestId ? `?userId=${encodeURIComponent(`guest:${guestId}`)}` : "";
      void fetch(`/api/live-quota${query}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { quota?: { usedSeconds: number; limitSeconds: number } } | null) => {
          if (data?.quota) {
            useLiveStore.getState().setQuotaUsage(data.quota.usedSeconds, data.quota.limitSeconds);
          }
        })
        .catch(() => {});
    }
  }, [session.id, initialBoardOps, initialSessionContext]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSettingsOpen(false);
        setOverlayStepsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Incremental 3s autosave of board ops & timestamped subtitles (flushes on close/unmount)
  useEffect(() => {
    const now = Date.now();
    const seenIds = new Set(timelineOpsRef.current.map((item) => item.op.id));
    let changed = false;

    boardOps.forEach((op, idx) => {
      if (!seenIds.has(op.id)) {
        const tMs = Math.max(idx * 400, now - sessionStartedAtRef.current);
        timelineOpsRef.current.push({ tMs, op });
        changed = true;
      }
    });

    const urdu = liveSubtitles.urdu.trim();
    const lastSub = timelineTranscriptRef.current.at(-1);
    if (urdu && urdu !== lastSub?.urdu) {
      timelineTranscriptRef.current.push({
        id: `sub-${timelineTranscriptRef.current.length + 1}`,
        tMs: Math.max(0, now - sessionStartedAtRef.current),
        role: "model",
        urdu,
        roman: liveSubtitles.roman || undefined,
        english: liveSubtitles.english || undefined,
      });
      changed = true;
    }

    if (changed || timelineOpsRef.current.length > 0) {
      const durationSeconds = Math.max(1, Math.round((now - sessionStartedAtRef.current) / 1000));
      scheduleIncrementalSessionSave({
        id: session.id,
        topicId: session.id.endsWith("-dry-run") ? null : session.id,
        title: session.title,
        course: session.course,
        problem: (initialSessionContext?.problemSpec ?? { title: session.title }) as Record<
          string,
          unknown
        >,
        lessonPlan: (initialSessionContext?.lessonPlan ?? {}) as Record<string, unknown>,
        boardOps: timelineOpsRef.current,
        transcript: timelineTranscriptRef.current,
        mode: session.mode,
        score: overallScore > 0 ? overallScore : null,
        durationSeconds,
        createdAt: sessionCreatedIsoRef.current,
        updatedAt: new Date().toISOString(),
        syncedToCloud: false,
      });
    }
  }, [
    boardOps,
    liveSubtitles.urdu,
    liveSubtitles.roman,
    liveSubtitles.english,
    session.id,
    session.title,
    session.course,
    session.mode,
    overallScore,
    initialSessionContext,
  ]);

  useEffect(() => {
    const handleFlush = () => flushPendingSessionSave();
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flushPendingSessionSave();
    };
    window.addEventListener("beforeunload", handleFlush);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("beforeunload", handleFlush);
      document.removeEventListener("visibilitychange", handleVisibility);
      flushPendingSessionSave();
    };
  }, []);

  const activeFeedbackVariant: "correct" | "wrong" | null =
    feedbackVariant ??
    (practicePhase === "FEEDBACK" && lastVerifyResult?.verdict === "correct"
      ? "correct"
      : practicePhase === "REVEAL"
        ? "correct"
        : null);

  function cycleVoiceStatus() {
    setVoiceStatus((current) => {
      const idx = VOICE_STATUS_ORDER.indexOf(current);
      return VOICE_STATUS_ORDER[(idx + 1) % VOICE_STATUS_ORDER.length] ?? "Listening";
    });
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--chrome)] text-[var(--text)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-[var(--accent-lime)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[var(--chrome)]"
      >
        Skip to whiteboard
      </a>
      {/* Top Bar */}
      <header className="relative z-30 shrink-0 border-b border-[var(--chrome-border)] bg-[var(--chrome)] px-3 py-2 sm:flex sm:h-14 sm:items-center sm:justify-between sm:px-5 sm:py-0">
        <div className="flex items-center justify-between gap-2 sm:min-w-0 sm:flex-1">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              href="/"
              aria-label="Back to home"
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>

            <span className="hidden shrink-0 rounded-full bg-[var(--accent-lime)]/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-lime)] sm:inline-flex">
              {session.course}
            </span>
            <h1 className="truncate text-sm font-semibold text-[var(--text)] sm:text-base">
              {session.title}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:hidden">
            <button
              type="button"
              onClick={() => setOverlayStepsOpen(true)}
              aria-label="Open steps sheet"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 text-xs font-semibold text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              <ListChecks className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
              Steps
            </button>
          </div>
        </div>

        {/* Mobile second row for course, step counter, timer & settings; inline on sm+ */}
        <div className="mt-2 flex items-center justify-between gap-2 sm:mt-0 sm:shrink-0 sm:justify-end">
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-[var(--accent-lime)]/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-lime)] sm:hidden">
              {session.course}
            </span>
            <span
              aria-label={`Step ${session.currentStep} of ${session.totalSteps}`}
              className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--text)] sm:px-3"
            >
              {session.currentStep}/{session.totalSteps}
            </span>
            <span
              aria-label="Exam timer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-2.5 py-1 font-mono text-xs text-[#A0A8B8] sm:px-3"
            >
              <Clock className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
              {session.examTimerLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/session/${session.id}/replay`}
              aria-label="Replay session"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70"
            >
              <History className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
              <span className="hidden sm:inline">Replay</span>
            </Link>

            <button
              type="button"
              onClick={() => setOverlayStepsOpen(true)}
              aria-label="Open steps drawer"
              className="hidden h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 text-xs font-semibold text-[var(--text)] md:inline-flex lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              <ListChecks className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
              Steps
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setSettingsOpen((prev) => !prev)}
                aria-label="Session settings"
                aria-expanded={settingsOpen}
                className="flex size-9 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
              >
                <Settings className="size-4" aria-hidden="true" />
              </button>

              {settingsOpen && (
                <div
                  role="dialog"
                  aria-label="Session practice settings"
                  className="absolute top-11 right-0 z-40 w-72 rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-3.5 text-xs shadow-xl"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-[var(--text)]">Practice Settings</p>
                    <span className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2 py-0.5 font-mono text-[10px] text-[var(--accent-lime)]">
                      {practicePhase}
                      {hintLevel > 0 ? ` L${hintLevel}` : ""}
                    </span>
                  </div>

                  <label className="mt-2.5 block">
                    <span className="text-[11px] font-medium text-[#A0A8B8]">Try frequency</span>
                    <select
                      value={practiceSettings.tryFrequency}
                      onChange={(e) => setTryFrequency(e.target.value as PracticeTryFrequency)}
                      className="mt-1 w-full rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-2.5 py-1.5 text-xs text-[var(--text)] focus:border-[var(--accent-lime)] focus:outline-none"
                    >
                      <option value="every_step">Every step</option>
                      <option value="every_2_steps">Every 2 steps</option>
                      <option value="key_steps">Only key steps</option>
                      <option value="watch_only">Watch-only (no try steps)</option>
                    </select>
                  </label>

                  <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 text-[11px] text-[#A0A8B8]">
                    <input
                      type="checkbox"
                      checked={practiceSettings.watchOnly}
                      onChange={(e) => setWatchOnly(e.target.checked)}
                      className="accent-[var(--accent-lime)]"
                    />
                    Watch-only mode (skip interactive prompts)
                  </label>

                  <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-2 text-center">
                    <div>
                      <div className="text-[10px] text-[#A0A8B8]">Score</div>
                      <div className="font-mono font-semibold text-[var(--accent-lime)]">
                        {overallScore}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#A0A8B8]">Tries</div>
                      <div className="font-mono font-semibold text-[var(--text)]">
                        {totalAttempts}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#A0A8B8]">Hints</div>
                      <div className="font-mono font-semibold text-[var(--text)]">{totalHints}</div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        openPracticeTryStep({
                          stepId: `step-${session.currentStep}`,
                          prompt:
                            session.steps[session.currentStep - 1]?.label ??
                            "Write the next relaxation step on the paper.",
                          expectedStep: "dist[B] = 2",
                        });
                        setSettingsOpen(false);
                      }}
                      className="rounded-full bg-[var(--accent-lime)] px-3 py-1.5 text-left font-semibold text-[var(--chrome)]"
                    >
                      Open Practice Try Zone
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFeedbackVariant("correct");
                        setSettingsOpen(false);
                      }}
                      className="rounded-full border border-[var(--correct)]/60 px-3 py-1.5 text-left font-medium text-[#86EFAC] hover:bg-[var(--correct)]/15"
                    >
                      Preview Correct Feedback
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFeedbackVariant("wrong");
                        setSettingsOpen(false);
                      }}
                      className="rounded-full border border-[var(--wrong)]/60 px-3 py-1.5 text-left font-medium text-[#FCA5A5] hover:bg-[var(--wrong)]/15"
                    >
                      Preview Wrong Feedback
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <PenToolbar />

        {/* Center canvas column (paper board + centered subtitle & voice dock) */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 overflow-y-auto px-2 pt-3 pb-48 focus:outline-none sm:px-6 sm:pt-6 sm:pb-44 md:pl-20 lg:px-8"
          >
            <Board connectStore />
          </main>

          {activeFeedbackVariant === null && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2 px-3 sm:bottom-5">
              <div className="pointer-events-auto w-full max-w-2xl">
                <ErrorRecoveryBanner />
              </div>
              {typedFallbackOpen && (
                <div className="pointer-events-auto w-full max-w-2xl">
                  <TypedAnswerBox />
                </div>
              )}
              <div className="pointer-events-auto w-full max-w-2xl">
                <SubtitleBar
                  subtitles={session.subtitles}
                  language={subtitleLang}
                  onLanguageChange={setSubtitleLang}
                />
              </div>
              <div className="pointer-events-auto w-full max-w-2xl">
                <VoiceDock status={voiceStatus} onCycleStatus={cycleVoiceStatus} />
              </div>
            </div>
          )}
        </div>

        {/* Right Steps drawer (docked on lg+, modal sheet/overlay on < lg) */}
        <StepsDrawer
          steps={session.steps}
          desktopOpen={desktopDrawerOpen}
          onToggleDesktop={() => setDesktopDrawerOpen((prev) => !prev)}
          overlayOpen={overlayStepsOpen}
          onCloseOverlay={() => setOverlayStepsOpen(false)}
          onHint={() => {
            if (practicePhase !== "TEACHING") {
              requestPracticeHint();
            }
            setVoiceStatus("Ustad is speaking");
            setOverlayStepsOpen(false);
          }}
          onShowStep={() => {
            if (practicePhase !== "TEACHING") {
              revealPracticeStep();
            } else {
              setFeedbackVariant("correct");
            }
            setOverlayStepsOpen(false);
          }}
          onPreviewFeedback={(variant) => {
            setFeedbackVariant(variant);
            setOverlayStepsOpen(false);
          }}
        />
      </div>

      {/* Duolingo-style Feedback Bottom Sheet */}
      <FeedbackSheet
        variant={activeFeedbackVariant}
        title={
          feedbackVariant === "wrong"
            ? session.feedbackPreview.wrong.title
            : practicePhase === "REVEAL"
              ? "Step revealed"
              : practicePhase === "FEEDBACK"
                ? "Shabash! Step verified"
                : session.feedbackPreview.correct.title
        }
        message={
          feedbackVariant === "wrong"
            ? (activeHintText ?? session.feedbackPreview.wrong.message)
            : practicePhase === "REVEAL"
              ? (expectedStep ?? lastVerifyResult?.nextStep ?? "Correct step written in green.")
              : practicePhase === "FEEDBACK"
                ? (lastVerifyResult?.nextStep ?? session.feedbackPreview.correct.message)
                : session.feedbackPreview.correct.message
        }
        urduNote={
          feedbackVariant === "wrong"
            ? session.feedbackPreview.wrong.urduNote
            : practicePhase === "REVEAL"
              ? "سہی step سبز رنگ میں لکھ دیا گیا ہے — آگے بڑھیں۔"
              : practicePhase === "FEEDBACK"
                ? "بہت خوب! اگلے step پر چلتے ہیں۔"
                : session.feedbackPreview.correct.urduNote
        }
        onContinue={() => {
          setFeedbackVariant(null);
          if (practicePhase === "FEEDBACK" || practicePhase === "REVEAL") {
            continuePracticeLoop();
          }
        }}
      />
    </div>
  );
}
