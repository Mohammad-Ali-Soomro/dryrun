import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { VerifyResponse } from "@/lib/gemini/schemas";
import {
  fetchRemoteDashboardData,
  getCurrentSupabaseUser,
  uploadInkSnapshot,
  upsertRemoteAttempt,
  upsertRemoteProgress,
  upsertRemoteSession,
} from "@/lib/supabase/client";
import { computeMasteryUpdate } from "@/lib/supabase/mastery";
import type {
  AuthUserSummary,
  SavedAttemptRecord,
  SavedSessionRecord,
  TopicProgressRecord,
} from "@/lib/supabase/types";

export const AUTOSAVE_DEBOUNCE_MS = 3000;

export interface PersistenceStoreState {
  user: AuthUserSummary | null;
  sessions: SavedSessionRecord[];
  attempts: SavedAttemptRecord[];
  progress: TopicProgressRecord[];
  studyDates: string[];
  totalStudySeconds: number;
  lastSyncedAt: string | null;
  importDismissed: boolean;
  importInProgress: boolean;

  setUser: (user: AuthUserSummary | null) => void;
  refreshAuthAndCloud: () => Promise<void>;
  saveSessionSnapshot: (session: SavedSessionRecord) => Promise<void>;
  recordAttemptAndMastery: (params: {
    sessionId: string;
    topicId: string | null;
    stepId: string;
    verdict: VerifyResponse["verdict"];
    hintsUsed: number;
    attempts: number;
    studySecondsDelta?: number;
    pngBase64?: string;
  }) => Promise<SavedAttemptRecord>;
  getPendingGuestCount: () => number;
  importGuestDataToAccount: () => Promise<number>;
  dismissGuestImport: () => void;
  getSessionById: (id: string) => SavedSessionRecord | undefined;
  clearAllLocal: () => void;
}

const memoryStorage: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let pendingSession: SavedSessionRecord | null = null;

export function scheduleIncrementalSessionSave(
  session: SavedSessionRecord,
  delayMs = AUTOSAVE_DEBOUNCE_MS,
): void {
  pendingSession = session;
  if (pendingTimer !== null) {
    clearTimeout(pendingTimer);
  }
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    if (pendingSession) {
      const toSave = pendingSession;
      pendingSession = null;
      void usePersistenceStore.getState().saveSessionSnapshot(toSave);
    }
  }, delayMs);
}

export function flushPendingSessionSave(): void {
  if (pendingTimer !== null) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  if (pendingSession) {
    const toSave = pendingSession;
    pendingSession = null;
    void usePersistenceStore.getState().saveSessionSnapshot(toSave);
  }
}

