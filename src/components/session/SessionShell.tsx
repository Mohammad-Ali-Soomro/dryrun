"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clock, ListChecks, Settings } from "lucide-react";
import { Board } from "@/components/board/Board";
import { PenToolbar } from "@/components/board/PenToolbar";
import { TypedAnswerBox } from "@/components/board/TypedAnswerBox";
import { useStrokeStore } from "@/store/stroke-store";
import { VoiceDock } from "@/components/session/VoiceDock";
import { SubtitleBar } from "@/components/session/SubtitleBar";
import { StepsDrawer } from "@/components/session/StepsDrawer";
import { FeedbackSheet } from "@/components/session/FeedbackSheet";
import type { SessionMockData, SubtitleLanguage, VoiceStatus } from "@/lib/curriculum/mock-data";

interface SessionShellProps {
  session: SessionMockData;
}

const VOICE_STATUS_ORDER: VoiceStatus[] = ["Listening", "Ustad is speaking", "Your turn"];

export function SessionShell({ session }: SessionShellProps) {
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>("Listening");
  const [subtitleLang, setSubtitleLang] = useState<SubtitleLanguage>("urdu");
  const [desktopDrawerOpen, setDesktopDrawerOpen] = useState(true);
  const [overlayStepsOpen, setOverlayStepsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [feedbackVariant, setFeedbackVariant] = useState<"correct" | "wrong" | null>(null);
  const typedFallbackOpen = useStrokeStore((s) => s.typedFallbackOpen);

  function cycleVoiceStatus() {
    setVoiceStatus((current) => {
      const idx = VOICE_STATUS_ORDER.indexOf(current);
      return VOICE_STATUS_ORDER[(idx + 1) % VOICE_STATUS_ORDER.length] ?? "Listening";
    });
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--chrome)] text-[var(--text)]">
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
                  aria-label="Session display settings"
                  className="absolute top-11 right-0 z-40 w-60 rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-3 text-xs"
                >
                  <p className="font-semibold text-[var(--text)]">Static shell preview</p>
                  <p className="mt-1 text-[#A0A8B8]">
                    No AI calls active. Use the mic button or Steps drawer to preview states.
                  </p>
                  <div className="mt-3 flex flex-col gap-1.5">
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
          <main className="flex-1 overflow-y-auto px-2 pt-3 pb-48 sm:px-6 sm:pt-6 sm:pb-44 md:pl-20 lg:px-8">
            <Board connectStore />
          </main>

          {feedbackVariant === null && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2.5 px-3 sm:bottom-5">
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
              <div className="pointer-events-auto">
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
            setVoiceStatus("Ustad is speaking");
            setOverlayStepsOpen(false);
          }}
          onShowStep={() => {
            setFeedbackVariant("correct");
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
        variant={feedbackVariant}
        title={
          feedbackVariant === "wrong"
            ? session.feedbackPreview.wrong.title
            : session.feedbackPreview.correct.title
        }
        message={
          feedbackVariant === "wrong"
            ? session.feedbackPreview.wrong.message
            : session.feedbackPreview.correct.message
        }
        urduNote={
          feedbackVariant === "wrong"
            ? session.feedbackPreview.wrong.urduNote
            : session.feedbackPreview.correct.urduNote
        }
        onContinue={() => setFeedbackVariant(null)}
      />
    </div>
  );
}
