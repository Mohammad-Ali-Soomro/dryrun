"use client";

import { useEffect, useMemo, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { CheckCircle2, Eye, Lightbulb, Loader2, Send } from "lucide-react";
import type {
  BoardCodeBlock,
  BoardDiagramBlock,
  BoardMathBlock,
  BoardStepBlock,
  BoardTextBlock,
  BoardTryStepBlock,
} from "@/lib/board/derive";
import { TEXT_CHAR_DURATION_MS } from "@/lib/board/queue";
import { getSharedLiveSession } from "@/lib/live/LiveSession";
import {
  requestPracticeHint,
  revealPracticeStep,
  submitPracticeStep,
} from "@/lib/live/practice-actions";
import { cn } from "@/lib/utils";
import { useSessionStore } from "@/store/session-store";
import { DiagramRenderer } from "./diagrams/DiagramRenderer";

const COLOR_CLASS: Record<BoardTextBlock["color"], string> = {
  ink: "text-[var(--ai-ink)]",
  red: "text-[var(--wrong)]",
  green: "text-[var(--correct)]",
};

function PencilCursor() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="ml-0.5 inline-block -translate-y-0.5 align-middle text-[var(--ai-ink)]"
    >
      <path
        d="M16.862 3.487a2.25 2.25 0 0 1 3.182 3.182L7.5 19.213 3 21l1.787-4.5L16.862 3.487Z"
        fill="#FDE68A"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TextBlock({
  block,
  isComplete,
  reducedMotion,
}: {
  block: BoardTextBlock;
  isComplete: boolean;
  reducedMotion: boolean;
}) {
  const shouldAnimate = !isComplete && !reducedMotion;
  const [visibleCount, setVisibleCount] = useState(() => (shouldAnimate ? 0 : block.text.length));

  useEffect(() => {
    if (!shouldAnimate) {
      setVisibleCount(block.text.length);
      return;
    }

    setVisibleCount(0);
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const nextCount = Math.min(
        block.text.length,
        Math.floor((now - start) / TEXT_CHAR_DURATION_MS),
      );
      setVisibleCount((prev) => (prev === nextCount ? prev : nextCount));
      if (nextCount < block.text.length) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [block.id, block.text, shouldAnimate]);

  const displayedText = shouldAnimate ? block.text.slice(0, visibleCount) : block.text;
  const showCursor = shouldAnimate && visibleCount < block.text.length;

  const styleClass =
    block.style === "heading"
      ? "font-hand text-2xl font-bold leading-tight tracking-tight sm:text-3xl"
      : block.style === "note"
        ? "font-hand border-l-2 border-[#E6E2D6] pl-3 text-lg leading-snug text-[#475569] sm:text-xl"
        : block.style === "answer"
          ? "font-hand rounded-[10px] border border-[#16A34A]/40 bg-[#FDE68A]/55 px-3 py-1.5 text-xl font-semibold leading-snug sm:text-2xl"
          : "font-hand text-xl leading-snug sm:text-[23px]";

  return (
    <div
      data-block-id={block.id}
      className={cn(
        "w-fit max-w-full break-words",
        styleClass,
        block.style === "note" ? undefined : COLOR_CLASS[block.color],
      )}
    >
      <span>{displayedText}</span>
      {showCursor && <PencilCursor />}
    </div>
  );
}

export function MathBlock({
  block,
  isComplete,
  reducedMotion,
}: {
  block: BoardMathBlock;
  isComplete: boolean;
  reducedMotion: boolean;
}) {
  const html = useMemo(
    () =>
      katex.renderToString(block.latex, {
        throwOnError: false,
        displayMode: true,
      }),
    [block.latex],
  );

  const shouldWipe = !isComplete && !reducedMotion;

  return (
    <div
      data-block-id={block.id}
      className={cn(
        "w-fit max-w-full overflow-x-auto rounded-[10px] bg-[#F4F1E8]/80 px-3 py-2 text-[var(--student-ink)]",
        shouldWipe && "animate-board-math-wipe",
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function CodeBlock({
  block,
  isComplete,
  reducedMotion,
}: {
  block: BoardCodeBlock;
  isComplete: boolean;
  reducedMotion: boolean;
}) {
  const lines = useMemo(() => block.code.split("\n"), [block.code]);
  const shouldAnimate = !isComplete && !reducedMotion;
  const [visibleLines, setVisibleLines] = useState(() => (shouldAnimate ? 1 : lines.length));

  useEffect(() => {
    if (!shouldAnimate) {
      setVisibleLines(lines.length);
      return;
    }

    setVisibleLines(1);
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const nextLines = Math.min(lines.length, 1 + Math.floor((now - start) / 220));
      setVisibleLines((prev) => (prev === nextLines ? prev : nextLines));
      if (nextLines < lines.length) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [block.id, lines.length, shouldAnimate]);

  const highlightSet = useMemo(() => new Set(block.highlightLines), [block.highlightLines]);
  const shownLines = shouldAnimate ? lines.slice(0, visibleLines) : lines;

  return (
    <div
      data-block-id={block.id}
      className="w-full overflow-hidden rounded-[12px] border border-[#DFDACB] bg-[#F3F0E6] text-[var(--student-ink)]"
    >
      <div className="flex items-center justify-between border-b border-[#DFDACB] px-3 py-1.5">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
          {block.language}
        </span>
        <span className="font-mono text-[11px] text-[#64748B]">{lines.length} lines</span>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed sm:text-[13px]">
        <code>
          {shownLines.map((line, index) => {
            const lineNumber = index + 1;
            const highlighted = highlightSet.has(lineNumber);
            return (
              <div
                key={lineNumber}
                className={cn("flex gap-3 rounded px-1.5 py-0.5", highlighted && "bg-[#FDE68A]/70")}
              >
                <span className="w-5 shrink-0 select-none text-right text-[#64748B]">
                  {lineNumber}
                </span>
                <span className="whitespace-pre">{line || " "}</span>
              </div>
            );
          })}
        </code>
      </pre>
    </div>
  );
}

export function StepBlock({ block }: { block: BoardStepBlock }) {
  return (
    <div
      data-block-id={block.id}
      className="flex w-full items-center gap-2 border-b border-dashed border-[#DFDACB] pb-1 pt-1"
    >
      <span className="font-sans text-xs font-semibold uppercase tracking-wider text-[var(--ai-ink)]">
        Step {block.stepIndex}
      </span>
      <span className="text-xs font-medium text-[#475569]">— {block.label}</span>
    </div>
  );
}

export function DiagramBlock({
  block,
  reducedMotion,
}: {
  block: BoardDiagramBlock;
  reducedMotion: boolean;
}) {
  return (
    <div
      data-block-id={block.id}
      className="w-full max-w-[760px] overflow-hidden rounded-[12px] border border-[#E6E2D6] bg-[#FBFAF6]/70 p-2 sm:p-3"
    >
      <DiagramRenderer block={block} reducedMotion={reducedMotion} />
    </div>
  );
}

export function TryStepBlock({ block }: { block: BoardTryStepBlock }) {
  const phase = useSessionStore((s) => s.phase);
  const hintLevel = useSessionStore((s) => s.hintLevel);
  const activeHintText = useSessionStore((s) => s.activeHintText);
  const activeTryBlockId = useSessionStore((s) => s.activeTryBlockId);
  const solvedBlockIds = useSessionStore((s) => s.solvedBlockIds);
  const revealedBlockIds = useSessionStore((s) => s.revealedBlockIds);

  const isSolved = Boolean(solvedBlockIds[block.id]);
  const isRevealed = Boolean(revealedBlockIds[block.id]);
  const isActive =
    activeTryBlockId === block.id || (!isSolved && !isRevealed && activeTryBlockId === null);
  const isChecking = isActive && phase === "CHECKING";

  async function handleSubmit() {
    const live = getSharedLiveSession();
    try {
      await submitPracticeStep({
        onVoiceReactionPrompt: (summary) => live.sendPracticeReaction(summary),
      });
    } catch {
      // Verification error handled cleanly inside session store / banner.
    }
  }

  function handleHint() {
    const next = requestPracticeHint();
    getSharedLiveSession().sendPracticeReaction(
      JSON.stringify({
        event: "student_requested_hint",
        phase: next.phase,
        hintLevel: next.hintLevel,
      }),
    );
  }

  function handleShowStep() {
    const { state } = revealPracticeStep();
    getSharedLiveSession().sendPracticeReaction(
      JSON.stringify({
        event: "student_requested_show_step",
        phase: state.phase,
        expectedStep: state.expectedStep,
      }),
    );
  }

  return (
    <div
      data-block-id={block.id}
      className={cn(
        "w-full rounded-[12px] border-2 border-dashed px-3.5 py-3 transition-colors",
        isSolved
          ? "border-[#16A34A]/70 bg-[#16A34A]/10"
          : isRevealed
            ? "border-[#16A34A]/40 bg-[#FBFAF6]"
            : "border-[#1F3A8A]/45 bg-[#FDE68A]/20",
      )}
    >
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2">
        <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[var(--ai-ink)]">
          Your turn (write below)
        </p>

        {isSolved && (
          <span
            data-testid="try-step-solved-tick"
            className="inline-flex items-center gap-1 rounded-full bg-[#16A34A] px-2.5 py-0.5 font-sans text-xs font-semibold text-white"
          >
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            Correct
          </span>
        )}
      </div>

      <p className="font-hand relative z-20 mt-0.5 text-xl text-[var(--student-ink)]">
        {block.prompt}
      </p>

      {/* Active dashed ink/handwriting region */}
      <div
        data-student-zone={block.id}
        data-block-id={`${block.id}-work`}
        className="mt-2 min-h-[120px] rounded-[8px] border border-dashed border-[#1F3A8A]/25 bg-[#FBFAF6]/65"
      />

      {isActive && hintLevel > 0 && activeHintText && (
        <div
          role="note"
          className="relative z-20 mt-2 rounded-[8px] border border-[#DC2626]/35 bg-[#FEF2F2] px-3 py-2 font-sans text-xs text-[#991B1B]"
        >
          <span className="font-semibold">Hint {hintLevel}/3:</span> {activeHintText}
        </div>
      )}

      {!isSolved && !isRevealed && isActive && (
        <div className="relative z-20 mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleHint}
              disabled={isChecking}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-[#1F3A8A]/30 bg-white/90 px-3 font-sans text-xs font-semibold text-[var(--ai-ink)] hover:bg-white disabled:opacity-50"
            >
              <Lightbulb className="size-3.5" aria-hidden="true" />
              Hint
            </button>
            <button
              type="button"
              onClick={handleShowStep}
              disabled={isChecking}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-[#CBD5E1] bg-white/90 px-3 font-sans text-xs font-semibold text-[#334155] hover:bg-white disabled:opacity-50"
            >
              <Eye className="size-3.5" aria-hidden="true" />
              Show step
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={isChecking}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--ai-ink)] px-4 font-sans text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {isChecking ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                Checking...
              </>
            ) : (
              <>
                <Send className="size-3.5" aria-hidden="true" />
                Submit step
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

export function PageBreakBlock({ id }: { id: string }) {
  return (
    <div data-block-id={id} className="my-2 flex w-full items-center gap-3">
      <div className="h-px flex-1 border-t border-dashed border-[#CBC5B5]" />
      <span className="font-mono text-[10px] uppercase tracking-widest text-[#64748B]">
        Page break
      </span>
      <div className="h-px flex-1 border-t border-dashed border-[#CBC5B5]" />
    </div>
  );
}
