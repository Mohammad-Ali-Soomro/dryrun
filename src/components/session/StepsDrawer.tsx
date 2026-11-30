"use client";

import { Check, ChevronRight, Eye, Lightbulb, ListChecks, X } from "lucide-react";
import type { SessionStepItem } from "@/lib/curriculum/mock-data";
import { cn } from "@/lib/utils";

interface StepsDrawerProps {
  steps: SessionStepItem[];
  desktopOpen: boolean;
  onToggleDesktop: () => void;
  overlayOpen: boolean;
  onCloseOverlay: () => void;
  onHint?: () => void;
  onShowStep?: () => void;
  onPreviewFeedback?: (variant: "correct" | "wrong") => void;
}

export function StepsDrawer({
  steps,
  desktopOpen,
  onToggleDesktop,
  overlayOpen,
  onCloseOverlay,
  onHint,
  onShowStep,
  onPreviewFeedback,
}: StepsDrawerProps) {
  const stepList = (
    <ol className="space-y-2">
      {steps.map((step) => {
        const isDone = step.status === "done";
        const isActive = step.status === "active";

        return (
          <li
            key={step.number}
            className={cn(
              "flex items-start gap-2.5 rounded-[14px] border px-3 py-2.5 text-sm",
              isActive
                ? "border-[var(--accent-lime)] bg-[var(--accent-lime)]/10 text-[var(--text)]"
                : isDone
                  ? "border-[var(--chrome-border)] bg-[var(--chrome)]/60 text-[#A0A8B8]"
                  : "border-[var(--chrome-border)] bg-[var(--chrome)]/30 text-[#A0A8B8]",
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold",
                isDone
                  ? "bg-[var(--correct)] text-[var(--chrome)]"
                  : isActive
                    ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                    : "border border-[var(--chrome-border)] text-[#A0A8B8]",
              )}
            >
              {isDone ? <Check className="size-3" aria-hidden="true" /> : step.number}
            </span>
            <span className={cn("leading-snug", isDone && "line-through")}>{step.label}</span>
          </li>
        );
      })}
    </ol>
  );

  const actionButtons = (
    <div className="space-y-2 border-t border-[var(--chrome-border)] pt-3">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onHint}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
        >
          <Lightbulb className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
          Hint
        </button>
        <button
          type="button"
          onClick={onShowStep}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-3 text-xs font-semibold text-[var(--chrome)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
        >
          <Eye className="size-3.5" aria-hidden="true" />
          Show step
        </button>
      </div>

      {onPreviewFeedback && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-[#A0A8B8]">Check mock:</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPreviewFeedback("correct")}
              className="rounded-full border border-[var(--correct)]/60 px-2.5 py-1 text-[11px] font-medium text-[#86EFAC] hover:bg-[var(--correct)]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              Correct
            </button>
            <button
              type="button"
              onClick={() => onPreviewFeedback("wrong")}
              className="rounded-full border border-[var(--wrong)]/60 px-2.5 py-1 text-[11px] font-medium text-[#FCA5A5] hover:bg-[var(--wrong)]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              Wrong
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop (>= 1024px) docked collapsible right drawer */}
      <aside aria-label="Solution steps" className="hidden lg:flex lg:shrink-0 lg:py-4 lg:pr-4">
        {desktopOpen ? (
          <div className="flex h-full w-76 flex-col rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 xl:w-80">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListChecks className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--text)]">Steps</h2>
              </div>
              <button
                type="button"
                onClick={onToggleDesktop}
                aria-label="Collapse steps drawer"
                aria-expanded={true}
                className="flex size-8 items-center justify-center rounded-full border border-[var(--chrome-border)] text-[#A0A8B8] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pr-1">{stepList}</div>
            <div className="mt-3">{actionButtons}</div>
          </div>
        ) : (
          <div className="flex items-start pt-1">
            <button
              type="button"
              onClick={onToggleDesktop}
              aria-label="Open steps drawer"
              aria-expanded={false}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              <ListChecks className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
              Steps
            </button>
          </div>
        )}
      </aside>

      {/* Mobile & Tablet (< 1024px) bottom sheet / side overlay */}
      {overlayOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Solution steps"
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/60 md:flex-row md:justify-end lg:hidden"
        >
          <div className="max-h-[75vh] w-full rounded-t-[14px] border-t border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 md:flex md:h-full md:max-h-none md:w-80 md:flex-col md:rounded-none md:rounded-l-[14px] md:border-t-0 md:border-l">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListChecks className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--text)]">Steps</h2>
              </div>
              <button
                type="button"
                onClick={onCloseOverlay}
                aria-label="Close steps sheet"
                className="flex size-8 items-center justify-center rounded-full border border-[var(--chrome-border)] text-[#A0A8B8] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="max-h-[45vh] flex-1 overflow-y-auto pr-1 md:max-h-none">{stepList}</div>
            <div className="mt-3">{actionButtons}</div>
          </div>
        </div>
      )}
    </>
  );
}
