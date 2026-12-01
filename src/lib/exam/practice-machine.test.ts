import { beforeEach, describe, expect, it } from "vitest";
import { BoardQueue } from "@/lib/board/queue";
import type { VerifyResponse } from "@/lib/gemini/schemas";
import { PacedBoardController } from "@/lib/live/paced-board";
import {
  continuePracticeLoop,
  openPracticeTryStep,
  requestPracticeHint,
  revealPracticeStep,
  submitPracticeStep,
} from "@/lib/live/practice-actions";
import { useBoardStore } from "@/store/board-store";
import { useLiveStore } from "@/store/live-store";
import { useSessionStore } from "@/store/session-store";
import {
  computeOverallSessionScore,
  computeStepScore,
  createInitialPracticeState,
  practiceReducer,
  shouldPromptStep,
} from "./practice-machine";

const CORRECT_VERIFY: VerifyResponse = {
  verdict: "correct",
  transcribedWork: "dist[B] = 2",
  whatsWrong: "",
  hintLadder: ["Nice check.", "Distance updated cleanly.", "dist[B] = 2"],
  nextStep: "Proceed to vertex C.",
};

const WRONG_VERIFY: VerifyResponse = {
  verdict: "incorrect",
  transcribedWork: "dist[B] = 9",
  whatsWrong: "Added wrong edge weight",
  hintLadder: [
    "Nudge: re-check the edge weight from A to B.",
    "Use d[B] = min(inf, d[A] + w(A,B)).",
    "Since d[A] = 0 and w(A,B) = 2, dist[B] = 2.",
  ],
  nextStep: "Update dist[B] = 2.",
};

