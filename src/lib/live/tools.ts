import { FunctionResponseScheduling, type FunctionCall } from "@google/genai";
import { captureStudentWork, type CapturedStudentWork } from "@/lib/board/capture";
import type { AnnotationKind, BoardOp, InkColor, TextStyle } from "@/lib/board/ops";
import type { VerifyRequest, VerifyResponse } from "@/lib/gemini/schemas";
import { getTraceEngine, runTrace } from "@/lib/trace/registry";
import { useLiveStore } from "@/store/live-store";
import { useStrokeStore } from "@/store/stroke-store";
import { getSharedPacedBoard, type PacedBoardController } from "./paced-board";
import { LIVE_TOOL_DECLARATIONS, LIVE_TOOL_NAMES } from "./tool-declarations";

export { LIVE_TOOL_DECLARATIONS, LIVE_TOOL_NAMES };

export interface ToolExecutionContext {
  board?: PacedBoardController;
  captureWork?: () => CapturedStudentWork;
  markPromptTimestamp?: () => void;
  verifyStudentStep?: (req: VerifyRequest) => Promise<VerifyResponse>;
  onImmediateAck?: (ack: {
    callId: string;
    name: string;
    response: Record<string, unknown>;
    scheduling?: FunctionResponseScheduling;
    willContinue?: boolean;
  }) => void;
}

export interface ExecutedToolResult {
  blockId: string;
  response: Record<string, unknown>;
  scheduling: FunctionResponseScheduling;
}

let blockCounter = 0;

