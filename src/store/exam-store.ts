import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { ExamModeType } from "@/lib/curriculum/mock-data";
import type { MarkResult, VivaEvaluateResponse } from "@/lib/exam/schemas";

export interface VivaAttemptItem {
  questionId: string;
  questionText: string;
  studentAnswer: string;
  evaluation: VivaEvaluateResponse;
}

export interface ExamAttemptRecord {
  id: string;
  mode: ExamModeType;
  course: string;
  topic: string;
  questionTitle: string;
  totalMarks: number;
  awardedMarks: number;
  percentage: number;
  timeTakenSeconds: number;
  timestamp: number;
  markResult?: MarkResult;
  vivaBreakdown?: VivaAttemptItem[];
}

export interface ExamProgressSummary {
  totalAttempts: number;
  averagePercentage: number;
  bestPercentage: number;
  weakCriteria: { criterion: string; missCount: number }[];
}

export function computeExamProgress(attempts: readonly ExamAttemptRecord[]): ExamProgressSummary {
  if (attempts.length === 0) {
    return {
      totalAttempts: 0,
      averagePercentage: 0,
      bestPercentage: 0,
      weakCriteria: [],
    };
  }

  let sumPct = 0;
  let best = 0;
  const criteriaMissCounts = new Map<string, number>();

  for (const att of attempts) {
    sumPct += att.percentage;
    if (att.percentage > best) best = att.percentage;
    if (att.markResult) {
      for (const lost of att.markResult.lostMarks) {
        criteriaMissCounts.set(lost.criterion, (criteriaMissCounts.get(lost.criterion) ?? 0) + 1);
      }
    }
  }

  const weakCriteria = [...criteriaMissCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([criterion, missCount]) => ({ criterion, missCount }));

  return {
    totalAttempts: attempts.length,
    averagePercentage: Math.round(sumPct / attempts.length),
    bestPercentage: best,
    weakCriteria,
  };
}

export interface ExamStoreState {
  attempts: ExamAttemptRecord[];
  recordMockAttempt: (params: {
    course: string;
    topic: string;
    questionTitle: string;
    timeTakenSeconds: number;
    markResult: MarkResult;
  }) => ExamAttemptRecord;
  recordVivaAttempt: (params: {
    course: string;
    topic: string;
    questionTitle: string;
    timeTakenSeconds: number;
    items: VivaAttemptItem[];
  }) => ExamAttemptRecord;
  recordTeachAttempt: (params: {
    course: string;
    topic: string;
    questionTitle: string;
    marks: number;
    timeTakenSeconds: number;
  }) => ExamAttemptRecord;
  clearAttempts: () => void;
}

const memoryStorage: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

function makeAttemptId(): string {
  return `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const useExamStore = create<ExamStoreState>()(
  persist(
    (set) => ({
      attempts: [],

      recordMockAttempt: ({ course, topic, questionTitle, timeTakenSeconds, markResult }) => {
        const record: ExamAttemptRecord = {
          id: makeAttemptId(),
          mode: "mock",
          course,
          topic,
          questionTitle,
          totalMarks: markResult.totalMarks,
          awardedMarks: markResult.awardedMarks,
          percentage: markResult.percentage,
          timeTakenSeconds,
          timestamp: Date.now(),
          markResult,
        };
        set((state) => ({ attempts: [record, ...state.attempts].slice(0, 50) }));
        return record;
      },

      recordVivaAttempt: ({ course, topic, questionTitle, timeTakenSeconds, items }) => {
        const totalMarks = Math.max(1, items.length * 2);
        const awardedMarks = items.reduce((acc, item) => acc + item.evaluation.score, 0);
        const percentage = Math.round((awardedMarks / totalMarks) * 100);
        const record: ExamAttemptRecord = {
          id: makeAttemptId(),
          mode: "viva",
          course,
          topic,
          questionTitle,
          totalMarks,
          awardedMarks,
          percentage,
          timeTakenSeconds,
          timestamp: Date.now(),
          vivaBreakdown: items,
        };
        set((state) => ({ attempts: [record, ...state.attempts].slice(0, 50) }));
        return record;
      },

      recordTeachAttempt: ({ course, topic, questionTitle, marks, timeTakenSeconds }) => {
        const record: ExamAttemptRecord = {
          id: makeAttemptId(),
          mode: "teach",
          course,
          topic,
          questionTitle,
          totalMarks: marks,
          awardedMarks: marks,
          percentage: 100,
          timeTakenSeconds,
          timestamp: Date.now(),
        };
        set((state) => ({ attempts: [record, ...state.attempts].slice(0, 50) }));
        return record;
      },

      clearAttempts: () => set({ attempts: [] }),
    }),
    {
      name: "dryrun-exam-attempts",
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? window.localStorage : memoryStorage,
      ),
    },
  ),
);
