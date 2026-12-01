import { Type, type FunctionDeclaration } from "@google/genai";

/**
 * Function declarations exposed to Gemini Live for whiteboard narration,
 * deterministic algorithm traces, and interactive student step checks.
 * Full execution handlers are wired in the tutor brain orchestration layer;
 * during /dev/live standalone voice sessions, calls are logged and acked.
 */
export const LIVE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "write_board_ops",
    description:
      "Append typed whiteboard operations (text, math, code, diagram, diagramUpdate, annotate, step, pageBreak) onto the student's shared paper board.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        ops: {
          type: Type.ARRAY,
          description: "Ordered list of JSON BoardOp objects to enqueue on the whiteboard.",
          items: {
            type: Type.OBJECT,
            properties: {
              op: {
                type: Type.STRING,
                description:
                  "Operation type (text, math, code, diagram, diagramUpdate, annotate, step, pageBreak).",
              },
              id: { type: Type.STRING, description: "Unique operation ID." },
            },
            required: ["op", "id"],
          },
        },
        paceMs: {
          type: Type.INTEGER,
          description: "Optional delay between operations in milliseconds.",
        },
      },
      required: ["ops"],
    },
  },
  {
    name: "run_trace",
    description:
      "Execute a deterministic TypeScript algorithm trace engine for exact ground-truth frames and diagram updates.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        algorithm: {
          type: Type.STRING,
          description:
            "Registered trace algorithm name (e.g., dijkstra, bfs, quick_sort, lru_page, fcfs).",
        },
        inputJson: {
          type: Type.STRING,
          description: "JSON-encoded input payload matching the algorithm's zod schema.",
        },
      },
      required: ["algorithm", "inputJson"],
    },
  },
  {
    name: "prompt_student_step",
    description:
      "Create an interactive student drawing/typing zone on the whiteboard and pause so the student can attempt the next step.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        stepId: {
          type: Type.STRING,
          description: "Lesson plan step ID associated with this prompt.",
        },
        prompt: {
          type: Type.STRING,
          description: "Short prompt asking the student to work out the next step on the paper.",
        },
        hint: {
          type: Type.STRING,
          description: "Optional micro-hint if the student asks for help.",
        },
      },
      required: ["stepId", "prompt"],
    },
  },
  {
    name: "verify_student_work",
    description:
      "Verify the student's handwritten canvas snapshot and/or typed answer against the expected step using the grading endpoint.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        lessonPlanStepId: {
          type: Type.STRING,
          description: "Current lesson step ID being checked.",
        },
        includeCanvasSnapshot: {
          type: Type.BOOLEAN,
          description: "Whether to capture the latest student ink strokes as PNG for inspection.",
        },
      },
      required: ["lessonPlanStepId"],
    },
  },
  {
    name: "advance_lesson_step",
    description: "Mark the current lesson step complete and advance the step tracker in the UI.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        completedStepId: {
          type: Type.STRING,
          description: "ID of the completed step.",
        },
        nextStepId: {
          type: Type.STRING,
          description: "Optional ID of the next step to highlight.",
        },
      },
      required: ["completedStepId"],
    },
  },
];

export const LIVE_TOOL_NAMES = LIVE_TOOL_DECLARATIONS.map((tool) => tool.name ?? "").filter(
  Boolean,
);
