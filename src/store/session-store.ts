import { create } from "zustand";
import {
  computeOverallSessionScore,
  createInitialPracticeState,
  practiceReducer,
  type PracticeEvent,
  type PracticeSettings,
  type PracticeState,
  type PracticeTryFrequency,
} from "@/lib/exam/practice-machine";

export interface SessionStoreState extends PracticeState {
  solvedBlockIds: Record<string, true>;
  revealedBlockIds: Record<string, true>;
  activeHintText: string | null;
  overallScore: number;
  completedStepsCount: number;
  totalAttempts: number;
  totalHints: number;

  dispatch: (event: PracticeEvent) => PracticeState;
  setTryFrequency: (freq: PracticeTryFrequency) => void;
  setWatchOnly: (watchOnly: boolean) => void;
  notifyStudentWriting: () => void;
  reset: (settings?: Partial<PracticeSettings>) => void;
}

function resolveHintText(state: PracticeState): string | null {
  if (state.phase !== "HINTING" || state.hintLevel === 0) {
    return null;
  }
  const idx = Math.max(0, Math.min(2, state.hintLevel - 1));
  const fromLadder = state.lastVerifyResult?.hintLadder?.[idx];
  if (fromLadder) {
    return fromLadder;
  }
  if (state.hintLevel === 1) {
    return "Chhota sa nudge: apna current edge ya pointer dubara check karein.";
  }
  if (state.hintLevel === 2) {
    return "Formula d[v] = min(d[v], d[u] + w) apply kar ke compare karein.";
  }
  return state.expectedStep
    ? `Almost there! Target relation starts like: ${state.expectedStep.slice(0, 24)}...`
    : "Final hint: check the minimum unvisited neighbor and update its table entry.";
}

export const useSessionStore = create<SessionStoreState>((set, get) => ({
  ...createInitialPracticeState(),
  solvedBlockIds: {},
  revealedBlockIds: {},
  activeHintText: null,
  overallScore: 0,
  completedStepsCount: 0,
  totalAttempts: 0,
  totalHints: 0,

  dispatch: (event) => {
    const current = get();
    const next = practiceReducer(current, event);
    const agg = computeOverallSessionScore(next.stepMetrics);

    const solvedBlockIds = { ...current.solvedBlockIds };
    const revealedBlockIds = { ...current.revealedBlockIds };

    if (
      next.phase === "FEEDBACK" &&
      next.lastVerifyResult?.verdict === "correct" &&
      next.activeTryBlockId
    ) {
      solvedBlockIds[next.activeTryBlockId] = true;
    }
    if (next.phase === "REVEAL" && current.activeTryBlockId) {
      revealedBlockIds[current.activeTryBlockId] = true;
    }

    set({
      ...next,
      solvedBlockIds,
      revealedBlockIds,
      activeHintText: resolveHintText(next),
      overallScore: agg.totalScore,
      completedStepsCount: agg.completedSteps,
      totalAttempts: agg.totalAttempts,
      totalHints: agg.totalHints,
    });

    return next;
  },

  setTryFrequency: (tryFrequency) => {
    get().dispatch({
      type: "SET_SETTINGS",
      tryFrequency,
      watchOnly: tryFrequency === "watch_only",
    });
  },

  setWatchOnly: (watchOnly) => {
    get().dispatch({
      type: "SET_SETTINGS",
      watchOnly,
    });
  },

  notifyStudentWriting: () => {
    const { phase } = get();
    if (phase === "TRY_PROMPTED" || phase === "HINTING") {
      get().dispatch({ type: "STUDENT_INPUT_STARTED" });
    }
  },

  reset: (settings) => {
    const base = createInitialPracticeState(settings ?? get().settings);
    set({
      ...base,
      solvedBlockIds: {},
      revealedBlockIds: {},
      activeHintText: null,
      overallScore: 0,
      completedStepsCount: 0,
      totalAttempts: 0,
      totalHints: 0,
    });
  },
}));
