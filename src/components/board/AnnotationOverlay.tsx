"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import type { BoardAnnotation, BoardBlock } from "@/lib/board/derive";
import { buildAnnotationGeometry, type RectBox } from "@/lib/board/wobble";
import { cn } from "@/lib/utils";

interface AnnotationOverlayProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  blocks: readonly BoardBlock[];
  annotations: readonly BoardAnnotation[];
  completedOpIds: Readonly<Record<string, true>>;
  reducedMotion: boolean;
}

export function AnnotationOverlay({
  containerRef,
  blocks,
  annotations,
  completedOpIds,
  reducedMotion,
}: AnnotationOverlayProps) {
  const [rects, setRects] = useState<Record<string, RectBox>>({});
  const [overlaySize, setOverlaySize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const measure = useCallback(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const nextRects: Record<string, RectBox> = {};

    for (const annotation of annotations) {
      const targetEl = container.querySelector<HTMLElement>(
        `[data-block-id="${CSS.escape(annotation.targetId)}"]`,
      );
      if (!targetEl) {
        continue;
      }
      const box = targetEl.getBoundingClientRect();
      nextRects[annotation.targetId] = {
        x: box.left - containerRect.left,
        y: box.top - containerRect.top,
        width: box.width,
        height: box.height,
      };
    }

    setOverlaySize({
      width: container.clientWidth,
      height: container.scrollHeight,
    });
    setRects(nextRects);
  }, [annotations, containerRef]);

  useLayoutEffect(() => {
    measure();
    const rafId = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(rafId);
  }, [measure, blocks]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const observer = new ResizeObserver(() => {
      measure();
    });
    observer.observe(container);
    window.addEventListener("resize", measure);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [containerRef, measure]);

  if (annotations.length === 0 || overlaySize.width === 0) {
    return null;
  }

  return (
    <svg
      aria-hidden="true"
      width={overlaySize.width}
      height={overlaySize.height}
      viewBox={`0 0 ${overlaySize.width} ${overlaySize.height}`}
      className="pointer-events-none absolute inset-0 overflow-visible"
    >
      {annotations.map((annotation) => {
        const rect = rects[annotation.targetId];
        if (!rect) {
          return null;
        }

        const geom = buildAnnotationGeometry(
          annotation.id,
          annotation.kind,
          rect,
          overlaySize.width - 12,
          annotation.color,
        );
        const isComplete = Boolean(completedOpIds[annotation.id]) || reducedMotion;

        // Clamp note label x so it stays visible on narrow 390px screens
        const clampedNoteX = Math.min(geom.notePosition.x, Math.max(24, overlaySize.width - 110));
        const clampedNoteY =
          annotation.kind !== "arrow" && geom.notePosition.x > overlaySize.width - 110
            ? Math.max(18, rect.y - 6)
            : geom.notePosition.y;

        return (
          <g key={annotation.id}>
            {geom.paths.map((d, index) => (
              <path
                key={index}
                d={d}
                fill="none"
                stroke={geom.strokeColor}
                strokeWidth={geom.strokeWidth}
                strokeOpacity={geom.strokeOpacity}
                strokeLinecap={geom.strokeLinecap}
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={isComplete ? 0 : 100}
                className={cn(!isComplete && "animate-board-stroke-draw")}
              />
            ))}

            {annotation.note && (
              <text
                x={clampedNoteX}
                y={clampedNoteY}
                fill={
                  annotation.color === "red"
                    ? "#DC2626"
                    : annotation.color === "green"
                      ? "#16A34A"
                      : annotation.kind === "arrow" || annotation.kind === "strike"
                        ? "#DC2626"
                        : "#1F3A8A"
                }
                fontSize="16"
                fontWeight="600"
                className="font-hand"
              >
                {annotation.note}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
