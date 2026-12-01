import { parseBoardOp, parseBoardOps, type BoardOp } from "./ops";

export const MIN_OP_GAP_MS = 350;
export const TEXT_CHAR_DURATION_MS = 30;
export const ANNOTATION_DURATION_MS = 400;

export function estimateOpDurationMs(op: BoardOp, reducedMotion = false): number {
  if (reducedMotion) {
    return 0;
  }

  switch (op.op) {
    case "text":
      return Math.max(350, op.text.length * TEXT_CHAR_DURATION_MS);
    case "math":
      return Math.max(450, Math.min(1200, op.latex.length * 22));
    case "code": {
      const lines = Math.max(1, op.code.split("\n").length);
      return Math.max(450, lines * 220);
    }
    case "annotate":
      return ANNOTATION_DURATION_MS;
    case "step":
      return 350;
    case "diagram":
      return 450;
    case "diagramUpdate":
      return 350;
    case "tryStep":
      return 400;
    case "pageBreak":
      return 200;
  }
}

export interface BoardQueueOptions {
  onOpStart?: (op: BoardOp) => void;
  onOpComplete?: (op: BoardOp) => void;
  onApplyInstant?: (ops: BoardOp[]) => void;
  onReset?: () => void;
  reducedMotion?: () => boolean;
  minGapMs?: number;
  getOpDurationMs?: (op: BoardOp) => number;
}

export class BoardQueue {
  public onOpStart?: (op: BoardOp) => void;
  public onOpComplete?: (op: BoardOp) => void;
  public onApplyInstant?: (ops: BoardOp[]) => void;
  public onReset?: () => void;

  private readonly reducedMotionFn: () => boolean;
  private readonly minGapMs: number;
  private readonly getOpDurationMsFn?: (op: BoardOp) => number;

  private queue: BoardOp[] = [];
  private activeOp: BoardOp | null = null;
  private played: BoardOp[] = [];
  private opTimer: ReturnType<typeof setTimeout> | null = null;
  private gapTimer: ReturnType<typeof setTimeout> | null = null;
  private playing = false;

  constructor(options: BoardQueueOptions = {}) {
    this.onOpStart = options.onOpStart;
    this.onOpComplete = options.onOpComplete;
    this.onApplyInstant = options.onApplyInstant;
    this.onReset = options.onReset;
    this.reducedMotionFn = options.reducedMotion ?? (() => false);
    this.minGapMs = Math.max(0, options.minGapMs ?? MIN_OP_GAP_MS);
    this.getOpDurationMsFn = options.getOpDurationMs;
  }

  public get isPlaying(): boolean {
    return this.playing;
  }

  public get pendingCount(): number {
    return this.queue.length;
  }

  public get currentOp(): BoardOp | null {
    return this.activeOp;
  }

  public get playedOps(): readonly BoardOp[] {
    return this.played;
  }

  public enqueue(op: BoardOp): void {
    const validated = parseBoardOp(op);
    this.queue.push(validated);
    if (!this.playing) {
      this.drainNext();
    }
  }

  public enqueueMany(ops: readonly BoardOp[]): void {
    const validated = parseBoardOps(ops);
    if (validated.length === 0) {
      return;
    }
    this.queue.push(...validated);
    if (!this.playing) {
      this.drainNext();
    }
  }

  /**
   * Mark the currently animating op complete immediately (e.g. on voice barge-in)
   * without draining queued future ops.
   */
  public completeCurrentOp(): BoardOp | null {
    this.clearTimers();
    const current = this.activeOp;
    if (current) {
      this.activeOp = null;
      this.onOpComplete?.(current);
    }

    if (this.queue.length > 0) {
      this.gapTimer = setTimeout(() => {
        this.gapTimer = null;
        this.drainNext();
      }, this.minGapMs);
    } else {
      this.playing = false;
    }

    return current;
  }

  public skipToEnd(): void {
    this.clearTimers();

    if (this.activeOp) {
      const current = this.activeOp;
      this.activeOp = null;
      this.onOpComplete?.(current);
    }

    while (this.queue.length > 0) {
      const next = this.queue.shift()!;
      this.played.push(next);
      this.onOpStart?.(next);
      this.onOpComplete?.(next);
    }

    this.playing = false;
  }

  public reset(): void {
    this.clearTimers();
    this.queue = [];
    this.activeOp = null;
    this.played = [];
    this.playing = false;
    this.onReset?.();
  }

  public applyInstant(ops: readonly BoardOp[]): void {
    const validated = parseBoardOps(ops);
    this.clearTimers();
    this.queue = [];
    this.activeOp = null;
    this.played = [...validated];
    this.playing = false;

    if (this.onApplyInstant) {
      this.onApplyInstant([...validated]);
      return;
    }

    this.onReset?.();
    for (const op of validated) {
      this.onOpStart?.(op);
      this.onOpComplete?.(op);
    }
  }

  private clearTimers(): void {
    if (this.opTimer !== null) {
      clearTimeout(this.opTimer);
      this.opTimer = null;
    }
    if (this.gapTimer !== null) {
      clearTimeout(this.gapTimer);
      this.gapTimer = null;
    }
  }

  private drainNext(): void {
    if (this.queue.length === 0) {
      this.activeOp = null;
      this.playing = false;
      return;
    }

    const reduced = this.reducedMotionFn();
    if (reduced) {
      this.playing = true;
      while (this.queue.length > 0) {
        const next = this.queue.shift()!;
        this.activeOp = next;
        this.played.push(next);
        this.onOpStart?.(next);
        this.activeOp = null;
        this.onOpComplete?.(next);
      }
      this.playing = false;
      return;
    }

    const next = this.queue.shift()!;
    this.playing = true;
    this.activeOp = next;
    this.played.push(next);
    this.onOpStart?.(next);

    const duration = this.getOpDurationMsFn
      ? Math.max(0, this.getOpDurationMsFn(next))
      : estimateOpDurationMs(next, false);

    this.opTimer = setTimeout(() => {
      this.opTimer = null;
      const finished = this.activeOp;
      this.activeOp = null;
      if (finished) {
        this.onOpComplete?.(finished);
      }

      if (this.queue.length === 0) {
        this.playing = false;
        return;
      }

      this.gapTimer = setTimeout(() => {
        this.gapTimer = null;
        this.drainNext();
      }, this.minGapMs);
    }, duration);
  }
}
