import { create } from "zustand";
import type { SubtitleLanguage } from "@/lib/curriculum/mock-data";
import type { LessonPlan, ProblemSpec, VerifyResponse } from "@/lib/gemini/schemas";
import { DEFAULT_LIVE_VOICE, type LiveVoiceName } from "@/lib/live/config";
import type { LiveSessionSettings, TryFrequencySetting } from "@/lib/live/prompt";
import type { Trace } from "@/lib/trace/types";

export type LiveConnectionStatus =
  "idle" | "connecting" | "listening" | "thinking" | "speaking" | "error";

export interface LiveTranscriptEntry {
  id: string;
  role: "user" | "model";
  text: string;
  timestamp: number;
}

export interface LiveToolLogEntry {
  id: string;
  callId: string;
  name: string;
  args: Record<string, unknown>;
  response: Record<string, unknown>;
  timestamp: number;
}

export interface LiveSubtitlesState {
  urdu: string;
  roman: string;
  english: string;
}

export interface LiveStoreState {
  status: LiveConnectionStatus;
  voiceName: LiveVoiceName;
  model: string | null;
  micLevel: number;
  outputLevel: number;
  userTranscript: string;
  modelTranscript: string;
  transcriptHistory: LiveTranscriptEntry[];
  toolLogs: LiveToolLogEntry[];
  ttfaMs: number | null;
  resumptionHandle: string | null;
  reconnectCount: number;
  error: string | null;

  // Subtitle sync
  subtitleLanguage: SubtitleLanguage;
  subtitles: LiveSubtitlesState;

  // Active lesson + interactive try-step state
  problemSpec: ProblemSpec | null;
  lessonPlan: LessonPlan | null;
  activeTrace: Trace | null;
  examMode: boolean;
  tryFrequency: TryFrequencySetting;
  activeStepId: string | null;
  activeTryStepId: string | null;
  activeTryPrompt: string | null;
  tryAttemptCount: number;
  lastVerifyResult: VerifyResponse | null;
  lessonSummary: string | null;

  setStatus: (status: LiveConnectionStatus) => void;
  setVoiceName: (voiceName: LiveVoiceName) => void;
  setModel: (model: string | null) => void;
  setMicLevel: (level: number) => void;
  setOutputLevel: (level: number) => void;
  appendUserTranscript: (text: string, finished?: boolean) => void;
  appendModelTranscript: (text: string, finished?: boolean) => void;
  commitCurrentTranscripts: () => void;
  addToolLog: (entry: Omit<LiveToolLogEntry, "id" | "timestamp">) => void;
  setTtfaMs: (ms: number | null) => void;
  setResumptionHandle: (handle: string | null) => void;
  incrementReconnectCount: () => void;
  setError: (error: string | null) => void;

  setSubtitleLanguage: (lang: SubtitleLanguage) => void;
  setUrduSubtitle: (urdu: string) => void;
  setRomanSubtitle: (roman: string) => void;
  setEnglishSubtitle: (english: string) => void;
  clearSubtitles: () => void;

  setSessionContext: (ctx: {
    problemSpec: ProblemSpec | null;
    lessonPlan: LessonPlan | null;
    trace?: Trace | null;
    settings?: Partial<LiveSessionSettings>;
  }) => void;
  setActiveTrace: (trace: Trace | null) => void;
  setActiveStepId: (stepId: string | null) => void;
  openTryStep: (stepId: string, prompt: string) => void;
  recordVerifyResult: (stepId: string, result: VerifyResponse) => number;
  finishLesson: (summary: string) => void;
  resetSessionState: () => void;
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function mergeFragment(prev: string, incoming: string): string {
  if (!incoming) return prev;
  if (!prev) return incoming;
  if (incoming.startsWith(prev)) return incoming;
  const needsSpace =
    !prev.endsWith(" ") && !incoming.startsWith(" ") && !/^[.,!?;:۔؟)\]]/.test(incoming);
  return needsSpace ? `${prev} ${incoming}` : `${prev}${incoming}`;
}

