"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ChevronDown, MessageCircle, Sparkles } from "lucide-react";
import { Board } from "@/components/board/Board";
import { PenToolbar } from "@/components/board/PenToolbar";
import { TypedAnswerBox } from "@/components/board/TypedAnswerBox";
import { ErrorRecoveryBanner } from "@/components/session/ErrorRecoveryBanner";
import { FeedbackSheet } from "@/components/session/FeedbackSheet";
import { SubtitleBar } from "@/components/session/SubtitleBar";
import { VoiceDock } from "@/components/session/VoiceDock";
import type { BoardOp } from "@/lib/board/ops";
import {
  continuePracticeLoop,
  openPracticeTryStep,
  requestPracticeHint,
  revealPracticeStep,
} from "@/lib/live/practice-actions";
import { getSharedLiveSession } from "@/lib/live/LiveSession";
import type { SessionContextPayload } from "@/lib/live/prompt";
import type { TimelineBoardOp, TimelineTranscriptItem } from "@/lib/supabase/types";
import type { SessionMockData, SubtitleLanguage } from "@/lib/curriculum/mock-data";
import { useBoardStore } from "@/store/board-store";
import { flushPendingSessionSave, scheduleIncrementalSessionSave } from "@/store/persistence-store";
import { useSessionStore } from "@/store/session-store";
import { useStrokeStore } from "@/store/stroke-store";
import { useLiveStore } from "@/store/live-store";

interface SessionShellProps {
  session: SessionMockData;
  initialBoardOps?: BoardOp[];
  initialSessionContext?: SessionContextPayload;
}

type MobilePanel = "board" | "tutor";

