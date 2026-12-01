"use client";

import { CheckCircle2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface FeedbackSheetProps {
  variant: "correct" | "wrong" | null;
  title: string;
  message: string;
  urduNote?: string;
  onContinue: () => void;
}

export function FeedbackSheet({
  variant,
  title,
  message,
  urduNote,
  onContinue,
}: FeedbackSheetProps) {
  if (!variant) {
    return null;
  }

  const isCorrect = variant === "correct";

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "fixed inset-x-0 bottom-0 z-50 border-t px-4 py-4 sm:px-6",
        isCorrect ? "border-[#b6d49e] bg-[#f4f8ef]" : "border-[#e9b9b3] bg-[#fff4f2]",
      )}
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          {isCorrect ? (
            <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-[#4c8b40]" aria-hidden="true" />
          ) : (
            <XCircle className="mt-0.5 size-6 shrink-0 text-[#bd5147]" aria-hidden="true" />
          )}
          <div>
            <h3
              className={cn(
                "text-base font-semibold",
                isCorrect ? "text-[#426f38]" : "text-[#a9463f]",
              )}
            >
              {title}
            </h3>
            <p className="mt-0.5 text-sm text-[var(--text)]">{message}</p>
            {urduNote && <p className="mt-1 text-sm text-[var(--muted-ink)]">{urduNote}</p>}
          </div>
        </div>

        <button
          type="button"
          onClick={onContinue}
          className={cn(
            "h-11 shrink-0 rounded-full px-6 text-sm font-semibold transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
            isCorrect ? "bg-[#a9d937] text-[#26331d]" : "bg-[#bf554c] text-white",
          )}
        >
          Continue
        </button>
      </div>
    </div>
  );
}