export const usePersistenceStore = create<PersistenceStoreState>()(
  persist(
    (set, get) => ({
      user: null,
      sessions: [],
      attempts: [],
      progress: [],
      studyDates: [],
      totalStudySeconds: 0,
      lastSyncedAt: null,
      importDismissed: false,
      importInProgress: false,

      setUser: (user) => set({ user }),

      refreshAuthAndCloud: async () => {
        const user = await getCurrentSupabaseUser();
        set({ user });
        if (!user) return;
        const cloud = await fetchRemoteDashboardData();
        if (!cloud) return;

        // Merge cloud sessions & progress cleanly with unsynced local guest items
        const localUnsynced = get().sessions.filter((s) => !s.syncedToCloud);
        const mergedMap = new Map<string, SavedSessionRecord>();
        for (const s of cloud.sessions) mergedMap.set(s.id, s);
        for (const s of localUnsynced) {
          if (!mergedMap.has(s.id)) mergedMap.set(s.id, s);
        }

        const progMap = new Map<string, TopicProgressRecord>();
        for (const p of get().progress) progMap.set(p.topicId, p);
        for (const p of cloud.progress) progMap.set(p.topicId, p);

        set({
          sessions: [...mergedMap.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
          progress: [...progMap.values()],
          lastSyncedAt: new Date().toISOString(),
        });
      },

      saveSessionSnapshot: async (session) => {
        const todayKey = new Date().toISOString().slice(0, 10);
        const user = get().user;

        const existing = get().sessions.find((s) => s.id === session.id);
        const deltaSec = Math.max(0, session.durationSeconds - (existing?.durationSeconds ?? 0));

        const nextRecord: SavedSessionRecord = {
          ...session,
          updatedAt: new Date().toISOString(),
          syncedToCloud: false,
        };

        set((state) => {
          const rest = state.sessions.filter((s) => s.id !== session.id);
          const dates = state.studyDates.includes(todayKey)
            ? state.studyDates
            : [...state.studyDates, todayKey];
          return {
            sessions: [nextRecord, ...rest].slice(0, 60),
            studyDates: dates,
            totalStudySeconds: state.totalStudySeconds + deltaSec,
          };
        });

        if (user) {
          const ok = await upsertRemoteSession(user.id, nextRecord);
          if (ok) {
            set((state) => ({
              sessions: state.sessions.map((s) =>
                s.id === nextRecord.id ? { ...s, syncedToCloud: true } : s,
              ),
              lastSyncedAt: new Date().toISOString(),
            }));
          }
        }
      },

      recordAttemptAndMastery: async ({
        sessionId,
        topicId,
        stepId,
        verdict,
        hintsUsed,
        attempts,
        studySecondsDelta = 0,
        pngBase64,
      }) => {
        const nowIso = new Date().toISOString();
        const todayKey = nowIso.slice(0, 10);
        const user = get().user;

        let inkPath: string | null = null;
        if (user && pngBase64) {
          inkPath = await uploadInkSnapshot({
            userId: user.id,
            sessionId,
            stepId,
            pngBase64,
          });
        }

        const attemptRecord: SavedAttemptRecord = {
          id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          sessionId,
          stepId,
          verdict,
          hintsUsed,
          attempts,
          inkPath,
          createdAt: nowIso,
          syncedToCloud: false,
        };

        let updatedProgress: TopicProgressRecord | null = null;

        set((state) => {
          const dates = state.studyDates.includes(todayKey)
            ? state.studyDates
            : [...state.studyDates, todayKey];

          let nextProgressList = state.progress;
          if (topicId) {
            const prevProg = state.progress.find((p) => p.topicId === topicId);
            const nextMastery = computeMasteryUpdate({
              previousMastery: prevProg?.mastery ?? 0,
              lastSeenIso: prevProg?.lastSeen ?? null,
              verdict,
              hintsUsed,
              attempts,
            });
            updatedProgress = {
              topicId,
              mastery: nextMastery,
              attemptsCount: (prevProg?.attemptsCount ?? 0) + 1,
              hintsTotal: (prevProg?.hintsTotal ?? 0) + hintsUsed,
              studySeconds: (prevProg?.studySeconds ?? 0) + studySecondsDelta,
              lastSeen: nowIso,
            };
            nextProgressList = [
              updatedProgress,
              ...state.progress.filter((p) => p.topicId !== topicId),
            ];
          }

          return {
            attempts: [attemptRecord, ...state.attempts].slice(0, 200),
            progress: nextProgressList,
            studyDates: dates,
            totalStudySeconds: state.totalStudySeconds + studySecondsDelta,
          };
        });

        if (user) {
          const okAtt = await upsertRemoteAttempt(user.id, attemptRecord);
          if (updatedProgress) {
            await upsertRemoteProgress(user.id, updatedProgress);
          }
          if (okAtt) {
            set((state) => ({
              attempts: state.attempts.map((a) =>
                a.id === attemptRecord.id ? { ...a, syncedToCloud: true } : a,
              ),
              lastSyncedAt: new Date().toISOString(),
            }));
          }
        }

        return attemptRecord;
      },

      getPendingGuestCount: () => {
        const state = get();
        if (!state.user || state.importDismissed) return 0;
        const unsyncedSessions = state.sessions.filter((s) => !s.syncedToCloud).length;
        const unsyncedAttempts = state.attempts.filter((a) => !a.syncedToCloud).length;
        return unsyncedSessions + unsyncedAttempts;
      },

      importGuestDataToAccount: async () => {
        const state = get();
        if (!state.user) return 0;
        set({ importInProgress: true });

        let importedCount = 0;
        try {
          for (const sess of state.sessions.filter((s) => !s.syncedToCloud)) {
            const ok = await upsertRemoteSession(state.user.id, sess);
            if (ok) importedCount += 1;
          }
          for (const att of state.attempts.filter((a) => !a.syncedToCloud)) {
            await upsertRemoteAttempt(state.user.id, att);
          }
          for (const prog of state.progress) {
            await upsertRemoteProgress(state.user.id, prog);
          }

          set((curr) => ({
            sessions: curr.sessions.map((s) => ({ ...s, syncedToCloud: true })),
            attempts: curr.attempts.map((a) => ({ ...a, syncedToCloud: true })),
            importInProgress: false,
            importDismissed: false,
            lastSyncedAt: new Date().toISOString(),
          }));
        } finally {
          set({ importInProgress: false });
        }

        return importedCount;
      },

      dismissGuestImport: () => set({ importDismissed: true }),

      getSessionById: (id) => get().sessions.find((s) => s.id === id),

      clearAllLocal: () =>
        set({
          sessions: [],
          attempts: [],
          progress: [],
          studyDates: [],
          totalStudySeconds: 0,
          importDismissed: false,
        }),
    }),
    {
      name: "dryrun-persistence:v1",
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? window.localStorage : memoryStorage,
      ),
      partialize: (state) => ({
        sessions: state.sessions,
        attempts: state.attempts,
        progress: state.progress,
        studyDates: state.studyDates,
        totalStudySeconds: state.totalStudySeconds,
        importDismissed: state.importDismissed,
      }),
    },
  ),
);
