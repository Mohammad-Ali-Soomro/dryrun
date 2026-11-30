import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deriveBoardState } from "./derive";
import { boardOpSchema, parseBoardOps, type BoardOp } from "./ops";
import { BoardQueue, MIN_OP_GAP_MS, estimateOpDurationMs } from "./queue";
import { QUICKSORT_LOMUTO_SAMPLE } from "./sample-lesson";
import { buildAnnotationGeometry } from "./wobble";
import { createStoreBoardQueue, useBoardStore } from "@/store/board-store";

describe("BoardOp zod schemas", () => {
  it("validates every supported op variant including the sample lesson", () => {
    const ops: BoardOp[] = [
      { op: "text", id: "t1", text: "Hello", style: "heading", color: "ink" },
      { op: "math", id: "m1", latex: "O(n \\log n)" },
      { op: "code", id: "c1", language: "ts", code: "const x = 1;", highlightLines: [1] },
      { op: "diagram", id: "d1", type: "array", spec: { values: [8, 3, 7] } },
      { op: "diagramUpdate", id: "du1", targetId: "d1", changes: { pivot: 5 } },
      { op: "annotate", id: "a1", targetId: "t1", kind: "circle", note: "Key" },
      { op: "step", id: "s1", index: 1, label: "Initialize" },
      { op: "tryStep", id: "ts1", prompt: "What is i?" },
      { op: "pageBreak", id: "pb1" },
    ];

    expect(parseBoardOps(ops)).toEqual(ops);
    expect(parseBoardOps(QUICKSORT_LOMUTO_SAMPLE)).toHaveLength(QUICKSORT_LOMUTO_SAMPLE.length);
  });

  it("rejects malformed ops", () => {
    expect(() =>
      boardOpSchema.parse({ op: "text", id: "", text: "bad", style: "heading" }),
    ).toThrow();
    expect(() =>
      boardOpSchema.parse({ op: "annotate", id: "a1", targetId: "t1", kind: "glow" }),
    ).toThrow();
    expect(() => boardOpSchema.parse({ op: "unknown", id: "u1" })).toThrow();
  });
});

describe("BoardQueue ordering, timing, skipToEnd, and applyInstant", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useBoardStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("plays ops sequentially in FIFO order with at least 350ms gap", () => {
    const events: string[] = [];
    const queue = new BoardQueue({
      onOpStart: (op) => events.push(`start:${op.id}`),
      onOpComplete: (op) => events.push(`done:${op.id}`),
    });

    const op1: BoardOp = { op: "step", id: "s1", index: 1, label: "First" };
    const op2: BoardOp = { op: "text", id: "t1", text: "Hi", style: "line" };

    queue.enqueue(op1);
    queue.enqueue(op2);

    expect(events).toEqual(["start:s1"]);
    expect(queue.isPlaying).toBe(true);
    expect(queue.pendingCount).toBe(1);

    const dur1 = estimateOpDurationMs(op1);
    vi.advanceTimersByTime(dur1);
    expect(events).toEqual(["start:s1", "done:s1"]);

    // Still in minimum 350ms voice gap before op2 starts
    vi.advanceTimersByTime(MIN_OP_GAP_MS - 1);
    expect(events).toEqual(["start:s1", "done:s1"]);

    vi.advanceTimersByTime(1);
    expect(events).toEqual(["start:s1", "done:s1", "start:t1"]);

    const dur2 = estimateOpDurationMs(op2);
    vi.advanceTimersByTime(dur2);
    expect(events).toEqual(["start:s1", "done:s1", "start:t1", "done:t1"]);
    expect(queue.isPlaying).toBe(false);
  });

  it("skipToEnd completes current and remaining ops immediately in order", () => {
    const queue = createStoreBoardQueue();
    queue.enqueueMany(QUICKSORT_LOMUTO_SAMPLE);

    expect(useBoardStore.getState().ops).toHaveLength(1);
    expect(useBoardStore.getState().isPlaying).toBe(true);

    queue.skipToEnd();

    const state = useBoardStore.getState();
    expect(state.ops).toHaveLength(QUICKSORT_LOMUTO_SAMPLE.length);
    expect(state.activeOpId).toBeNull();
    expect(state.isPlaying).toBe(false);
    expect(Object.keys(state.completedOpIds)).toHaveLength(QUICKSORT_LOMUTO_SAMPLE.length);
  });

  it("applyInstant produces the exact same derived state as playing everything", () => {
    const queue = createStoreBoardQueue();
    queue.enqueueMany(QUICKSORT_LOMUTO_SAMPLE);
    vi.runAllTimers();

    const playedState = {
      ops: useBoardStore.getState().ops,
      blocks: useBoardStore.getState().blocks,
      annotations: useBoardStore.getState().annotations,
      completedOpIds: useBoardStore.getState().completedOpIds,
    };

    queue.reset();
    expect(useBoardStore.getState().ops).toHaveLength(0);
    expect(useBoardStore.getState().blocks).toHaveLength(0);

    queue.applyInstant(QUICKSORT_LOMUTO_SAMPLE);

    const instantState = {
      ops: useBoardStore.getState().ops,
      blocks: useBoardStore.getState().blocks,
      annotations: useBoardStore.getState().annotations,
      completedOpIds: useBoardStore.getState().completedOpIds,
    };

    expect(instantState).toEqual(playedState);
    expect(instantState.blocks).toEqual(deriveBoardState(QUICKSORT_LOMUTO_SAMPLE).blocks);
  });

  it("respects reducedMotion by completing ops instantly without timers", () => {
    useBoardStore.getState().setReducedMotion(true);
    const queue = createStoreBoardQueue();
    queue.enqueueMany(QUICKSORT_LOMUTO_SAMPLE);

    const state = useBoardStore.getState();
    expect(state.ops).toHaveLength(QUICKSORT_LOMUTO_SAMPLE.length);
    expect(state.isPlaying).toBe(false);
    expect(state.activeOpId).toBeNull();
  });
});

describe("deterministic annotation wobble paths", () => {
  it("generates identical SVG paths for the same annotation id and box", () => {
    const rect = { x: 40, y: 120, width: 260, height: 32 };
    const first = buildAnnotationGeometry("ann-1", "circle", rect);
    const second = buildAnnotationGeometry("ann-1", "circle", rect);
    expect(first).toEqual(second);
    expect(first.paths[0]).toContain("M ");
  });

  it("keeps arrow note inside narrow phone width when maxWidth is constrained", () => {
    const rect = { x: 56, y: 200, width: 280, height: 48 };
    const geom = buildAnnotationGeometry("ann-arrow", "arrow", rect, 340);
    expect(geom.notePosition.x).toBeLessThan(340);
  });
});
