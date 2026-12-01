export type ExamTimerStatus = "idle" | "running" | "paused" | "expired";

export interface ExamTimerState {
  durationSeconds: number;
  remainingSeconds: number;
  elapsedSeconds: number;
  status: ExamTimerStatus;
}

export function getDefaultMinutesForMarks(marks: number): number {
  if (marks <= 3) return 5;
  if (marks <= 5) return 10;
  if (marks <= 10) return 15;
  return 25;
}

export function createExamTimer(minutes: number, autoStart = false): ExamTimerState {
  const safeMinutes = Math.max(1, Math.round(minutes));
  const durationSeconds = safeMinutes * 60;
  return {
    durationSeconds,
    remainingSeconds: durationSeconds,
    elapsedSeconds: 0,
    status: autoStart ? "running" : "idle",
  };
}

export function startExamTimer(state: ExamTimerState): ExamTimerState {
  if (state.remainingSeconds <= 0) {
    return { ...state, status: "expired" };
  }
  return { ...state, status: "running" };
}

export function pauseExamTimer(state: ExamTimerState): ExamTimerState {
  if (state.status !== "running") return state;
  return { ...state, status: "paused" };
}

export function resumeExamTimer(state: ExamTimerState): ExamTimerState {
  if (state.remainingSeconds <= 0) {
    return { ...state, status: "expired" };
  }
  return { ...state, status: "running" };
}

export function tickExamTimer(state: ExamTimerState, deltaSeconds = 1): ExamTimerState {
  if (state.status !== "running") {
    return state;
  }
  const delta = Math.max(0, Math.floor(deltaSeconds));
  const nextRemaining = Math.max(0, state.remainingSeconds - delta);
  const actualTick = state.remainingSeconds - nextRemaining;
  const nextElapsed = Math.min(state.durationSeconds, state.elapsedSeconds + actualTick);

  return {
    ...state,
    remainingSeconds: nextRemaining,
    elapsedSeconds: nextElapsed,
    status: nextRemaining === 0 ? "expired" : "running",
  };
}

export function formatTimerClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
