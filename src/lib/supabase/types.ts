import type { BoardOp } from "@/lib/board/ops";
import type { ExamModeType } from "@/lib/curriculum/mock-data";
import type { VerifyResponse } from "@/lib/gemini/schemas";

export interface TimelineBoardOp {
  tMs: number;
  op: BoardOp;
}

export interface TimelineTranscriptItem {
  id: string;
  tMs: number;
  role: "user" | "model";
  urdu: string;
  roman?: string;
  english?: string;
}

export interface SavedSessionRecord {
  id: string;
  topicId: string | null;
  title: string;
  course: string;
  problem: Record<string, unknown>;
  lessonPlan: Record<string, unknown>;
  boardOps: TimelineBoardOp[];
  transcript: TimelineTranscriptItem[];
  mode: ExamModeType;
  score: number | null;
  durationSeconds: number;
  createdAt: string;
  updatedAt: string;
  syncedToCloud: boolean;
}

export interface SavedAttemptRecord {
  id: string;
  sessionId: string;
  stepId: string;
  verdict: VerifyResponse["verdict"];
  hintsUsed: number;
  attempts: number;
  inkPath?: string | null;
  createdAt: string;
  syncedToCloud: boolean;
}

export interface TopicProgressRecord {
  topicId: string;
  mastery: number;
  attemptsCount: number;
  hintsTotal: number;
  studySeconds: number;
  lastSeen: string;
}

export interface AuthUserSummary {
  id: string;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
}