export const useLiveStore = create<LiveStoreState>((set, get) => ({
  status: "idle",
  voiceName: DEFAULT_LIVE_VOICE,
  model: null,
  micLevel: 0,
  outputLevel: 0,
  userTranscript: "",
  modelTranscript: "",
  transcriptHistory: [],
  toolLogs: [],
  ttfaMs: null,
  resumptionHandle: null,
  reconnectCount: 0,
  error: null,

  subtitleLanguage: "urdu",
  subtitles: { urdu: "", roman: "", english: "" },

  problemSpec: null,
  lessonPlan: null,
  activeTrace: null,
  examMode: false,
  tryFrequency: "key_steps",
  activeStepId: null,
  activeTryStepId: null,
  activeTryPrompt: null,
  tryAttemptCount: 0,
  lastVerifyResult: null,
  lessonSummary: null,

  setStatus: (status) => set({ status }),
  setVoiceName: (voiceName) => set({ voiceName }),
  setModel: (model) => set({ model }),
  setMicLevel: (level) => set({ micLevel: Math.min(1, Math.max(0, level)) }),
  setOutputLevel: (level) => set({ outputLevel: Math.min(1, Math.max(0, level)) }),

  appendUserTranscript: (text, finished = false) =>
    set((state) => {
      const next = mergeFragment(state.userTranscript, text.trim());
      if (!finished || !next) {
        return { userTranscript: next };
      }
      return {
        userTranscript: "",
        transcriptHistory: [
          ...state.transcriptHistory,
          { id: makeId("u"), role: "user", text: next, timestamp: Date.now() },
        ],
      };
    }),

  appendModelTranscript: (text, finished = false) =>
    set((state) => {
      const next = mergeFragment(state.modelTranscript, text.trim());
      if (!finished || !next) {
        return { modelTranscript: next };
      }
      return {
        modelTranscript: "",
        transcriptHistory: [
          ...state.transcriptHistory,
          { id: makeId("m"), role: "model", text: next, timestamp: Date.now() },
        ],
      };
    }),

  commitCurrentTranscripts: () => {
    const { userTranscript, modelTranscript, transcriptHistory } = get();
    const additions: LiveTranscriptEntry[] = [];
    if (userTranscript.trim()) {
      additions.push({
        id: makeId("u"),
        role: "user",
        text: userTranscript.trim(),
        timestamp: Date.now(),
      });
    }
    if (modelTranscript.trim()) {
      additions.push({
        id: makeId("m"),
        role: "model",
        text: modelTranscript.trim(),
        timestamp: Date.now(),
      });
    }
    if (additions.length === 0) return;
    set({
      userTranscript: "",
      modelTranscript: "",
      transcriptHistory: [...transcriptHistory, ...additions],
    });
  },

  addToolLog: (entry) =>
    set((state) => ({
      toolLogs: [
        ...state.toolLogs,
        {
          ...entry,
          id: makeId("tool"),
          timestamp: Date.now(),
        },
      ],
    })),

  setTtfaMs: (ms) => set({ ttfaMs: ms }),
  setResumptionHandle: (handle) => set({ resumptionHandle: handle }),
  incrementReconnectCount: () => set((state) => ({ reconnectCount: state.reconnectCount + 1 })),
  setError: (error) => set({ error, status: error ? "error" : get().status }),

  setSubtitleLanguage: (subtitleLanguage) => set({ subtitleLanguage }),
  setUrduSubtitle: (urdu) => set((state) => ({ subtitles: { ...state.subtitles, urdu } })),
  setRomanSubtitle: (roman) => set((state) => ({ subtitles: { ...state.subtitles, roman } })),
  setEnglishSubtitle: (english) => set((state) => ({ subtitles: { ...state.subtitles, english } })),
  clearSubtitles: () => set({ subtitles: { urdu: "", roman: "", english: "" } }),

  setSessionContext: ({ problemSpec, lessonPlan, trace, settings }) =>
    set((state) => ({
      problemSpec,
      lessonPlan,
      activeTrace: trace ?? state.activeTrace,
      examMode: settings?.examMode ?? state.examMode,
      tryFrequency: settings?.tryFrequency ?? state.tryFrequency,
      subtitleLanguage: settings?.subtitleLanguage ?? state.subtitleLanguage,
      activeStepId: lessonPlan?.steps[0]?.id ?? null,
      subtitles: {
        ...state.subtitles,
        english: lessonPlan?.steps[0]?.spokenOutlineEnglish ?? state.subtitles.english,
      },
    })),

  setActiveTrace: (activeTrace) => set({ activeTrace }),
  setActiveStepId: (stepId) => {
    const plan = get().lessonPlan;
    const matchedStep = plan?.steps.find((s) => s.id === stepId);
    set((state) => ({
      activeStepId: stepId,
      subtitles: matchedStep
        ? { ...state.subtitles, english: matchedStep.spokenOutlineEnglish }
        : state.subtitles,
    }));
  },

  openTryStep: (stepId, prompt) =>
    set((state) => ({
      activeTryStepId: stepId,
      activeTryPrompt: prompt,
      activeStepId: stepId,
      tryAttemptCount: state.activeTryStepId === stepId ? state.tryAttemptCount : 0,
      lastVerifyResult: state.activeTryStepId === stepId ? state.lastVerifyResult : null,
    })),

  recordVerifyResult: (stepId, result) => {
    const state = get();
    const attempt = state.activeTryStepId === stepId ? state.tryAttemptCount + 1 : 1;
    set({
      activeTryStepId: stepId,
      tryAttemptCount: attempt,
      lastVerifyResult: result,
    });
    return attempt;
  },

  finishLesson: (summary) =>
    set({
      lessonSummary: summary,
      activeTryStepId: null,
      activeTryPrompt: null,
    }),

  resetSessionState: () =>
    set({
      status: "idle",
      micLevel: 0,
      outputLevel: 0,
      userTranscript: "",
      modelTranscript: "",
      transcriptHistory: [],
      toolLogs: [],
      ttfaMs: null,
      resumptionHandle: null,
      reconnectCount: 0,
      error: null,
      subtitles: { urdu: "", roman: "", english: "" },
      activeTryStepId: null,
      activeTryPrompt: null,
      tryAttemptCount: 0,
      lastVerifyResult: null,
      lessonSummary: null,
    }),
}));
