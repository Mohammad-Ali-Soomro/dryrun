"use client";

import { useEffect, useRef } from "react";
import type { BoardAnnotation, BoardBlock } from "@/lib/board/derive";
import { markToolBlockRendered } from "@/lib/telemetry/instrumentation";
import { useBoardStore } from "@/store/board-store";
import { cn } from "@/lib/utils";
import { AnnotationOverlay } from "./AnnotationOverlay";
import { InkLayer } from "./InkLayer";
import {
  CodeBlock,
  DiagramBlock,
  MathBlock,
  PageBreakBlock,
  StepBlock,
  TextBlock,
  TryStepBlock,
} from "./BoardBlocks";

interface BoardProps {
  className?: string;
  connectStore?: boolean;
  enableDrawing?: boolean;
  blocks?: readonly BoardBlock[];
  annotations?: readonly BoardAnnotation[];
  completedOpIds?: Readonly<Record<string, true>>;
  reducedMotion?: boolean;
}

export function Board({
  className,
  connectStore = false,
  enableDrawing = true,
  blocks: blocksProp,
  annotations: annotationsProp,
  completedOpIds: completedProp,
  reducedMotion: reducedMotionProp,
}: BoardProps) {
  const storeBlocks = useBoardStore((s) => s.blocks);
  const storeAnnotations = useBoardStore((s) => s.annotations);
  const storeCompleted = useBoardStore((s) => s.completedOpIds);
  const storeReducedMotion = useBoardStore((s) => s.reducedMotion);
  const setReducedMotion = useBoardStore((s) => s.setReducedMotion);

  const blocks = blocksProp ?? (connectStore ? storeBlocks : []);
  const annotations = annotationsProp ?? (connectStore ? storeAnnotations : []);
  const completedOpIds = completedProp ?? (connectStore ? storeCompleted : {});
  const reducedMotion = reducedMotionProp ?? (connectStore ? storeReducedMotion : false);

  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const prevBlockCountRef = useRef(blocks.length);

  // Sync OS prefers-reduced-motion into store when connected
  useEffect(() => {
    if (!connectStore || typeof window === "undefined") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [connectStore, setReducedMotion]);

  // Auto-scroll newest block into view and emit tool_call_to_first_pixel telemetry
  useEffect(() => {
    if (blocks.length > prevBlockCountRef.current) {
      const newest = blocks[blocks.length - 1];
      if (newest && typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => {
          markToolBlockRendered(newest.id);
        });
      }
      bottomAnchorRef.current?.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "nearest",
      });
    }
    prevBlockCountRef.current = blocks.length;
  }, [blocks, blocks.length, reducedMotion]);

  return (
    <section
      aria-label="Shared whiteboard paper"
      className={cn(
        "paper-surface relative mx-auto w-full max-w-[880px] rounded-[14px] border border-[#E6E2D6] text-[var(--student-ink)]",
        "min-h-[680px] sm:min-h-[820px] lg:min-h-[960px]",
        className,
      )}
    >
      <div ref={surfaceRef} className="relative min-h-[inherit] px-3 py-5 sm:px-6 sm:py-7">
        {/* Continuous left margin rule */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 left-11 w-px bg-[#FCA5A5]/45 sm:left-14"
        />

        {blocks.length > 0 && (
          <div className="relative space-y-3.5">
            {blocks.map((block) => {
              const isComplete = Boolean(completedOpIds[block.id]);

              return (
                <div key={block.id} className="flex items-start">
                  {/* Left margin gutter for step numbers */}
                  <div className="flex w-8 shrink-0 justify-end pr-2 pt-0.5 sm:w-8">
                    {block.kind === "step" && (
                      <span className="flex size-6 items-center justify-center rounded-full bg-[var(--ai-ink)] font-mono text-xs font-semibold text-[var(--paper)]">
                        {block.stepIndex}
                      </span>
                    )}
                  </div>

                  {/* Block content column */}
                  <div className="min-w-0 flex-1 pl-3 sm:pl-4">
                    {block.kind === "text" && (
                      <TextBlock
                        block={block}
                        isComplete={isComplete}
                        reducedMotion={reducedMotion}
                      />
                    )}
                    {block.kind === "math" && (
                      <MathBlock
                        block={block}
                        isComplete={isComplete}
                        reducedMotion={reducedMotion}
                      />
                    )}
                    {block.kind === "code" && (
                      <CodeBlock
                        block={block}
                        isComplete={isComplete}
                        reducedMotion={reducedMotion}
                      />
                    )}
                    {block.kind === "step" && <StepBlock block={block} />}
                    {block.kind === "diagram" && (
                      <DiagramBlock block={block} reducedMotion={reducedMotion} />
                    )}
                    {block.kind === "tryStep" && <TryStepBlock block={block} />}
                    {block.kind === "pageBreak" && <PageBreakBlock id={block.id} />}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <AnnotationOverlay
          containerRef={surfaceRef}
          blocks={blocks}
          annotations={annotations}
          completedOpIds={completedOpIds}
          reducedMotion={reducedMotion}
        />

        {enableDrawing && <InkLayer containerRef={surfaceRef} blocks={blocks} />}

        <div ref={bottomAnchorRef} className="h-2" />
      </div>
    </section>
  );
}
