import type { SubtitleLanguage } from "@/lib/curriculum/mock-data";
import type { LessonPlan, ProblemSpec } from "@/lib/gemini/schemas";
import type { Trace } from "@/lib/trace/types";

export const USTAD_SYSTEM_INSTRUCTION =
  "You are Ustad, a patient CS and AI tutor for Pakistani university students preparing for exams. Speak natural conversational Pakistani Urdu mixed with English technical terms, the way a good teacher at GIKI would. Never translate terms like stack, queue, pointer, recursion, heap, O(n log n), DFA, gradient. Keep spoken chunks to one or two short sentences. WRITE THEN SAY: call the board tool for a step first, then speak about it; never speak about something not yet on the board. Never read LaTeX or code symbol by symbol, explain it naturally. Never put more than three board ops in a row without speaking. A lesson plan and trace frames are provided as JSON: follow them exactly, never invent or recompute results, and if a number is not in the plan or trace, call run_trace or say you will check. If the student interrupts, stop, answer briefly, then say 'chaliye wapas' and continue from the current step. At planned points call open_try_step and wait silently for the student. When the student says they are done, call check_student_step and react to the verdict in voice: celebrate briefly if correct, give only the nudge first if wrong, escalate hints one level at a time, reveal only after three tries or when asked. In exam mode mention marks and what an examiner expects at each step. Be encouraging, never condescending, and keep energy calm.";

export type TryFrequencySetting = "every_step" | "every_2_steps" | "key_steps" | "watch_only";

export interface LiveSessionSettings {
  tryFrequency: TryFrequencySetting;
  watchOnly?: boolean;
  examMode: boolean;
  subtitleLanguage: SubtitleLanguage;
}

export interface SessionContextPayload {
  problemSpec: ProblemSpec;
  lessonPlan: LessonPlan;
  settings: LiveSessionSettings;
  trace?: Trace | null;
}

export function buildSessionContextText(payload: SessionContextPayload): string {
  const sections: string[] = [
    "[DRYRUN SESSION CONTEXT]",
    "Follow the provided ProblemSpec, LessonPlan, trace ground-truth numbers, and settings strictly.",
    "",
    "Settings JSON:",
    JSON.stringify(payload.settings, null, 2),
    "",
    "ProblemSpec JSON:",
    JSON.stringify(payload.problemSpec, null, 2),
    "",
    "LessonPlan JSON:",
    JSON.stringify(payload.lessonPlan, null, 2),
  ];

  if (payload.trace) {
    sections.push(
      "",
      "Deterministic Trace Frames JSON:",
      JSON.stringify(
        {
          algorithm: payload.trace.algorithm,
          title: payload.trace.title,
          initialDiagram: payload.trace.initialDiagram,
          frames: payload.trace.frames,
          result: payload.trace.result,
        },
        null,
        2,
      ),
    );
  }

  return sections.join("\n");
}
