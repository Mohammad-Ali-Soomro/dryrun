import { create } from "zustand";
import type { StudentStroke } from "@/lib/board/strokes";

export type StudentTool = "pen" | "eraser" | "text";

export const STUDENT_INK_COLORS = [
  { id: "student-ink", label: "Black Ink", hex: "#111827" },
  { id: "ai-ink", label: "Blue Ink", hex: "#1F3A8A" },
  { id: "wrong", label: "Red Ink", hex: "#DC2626" },
] as const;

export type StudentInkColor = (typeof STUDENT_INK_COLORS)[number]["hex"];

export interface StrokeStoreState {
  strokes: StudentStroke[];
  past: StudentStroke[][];
  future: StudentStroke[][];
  activeTool: StudentTool;
  activeColor: StudentInkColor;
  strokeWidth: number;
  freeDraw: boolean;
  typedAnswer: string;
  typedFallbackOpen: boolean;
  lastPromptAt: number;

  setTool: (tool: StudentTool) => void;
  setColor: (color: StudentInkColor) => void;
  setStrokeWidth: (width: number) => void;
  setFreeDraw: (enabled: boolean) => void;
  toggleFreeDraw: () => void;
  setTypedAnswer: (text: string) => void;
  setTypedFallbackOpen: (open: boolean) => void;
  markPromptTimestamp: (ts?: number) => void;

  addStroke: (stroke: StudentStroke) => void;
  eraseStroke: (id: string) => void;
  undo: () => void;
  redo: () => void;
  clearStrokes: () => void;
  reset: () => void;
}

export const useStrokeStore = create<StrokeStoreState>((set) => ({
  strokes: [],
  past: [],
  future: [],
  activeTool: "pen",
  activeColor: "#111827",
  strokeWidth: 3.5,
  freeDraw: false,
  typedAnswer: "",
  typedFallbackOpen: false,
  lastPromptAt: 0,

  setTool: (activeTool) =>
    set((state) => ({
      activeTool,
      typedFallbackOpen: activeTool === "text" ? true : state.typedFallbackOpen,
    })),

  setColor: (activeColor) => set({ activeColor }),
  setStrokeWidth: (strokeWidth) => set({ strokeWidth }),
  setFreeDraw: (freeDraw) => set({ freeDraw }),
  toggleFreeDraw: () => set((state) => ({ freeDraw: !state.freeDraw })),
  setTypedAnswer: (typedAnswer) => set({ typedAnswer }),
  setTypedFallbackOpen: (typedFallbackOpen) => set({ typedFallbackOpen }),
  markPromptTimestamp: (ts) => set({ lastPromptAt: ts ?? Date.now() }),

  addStroke: (stroke) =>
    set((state) => ({
      past: [...state.past, state.strokes],
      strokes: [...state.strokes, stroke],
      future: [],
    })),

  eraseStroke: (id) =>
    set((state) => {
      if (!state.strokes.some((s) => s.id === id)) {
        return state;
      }
      return {
        past: [...state.past, state.strokes],
        strokes: state.strokes.filter((s) => s.id !== id),
        future: [],
      };
    }),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1]!;
      return {
        past: state.past.slice(0, -1),
        strokes: previous,
        future: [state.strokes, ...state.future],
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      const next = state.future[0]!;
      return {
        past: [...state.past, state.strokes],
        strokes: next,
        future: state.future.slice(1),
      };
    }),

  clearStrokes: () =>
    set((state) => ({
      past: state.strokes.length > 0 ? [...state.past, state.strokes] : state.past,
      strokes: [],
      future: [],
    })),

  reset: () =>
    set({
      strokes: [],
      past: [],
      future: [],
      activeTool: "pen",
      activeColor: "#111827",
      strokeWidth: 3.5,
      freeDraw: false,
      typedAnswer: "",
      typedFallbackOpen: false,
      lastPromptAt: 0,
    }),
}));
