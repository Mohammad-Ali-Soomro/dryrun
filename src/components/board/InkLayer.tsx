"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { BoardBlock } from "@/lib/board/derive";
import {
  buildFreehandPath,
  findHitStrokeId,
  type StrokePoint,
  type StudentStroke,
} from "@/lib/board/strokes";
import { useSessionStore } from "@/store/session-store";
import { useStrokeStore } from "@/store/stroke-store";
import { cn } from "@/lib/utils";

interface ZoneRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DraftStroke {
  points: StrokePoint[];
  color: string;
  width: number;
  isPen: boolean;
}

const CommittedStrokePath = memo(function CommittedStrokePath({
  stroke,
}: {
  stroke: StudentStroke;
}) {
  const d = buildFreehandPath(stroke.points, stroke.width, false);
  if (!d) return null;
  return <path d={d} fill={stroke.color} />;
});

interface InkLayerProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  blocks: readonly BoardBlock[];
}

export function InkLayer({ containerRef, blocks }: InkLayerProps) {
  const strokes = useStrokeStore((s) => s.strokes);
  const activeTool = useStrokeStore((s) => s.activeTool);
  const activeColor = useStrokeStore((s) => s.activeColor);
  const strokeWidth = useStrokeStore((s) => s.strokeWidth);
  const freeDraw = useStrokeStore((s) => s.freeDraw);
  const addStroke = useStrokeStore((s) => s.addStroke);
  const eraseStroke = useStrokeStore((s) => s.eraseStroke);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zones, setZones] = useState<ZoneRect[]>([]);
  const [draft, setDraft] = useState<DraftStroke | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const activePenIdRef = useRef<number | null>(null);
  const lastPenUpAtRef = useRef<number>(0);
  const isErasingRef = useRef(false);
  const draftPointsRef = useRef<StrokePoint[]>([]);
  const draftMetaRef = useRef<{ color: string; width: number; isPen: boolean } | null>(null);
  const rafPendingRef = useRef(false);

  const measure = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const cRect = container.getBoundingClientRect();
    const zoneEls = container.querySelectorAll<HTMLElement>("[data-student-zone]");
    const nextZones: ZoneRect[] = [];

    zoneEls.forEach((el) => {
      const zRect = el.getBoundingClientRect();
      nextZones.push({
        id: el.dataset.studentZone ?? "zone",
        x: zRect.left - cRect.left,
        y: zRect.top - cRect.top,
        width: zRect.width,
        height: zRect.height,
      });
    });

    setSize({
      width: container.clientWidth,
      height: container.scrollHeight,
    });
    setZones(nextZones);
  }, [containerRef]);

  useLayoutEffect(() => {
    measure();
    const rafId = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(rafId);
  }, [measure, blocks]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(measure);
    observer.observe(container);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [containerRef, measure]);

  function shouldRejectPalm(e: React.PointerEvent<SVGSVGElement>): boolean {
    if (e.pointerType === "pen") {
      return false;
    }
    if (e.pointerType === "touch") {
      if (activePenIdRef.current !== null) return true;
      if (performance.now() - lastPenUpAtRef.current < 350) return true;
    }
    return false;
  }

  function toBoardPoint(e: PointerEvent | React.PointerEvent<SVGSVGElement>): StrokePoint {
    const svg = svgRef.current;
    if (!svg) return [0, 0, 0.5];
    const rect = svg.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const pressure = e.pointerType === "pen" ? (e.pressure > 0 ? e.pressure : 0.5) : 0.5;
    return [x, y, pressure];
  }

  function scheduleDraftFlush() {
    if (rafPendingRef.current) return;
    rafPendingRef.current = true;
    requestAnimationFrame(() => {
      rafPendingRef.current = false;
      const meta = draftMetaRef.current;
      if (!meta) return;
      setDraft({
        points: [...draftPointsRef.current],
        color: meta.color,
        width: meta.width,
        isPen: meta.isPen,
      });
    });
  }

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (activeTool === "text") return;
    if (shouldRejectPalm(e)) return;

    if (e.pointerType === "pen") {
      activePenIdRef.current = e.pointerId;
    }

    // Only capture primary button for mouse
    if (e.pointerType === "mouse" && e.button !== 0) return;

    const pt = toBoardPoint(e);

    if (activeTool === "eraser") {
      activePointerIdRef.current = e.pointerId;
      isErasingRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer is not actively tracked by browser (e.g. synthetic test events).
      }
      const hitId = findHitStrokeId(strokes, pt[0], pt[1]);
      if (hitId) {
        eraseStroke(hitId);
      }
      return;
    }

    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer is not actively tracked by browser (e.g. synthetic test events).
    }
    useSessionStore.getState().notifyStudentWriting();
    draftPointsRef.current = [pt];
    draftMetaRef.current = {
      color: activeColor,
      width: strokeWidth,
      isPen: e.pointerType === "pen",
    };
    setDraft({
      points: [pt],
      color: activeColor,
      width: strokeWidth,
      isPen: e.pointerType === "pen",
    });
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (shouldRejectPalm(e)) return;
    if (activePointerIdRef.current !== e.pointerId) return;

    if (isErasingRef.current && activeTool === "eraser") {
      const [x, y] = toBoardPoint(e);
      const hitId = findHitStrokeId(useStrokeStore.getState().strokes, x, y);
      if (hitId) {
        eraseStroke(hitId);
      }
      return;
    }

    const coalesced = e.nativeEvent.getCoalescedEvents?.();
    if (coalesced && coalesced.length > 0) {
      for (const ce of coalesced) {
        draftPointsRef.current.push(toBoardPoint(ce));
      }
    } else {
      draftPointsRef.current.push(toBoardPoint(e));
    }
    scheduleDraftFlush();
  }

  function finishPointer(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType === "pen" && activePenIdRef.current === e.pointerId) {
      activePenIdRef.current = null;
      lastPenUpAtRef.current = performance.now();
    }

    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (isErasingRef.current) {
      isErasingRef.current = false;
      return;
    }

    const pts = draftPointsRef.current;
    const meta = draftMetaRef.current;
    draftPointsRef.current = [];
    draftMetaRef.current = null;
    setDraft(null);

    if (pts.length > 0 && meta) {
      addStroke({
        id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        points: pts,
        color: meta.color,
        width: meta.width,
        createdAt: Date.now(),
      });
    }
  }

  const interactiveEverywhere = freeDraw && activeTool !== "text";
  const hasInteractiveZones = zones.length > 0 && activeTool !== "text";
  const draftPath = draft ? buildFreehandPath(draft.points, draft.width, !draft.isPen) : "";

  if (size.width === 0) {
    return null;
  }

  return (
    <svg
      ref={svgRef}
      aria-label="Student handwriting ink layer"
      width={size.width}
      height={size.height}
      viewBox={`0 0 ${size.width} ${size.height}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      className={cn(
        "absolute inset-0 z-10 select-none",
        interactiveEverywhere ? "pointer-events-auto touch-none" : "pointer-events-none",
        activeTool === "eraser" && interactiveEverywhere
          ? "cursor-cell"
          : interactiveEverywhere
            ? "cursor-crosshair"
            : undefined,
      )}
    >
      {/* Interactive hit targets restricted to student zones when free-draw is off */}
      {!interactiveEverywhere &&
        hasInteractiveZones &&
        zones.map((zone) => (
          <rect
            key={zone.id}
            x={zone.x}
            y={zone.y}
            width={zone.width}
            height={zone.height}
            rx={12}
            fill="transparent"
            pointerEvents="all"
            className="touch-none cursor-crosshair"
          />
        ))}

      {/* Committed strokes */}
      {strokes.map((stroke) => (
        <CommittedStrokePath key={stroke.id} stroke={stroke} />
      ))}

      {/* Active in-flight stroke */}
      {draftPath && draft && <path d={draftPath} fill={draft.color} />}
    </svg>
  );
}
