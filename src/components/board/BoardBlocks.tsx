"use client";

import { useEffect, useMemo, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import type {
  BoardCodeBlock,
  BoardDiagramBlock,
  BoardMathBlock,
  BoardStepBlock,
  BoardTextBlock,
  BoardTryStepBlock,
} from "@/lib/board/derive";
import { TEXT_CHAR_DURATION_MS } from "@/lib/board/queue";
import { cn } from "@/lib/utils";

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

export function DiagramBlock({ block }: { block: BoardDiagramBlock }) {
  const summary = JSON.stringify(block.spec);
  return (
    <div data-block-id={block.id} className="w-full max-w-lg">
      <svg
        viewBox="0 0 460 110"
        role="img"
        aria-label={`${block.type} diagram`}
        className="h-auto w-full rounded-[12px] border border-[#DFDACB] bg-[#F7F4EC]"
      >
        <rect
          x="10"
          y="10"
          width="440"
          height="90"
          rx="10"
          fill="#FBFAF6"
          stroke="#1F3A8A"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />
        <text x="24" y="36" fill="#1F3A8A" fontSize="13" fontWeight="600" fontFamily="monospace">
          diagram: {block.type}
        </text>
        <text x="24" y="64" fill="#475569" fontSize="12" fontFamily="monospace">
          {summary.length > 56 ? `${summary.slice(0, 53)}...` : summary}
        </text>
      </svg>
    </div>
  );
}

export function TryStepBlock({ block }: { block: BoardTryStepBlock }) {
  return (
    <div
      data-block-id={block.id}
      className="w-full rounded-[12px] border-2 border-dashed border-[#1F3A8A]/45 bg-[#FDE68A]/25 px-3.5 py-2.5"
    >
      <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[var(--ai-ink)]">
        Your turn
      </p>
      <p className="font-hand mt-0.5 text-xl text-[var(--student-ink)]">{block.prompt}</p>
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
