"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, Keyboard, Loader2, Mic, MicOff, Send, Volume2, VolumeX } from "lucide-react";
import type { VoiceStatus } from "@/lib/curriculum/mock-data";
import { getSharedLiveSession } from "@/lib/live/LiveSession";
import { runTextFallbackTurn, stopBrowserTts } from "@/lib/live/tts-fallback";
import { cn } from "@/lib/utils";
import { type LiveConnectionStatus, useLiveStore } from "@/store/live-store";

interface VoiceDockProps {
  /** Optional static fallback status shown only while live store is idle. */
  status?: VoiceStatus;
  onCycleStatus?: () => void;
  /** Override toggle handler (primarily for /dev/live or tests). */
  onToggleLive?: () => void;
  showLatency?: boolean;
}

const WAVEFORM_WEIGHTS = [0.45, 0.72, 1.0, 0.64, 1.0, 0.78, 0.5, 0.88, 0.56];

const STATUS_COPY: Record<LiveConnectionStatus, { label: string; hint: string }> = {
  idle: {
    label: "Tap mic to talk",
    hint: "Urdu + English voice tutor",
  },
  connecting: {
    label: "Connecting...",
    hint: "Minting short-lived token",
  },
  listening: {
    label: "Listening",
    hint: "Speak in Urdu or English",
  },
  thinking: {
    label: "Thinking...",
    hint: "Preparing step explanation",
  },
  speaking: {
    label: "Ustad is speaking",
    hint: "Speak anytime to interrupt",
  },
  error: {
    label: "Voice paused",
    hint: "Type below or tap mic to retry",
  },
};

