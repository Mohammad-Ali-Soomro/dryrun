import type { BoardOp } from "@/lib/board/ops";
import { BoardQueue } from "@/lib/board/queue";
import { createStoreBoardQueue } from "@/store/board-store";

export const DEFAULT_MAX_PENDING_OPS = 2;

export interface PacedEnqueueResult {
  queued: boolean;
  held: boolean;
  pendingCount: number;
  heldCount: number;
}

export interface PacedBoardControllerOptions {
  queue?: BoardQueue;
  maxPending?: number;
}

/**
 * Coordinates live tutor BoardQueue pacing with backpressure:
 * holds further ops whenever more than `maxPending` (default 2) are pending,
 * drains held ops strictly in FIFO order as active ops complete,
 * and marks the active op complete immediately on voice interruption.
 */
export class PacedBoardController {
  private readonly queue: BoardQueue;
  private readonly maxPending: number;
  private heldOps: BoardOp[] = [];
  private originalOnStart?: (op: BoardOp) => void;
  private originalOnComplete?: (op: BoardOp) => void;

  constructor(options: PacedBoardControllerOptions = {}) {
    this.queue = options.queue ?? createStoreBoardQueue();
    this.maxPending = Math.max(1, options.maxPending ?? DEFAULT_MAX_PENDING_OPS);

    this.originalOnStart = this.queue.onOpStart;
    this.queue.onOpStart = (op) => {
      this.originalOnStart?.(op);
      this.drainHeldIfReady();
    };

    this.originalOnComplete = this.queue.onOpComplete;
    this.queue.onOpComplete = (op) => {
      this.originalOnComplete?.(op);
      this.drainHeldIfReady();
    };
  }

  public get pendingCount(): number {
    return this.queue.pendingCount;
  }

  public get heldCount(): number {
    return this.heldOps.length;
  }

  public get totalBufferedCount(): number {
    return this.queue.pendingCount + this.heldOps.length + (this.queue.currentOp ? 1 : 0);
  }

  public get currentOp(): BoardOp | null {
    return this.queue.currentOp;
  }

  public get isPlaying(): boolean {
    return this.queue.isPlaying;
  }

  public enqueue(op: BoardOp): PacedEnqueueResult {
    // Hold when queue already has at least `maxPending` (2) pending items waiting,
    // so the board stays closely synchronized with speech (< ~2s ahead).
    if (this.queue.pendingCount >= this.maxPending) {
      this.heldOps.push(op);
      return {
        queued: false,
        held: true,
        pendingCount: this.queue.pendingCount,
        heldCount: this.heldOps.length,
      };
    }

    this.queue.enqueue(op);
    return {
      queued: true,
      held: false,
      pendingCount: this.queue.pendingCount,
      heldCount: this.heldOps.length,
    };
  }

  public drainHeldIfReady(): void {
    while (this.queue.pendingCount < this.maxPending && this.heldOps.length > 0) {
      const next = this.heldOps.shift()!;
      this.queue.enqueue(next);
    }
  }

  /**
   * Called on `serverContent.interrupted` (barge-in): completes the currently
   * animating op immediately without discarding or skipping future ops.
   */
  public interrupt(): BoardOp | null {
    const completed = this.queue.completeCurrentOp();
    this.drainHeldIfReady();
    return completed;
  }

  public skipToEnd(): void {
    if (this.heldOps.length > 0) {
      const remaining = [...this.heldOps];
      this.heldOps = [];
      this.queue.enqueueMany(remaining);
    }
    this.queue.skipToEnd();
  }

  public reset(): void {
    this.heldOps = [];
    this.queue.reset();
  }
}

let sharedPacedBoard: PacedBoardController | null = null;

export function getSharedPacedBoard(): PacedBoardController {
  if (!sharedPacedBoard) {
    sharedPacedBoard = new PacedBoardController();
  }
  return sharedPacedBoard;
}
