"use client";

import { motion } from "framer-motion";
import { AlertCircle, Loader2, Mic, MicOff, Volume2 } from "lucide-react";
import type { VoiceStatus } from "@/lib/curriculum/mock-data";
import { getSharedLiveSession } from "@/lib/live/LiveSession";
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
    label: "Voice error",
    hint: "Tap mic to retry",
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

export function VoiceDock({
  status: fallbackStatus,
  onToggleLive,
  showLatency = false,
}: VoiceDockProps) {
  const liveStatus = useLiveStore((s) => s.status);
  const micLevel = useLiveStore((s) => s.micLevel);
  const outputLevel = useLiveStore((s) => s.outputLevel);
  const ttfaMs = useLiveStore((s) => s.ttfaMs);
  const error = useLiveStore((s) => s.error);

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
        // Error state is already recorded in useLiveStore.
      }
    }
  }

  return (
    <div
      data-live-status={liveStatus}
      className="mx-auto inline-flex max-w-full items-center gap-3 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)]/95 p-1.5 pr-4 backdrop-blur sm:gap-4 sm:pr-5"
    >
      <button
        type="button"
        onClick={() => void handlePress()}
        aria-label={`Voice control: ${displayLabel}. ${isActive ? "Stop voice session" : "Start voice session"}`}
        aria-pressed={isActive}
        className={cn(
          "flex size-12 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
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

      <div className="flex h-7 items-center gap-1" aria-hidden="true">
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
        <span className="w-full max-w-[200px] truncate text-[11px] text-[#A0A8B8] sm:max-w-[260px]">
          {displayHint}
        </span>
      </div>
    </div>
  );
}