function createBlockId(prefix: string): string {
  blockCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${blockCounter}`;
}

function parseFlexibleRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

async function defaultVerifyStudentStep(req: VerifyRequest): Promise<VerifyResponse> {
  const res = await fetch("/api/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  const payload = (await res.json()) as VerifyResponse & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || `Verification failed (${res.status}).`);
  }
  return payload;
}

let lastDrawnDiagramId: string | null = null;

function enqueueBoardOp(
  board: PacedBoardController,
  op: BoardOp,
): { ok: true; blockId: string; queued: boolean; held: boolean; pendingCount: number } {
  const res = board.enqueue(op);
  return {
    ok: true,
    blockId: op.id,
    queued: res.queued,
    held: res.held,
    pendingCount: res.pendingCount,
  };
}

/**
 * Execute one Gemini Live function call against the paced BoardQueue, trace engine,
 * student work capture, and lesson store.
 */
export async function executeLiveToolCall(
  call: FunctionCall,
  context: ToolExecutionContext = {},
): Promise<ExecutedToolResult> {
  const name = call.name || "unknown_tool";
  const args = (call.args ?? {}) as Record<string, unknown>;
  const callId = call.id || `${name}_${Date.now()}`;
  const board = context.board ?? getSharedPacedBoard();
  const liveStore = useLiveStore.getState();

  switch (name) {
    case "board_write_text": {
      const blockId = createBlockId("txt");
      const style = (
        ["heading", "line", "note", "answer"].includes(String(args.style))
          ? String(args.style)
          : "line"
      ) as TextStyle;
      const color = ["ink", "red", "green"].includes(String(args.color))
        ? (String(args.color) as InkColor)
        : undefined;
      const op: BoardOp = {
        op: "text",
        id: blockId,
        text: String(args.text ?? ""),
        style,
        ...(color ? { color } : {}),
      };
      const enqueued = enqueueBoardOp(board, op);
      return {
        blockId,
        response: enqueued,
        scheduling: FunctionResponseScheduling.SILENT,
      };
    }

    case "board_write_math": {
      const blockId = createBlockId("math");
      const op: BoardOp = {
        op: "math",
        id: blockId,
        latex: String(args.latex ?? "x"),
      };
      return {
        blockId,
        response: enqueueBoardOp(board, op),
        scheduling: FunctionResponseScheduling.SILENT,
      };
    }

    case "board_write_code": {
      const blockId = createBlockId("code");
      const highlightLines = Array.isArray(args.highlightLines)
        ? args.highlightLines.filter((n): n is number => typeof n === "number" && n > 0)
        : undefined;
      const op: BoardOp = {
        op: "code",
        id: blockId,
        language: String(args.language ?? "ts"),
        code: String(args.code ?? ""),
        ...(highlightLines && highlightLines.length > 0 ? { highlightLines } : {}),
      };
      return {
        blockId,
        response: enqueueBoardOp(board, op),
        scheduling: FunctionResponseScheduling.SILENT,
      };
    }

    case "board_draw_diagram": {
      const blockId = createBlockId("diag");
      const spec = parseFlexibleRecord(args.spec);
      const type = String(args.type ?? "graph");
      const op: BoardOp = {
        op: "diagram",
        id: blockId,
        type,
        spec,
      };
      lastDrawnDiagramId = blockId;
      return {
        blockId,
        response: { ...enqueueBoardOp(board, op), diagramId: blockId, type },
        scheduling: FunctionResponseScheduling.SILENT,
      };
    }

    case "board_update_diagram": {
      const blockId = createBlockId("dchg");
      const requestedTarget = String(args.targetId ?? "").trim();
      const targetId = requestedTarget || lastDrawnDiagramId || "diagram-1";
      const changes = parseFlexibleRecord(args.changes);
      const op: BoardOp = {
        op: "diagramUpdate",
        id: blockId,
        targetId,
        changes,
      };
      return {
        blockId,
        response: { ...enqueueBoardOp(board, op), targetId },
        scheduling: FunctionResponseScheduling.SILENT,
      };
    }

    case "board_annotate": {
      const blockId = createBlockId("ann");
      const kind = (
        ["underline", "circle", "arrow", "highlight", "strike"].includes(String(args.kind))
          ? String(args.kind)
          : "highlight"
      ) as AnnotationKind;
      const op: BoardOp = {
        op: "annotate",
        id: blockId,
        targetId: String(args.targetId ?? lastDrawnDiagramId ?? "txt-1"),
        kind,
        ...(args.note !== undefined ? { note: String(args.note) } : {}),
      };
      return {
        blockId,
        response: enqueueBoardOp(board, op),
        scheduling: FunctionResponseScheduling.SILENT,
      };
    }

    case "board_step": {
      const blockId = createBlockId("step");
      const index =
        typeof args.index === "number" && Number.isFinite(args.index) && args.index >= 0
          ? Math.floor(args.index)
          : 1;
      const label = String(args.label ?? `Step ${index}`);
      const op: BoardOp = {
        op: "step",
        id: blockId,
        index,
        label,
      };
      liveStore.setActiveStepId(`step-${index}`);
      return {
        blockId,
        response: enqueueBoardOp(board, op),
        scheduling: FunctionResponseScheduling.SILENT,
      };
    }

    case "board_new_page": {
      const blockId = createBlockId("page");
      const op: BoardOp = { op: "pageBreak", id: blockId };
      return {
        blockId,
        response: enqueueBoardOp(board, op),
        scheduling: FunctionResponseScheduling.SILENT,
      };
    }

    case "run_trace": {
      const blockId = createBlockId("trace");
      const algoName = String(args.name ?? "").trim();
      const engine = getTraceEngine(algoName);
      if (!engine) {
        return {
          blockId,
          response: {
            ok: false,
            blockId,
            error: `Unknown trace engine: ${algoName}`,
          },
          scheduling: FunctionResponseScheduling.WHEN_IDLE,
        };
      }
      const rawInput = parseFlexibleRecord(args.input);
      const resolvedInput =
        Object.keys(rawInput).length > 0
          ? rawInput
          : (engine.defaultInput as Record<string, unknown>);
      const trace = runTrace(algoName, resolvedInput);
      liveStore.setActiveTrace(trace);
      return {
        blockId,
        response: {
          ok: true,
          blockId,
          algorithm: trace.algorithm,
          title: trace.title,
          initialDiagram: trace.initialDiagram,
          frames: trace.frames,
          result: trace.result,
        },
        scheduling: FunctionResponseScheduling.WHEN_IDLE,
      };
    }

    case "open_try_step": {
      const blockId = createBlockId("try");
      const stepId = String(args.stepId ?? liveStore.activeStepId ?? "step-try");
      const prompt = String(args.prompt ?? "Try the next step on the paper.");
      if (context.markPromptTimestamp) {
        context.markPromptTimestamp();
      } else {
        useStrokeStore.getState().markPromptTimestamp();
      }
      liveStore.openTryStep(stepId, prompt);
      const op: BoardOp = {
        op: "tryStep",
        id: blockId,
        prompt,
      };
      return {
        blockId,
        response: { ...enqueueBoardOp(board, op), stepId },
        scheduling: FunctionResponseScheduling.SILENT,
      };
    }

    case "check_student_step": {
      const blockId = createBlockId("chk");
      const stepId = String(
        args.stepId ?? liveStore.activeTryStepId ?? liveStore.activeStepId ?? "step-1",
      );

      context.onImmediateAck?.({
        callId,
        name,
        response: { ok: true, blockId, stepId, status: "checking" },
        scheduling: FunctionResponseScheduling.SILENT,
        willContinue: true,
      });

      const work = context.captureWork ? context.captureWork() : captureStudentWork();
      const matchedStep = liveStore.lessonPlan?.steps.find((s) => s.id === stepId);
      const expectedStep =
        matchedStep?.expectedStudentStep ??
        matchedStep?.goal ??
        liveStore.activeTryPrompt ??
        "Next step";

      if (!work.pngBase64 && !work.typedText.trim()) {
        return {
          blockId,
          response: {
            ok: true,
            blockId,
            stepId,
            verdict: "unreadable",
            attemptNumber: liveStore.tryAttemptCount,
            hint: "Student has not written or typed anything on the board yet.",
            shouldReveal: false,
          },
          scheduling: FunctionResponseScheduling.WHEN_IDLE,
        };
      }

      const verifyFn = context.verifyStudentStep ?? defaultVerifyStudentStep;
      const result = await verifyFn({
        lessonPlanStepId: stepId,
        expectedStep,
        ...(work.pngBase64 ? { pngBase64: work.pngBase64 } : {}),
        ...(work.typedText.trim() ? { typedText: work.typedText.trim() } : {}),
        context: liveStore.problemSpec?.question ?? "",
      });

      const attemptNumber = liveStore.recordVerifyResult(stepId, result);
      const hintIndex = Math.min(2, Math.max(0, attemptNumber - 1));
      const escalatedHint = result.hintLadder[hintIndex] ?? result.hintLadder[0];

      return {
        blockId,
        response: {
          ok: true,
          blockId,
          stepId,
          attemptNumber,
          verdict: result.verdict,
          transcribedWork: result.transcribedWork,
          whatsWrong: result.whatsWrong,
          hint: escalatedHint,
          hintLadder: result.hintLadder,
          nextStep: result.nextStep,
          shouldReveal: attemptNumber >= 3,
        },
        scheduling: FunctionResponseScheduling.WHEN_IDLE,
      };
    }

    case "finish_lesson": {
      const blockId = createBlockId("done");
      const summary = String(args.summary ?? "Lesson completed.");
      liveStore.finishLesson(summary);
      const op: BoardOp = {
        op: "text",
        id: blockId,
        text: summary,
        style: "answer",
        color: "green",
      };
      return {
        blockId,
        response: { ...enqueueBoardOp(board, op), summary },
        scheduling: FunctionResponseScheduling.SILENT,
      };
    }

    default: {
      const blockId = createBlockId("tool");
      return {
        blockId,
        response: {
          ok: true,
          blockId,
          tool: name,
          note: "Unrecognized tool logged cleanly.",
        },
        scheduling: FunctionResponseScheduling.SILENT,
      };
    }
  }
}
