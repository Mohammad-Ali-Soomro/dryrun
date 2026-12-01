import type { VerifyResponse } from "@/lib/gemini/schemas";

export type PracticePhase =
  "TEACHING" | "TRY_PROMPTED" | "STUDENT_WORKING" | "CHECKING" | "FEEDBACK" | "HINTING" | "REVEAL";

export type PracticeTryFrequency = "every_step" | "every_2_steps" | "key_steps" | "watch_only";

export interface PracticeSettings {
  tryFrequency: PracticeTryFrequency;
  watchOnly: boolean;
}

export interface StepPracticeMetrics {
  stepId: string;
  attempts: number;
  hintsUsed: number;
  timeSpentMs: number;
  score: number;
  revealed: boolean;
  verdict: VerifyResponse["verdict"] | null;
  startedAt: number | null;
  completedAt: number | null;
}

export interface PracticeState {
  phase: PracticePhase;
  hintLevel: 0 | 1 | 2 | 3;
  activeStepId: string | null;
  activeTryBlockId: string | null;
  activePrompt: string | null;
  expectedStep: string | null;
  lastVerifyResult: VerifyResponse | null;
  stepMetrics: Record<string, StepPracticeMetrics>;
  settings: PracticeSettings;
}

export type PracticeEvent =
  | {
      type: "OPEN_TRY_STEP";
      stepId: string;
      blockId?: string;
      prompt: string;
      expectedStep?: string | null;
      now?: number;
    }
  | { type: "STUDENT_INPUT_STARTED"; now?: number }
  | { type: "SUBMIT_STEP"; now?: number }
  | { type: "VERIFY_RESULT"; stepId?: string; result: VerifyResponse; now?: number }
  | { type: "REQUEST_HINT"; now?: number }
  | { type: "SHOW_STEP"; now?: number }
  | { type: "CONTINUE"; now?: number }
  | { type: "SET_SETTINGS"; tryFrequency?: PracticeTryFrequency; watchOnly?: boolean }
  | { type: "RESET" };

export function computeStepScore(params: {
  attempts: number;
  hintsUsed: number;
  revealed: boolean;
  verdict: VerifyResponse["verdict"] | null;
}): number {
  if (params.revealed || params.verdict !== "correct") {
    return 0;
  }
  const extraAttempts = Math.max(0, params.attempts - 1);
  return Math.max(40, 100 - extraAttempts * 15 - params.hintsUsed * 10);
}

export function shouldPromptStep(params: {
  stepIndex: number;
  isKeyStep: boolean;
  settings: PracticeSettings;
}): boolean {
  if (params.settings.watchOnly || params.settings.tryFrequency === "watch_only") {
    return false;
  }
  switch (params.settings.tryFrequency) {
    case "every_step":
      return true;
    case "every_2_steps":
      return params.stepIndex % 2 === 1;
    case "key_steps":
      return params.isKeyStep;
  }
}

export function createInitialPracticeState(
  settings: Partial<PracticeSettings> = {},
): PracticeState {
  const watchOnly = settings.watchOnly ?? settings.tryFrequency === "watch_only";
  const tryFrequency = watchOnly ? "watch_only" : (settings.tryFrequency ?? "key_steps");
  return {
    phase: "TEACHING",
    hintLevel: 0,
    activeStepId: null,
    activeTryBlockId: null,
    activePrompt: null,
    expectedStep: null,
    lastVerifyResult: null,
    stepMetrics: {},
    settings: {
      tryFrequency,
      watchOnly,
    },
  };
}

function accumulateTime(metric: StepPracticeMetrics, now: number): StepPracticeMetrics {
  if (metric.startedAt === null) {
    return metric;
  }
  const delta = Math.max(0, now - metric.startedAt);
  return {
    ...metric,
    timeSpentMs: metric.timeSpentMs + delta,
    startedAt: now,
  };
}

function getOrCreateMetrics(
  map: Record<string, StepPracticeMetrics>,
  stepId: string,
  now: number,
): StepPracticeMetrics {
  const existing = map[stepId];
  if (existing) {
    return existing.startedAt === null ? { ...existing, startedAt: now } : existing;
  }
  return {
    stepId,
    attempts: 0,
    hintsUsed: 0,
    timeSpentMs: 0,
    score: 0,
    revealed: false,
    verdict: null,
    startedAt: now,
    completedAt: null,
  };
}