describe("Practice loop pure state machine", () => {
  it("transitions TEACHING -> TRY_PROMPTED -> STUDENT_WORKING -> CHECKING -> FEEDBACK -> TEACHING on success", () => {
    let s = createInitialPracticeState();
    expect(s.phase).toBe("TEACHING");

    s = practiceReducer(s, {
      type: "OPEN_TRY_STEP",
      stepId: "s1",
      blockId: "try-1",
      prompt: "Find dist[B]",
      expectedStep: "dist[B] = 2",
      now: 1000,
    });
    expect(s.phase).toBe("TRY_PROMPTED");
    expect(s.activeStepId).toBe("s1");

    s = practiceReducer(s, { type: "STUDENT_INPUT_STARTED", now: 2000 });
    expect(s.phase).toBe("STUDENT_WORKING");

    s = practiceReducer(s, { type: "SUBMIT_STEP", now: 4500 });
    expect(s.phase).toBe("CHECKING");
    expect(s.stepMetrics["s1"]?.timeSpentMs).toBe(3500);

    s = practiceReducer(s, { type: "VERIFY_RESULT", result: CORRECT_VERIFY, now: 5000 });
    expect(s.phase).toBe("FEEDBACK");
    expect(s.stepMetrics["s1"]?.attempts).toBe(1);
    expect(s.stepMetrics["s1"]?.hintsUsed).toBe(0);
    expect(s.stepMetrics["s1"]?.score).toBe(100);
    expect(s.stepMetrics["s1"]?.timeSpentMs).toBe(4000);

    s = practiceReducer(s, { type: "CONTINUE", now: 5500 });
    expect(s.phase).toBe("TEACHING");
    expect(s.activePrompt).toBeNull();
  });

  it("escalates hint ladder 1 -> 2 -> 3 -> REVEAL across repeated wrong submissions", () => {
    let s = createInitialPracticeState();
    s = practiceReducer(s, {
      type: "OPEN_TRY_STEP",
      stepId: "s2",
      blockId: "try-2",
      prompt: "Relax C",
      now: 100,
    });

    // Wrong #1 -> HINTING level 1
    s = practiceReducer(s, { type: "SUBMIT_STEP", now: 500 });
    s = practiceReducer(s, { type: "VERIFY_RESULT", result: WRONG_VERIFY, now: 600 });
    expect(s.phase).toBe("HINTING");
    expect(s.hintLevel).toBe(1);
    expect(s.stepMetrics["s2"]?.hintsUsed).toBe(1);

    // Wrong #2 -> HINTING level 2
    s = practiceReducer(s, { type: "STUDENT_INPUT_STARTED", now: 1000 });
    s = practiceReducer(s, { type: "SUBMIT_STEP", now: 1500 });
    s = practiceReducer(s, { type: "VERIFY_RESULT", result: WRONG_VERIFY, now: 1600 });
    expect(s.phase).toBe("HINTING");
    expect(s.hintLevel).toBe(2);
    expect(s.stepMetrics["s2"]?.hintsUsed).toBe(2);

    // Wrong #3 -> HINTING level 3
    s = practiceReducer(s, { type: "SUBMIT_STEP", now: 2000 });
    s = practiceReducer(s, { type: "VERIFY_RESULT", result: WRONG_VERIFY, now: 2100 });
    expect(s.phase).toBe("HINTING");
    expect(s.hintLevel).toBe(3);
    expect(s.stepMetrics["s2"]?.hintsUsed).toBe(3);

    // Wrong #4 -> REVEAL
    s = practiceReducer(s, { type: "SUBMIT_STEP", now: 2500 });
    s = practiceReducer(s, { type: "VERIFY_RESULT", result: WRONG_VERIFY, now: 2600 });
    expect(s.phase).toBe("REVEAL");
    expect(s.hintLevel).toBe(0);
    expect(s.stepMetrics["s2"]?.revealed).toBe(true);
    expect(s.stepMetrics["s2"]?.score).toBe(0);
  });

  it("supports Hint escalation button and Show step jumping straight to REVEAL", () => {
    let s = createInitialPracticeState();
    s = practiceReducer(s, { type: "OPEN_TRY_STEP", stepId: "s3", prompt: "Try", now: 100 });

    s = practiceReducer(s, { type: "REQUEST_HINT", now: 200 });
    expect(s.phase).toBe("HINTING");
    expect(s.hintLevel).toBe(1);

    s = practiceReducer(s, { type: "REQUEST_HINT", now: 300 });
    expect(s.phase).toBe("HINTING");
    expect(s.hintLevel).toBe(2);

    // Show step jumps to REVEAL anytime
    s = practiceReducer(s, { type: "SHOW_STEP", now: 400 });
    expect(s.phase).toBe("REVEAL");
    expect(s.stepMetrics["s3"]?.revealed).toBe(true);
    expect(s.stepMetrics["s3"]?.score).toBe(0);
  });

  it("enforces tryFrequency policies and watch-only mode", () => {
    expect(
      shouldPromptStep({
        stepIndex: 0,
        isKeyStep: false,
        settings: { tryFrequency: "every_step", watchOnly: false },
      }),
    ).toBe(true);

    expect(
      shouldPromptStep({
        stepIndex: 0,
        isKeyStep: false,
        settings: { tryFrequency: "every_2_steps", watchOnly: false },
      }),
    ).toBe(false);
    expect(
      shouldPromptStep({
        stepIndex: 1,
        isKeyStep: false,
        settings: { tryFrequency: "every_2_steps", watchOnly: false },
      }),
    ).toBe(true);

    expect(
      shouldPromptStep({
        stepIndex: 1,
        isKeyStep: false,
        settings: { tryFrequency: "key_steps", watchOnly: false },
      }),
    ).toBe(false);
    expect(
      shouldPromptStep({
        stepIndex: 2,
        isKeyStep: true,
        settings: { tryFrequency: "key_steps", watchOnly: false },
      }),
    ).toBe(true);

    let watchOnly = createInitialPracticeState({ watchOnly: true });
    watchOnly = practiceReducer(watchOnly, {
      type: "OPEN_TRY_STEP",
      stepId: "s4",
      prompt: "Should skip",
    });
    expect(watchOnly.phase).toBe("TEACHING");
    expect(watchOnly.activeStepId).toBeNull();
  });

  it("computes step score and aggregate session score cleanly", () => {
    expect(
      computeStepScore({ attempts: 1, hintsUsed: 0, revealed: false, verdict: "correct" }),
    ).toBe(100);
    expect(
      computeStepScore({ attempts: 2, hintsUsed: 1, revealed: false, verdict: "correct" }),
    ).toBe(75);
    expect(
      computeStepScore({ attempts: 4, hintsUsed: 3, revealed: true, verdict: "incorrect" }),
    ).toBe(0);

    const summary = computeOverallSessionScore({
      a: {
        stepId: "a",
        attempts: 1,
        hintsUsed: 0,
        timeSpentMs: 1000,
        score: 100,
        revealed: false,
        verdict: "correct",
        startedAt: null,
        completedAt: 1000,
      },
      b: {
        stepId: "b",
        attempts: 2,
        hintsUsed: 1,
        timeSpentMs: 2000,
        score: 75,
        revealed: false,
        verdict: "correct",
        startedAt: null,
        completedAt: 3000,
      },
    });
    expect(summary.totalScore).toBe(88);
    expect(summary.completedSteps).toBe(2);
    expect(summary.totalAttempts).toBe(3);
    expect(summary.totalHints).toBe(1);
  });
});