export function computeBarHeight(
  weight: number,
  activeLevel: number,
  isAnimating: boolean,
): number {
  if (!isAnimating) return 6;
  const effective = Math.max(0.18, activeLevel);
  return Math.round(6 + weight * effective * 22);
}

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function VoiceDock({
  status: fallbackStatus,
  onToggleLive,
  showLatency = false,
}: VoiceDockProps) {
  const [typedQuestion, setTypedQuestion] = useState("");
  const [sendingText, setSendingText] = useState(false);

  const liveStatus = useLiveStore((s) => s.status);
  const micLevel = useLiveStore((s) => s.micLevel);
  const outputLevel = useLiveStore((s) => s.outputLevel);
  const ttfaMs = useLiveStore((s) => s.ttfaMs);
  const error = useLiveStore((s) => s.error);
  const sessionElapsedSeconds = useLiveStore((s) => s.sessionElapsedSeconds);
  const sessionMaxSeconds = useLiveStore((s) => s.sessionMaxSeconds);
  const dailyUsedSeconds = useLiveStore((s) => s.dailyUsedSeconds);
  const dailyQuotaSeconds = useLiveStore((s) => s.dailyQuotaSeconds);
  const textFallbackMode = useLiveStore((s) => s.textFallbackMode);
  const ttsEnabled = useLiveStore((s) => s.ttsEnabled);
  const setTextFallbackMode = useLiveStore((s) => s.setTextFallbackMode);
  const setTtsEnabled = useLiveStore((s) => s.setTtsEnabled);

  const isListening = liveStatus === "listening";
  const isConnecting = liveStatus === "connecting";
  const isThinking = liveStatus === "thinking";
  const isSpeaking = liveStatus === "speaking";
  const isError = liveStatus === "error";
  const isActive = isListening || isConnecting || isThinking || isSpeaking;

  const activeLevel = isSpeaking ? outputLevel : isListening ? micLevel : 0;
  const copy = STATUS_COPY[liveStatus];
  const displayLabel =
    liveStatus === "idle" && fallbackStatus ? `${fallbackStatus} (Idle)` : copy.label;
  const displayHint = isError && error ? error : copy.hint;

  const dailyUsedMinutes = Math.round(dailyUsedSeconds / 60);
  const dailyQuotaMinutes = Math.max(1, Math.round(dailyQuotaSeconds / 60));
  const quotaPct = Math.min(100, Math.round((dailyUsedSeconds / dailyQuotaSeconds) * 100));

  async function handlePress() {
    if (onToggleLive) {
      onToggleLive();
      return;
    }
    const live = getSharedLiveSession();
    if (isActive) {
      await live.stop();
    } else {
      try {
        await live.start();
      } catch {
        // Error + textFallbackMode state are already recorded in useLiveStore.
      }
    }
  }

  async function handleSubmitTypedQuestion(e: React.FormEvent) {
    e.preventDefault();
    const clean = typedQuestion.trim();
    if (!clean || sendingText) return;
    setTypedQuestion("");
    setSendingText(true);
    try {
      const live = getSharedLiveSession();
      if (live.isConnected) {
        live.sendTextTurn(clean);
      } else {
        await runTextFallbackTurn(clean, { ttsEnabled });
      }
    } finally {
      setSendingText(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-2">
      {textFallbackMode && (
        <form
          onSubmit={(e) => void handleSubmitTypedQuestion(e)}
          data-testid="text-fallback-form"
          className="flex w-full items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)]/95 px-2.5 py-1.5 backdrop-blur"
        >
          <label htmlFor="fallback-question-input" className="sr-only">
            Ask Ustad a question in text mode
          </label>
          <input
            id="fallback-question-input"
            type="text"
            value={typedQuestion}
            onChange={(e) => setTypedQuestion(e.target.value)}
            placeholder="Ask Ustad (text + animated board + browser voice)..."
            className="min-w-0 flex-1 bg-transparent px-2 text-xs text-[var(--text)] placeholder:text-[var(--muted-ink)] focus:outline-none sm:text-sm"
          />
          <button
            type="button"
            onClick={() => {
              const next = !ttsEnabled;
              setTtsEnabled(next);
              if (!next) stopBrowserTts();
            }}
            aria-label={
              ttsEnabled ? "Mute browser voice fallback" : "Enable browser voice fallback"
            }
            aria-pressed={ttsEnabled}
            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] text-[var(--text)] hover:border-[var(--accent-lime)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
          >
            {ttsEnabled ? (
              <Volume2 className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
            ) : (
              <VolumeX className="size-3.5 text-[var(--muted-ink)]" aria-hidden="true" />
            )}
          </button>
          <button
            type="submit"
            disabled={!typedQuestion.trim() || sendingText}
            aria-label="Send typed question"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--accent-lime)] px-3 text-xs font-semibold text-[var(--chrome)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
          >
            <Send className="size-3.5" aria-hidden="true" />
            Ask
          </button>
        </form>
      )}

      <div
        data-live-status={liveStatus}
        className="inline-flex max-w-full items-center gap-2.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)]/95 p-1.5 pr-3 backdrop-blur sm:gap-3.5 sm:pr-4"
      >
        <button
          type="button"
          onClick={() => void handlePress()}
          aria-label={`Voice control: ${displayLabel}. ${isActive ? "Stop voice session" : "Start voice session"}`}
          aria-pressed={isActive}
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)] sm:size-12",
            isListening || isSpeaking
              ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
              : isError
                ? "border border-[var(--wrong)]/70 bg-[var(--wrong)]/15 text-[#FCA5A5]"
                : isConnecting || isThinking
                  ? "border border-[var(--accent-lime)]/60 bg-[var(--chrome)] text-[var(--accent-lime)]"
                  : "border border-[var(--chrome-border)] bg-[var(--chrome)] text-[var(--text)] hover:border-[var(--accent-lime)]/60",
          )}
        >
          {isConnecting || isThinking ? (
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          ) : isSpeaking ? (
            <Volume2 className="size-5" aria-hidden="true" />
          ) : isError ? (
            <AlertCircle className="size-5" aria-hidden="true" />
          ) : isListening ? (
            <Mic className="size-5" aria-hidden="true" />
          ) : (
            <MicOff className="size-5" aria-hidden="true" />
          )}
        </button>

        <div className="hidden h-7 items-center gap-1 sm:flex" aria-hidden="true">
          {WAVEFORM_WEIGHTS.map((weight, index) => {
            const targetHeight = computeBarHeight(weight, activeLevel, isListening || isSpeaking);
            return (
              <motion.span
                key={index}
                className={cn(
                  "w-1 rounded-full",
                  isListening
                    ? "bg-[var(--accent-lime)]"
                    : isSpeaking
                      ? "bg-[var(--text)]"
                      : isThinking
                        ? "bg-[var(--accent-lime)]/60"
                        : isError
                          ? "bg-[var(--wrong)]/70"
                          : "bg-[var(--muted-ink)]/50",
                )}
                animate={isThinking ? { height: [6, 12, 6] } : { height: targetHeight }}
                transition={
                  isThinking
                    ? {
                        duration: 0.7,
                        repeat: Infinity,
                        delay: index * 0.06,
                      }
                    : { type: "spring", stiffness: 420, damping: 26 }
                }
                style={{ height: 6 }}
              />
            );
          })}
        </div>

        <div className="flex min-w-0 flex-1 flex-col text-left">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-xs font-semibold text-[var(--text)] sm:text-sm">
              {displayLabel}
            </span>
            {showLatency && ttfaMs !== null && (
              <span className="shrink-0 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2 py-0.5 font-mono text-[10px] text-[var(--accent-lime)]">
                {ttfaMs}ms
              </span>
            )}
          </div>
          <span className="w-full max-w-[170px] truncate text-[11px] text-[#A0A8B8] sm:max-w-[230px]">
            {displayHint}
          </span>
        </div>

        {/* Visible usage meter (max 20m session + daily quota) */}
        <div
          data-testid="live-usage-meter"
          aria-label={`Live quota: ${dailyUsedMinutes} of ${dailyQuotaMinutes} minutes used today, session ${formatMmSs(sessionElapsedSeconds)} of ${formatMmSs(sessionMaxSeconds)}`}
          className="hidden shrink-0 flex-col items-end gap-1 border-l border-[var(--chrome-border)] pl-3 sm:flex"
        >
          <span className="font-mono text-[10px] text-[#B8C0D0]">
            {formatMmSs(sessionElapsedSeconds)}/20:00 · {dailyUsedMinutes}/{dailyQuotaMinutes}m
          </span>
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--chrome)]">
            <div
              className={cn(
                "h-full transition-all",
                quotaPct >= 90 ? "bg-[var(--wrong)]" : "bg-[var(--accent-lime)]",
              )}
              style={{ width: `${Math.max(4, quotaPct)}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setTextFallbackMode(!textFallbackMode)}
          aria-label={textFallbackMode ? "Hide text question bar" : "Open text-only fallback mode"}
          aria-pressed={textFallbackMode}
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
            textFallbackMode
              ? "border-[var(--accent-lime)] bg-[var(--accent-lime)]/15 text-[var(--accent-lime)]"
              : "border-[var(--chrome-border)] bg-[var(--chrome)] text-[#B8C0D0] hover:text-[var(--text)]",
          )}
        >
          <Keyboard className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