export function SessionShell({
  session,
  initialBoardOps,
  initialSessionContext,
}: SessionShellProps) {
  const subtitleLang: SubtitleLanguage = "english";
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("board");
  const typedFallbackOpen = useStrokeStore((s) => s.typedFallbackOpen);
  const practicePhase = useSessionStore((s) => s.phase);
  const activeHintText = useSessionStore((s) => s.activeHintText);
  const lastVerifyResult = useSessionStore((s) => s.lastVerifyResult);
  const expectedStep = useSessionStore((s) => s.expectedStep);
  const boardOps = useBoardStore((s) => s.ops);
  const liveSubtitles = useLiveStore((s) => s.subtitles);
  const transcriptHistory = useLiveStore((s) => s.transcriptHistory);
  const userTranscript = useLiveStore((s) => s.userTranscript);
  const modelTranscript = useLiveStore((s) => s.modelTranscript);
  const liveStatus = useLiveStore((s) => s.status);
  const activeTryPrompt = useLiveStore((s) => s.activeTryPrompt);
  const sessionStartedAtRef = useRef<number>(Date.now());
  const sessionCreatedIsoRef = useRef<string>(new Date().toISOString());
  const timelineOpsRef = useRef<TimelineBoardOp[]>([]);
  const timelineTranscriptRef = useRef<TimelineTranscriptItem[]>([]);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialBoardOps?.length) {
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

    const caption = liveSubtitles.english.trim() || liveSubtitles.urdu.trim();
    const lastSub = timelineTranscriptRef.current.at(-1);
    if (caption && caption !== lastSub?.english) {
      timelineTranscriptRef.current.push({
        id: `sub-${timelineTranscriptRef.current.length + 1}`,
        tMs: Math.max(0, now - sessionStartedAtRef.current),
        role: "model",
        urdu: caption,
        roman: caption,
        english: caption,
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
        score: null,
        durationSeconds,
        createdAt: sessionCreatedIsoRef.current,
        updatedAt: new Date().toISOString(),
        syncedToCloud: false,
      });
    }
  }, [
    boardOps,
    liveSubtitles.english,
    liveSubtitles.urdu,
    session.id,
    session.title,
    session.course,
    session.mode,
    initialSessionContext,
  ]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcriptHistory, userTranscript, modelTranscript]);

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
    practicePhase === "FEEDBACK" && lastVerifyResult?.verdict === "correct"
      ? "correct"
      : practicePhase === "REVEAL"
        ? "correct"
        : practicePhase === "FEEDBACK" && lastVerifyResult?.verdict === "incorrect"
          ? "wrong"
          : null;

  const statusLabel: Record<typeof liveStatus, string> = {
    idle: "Ready when you are",
    connecting: "Connecting to your tutor…",
    listening: "Listening to you",
    thinking: "Working through your question…",
    speaking: "Explaining the current step",
    error: "Voice paused · you can keep typing",
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--chrome)] text-[var(--text)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[var(--accent-lime)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#24331d]"
      >
        Skip to whiteboard
      </a>

      <header className="z-20 shrink-0 border-b border-[var(--chrome-border)] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[62px] max-w-[1680px] items-center gap-3 px-3 sm:px-5">
          <Link
            href="/"
            aria-label="Back to DryRun home"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[var(--chrome-border)] text-[var(--muted-ink)] transition hover:bg-[var(--chrome)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d934c]"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.13em] text-[#788579]">
              {session.course}
              <span className="text-[#c2c9c0]">/</span>Learning room
            </div>
            <h1 className="truncate text-sm font-semibold text-[#27342a] sm:text-[15px]">
              {session.title}
            </h1>
          </div>
          <div className="hidden w-36 items-center gap-2 sm:flex">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e9eee6]">
              <div
                className="h-full rounded-full bg-[#91b85e]"
                style={{
                  width: `${Math.min(100, (session.currentStep / Math.max(1, session.totalSteps)) * 100)}%`,
                }}
              />
            </div>
            <span className="font-mono text-[10px] text-[#718073]">
              {session.currentStep}/{session.totalSteps}
            </span>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full bg-[#edf4e6] px-2.5 py-1 text-[10px] font-medium text-[#638047] md:inline-flex">
            <Sparkles className="size-3" /> Guided session
          </span>
        </div>
      </header>

      <div className="mx-auto flex min-h-0 w-full max-w-[1680px] flex-1 flex-col px-2 pb-2 pt-2 sm:px-4 sm:pb-4 sm:pt-3">
        <div className="mb-2 grid h-10 shrink-0 grid-cols-2 rounded-full border border-[var(--chrome-border)] bg-white p-1 lg:hidden">
          {(["board", "tutor"] as const).map((panel) => (
            <button
              key={panel}
              type="button"
              onClick={() => setMobilePanel(panel)}
              aria-pressed={mobilePanel === panel}
              className={`rounded-full text-xs font-semibold capitalize transition ${mobilePanel === panel ? "bg-[#eaf2e1] text-[#48653a]" : "text-[#778478]"}`}
            >
              {panel === "board" ? "Whiteboard" : "Tutor chat"}
            </button>
          ))}
        </div>

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
          <section
            className={`${mobilePanel === "board" ? "flex" : "hidden"} min-h-0 flex-col overflow-hidden rounded-2xl border border-[var(--chrome-border)] bg-[#eef1eb] lg:flex`}
          >
            <div className="flex min-h-0 flex-1">
              <PenToolbar />
              <main
                id="main-content"
                tabIndex={-1}
                className="min-h-0 flex-1 overflow-auto px-2 py-3 focus:outline-none sm:px-5 sm:py-5"
              >
                <Board connectStore className="min-h-[720px] sm:min-h-[840px]" />
              </main>
            </div>
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#dfe5dc] bg-white px-3 py-2 sm:px-4">
              <span className="min-w-0 truncate text-[11px] text-[#7b877c]">
                Use your finger, mouse, or stylus to write on the board
              </span>
              <button
                type="button"
                onClick={() => setMobilePanel("tutor")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#edf4e6] px-3 py-1.5 text-[11px] font-semibold text-[#55773c] lg:hidden"
              >
                <MessageCircle className="size-3.5" /> Ask tutor
              </button>
            </div>
          </section>

          <aside
            className={`${mobilePanel === "tutor" ? "flex" : "hidden"} min-h-0 flex-col overflow-hidden rounded-2xl border border-[var(--chrome-border)] bg-white lg:flex`}
            aria-label="Tutor conversation"
          >
            <div className="flex shrink-0 items-center gap-3 border-b border-[#e9ede7] px-4 py-3.5">
              <div className="flex size-9 items-center justify-center rounded-full bg-[#edf4e6] text-[#5f8143]">
                <Sparkles className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-[#2c3b2f]">Your tutor</h2>
                <p aria-live="polite" className="mt-0.5 truncate text-[11px] text-[#829084]">
                  {statusLabel[liveStatus]}
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-full bg-[#f4f6f1] px-2.5 py-1 text-[10px] font-medium text-[#708070]">
                English <span className="size-1.5 rounded-full bg-[#83ad58]" />
              </div>
            </div>

            <div
              className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#fbfcfa] px-3 py-4 sm:px-4"
              aria-live="polite"
            >
              {transcriptHistory.length === 0 && !userTranscript && !modelTranscript && (
                <div className="rounded-2xl rounded-tl-md border border-[#e8ece5] bg-white p-3.5 text-xs leading-6 text-[#5f6f62] shadow-sm">
                  <p className="font-medium text-[#354638]">Let’s work through this together.</p>
                  <p className="mt-1">
                    I’ll explain the idea, write each step on the board, and pause so you can try
                    the important parts.
                  </p>
                </div>
              )}
              {transcriptHistory.map((entry) => (
                <div
                  key={entry.id}
                  className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-5 ${entry.role === "user" ? "ml-auto rounded-tr-md bg-[#e8f0df] text-[#44553f]" : "rounded-tl-md border border-[#e8ece5] bg-white text-[#58675b] shadow-sm"}`}
                >
                  {entry.text}
                </div>
              ))}
              {userTranscript && (
                <div className="ml-auto max-w-[92%] rounded-2xl rounded-tr-md bg-[#e8f0df] px-3.5 py-2.5 text-xs leading-5 text-[#44553f]">
                  {userTranscript}
                </div>
              )}
              {modelTranscript && (
                <div className="max-w-[92%] rounded-2xl rounded-tl-md border border-[#e8ece5] bg-white px-3.5 py-2.5 text-xs leading-5 text-[#58675b] shadow-sm">
                  {modelTranscript}
                </div>
              )}
              <div ref={transcriptEndRef} />
            </div>

            <details className="group shrink-0 border-t border-[#e9ede7] bg-white">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-xs font-semibold text-[#5e6f60] marker:hidden">
                <span className="flex size-5 items-center justify-center rounded-full bg-[#eff4e9] font-mono text-[10px] text-[#648247]">
                  {session.steps.length}
                </span>
                Lesson outline
                <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" />
              </summary>
              <ol className="max-h-36 space-y-1.5 overflow-y-auto px-4 pb-3">
                {session.steps.map((item) => (
                  <li
                    key={item.number}
                    className="flex items-start gap-2 text-[11px] leading-5 text-[#718073]"
                  >
                    <span
                      className={`mt-1 flex size-4 shrink-0 items-center justify-center rounded-full font-mono text-[9px] ${item.status === "active" ? "bg-[#e8f0df] text-[#52703e]" : "bg-[#f1f3ef] text-[#889288]"}`}
                    >
                      {item.status === "done" ? <Check className="size-2.5" /> : item.number}
                    </span>
                    <span>{item.label}</span>
                  </li>
                ))}
              </ol>
            </details>

            {activeFeedbackVariant === null && (
              <div className="shrink-0 space-y-2 border-t border-[#e9ede7] bg-white p-3 sm:p-4">
                <ErrorRecoveryBanner />
                {typedFallbackOpen && <TypedAnswerBox />}
                <SubtitleBar subtitles={session.subtitles} language={subtitleLang} />
                <VoiceDock />
                {practicePhase !== "TEACHING" && activeTryPrompt && expectedStep && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => requestPracticeHint()}
                      className="rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#657a5d] transition hover:bg-[#f2f5ef]"
                    >
                      Give me a hint
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openPracticeTryStep({
                          stepId: `step-${session.currentStep}`,
                          prompt: activeTryPrompt,
                          expectedStep,
                        })
                      }
                      className="rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#657a5d] transition hover:bg-[#f2f5ef]"
                    >
                      Try a step
                    </button>
                    <button
                      type="button"
                      onClick={() => revealPracticeStep()}
                      className="rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#657a5d] transition hover:bg-[#f2f5ef]"
                    >
                      Show me
                    </button>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>

      <FeedbackSheet
        variant={activeFeedbackVariant}
        title={
          practicePhase === "REVEAL"
            ? "Step revealed"
            : activeFeedbackVariant === "wrong"
              ? "Let’s try another way"
              : "That’s correct"
        }
        message={
          activeFeedbackVariant === "wrong"
            ? (activeHintText ?? lastVerifyResult?.whatsWrong ?? "Check the values and try again.")
            : practicePhase === "REVEAL"
              ? (expectedStep ?? lastVerifyResult?.nextStep ?? "The correct step is on the board.")
              : (lastVerifyResult?.nextStep ?? "Nice work. You’re ready for the next step.")
        }
        urduNote=""
        onContinue={() => {
          if (practicePhase === "FEEDBACK" || practicePhase === "REVEAL") continuePracticeLoop();
        }}
      />
    </div>
  );
}