describe("Practice actions integration with board annotations, hints, and reveal", () => {
  beforeEach(() => {
    useBoardStore.getState().reset();
    useLiveStore.getState().resetSessionState();
    useSessionStore.getState().reset({ tryFrequency: "key_steps", watchOnly: false });
    useBoardStore.getState().setReducedMotion(true);
  });

  it("annotates faulty work in red on wrong attempt, accepts retry, and reveals in green on Show step", async () => {
    const queue = new BoardQueue({
      reducedMotion: () => true,
      onOpStart: (op) => useBoardStore.getState().startOp(op),
      onOpComplete: (op) => useBoardStore.getState().completeOp(op.id),
      onReset: () => useBoardStore.getState().reset(),
    });
    const board = new PacedBoardController({ queue, maxPending: 2 });

    const opened = openPracticeTryStep({
      stepId: "step-relax-b",
      blockId: "try-b",
      prompt: "Find dist[B] after relaxing A->B",
      expectedStep: "dist[B] = 2",
      board,
    });
    expect(opened.skipped).toBe(false);
    expect(useSessionStore.getState().phase).toBe("TRY_PROMPTED");

    // 1. Wrong handwritten submission -> red pencil annotation on try-b-work + HINTING L1
    const wrongOutcome = await submitPracticeStep({
      board,
      captureWork: () => ({ pngBase64: "mock_png", typedText: "" }),
      verifyStudentStep: async () => WRONG_VERIFY,
    });
    expect(wrongOutcome.phase).toBe("HINTING");
    expect(wrongOutcome.hintLevel).toBe(1);
    expect(wrongOutcome.annotationId).toBeTruthy();

    const annotations = useBoardStore.getState().annotations;
    expect(annotations).toHaveLength(1);
    expect(annotations[0]?.targetId).toBe("try-b-work");
    expect(annotations[0]?.color).toBe("red");

    // 2. Retry succeeds -> green tick solvedBlockIds + FEEDBACK + score 75 (2 attempts, 1 hint)
    const rightOutcome = await submitPracticeStep({
      board,
      captureWork: () => ({ pngBase64: "mock_png_fixed", typedText: "" }),
      verifyStudentStep: async () => CORRECT_VERIFY,
    });
    expect(rightOutcome.phase).toBe("FEEDBACK");
    expect(useSessionStore.getState().solvedBlockIds["try-b"]).toBe(true);
    expect(useSessionStore.getState().overallScore).toBe(75);

    continuePracticeLoop();
    expect(useSessionStore.getState().phase).toBe("TEACHING");

    // 3. Open next step, ask for hint, then Show step -> green answer block written
    openPracticeTryStep({
      stepId: "step-relax-c",
      blockId: "try-c",
      prompt: "Find dist[C]",
      expectedStep: "dist[C] = 5",
      board,
    });
    requestPracticeHint(board);
    expect(useSessionStore.getState().phase).toBe("HINTING");
    expect(useSessionStore.getState().hintLevel).toBe(1);

    const revealed = revealPracticeStep(board);
    expect(revealed.state.phase).toBe("REVEAL");
    const lastBlock = useBoardStore.getState().blocks.at(-1);
    expect(lastBlock?.kind).toBe("text");
    if (lastBlock?.kind === "text") {
      expect(lastBlock.color).toBe("green");
      expect(lastBlock.style).toBe("answer");
      expect(lastBlock.text).toContain("dist[C] = 5");
    }
  });

  it("skips openPracticeTryStep cleanly when watch-only mode is enabled", () => {
    useSessionStore.getState().setWatchOnly(true);
    const res = openPracticeTryStep({
      stepId: "step-watch",
      prompt: "Should not appear",
    });
    expect(res.skipped).toBe(true);
    expect(useBoardStore.getState().blocks).toHaveLength(0);
    expect(useSessionStore.getState().phase).toBe("TEACHING");
  });
});
