import type { BoardOp } from "@/lib/board/ops";
import type { Frame, Trace } from "./types";

export function traceInitToBoardOps(trace: Trace): BoardOp[] {
  const ops: BoardOp[] = [
    {
      op: "text",
      id: `${trace.algorithm}-heading`,
      text: trace.title,
      style: "heading",
      color: "ink",
    },
  ];

  if (trace.code) {
    ops.push({
      op: "code",
      id: `${trace.algorithm}-code`,
      language: trace.code.language,
      code: trace.code.code,
    });
  }

  ops.push({
    op: "diagram",
    id: trace.initialDiagram.id,
    type: trace.initialDiagram.type,
    spec: trace.initialDiagram.spec,
  });

  return ops;
}

export function frameToBoardOps(
  trace: Trace,
  frame: Frame,
  frameIndex: number,
  options?: { includeStep?: boolean },
): BoardOp[] {
  const ops: BoardOp[] = [];
  const includeStep = options?.includeStep ?? true;

  if (includeStep) {
    ops.push({
      op: "step",
      id: `${frame.id}-step`,
      index: frameIndex + 1,
      label: frame.explanation,
    });
  }

  frame.boardChanges.forEach((change, idx) => {
    ops.push({
      op: "diagramUpdate",
      id: `${frame.id}-chg-${idx}`,
      targetId: trace.initialDiagram.id,
      changes: change,
    });
  });

  return ops;
}

/**
 * Converts a Trace into a flat BoardOp[] stream where every frame updates the
 * live diagram sequentially. When `uptoFrameIndex` is provided, only frames
 * `0..uptoFrameIndex` are emitted (useful for instant scrubbing in Trace Player).
 */
export function traceToBoardOps(trace: Trace, uptoFrameIndex?: number): BoardOp[] {
  const ops = traceInitToBoardOps(trace);
  const limit =
    uptoFrameIndex === undefined
      ? trace.frames.length - 1
      : Math.min(trace.frames.length - 1, uptoFrameIndex);

  for (let i = 0; i <= limit; i++) {
    const frame = trace.frames[i]!;
    // Emit only the active frame's explanation step on scrub, or all steps for full playback
    const includeStep = uptoFrameIndex === undefined || i === limit;
    ops.push(...frameToBoardOps(trace, frame, i, { includeStep }));
  }

  return ops;
}