export function practiceReducer(state: PracticeState, event: PracticeEvent): PracticeState {
  const now = "now" in event && event.now !== undefined ? event.now : Date.now();

  switch (event.type) {
    case "RESET":
      return createInitialPracticeState(state.settings);

    case "SET_SETTINGS": {
      const nextWatchOnly =
        event.watchOnly !== undefined ? event.watchOnly : event.tryFrequency === "watch_only";
      const nextFrequency: PracticeTryFrequency = nextWatchOnly
        ? "watch_only"
        : (event.tryFrequency ??
          (state.settings.tryFrequency === "watch_only"
            ? "key_steps"
            : state.settings.tryFrequency));
      const nextSettings: PracticeSettings = {
        tryFrequency: nextFrequency,
        watchOnly: nextWatchOnly,
      };
      if (nextSettings.watchOnly && state.phase !== "TEACHING") {
        return {
          ...state,
          phase: "TEACHING",
          hintLevel: 0,
          activeTryBlockId: null,
          activePrompt: null,
          settings: nextSettings,
        };
      }
      return {
        ...state,
        settings: nextSettings,
      };
    }

    case "OPEN_TRY_STEP": {
      if (state.settings.watchOnly || state.settings.tryFrequency === "watch_only") {
        return state;
      }
      const metrics = getOrCreateMetrics(state.stepMetrics, event.stepId, now);
      return {
        ...state,
        phase: "TRY_PROMPTED",
        hintLevel: 0,
        activeStepId: event.stepId,
        activeTryBlockId: event.blockId ?? event.stepId,
        activePrompt: event.prompt,
        expectedStep: event.expectedStep ?? state.expectedStep,
        lastVerifyResult: null,
        stepMetrics: {
          ...state.stepMetrics,
          [event.stepId]: metrics,
        },
      };
    }

    case "STUDENT_INPUT_STARTED": {
      if (state.phase !== "TRY_PROMPTED" && state.phase !== "HINTING") {
        return state;
      }
      if (!state.activeStepId) {
        return { ...state, phase: "STUDENT_WORKING" };
      }
      const metrics = getOrCreateMetrics(state.stepMetrics, state.activeStepId, now);
      return {
        ...state,
        phase: "STUDENT_WORKING",
        stepMetrics: {
          ...state.stepMetrics,
          [state.activeStepId]: metrics,
        },
      };
    }

    case "SUBMIT_STEP": {
      if (
        state.phase !== "TRY_PROMPTED" &&
        state.phase !== "STUDENT_WORKING" &&
        state.phase !== "HINTING"
      ) {
        return state;
      }
      const stepId = state.activeStepId;
      if (!stepId) {
        return { ...state, phase: "CHECKING" };
      }
      const currentMetric = getOrCreateMetrics(state.stepMetrics, stepId, now);
      const updatedMetric = accumulateTime(currentMetric, now);
      return {
        ...state,
        phase: "CHECKING",
        stepMetrics: {
          ...state.stepMetrics,
          [stepId]: updatedMetric,
        },
      };
    }

    case "VERIFY_RESULT": {
      const stepId = event.stepId ?? state.activeStepId;
      if (!stepId) {
        return state;
      }

      const base = accumulateTime(getOrCreateMetrics(state.stepMetrics, stepId, now), now);
      const nextAttempts = base.attempts + 1;

      if (event.result.verdict === "correct") {
        const score = computeStepScore({
          attempts: nextAttempts,
          hintsUsed: base.hintsUsed,
          revealed: false,
          verdict: "correct",
        });
        const completed: StepPracticeMetrics = {
          ...base,
          attempts: nextAttempts,
          verdict: "correct",
          revealed: false,
          score,
          startedAt: null,
          completedAt: now,
        };
        return {
          ...state,
          phase: "FEEDBACK",
          hintLevel: 0,
          activeStepId: stepId,
          lastVerifyResult: event.result,
          stepMetrics: {
            ...state.stepMetrics,
            [stepId]: completed,
          },
        };
      }

      // Incorrect / partial / unreadable -> escalate hint ladder 1 -> 2 -> 3 -> REVEAL
      const nextHintLevel = state.hintLevel + 1;
      if (nextHintLevel <= 3) {
        const level = nextHintLevel as 1 | 2 | 3;
        const hintsUsed = Math.max(base.hintsUsed, level);
        const updated: StepPracticeMetrics = {
          ...base,
          attempts: nextAttempts,
          hintsUsed,
          verdict: event.result.verdict,
          score: 0,
        };
        return {
          ...state,
          phase: "HINTING",
          hintLevel: level,
          activeStepId: stepId,
          lastVerifyResult: event.result,
          stepMetrics: {
            ...state.stepMetrics,
            [stepId]: updated,
          },
        };
      }

      // Past level 3 -> REVEAL
      const revealedMetric: StepPracticeMetrics = {
        ...base,
        attempts: nextAttempts,
        hintsUsed: Math.max(base.hintsUsed, 3),
        verdict: event.result.verdict,
        revealed: true,
        score: 0,
        startedAt: null,
        completedAt: now,
      };
      return {
        ...state,
        phase: "REVEAL",
        hintLevel: 0,
        activeStepId: stepId,
        lastVerifyResult: event.result,
        stepMetrics: {
          ...state.stepMetrics,
          [stepId]: revealedMetric,
        },
      };
    }

    case "REQUEST_HINT": {
      if (
        state.phase !== "TRY_PROMPTED" &&
        state.phase !== "STUDENT_WORKING" &&
        state.phase !== "HINTING" &&
        state.phase !== "FEEDBACK"
      ) {
        return state;
      }
      const stepId = state.activeStepId ?? "step-active";
      const base = accumulateTime(getOrCreateMetrics(state.stepMetrics, stepId, now), now);
      const nextHintLevel = state.hintLevel + 1;

      if (nextHintLevel <= 3) {
        const level = nextHintLevel as 1 | 2 | 3;
        return {
          ...state,
          phase: "HINTING",
          hintLevel: level,
          activeStepId: stepId,
          stepMetrics: {
            ...state.stepMetrics,
            [stepId]: {
              ...base,
              hintsUsed: Math.max(base.hintsUsed, level),
            },
          },
        };
      }

      return {
        ...state,
        phase: "REVEAL",
        hintLevel: 0,
        activeStepId: stepId,
        stepMetrics: {
          ...state.stepMetrics,
          [stepId]: {
            ...base,
            hintsUsed: Math.max(base.hintsUsed, 3),
            revealed: true,
            score: 0,
            startedAt: null,
            completedAt: now,
          },
        },
      };
    }

    case "SHOW_STEP": {
      if (state.phase === "TEACHING") {
        return state;
      }
      const stepId = state.activeStepId ?? "step-active";
      const base = accumulateTime(getOrCreateMetrics(state.stepMetrics, stepId, now), now);
      return {
        ...state,
        phase: "REVEAL",
        hintLevel: 0,
        activeStepId: stepId,
        stepMetrics: {
          ...state.stepMetrics,
          [stepId]: {
            ...base,
            revealed: true,
            score: 0,
            startedAt: null,
            completedAt: now,
          },
        },
      };
    }

    case "CONTINUE": {
      if (state.phase !== "FEEDBACK" && state.phase !== "REVEAL") {
        return state;
      }
      return {
        ...state,
        phase: "TEACHING",
        hintLevel: 0,
        activeTryBlockId: null,
        activePrompt: null,
        expectedStep: null,
        lastVerifyResult: null,
      };
    }
  }
}

export function computeOverallSessionScore(
  stepMetrics: Readonly<Record<string, StepPracticeMetrics>>,
): { totalScore: number; completedSteps: number; totalAttempts: number; totalHints: number } {
  const entries = Object.values(stepMetrics).filter((m) => m.completedAt !== null);
  if (entries.length === 0) {
    return { totalScore: 0, completedSteps: 0, totalAttempts: 0, totalHints: 0 };
  }
  const sumScore = entries.reduce((acc, item) => acc + item.score, 0);
  const totalAttempts = entries.reduce((acc, item) => acc + item.attempts, 0);
  const totalHints = entries.reduce((acc, item) => acc + item.hintsUsed, 0);
  return {
    totalScore: Math.round(sumScore / entries.length),
    completedSteps: entries.length,
    totalAttempts,
    totalHints,
  };
}
