import { Behavior, type FunctionDeclaration } from "@google/genai";

export const LIVE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "board_write_text",
    behavior: Behavior.NON_BLOCKING,
    description:
      "Write a heading, step line, side note, or final answer onto the student's paper whiteboard before explaining it in voice.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Text content to write on the board." },
        style: {
          type: "string",
          enum: ["heading", "line", "note", "answer"],
          description: "Visual text block style.",
        },
        color: {
          type: "string",
          enum: ["ink", "red", "green"],
          description: "Optional ink color (ink = AI blue, red = warning/wrong, green = correct).",
        },
      },
      required: ["text", "style"],
    },
  },
  {
    name: "board_write_math",
    behavior: Behavior.NON_BLOCKING,
    description: "Render a KaTeX math formula or equation block on the paper whiteboard.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        latex: { type: "string", description: "LaTeX expression to display." },
      },
      required: ["latex"],
    },
  },
  {
    name: "board_write_code",
    behavior: Behavior.NON_BLOCKING,
    description: "Write a syntax-formatted code or pseudocode block on the paper whiteboard.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        language: { type: "string", description: "Language label, e.g. ts, python, cpp, pseudo." },
        code: { type: "string", description: "Source or pseudocode text." },
        highlightLines: {
          type: "array",
          items: { type: "integer" },
          description: "Optional 1-based line numbers to highlight.",
        },
      },
      required: ["language", "code"],
    },
  },
  {
    name: "board_draw_diagram",
    behavior: Behavior.NON_BLOCKING,
    description:
      "Draw an interactive diagram block on the whiteboard (array, linkedList, tree, graph, stackQueue, table, automaton, callStack, searchTree, neuralNet).",
    parametersJsonSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: [
            "array",
            "linkedList",
            "tree",
            "graph",
            "stackQueue",
            "table",
            "automaton",
            "callStack",
            "searchTree",
            "neuralNet",
          ],
          description: "Diagram component type.",
        },
        spec: {
          type: "object",
          additionalProperties: true,
          description:
            "Initial diagram spec matching the diagram type or trace.initialDiagram.spec.",
        },
      },
      required: ["type", "spec"],
    },
  },
  {
    name: "board_update_diagram",
    behavior: Behavior.NON_BLOCKING,
    description:
      "Animate a deterministic change onto an existing diagram block (such as swap, setPointer, relaxEdge, visit, highlightNode, push, setCell).",
    parametersJsonSchema: {
      type: "object",
      properties: {
        targetId: {
          type: "string",
          description: "The blockId returned by board_draw_diagram.",
        },
        changes: {
          type: "object",
          additionalProperties: true,
          description: "DiagramChange payload (matching frame.boardChanges).",
        },
      },
      required: ["targetId", "changes"],
    },
  },
  {
    name: "board_annotate",
    behavior: Behavior.NON_BLOCKING,
    description:
      "Add a hand-drawn ink annotation (underline, circle, arrow, highlight, strike) on top of an existing board block.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        targetId: { type: "string", description: "Target blockId on the board." },
        kind: {
          type: "string",
          enum: ["underline", "circle", "arrow", "highlight", "strike"],
          description: "Annotation mark kind.",
        },
        note: { type: "string", description: "Optional short margin note." },
        color: {
          type: "string",
          enum: ["ink", "red", "green"],
          description: "Optional ink color (use red when marking a mistake).",
        },
      },
      required: ["targetId", "kind"],
    },
  },
  {
    name: "board_step",
    behavior: Behavior.NON_BLOCKING,
    description: "Write a numbered step marker in the left paper margin with a concise step label.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        index: { type: "integer", description: "1-based step index." },
        label: { type: "string", description: "Short step label." },
      },
      required: ["index", "label"],
    },
  },
  {
    name: "board_new_page",
    behavior: Behavior.NON_BLOCKING,
    description: "Insert a horizontal page break separator on the whiteboard for a new section.",
    parametersJsonSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "run_trace",
    behavior: Behavior.NON_BLOCKING,
    description:
      "Run the deterministic TypeScript trace engine on the client for exact ground-truth algorithm frames, initialDiagram spec, and final result.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description:
            "Registered algorithm name (e.g. dijkstra, bfs, dfs, quickSortLomuto, quickSortHoare, lruPage, fcfs, bellmanFord, aStar).",
        },
        input: {
          type: "object",
          additionalProperties: true,
          description:
            "Algorithm input matching its trace schema (pass {} to use default demo input).",
        },
      },
      required: ["name"],
    },
  },
  {
    name: "open_try_step",
    behavior: Behavior.NON_BLOCKING,
    description:
      "Open a student ink/text workspace zone on the board for a planned step, then wait silently while the student tries it.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        stepId: { type: "string", description: "LessonPlan step ID for this prompt." },
        prompt: {
          type: "string",
          description: "Short prompt instructing the student what to work out on paper.",
        },
      },
      required: ["stepId", "prompt"],
    },
  },
  {
    name: "check_student_step",
    behavior: Behavior.NON_BLOCKING,
    description:
      "Capture the student's ink drawing and/or typed answer and verify it against the expected step using /api/verify.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        stepId: { type: "string", description: "LessonPlan step ID to verify." },
      },
      required: ["stepId"],
    },
  },
  {
    name: "finish_lesson",
    behavior: Behavior.NON_BLOCKING,
    description:
      "Complete the lesson, write the final summary answer box on the board, and wrap up.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Concise final summary or key takeaway." },
      },
      required: ["summary"],
    },
  },
];

export const LIVE_TOOL_NAMES = LIVE_TOOL_DECLARATIONS.map((tool) => tool.name ?? "").filter(
  Boolean,
);
