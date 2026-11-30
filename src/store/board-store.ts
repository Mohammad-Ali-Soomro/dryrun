import { create } from "zustand";
import { deriveBoardState, type BoardAnnotation, type BoardBlock } from "@/lib/board/derive";
import { parseBoardOp, parseBoardOps, type BoardOp } from "@/lib/board/ops";
import { BoardQueue } from "@/lib/board/queue";

export interface BoardStoreState {
  ops: BoardOp[];
  blocks: BoardBlock[];
  annotations: BoardAnnotation[];
  activeOpId: string | null;
  completedOpIds: Record<string, true>;
  isPlaying: boolean;
  reducedMotion: boolean;
  startOp: (op: BoardOp) => void;
  completeOp: (id: string) => void;
  setPlaying: (playing: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  applyInstant: (ops: readonly BoardOp[]) => void;
  reset: () => void;
}

export const useBoardStore = create<BoardStoreState>((set) => ({
  ops: [],
  blocks: [],
  annotations: [],
  activeOpId: null,
  completedOpIds: {},
  isPlaying: false,
  reducedMotion: false,

  startOp: (op) => {
    const validated = parseBoardOp(op);
    set((state) => {
      const nextOps = [...state.ops, validated];
      const derived = deriveBoardState(nextOps);
      return {
        ops: nextOps,
        blocks: derived.blocks,
        annotations: derived.annotations,
        activeOpId: validated.id,
        isPlaying: true,
      };
    });
  },

  completeOp: (id) => {
    set((state) => ({
      completedOpIds: { ...state.completedOpIds, [id]: true },
      activeOpId: state.activeOpId === id ? null : state.activeOpId,
    }));
  },

  setPlaying: (playing) => {
    set({ isPlaying: playing });
  },

  setReducedMotion: (reduced) => {
    set({ reducedMotion: reduced });
  },

  applyInstant: (ops) => {
    const validated = parseBoardOps(ops);
    const derived = deriveBoardState(validated);
    const completed: Record<string, true> = {};
    for (const op of validated) {
      completed[op.id] = true;
    }
    set({
      ops: validated,
      blocks: derived.blocks,
      annotations: derived.annotations,
      activeOpId: null,
      completedOpIds: completed,
      isPlaying: false,
    });
  },

  reset: () => {
    set({
      ops: [],
      blocks: [],
      annotations: [],
      activeOpId: null,
      completedOpIds: {},
      isPlaying: false,
    });
  },
}));

/**
 * Creates a BoardQueue wired directly to the Zustand boardStore.
 */
export function createStoreBoardQueue(): BoardQueue {
  const queue = new BoardQueue({
    reducedMotion: () => useBoardStore.getState().reducedMotion,
    onOpStart: (op) => {
      useBoardStore.getState().startOp(op);
    },
    onOpComplete: (op) => {
      const store = useBoardStore.getState();
      store.completeOp(op.id);
      if (queue.pendingCount === 0 && !queue.currentOp) {
        store.setPlaying(false);
      }
    },
    onApplyInstant: (ops) => {
      useBoardStore.getState().applyInstant(ops);
    },
    onReset: () => {
      useBoardStore.getState().reset();
    },
  });
  return queue;
}
