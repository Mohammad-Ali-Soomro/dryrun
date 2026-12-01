import { captureStudentWork, type CapturedStudentWork } from "@/lib/board/capture";
import type { VerifyRequest, VerifyResponse } from "@/lib/gemini/schemas";
import { recordTelemetryMetric } from "@/lib/telemetry/instrumentation";
import { getSharedPacedBoard, type PacedBoardController } from "./paced-board";
import { useLiveStore } from "@/store/live-store";
import { usePersistenceStore } from "@/store/persistence-store";
import { useSessionStore } from "@/store/session-store";
import { useStrokeStore } from "@/store/stroke-store";

let actionIdCounter = 0;

function makeActionId(prefix: string): string {
  actionIdCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${actionIdCounter}`;
}

export async function defaultVerifyStudentWork(req: VerifyRequest): Promise<VerifyResponse> {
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

export interface OpenPracticeTryStepParams {
  stepId: string;
  prompt: string;
  expectedStep?: string | null;
  blockId?: string;
  board?: PacedBoardController;
  markPromptTimestamp?: () => void;
}

export function openPracticeTryStep(params: OpenPracticeTryStepParams): {
  skipped: boolean;
  blockId: string;
  queued: boolean;
  held: boolean;
  pendingCount: number;
} {
  const sessionStore = useSessionStore.getState();
  if (sessionStore.settings.watchOnly || sessionStore.settings.tryFrequency === "watch_only") {
    return {
      skipped: true,
      blockId: params.blockId ?? makeActionId("try"),
      queued: false,
      held: false,
      pendingCount: 0,
    };
  }

  const board = params.board ?? getSharedPacedBoard();
  const tryBlockId = params.blockId ?? makeActionId("try");

  if (params.markPromptTimestamp) {
    params.markPromptTimestamp();
  } else {
    useStrokeStore.getState().markPromptTimestamp();
  }

  const liveStore = useLiveStore.getState();
  const matchedStep = liveStore.lessonPlan?.steps.find((s) => s.id === params.stepId);
  const expectedStep =
    params.expectedStep ?? matchedStep?.expectedStudentStep ?? matchedStep?.goal ?? params.prompt;

  liveStore.openTryStep(params.stepId, params.prompt);

  sessionStore.dispatch({
    type: "OPEN_TRY_STEP",
    stepId: params.stepId,
    blockId: tryBlockId,
    prompt: params.prompt,
    expectedStep,
  });

  const enq = board.enqueue({
    op: "tryStep",
    id: tryBlockId,
    prompt: params.prompt,
  });

  return {
    skipped: false,
    blockId: tryBlockId,
    queued: enq.queued,
    held: enq.held,
    pendingCount: enq.pendingCount,
  };
}

function buildShortFaultNote(result: VerifyResponse): string {
  const source = (result.whatsWrong || result.hintLadder[0] || "Check this step").trim();
  if (source.length <= 36) return source;
  return `${source.slice(0, 33)}...`;
}

export function drawWrongWorkRedAnnotation(params: {
  board: PacedBoardController;
  tryBlockId: string;
  attempt: number;
  note: string;
}): string {
  const annId = makeActionId("red-ann");
  // Target the dashed student work region inside TryStepBlock
  const targetId = `${params.tryBlockId}-work`;
  params.board.enqueue({
    op: "annotate",
    id: annId,
    targetId,
    kind: params.attempt % 2 === 1 ? "circle" : "underline",
    color: "red",
    note: params.note,
  });
  return annId;
}

export function writeRevealAnswerOnBoard(params: {
  board: PacedBoardController;
  revealedText: string;
}): string {
  const revealId = makeActionId("reveal");
  params.board.enqueue({
    op: "text",
    id: revealId,
    text: `Answer: ${params.revealedText}`,
    style: "answer",
    color: "green",
  });
  return revealId;
}

export interface SubmitPracticeStepParams {
  stepId?: string;
  board?: PacedBoardController;
  captureWork?: () => CapturedStudentWork;
  verifyStudentStep?: (req: VerifyRequest) => Promise<VerifyResponse>;
  onVoiceReactionPrompt?: (summary: string) => void;
}

export interface SubmitPracticeStepResult {
  stepId: string;
  attemptNumber: number;
  phase: ReturnType<typeof useSessionStore.getState>["phase"];
  hintLevel: 0 | 1 | 2 | 3;
  hint: string;
  shouldReveal: boolean;
  verifyResult: VerifyResponse;
  annotationId?: string;
  revealBlockId?: string;
}

export async function submitPracticeStep(
  params: SubmitPracticeStepParams = {},
): Promise<SubmitPracticeStepResult> {
  const sessionStore = useSessionStore.getState();
  const liveStore = useLiveStore.getState();
  const board = params.board ?? getSharedPacedBoard();

  const stepId =
    params.stepId ??
    sessionStore.activeStepId ??
    liveStore.activeTryStepId ??
    liveStore.activeStepId ??
    "step-try";
  const tryBlockId = sessionStore.activeTryBlockId ?? stepId;
  const matchedStep = liveStore.lessonPlan?.steps.find((s) => s.id === stepId);
  const expectedStep =
    sessionStore.expectedStep ??
    matchedStep?.expectedStudentStep ??
    matchedStep?.goal ??
    sessionStore.activePrompt ??
    liveStore.activeTryPrompt ??
    "Next step";

  sessionStore.dispatch({ type: "SUBMIT_STEP" });

  const work = params.captureWork ? params.captureWork() : captureStudentWork();

  let verifyResult: VerifyResponse;
  if (!work.pngBase64 && !work.typedText.trim()) {
    verifyResult = {
      verdict: "unreadable",
      transcribedWork: "",
      whatsWrong: "No ink strokes or typed answer found yet.",
      hintLadder: [
        "Board par apna step likhein ya type karein, phir submit karein.",
        "Start by writing the updated value or formula inside the dashed box.",
        expectedStep,
      ],
      nextStep: expectedStep,
    };
  } else {
    const verifyFn = params.verifyStudentStep ?? defaultVerifyStudentWork;
    const verifyStart = typeof performance !== "undefined" ? performance.now() : Date.now();
    verifyResult = await verifyFn({
      lessonPlanStepId: stepId,
      expectedStep,
      ...(work.pngBase64 ? { pngBase64: work.pngBase64 } : {}),
      ...(work.typedText.trim() ? { typedText: work.typedText.trim() } : {}),
      context: liveStore.problemSpec?.question ?? "",
    });
    const verifyElapsed = Math.max(
      1,
      (typeof performance !== "undefined" ? performance.now() : Date.now()) - verifyStart,
    );
    recordTelemetryMetric("verify_latency", verifyElapsed, {
      sessionId: liveStore.problemSpec?.topic ?? null,
      metadata: { stepId, verdict: verifyResult.verdict },
    });
  }

  liveStore.recordVerifyResult(stepId, verifyResult);
  const nextState = sessionStore.dispatch({
    type: "VERIFY_RESULT",
    stepId,
    result: verifyResult,
  });

  const metric = nextState.stepMetrics[stepId];
  const attemptNumber = metric?.attempts ?? 1;

  // Persist step attempt + ink snapshot + weighted mastery update
  void usePersistenceStore.getState().recordAttemptAndMastery({
    sessionId: liveStore.problemSpec?.topic || "active-session",
    topicId: liveStore.problemSpec?.topic ?? null,
    stepId,
    verdict: verifyResult.verdict,
    hintsUsed: metric?.hintsUsed ?? 0,
    attempts: attemptNumber,
    studySecondsDelta: Math.round((metric?.timeSpentMs ?? 0) / 1000),
    pngBase64: work.pngBase64 || undefined,
  });

  let annotationId: string | undefined;
  let revealBlockId: string | undefined;

  if (verifyResult.verdict !== "correct") {
    if (nextState.phase === "HINTING") {
      annotationId = drawWrongWorkRedAnnotation({
        board,
        tryBlockId,
        attempt: attemptNumber,
        note: buildShortFaultNote(verifyResult),
      });
    } else if (nextState.phase === "REVEAL") {
      const revealText = expectedStep || verifyResult.nextStep;
      revealBlockId = writeRevealAnswerOnBoard({
        board,
        revealedText: revealText,
      });
    }
  }

  const hintIdx = nextState.hintLevel > 0 ? nextState.hintLevel - 1 : 0;
  const activeHint =
    nextState.phase === "HINTING"
      ? (verifyResult.hintLadder[hintIdx] ?? verifyResult.hintLadder[0])
      : verifyResult.nextStep;

  params.onVoiceReactionPrompt?.(
    JSON.stringify({
      event: "student_step_checked",
      stepId,
      verdict: verifyResult.verdict,
      phase: nextState.phase,
      hintLevel: nextState.hintLevel,
      hint: activeHint,
      whatsWrong: verifyResult.whatsWrong,
    }),
  );

  return {
    stepId,
    attemptNumber,
    phase: nextState.phase,
    hintLevel: nextState.hintLevel,
    hint: activeHint,
    shouldReveal: nextState.phase === "REVEAL",
    verifyResult,
    annotationId,
    revealBlockId,
  };
}

export function requestPracticeHint(board: PacedBoardController = getSharedPacedBoard()) {
  const sessionStore = useSessionStore.getState();
  const next = sessionStore.dispatch({ type: "REQUEST_HINT" });
  if (next.phase === "REVEAL") {
    const revealText = next.expectedStep ?? next.lastVerifyResult?.nextStep ?? "Step revealed.";
    writeRevealAnswerOnBoard({ board, revealedText: revealText });
  }
  return next;
}

export function revealPracticeStep(board: PacedBoardController = getSharedPacedBoard()) {
  const sessionStore = useSessionStore.getState();
  const next = sessionStore.dispatch({ type: "SHOW_STEP" });
  const revealText = next.expectedStep ?? next.lastVerifyResult?.nextStep ?? "Correct step shown.";
  const revealBlockId = writeRevealAnswerOnBoard({ board, revealedText: revealText });
  return { state: next, revealBlockId };
}

export function continuePracticeLoop() {
  return useSessionStore.getState().dispatch({ type: "CONTINUE" });
}
