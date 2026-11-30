"use client";

import { motion } from "framer-motion";
import { Mic, MicOff } from "lucide-react";
import type { VoiceStatus } from "@/lib/curriculum/mock-data";
import { cn } from "@/lib/utils";

interface VoiceDockProps {
  status: VoiceStatus;
  onCycleStatus: () => void;
}

const WAVEFORM_BARS = [10, 18, 26, 16, 28, 20, 12, 24, 14];

export function VoiceDock({ status, onCycleStatus }: VoiceDockProps) {
  const isListening = status === "Listening";
  const isSpeaking = status === "Ustad is speaking";

  return (
    <div className="mx-auto inline-flex items-center gap-3 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)]/95 p-1.5 pr-4 backdrop-blur sm:gap-4 sm:pr-5">
      <button
        type="button"
        onClick={onCycleStatus}
        aria-label={`Voice control: ${status}. Activate to switch state`}
        aria-pressed={isListening}
        className={cn(
          "flex size-12 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
          isListening
            ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
            : "border border-[var(--chrome-border)] bg-[var(--chrome)] text-[var(--text)] hover:border-[var(--accent-lime)]/60",
        )}
      >
        {isListening ? (
          <Mic className="size-5" aria-hidden="true" />
        ) : (
          <MicOff className="size-5" aria-hidden="true" />
        )}
      </button>

      <div className="flex items-center gap-1" aria-hidden="true">
        {WAVEFORM_BARS.map((height, index) => (
          <motion.span
            key={index}
            className={cn(
              "w-1 rounded-full",
              isListening
                ? "bg-[var(--accent-lime)]"
                : isSpeaking
                  ? "bg-[var(--text)]"
                  : "bg-[var(--muted-ink)]/50",
            )}
            animate={
              isListening || isSpeaking
                ? { height: [8, height, 10, Math.max(8, height - 6)] }
                : { height: 6 }
            }
            transition={
              isListening || isSpeaking
                ? {
                    duration: 0.9,
                    repeat: Infinity,
                    repeatType: "mirror",
                    delay: index * 0.08,
                  }
                : { duration: 0.2 }
            }
            style={{ height: 6 }}
          />
        ))}
      </div>

      <div className="flex flex-col text-left">
        <span className="text-xs font-semibold text-[var(--text)] sm:text-sm">{status}</span>
        <span className="text-[11px] text-[#A0A8B8]">
          {isListening
            ? "Speak in Urdu or English"
            : isSpeaking
              ? "Writing on paper..."
              : "Write next step on board"}
        </span>
      </div>
    </div>
  );
}
