import { getSharedPacedBoard, type PacedBoardController } from "./paced-board";
import type { BoardOp } from "@/lib/board/ops";
import { useLiveStore } from "@/store/live-store";

export interface TextTutorTurnResponse {
  urdu: string;
  roman: string;
  english: string;
  boardOps: BoardOp[];
}

export function canUseBrowserTts(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

export function stopBrowserTts(): void {
  if (!canUseBrowserTts()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speechSynthesis teardown errors in restricted browsers.
  }
}

export function speakBrowserTts(
  text: string,
  opts: { enabled?: boolean; lang?: string; onStart?: () => void; onEnd?: () => void } = {},
): boolean {
  if (opts.enabled === false || !text.trim() || !canUseBrowserTts()) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = opts.lang ?? "en-PK";
    utterance.rate = 0.98;
    utterance.onstart = () => opts.onStart?.();
    utterance.onend = () => opts.onEnd?.();
    utterance.onerror = () => opts.onEnd?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    opts.onEnd?.();
    return false;
  }
}

/**
 * Deterministic offline / network-failure fallback when even /api/tutor/turn is unreachable.
 * Keeps the whiteboard animating using the active LessonPlan steps + Trace frames.
 */
export function buildLocalFallbackTutorTurn(question: string): TextTutorTurnResponse {
  const store = useLiveStore.getState();
  const plan = store.lessonPlan;
  const currentIdx = plan
    ? Math.max(
        0,
        plan.steps.findIndex((s) => s.id === store.activeStepId),
      )
    : 0;
  const nextStep = plan ? (plan.steps[currentIdx + 1] ?? plan.steps[currentIdx]) : undefined;
  const noteId = `fallback-${Date.now().toString(36)}`;

  if (nextStep) {
    store.setActiveStepId(nextStep.id);
    const stepOps: BoardOp[] =
      nextStep.boardOps.length > 0
        ? nextStep.boardOps.map((op, i) => ({
            ...op,
            id: `${op.id}-${Date.now().toString(36)}-${i}`,
          }))
        : [
            {
              op: "step",
              id: noteId,
              index: Math.min(plan!.steps.length, currentIdx + 2),
              label: nextStep.goal,
            },
          ];

    return {
      urdu: `جی بالکل — ${nextStep.goal}۔ اب اگلے step پر غور کریں: ${nextStep.spokenOutlineEnglish}`,
      roman: `Jee bilkul — ${nextStep.goal}. Ab aglay step par ghor karein: ${nextStep.spokenOutlineEnglish}`,
      english: `${nextStep.goal}: ${nextStep.spokenOutlineEnglish}`,
      boardOps: stepOps,
    };
  }

  return {
    urdu: `آپ کے سوال "${question}" کے لیے board پر note لکھ دیا گیا ہے۔`,
    roman: `Aap ke sawal "${question}" ke liye board par note likh diya gaya hai.`,
    english: `Added note for "${question}" on the whiteboard.`,
    boardOps: [
      {
        op: "text",
        id: noteId,
        text: `Q: ${question} — Trace step-by-step from the given initial values.`,
        style: "note",
        color: "ink",
      },
    ],
  };
}

/**
 * Execute a typed fallback turn: calls POST /api/tutor/turn (with graceful local fallback
 * if offline), animates board ops via PacedBoardController, updates captions, and speaks via TTS.
 */
export async function runTextFallbackTurn(
  question: string,
  opts: {
    board?: PacedBoardController;
    ttsEnabled?: boolean;
  } = {},
): Promise<TextTutorTurnResponse> {
  const clean = question.trim();
  const store = useLiveStore.getState();
  const board = opts.board ?? getSharedPacedBoard();

  store.appendUserTranscript(clean, true);
  store.setStatus("thinking");

  let result: TextTutorTurnResponse;
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      result = buildLocalFallbackTutorTurn(clean);
    } else {
      const res = await fetch("/api/tutor/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: clean,
          topic: store.problemSpec?.topic ?? "Algorithms",
          currentStepId: store.activeStepId,
          lessonPlanTitle: store.lessonPlan?.title ?? null,
          nextStepGoal:
            store.lessonPlan?.steps.find((s) => s.id !== store.activeStepId)?.goal ?? null,
        }),
      });
      if (!res.ok) {
        result = buildLocalFallbackTutorTurn(clean);
      } else {
        result = (await res.json()) as TextTutorTurnResponse;
      }
    }
  } catch {
    result = buildLocalFallbackTutorTurn(clean);
  }

  for (const op of result.boardOps) {
    board.enqueue(op);
  }

  store.setUrduSubtitle(result.urdu);
  store.setRomanSubtitle(result.roman);
  store.setEnglishSubtitle(result.english);
  store.appendModelTranscript(result.urdu, true);

  const spokenText =
    store.subtitleLanguage === "english" ? result.english : result.roman || result.english;
  const startedTts = speakBrowserTts(spokenText, {
    enabled: opts.ttsEnabled !== false,
    lang: store.subtitleLanguage === "urdu" ? "ur-PK" : "en-US",
    onStart: () => useLiveStore.getState().setStatus("speaking"),
    onEnd: () => {
      const current = useLiveStore.getState().status;
      if (current === "speaking") {
        useLiveStore.getState().setStatus("idle");
      }
    },
  });

  if (!startedTts) {
    store.setStatus("idle");
  }

  return result;
}
