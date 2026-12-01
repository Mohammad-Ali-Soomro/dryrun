import { Behavior, type LiveCallbacks, type LiveServerMessage, type Session } from "@google/genai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardQueue } from "@/lib/board/queue";
import type { LessonPlan, ProblemSpec, VerifyRequest, VerifyResponse } from "@/lib/gemini/schemas";
import { getTraceEngine, runTrace } from "@/lib/trace/registry";
import { createStoreBoardQueue, useBoardStore } from "@/store/board-store";
import { useLiveStore } from "@/store/live-store";
import { LiveSession } from "./LiveSession";
import { PacedBoardController } from "./paced-board";
import { buildSessionContextText, USTAD_SYSTEM_INSTRUCTION } from "./prompt";
import { SubtitleTransliterator } from "./subtitles";
import { executeLiveToolCall, LIVE_TOOL_DECLARATIONS, LIVE_TOOL_NAMES } from "./tools";

function createScriptableLiveHarness(options?: {
  onSendToolResponse?: (payload: unknown) => void;
  onSendClientContent?: (payload: unknown) => void;
  transliterateBatch?: (sentences: string[]) => Promise<string[]>;
  verifyStudentStep?: (req: VerifyRequest) => Promise<VerifyResponse>;
  captureWork?: () => { pngBase64: string; typedText: string };
  boardController?: PacedBoardController;
}) {
  let capturedCallbacks: LiveCallbacks | null = null;
  const sentClientContents: unknown[] = [];
  const sentToolResponses: unknown[] = [];

  const mockSession = {
    sendClientContent: vi.fn((payload) => {
      sentClientContents.push(payload);
      options?.onSendClientContent?.(payload);
    }),
    sendRealtimeInput: vi.fn(),
    sendToolResponse: vi.fn((payload) => {
      sentToolResponses.push(payload);
      options?.onSendToolResponse?.(payload);
    }),
    close: vi.fn(),
  } as unknown as Session;

  const transliterator = new SubtitleTransliterator({
    transliterateBatch:
      options?.transliterateBatch ?? (async (sentences) => sentences.map((s) => `roman(${s})`)),
  });

  const live = new LiveSession({
    voiceName: "Charon",
    boardController: options?.boardController,
    subtitleTransliterator: transliterator,
    verifyStudentStep: options?.verifyStudentStep
      ? (req) => options.verifyStudentStep!(req)
      : undefined,
    captureWork: options?.captureWork,
    fetchToken: async ({ voiceName }) => ({
      token: "ephemeral-scripted-token",
      model: "gemini-3.8-live",
      voiceName,
      expireTime: "2026-12-01T14:00:00.000Z",
      newSessionExpireTime: "2026-12-01T13:31:00.000Z",
    }),
    connectSdk: async ({ callbacks }) => {
      capturedCallbacks = callbacks;
      return mockSession;
    },
  });

  async function emitServer(msg: LiveServerMessage) {
    await live.handleServerMessage(msg);
  }

  return {
    live,
    mockSession,
    sentClientContents,
    sentToolResponses,
    transliterator,
    getCallbacks: () => capturedCallbacks,
    emitServer,
  };
}

describe("Ustad prompt, NON_BLOCKING tool declarations, and session injection", () => {
  it("declares all 12 required board/trace/student tools with NON_BLOCKING behavior", () => {
    expect(LIVE_TOOL_NAMES).toEqual([
      "board_write_text",
      "board_write_math",
      "board_write_code",
      "board_draw_diagram",
      "board_update_diagram",
      "board_annotate",
      "board_step",
      "board_new_page",
      "run_trace",
      "open_try_step",
      "check_student_step",
      "finish_lesson",
    ]);

    for (const decl of LIVE_TOOL_DECLARATIONS) {
      expect(decl.behavior).toBe(Behavior.NON_BLOCKING);
    }
  });

  it("includes exact Ustad tutor rules in system prompt and formats session context", () => {
    expect(USTAD_SYSTEM_INSTRUCTION).toContain("WRITE THEN SAY");
    expect(USTAD_SYSTEM_INSTRUCTION).toContain("chaliye wapas");
    expect(USTAD_SYSTEM_INSTRUCTION).toContain("Never put more than three board ops in a row");
    expect(USTAD_SYSTEM_INSTRUCTION).toContain("GIKI");

    const problemSpec: ProblemSpec = {
      subject: "Algorithms",
      topic: "Dijkstra",
      question: "Find shortest path from A",
      marks: 10,
      givens: ["Weighted graph"],
      kind: "trace",
      suggestedTrace: { name: "dijkstra", input: {} },
    };
    const lessonPlan: LessonPlan = {
      title: "Dijkstra Trace",
      steps: [
        {
          id: "step-1",
          goal: "Initialize dist[A]=0",
          boardOps: [{ op: "text", id: "t1", text: "dist[A]=0", style: "line" }],
          spokenOutlineEnglish: "Set source distance to zero.",
          expectedStudentStep: null,
          commonMistakes: ["Initializing source to infinity"],
          marks: 2,
        },
      ],
      finalAnswer: "dist[D]=5",
      examTips: ["Show distance array at each step."],
    };

    const text = buildSessionContextText({
      problemSpec,
      lessonPlan,
      settings: { tryFrequency: "key_steps", examMode: true, subtitleLanguage: "urdu" },
    });
    expect(text).toContain("ProblemSpec JSON:");
    expect(text).toContain("LessonPlan JSON:");
    expect(text).toContain('"examMode": true');
    expect(text).toContain('"tryFrequency": "key_steps"');
  });
});

describe("PacedBoardController backpressure and interruption completion", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useBoardStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("holds further ops when more than 2 are pending and drains in FIFO order", async () => {
    const queue = new BoardQueue({
      minGapMs: 50,
      getOpDurationMs: () => 200,
      onOpStart: (op) => useBoardStore.getState().startOp(op),
      onOpComplete: (op) => useBoardStore.getState().completeOp(op.id),
      onReset: () => useBoardStore.getState().reset(),
    });
    const controller = new PacedBoardController({ queue, maxPending: 2 });

    // Op 1 starts animating immediately (activeOp=1, pendingCount=0)
    const r1 = controller.enqueue({ op: "text", id: "b1", text: "Step 1", style: "line" });
    // Ops 2 and 3 queue up (pendingCount reaches 2)
    const r2 = controller.enqueue({ op: "text", id: "b2", text: "Step 2", style: "line" });
    const r3 = controller.enqueue({ op: "text", id: "b3", text: "Step 3", style: "line" });
    // Ops 4 and 5 exceed 2 pending -> held back in controller buffer
    const r4 = controller.enqueue({ op: "text", id: "b4", text: "Step 4", style: "line" });
    const r5 = controller.enqueue({ op: "text", id: "b5", text: "Step 5", style: "line" });

    expect(r1.held).toBe(false);
    expect(r2.held).toBe(false);
    expect(r3.held).toBe(false);
    expect(r4.held).toBe(true);
    expect(r5.held).toBe(true);
    expect(controller.pendingCount).toBe(2);
    expect(controller.heldCount).toBe(2);
    expect(useBoardStore.getState().blocks.map((b) => b.id)).toEqual(["b1"]);

    // Advance past op1 (200ms) + gap (50ms) -> op2 starts and op4 promotes from held into queue
    await vi.advanceTimersByTimeAsync(250);
    expect(useBoardStore.getState().completedOpIds["b1"]).toBe(true);
    expect(useBoardStore.getState().activeOpId).toBe("b2");
    expect(controller.heldCount).toBe(1);

    // Advance remaining ops to finish b2, b3, b4, b5 in exact order
    await vi.advanceTimersByTimeAsync(1500);
    expect(useBoardStore.getState().blocks.map((b) => b.id)).toEqual([
      "b1",
      "b2",
      "b3",
      "b4",
      "b5",
    ]);
    expect(controller.heldCount).toBe(0);
    expect(controller.pendingCount).toBe(0);
  });

  it("marks currently animating op complete immediately on interrupt()", async () => {
    const queue = new BoardQueue({
      minGapMs: 50,
      getOpDurationMs: () => 800,
      onOpStart: (op) => useBoardStore.getState().startOp(op),
      onOpComplete: (op) => useBoardStore.getState().completeOp(op.id),
      onReset: () => useBoardStore.getState().reset(),
    });
    const controller = new PacedBoardController({ queue, maxPending: 2 });

    controller.enqueue({ op: "text", id: "op-active", text: "Long line", style: "line" });
    controller.enqueue({ op: "text", id: "op-next", text: "Next line", style: "line" });

    expect(useBoardStore.getState().activeOpId).toBe("op-active");
    expect(useBoardStore.getState().completedOpIds["op-active"]).toBeUndefined();

    const finished = controller.interrupt();
    expect(finished?.id).toBe("op-active");
    expect(useBoardStore.getState().completedOpIds["op-active"]).toBe(true);
    expect(useBoardStore.getState().activeOpId).toBeNull();
  });
});

describe("SubtitleTransliterator sentence batching", () => {
  it("streams Urdu immediately and batches only completed sentences to /api/transliterate", async () => {
    useLiveStore.getState().resetSessionState();
    const batches: string[][] = [];
    const sub = new SubtitleTransliterator({
      transliterateBatch: async (sentences) => {
        batches.push(sentences);
        return sentences.map((s) =>
          s.includes("پہلے")
            ? "Pehle source node A ko 0 set karte hain."
            : "Ab neighbors ko relax karein.",
        );
      },
    });

    // Incomplete Urdu sentence -> sets Urdu RTL immediately without calling transliterate API yet
    sub.pushFragment("پہلے source node A کو");
    expect(useLiveStore.getState().subtitles.urdu).toBe("پہلے source node A کو");
    expect(batches).toHaveLength(0);

    // Sentence boundary (۔) arrives -> batches sentence 1
    sub.pushFragment("0 set کرتے ہیں۔ اب neighbors");
    await sub.flushPending();

    expect(useLiveStore.getState().subtitles.urdu).toBe(
      "پہلے source node A کو 0 set کرتے ہیں۔ اب neighbors",
    );
    expect(batches.length).toBeGreaterThanOrEqual(1);
    expect(batches[0]?.[0]).toContain("پہلے");
    expect(useLiveStore.getState().subtitles.roman).toContain(
      "Pehle source node A ko 0 set karte hain.",
    );
  });
});

describe("Scripted fake Live server: 'Dijkstra samjhao' voice-to-board sync", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useBoardStore.getState().reset();
    useLiveStore.getState().resetSessionState();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes graph, animates relaxations in order, runs student try/check, and marks active op complete on barge-in", async () => {
    const queue = createStoreBoardQueue();
    const controller = new PacedBoardController({ queue, maxPending: 2 });
    const transliterateCalls: string[][] = [];

    const harness = createScriptableLiveHarness({
      boardController: controller,
      transliterateBatch: async (sentences) => {
        transliterateCalls.push(sentences);
        return sentences.map((s) => `Roman[${s}]`);
      },
      captureWork: () => ({ pngBase64: "", typedText: "dist[B] = 4" }),
      verifyStudentStep: async (req) => ({
        verdict: "correct",
        transcribedWork: req.typedText ?? "",
        whatsWrong: "",
        hintLadder: ["Good edge check.", "Distance matches.", "dist[B] = 4"],
        nextStep: "Move to vertex C next.",
      }),
    });

    const dijkstraEngine = getTraceEngine("dijkstra")!;
    const trace = runTrace("dijkstra", dijkstraEngine.defaultInput);

    // Inject ProblemSpec, LessonPlan, and settings before connecting
    harness.live.injectSessionContext({
      problemSpec: {
        subject: "Algorithms",
        topic: "Dijkstra",
        question: "Run Dijkstra from A",
        marks: 10,
        givens: ["Weighted graph"],
        kind: "trace",
        suggestedTrace: {
          name: "dijkstra",
          input: dijkstraEngine.defaultInput as Record<string, unknown>,
        },
      },
      lessonPlan: {
        title: trace.title,
        steps: [
          {
            id: "step-try-1",
            goal: "Relax edge A->B",
            boardOps: [],
            spokenOutlineEnglish: "Relax edge from A to B.",
            expectedStudentStep: "dist[B] = 4",
            commonMistakes: ["Using wrong edge weight"],
            marks: 2,
          },
        ],
        finalAnswer: "Shortest distances computed",
        examTips: ["Write relaxation formula d[v] = min(d[v], d[u] + w)."],
      },
      trace,
      settings: { examMode: true, tryFrequency: "key_steps", subtitleLanguage: "urdu" },
    });

    await harness.live.connectWithoutMic("Charon");
    // Session context sent via sendClientContent on connect
    expect(harness.sentClientContents).toHaveLength(1);
    const contextJson = JSON.stringify(harness.sentClientContents[0]);
    expect(contextJson).toContain("DRYRUN SESSION CONTEXT");
    expect(contextJson).toContain("Run Dijkstra from A");

    // 1. User asks "Dijkstra samjhao"
    harness.live.sendTextTurn("Dijkstra samjhao");
    expect(harness.sentClientContents).toHaveLength(2);

    // 2. Fake Live server calls run_trace("dijkstra", {})
    await harness.emitServer({
      toolCall: {
        functionCalls: [
          { id: "tc_trace", name: "run_trace", args: { name: "dijkstra", input: {} } },
        ],
      },
    } as unknown as LiveServerMessage);

    const traceToolLog = useLiveStore.getState().toolLogs[0];
    expect(traceToolLog?.name).toBe("run_trace");
    expect((traceToolLog?.response as { frames?: unknown[] }).frames?.length).toBe(
      trace.frames.length,
    );

    // 3. Server writes heading, graph diagram, math formula, and first 2 relaxation steps
    await harness.emitServer({
      toolCall: {
        functionCalls: [
          {
            id: "tc_head",
            name: "board_write_text",
            args: { text: "Dijkstra Algorithm Dry Run", style: "heading", color: "ink" },
          },
          {
            id: "tc_diag",
            name: "board_draw_diagram",
            args: {
              type: trace.initialDiagram.type,
              spec: trace.initialDiagram.spec,
            },
          },
          {
            id: "tc_math",
            name: "board_write_math",
            args: { latex: "d[v] = \\min(d[v], d[u] + w(u,v))" },
          },
          {
            id: "tc_upd1",
            name: "board_update_diagram",
            args: {
              targetId: "",
              changes: trace.frames[0]?.boardChanges[0] ?? {},
            },
          },
          {
            id: "tc_upd2",
            name: "board_update_diagram",
            args: {
              targetId: "",
              changes: trace.frames[1]?.boardChanges[0] ?? {},
            },
          },
        ],
      },
    } as unknown as LiveServerMessage);

    // All 5 tool calls answered immediately with { ok: true, blockId }
    const batchResp = harness.sentToolResponses[1] as {
      functionResponses: Array<{ response: { ok: boolean; blockId: string; held?: boolean } }>;
    };
    expect(batchResp.functionResponses).toHaveLength(5);
    for (const fr of batchResp.functionResponses) {
      expect(fr.response.ok).toBe(true);
      expect(fr.response.blockId).toBeTruthy();
    }
    // Op 4 & 5 were held because > 2 pending ops were already queued
    expect(controller.pendingCount).toBeLessThanOrEqual(2);
    expect(controller.heldCount).toBe(2);

    // 4. Server streams Urdu outputTranscription sentence while board animates
    await harness.emitServer({
      serverContent: {
        outputTranscription: {
          text: "پہلے graph draw کرتے ہیں اور source A کا distance zero رکھتے ہیں۔",
          finished: true,
        },
      },
    } as unknown as LiveServerMessage);

    expect(useLiveStore.getState().subtitles.urdu).toContain("graph draw");
    await vi.waitFor(() => expect(transliterateCalls.length).toBeGreaterThanOrEqual(1));
    expect(useLiveStore.getState().subtitles.roman).toContain("Roman[");

    // 5. Student interrupts mid-animation -> active board op is marked complete immediately
    const activeBeforeInterrupt = useBoardStore.getState().activeOpId!;
    expect(activeBeforeInterrupt).toBeTruthy();
    await harness.emitServer({
      serverContent: { interrupted: true },
    } as unknown as LiveServerMessage);
    expect(useBoardStore.getState().completedOpIds[activeBeforeInterrupt]).toBe(true);

    // Let held ops finish cleanly
    await vi.advanceTimersByTimeAsync(5000);
    expect(controller.heldCount).toBe(0);
    expect(controller.pendingCount).toBe(0);

    // 6. Server opens try_step, student types answer, server calls check_student_step
    await harness.emitServer({
      toolCall: {
        functionCalls: [
          {
            id: "tc_try",
            name: "open_try_step",
            args: { stepId: "step-try-1", prompt: "A se B ka distance update karein" },
          },
        ],
      },
    } as unknown as LiveServerMessage);
    expect(useLiveStore.getState().activeTryStepId).toBe("step-try-1");

    await harness.emitServer({
      toolCall: {
        functionCalls: [
          {
            id: "tc_chk",
            name: "check_student_step",
            args: { stepId: "step-try-1" },
          },
        ],
      },
    } as unknown as LiveServerMessage);

    const lastLog = useLiveStore.getState().toolLogs.at(-1);
    expect(lastLog?.name).toBe("check_student_step");
    expect((lastLog?.response as { verdict?: string }).verdict).toBe("correct");

    // 7. Server calls finish_lesson
    await harness.emitServer({
      toolCall: {
        functionCalls: [
          {
            id: "tc_finish",
            name: "finish_lesson",
            args: { summary: "Dijkstra trace completed for all vertices." },
          },
        ],
      },
    } as unknown as LiveServerMessage);
    expect(useLiveStore.getState().lessonSummary).toBe(
      "Dijkstra trace completed for all vertices.",
    );

    await vi.advanceTimersByTimeAsync(1500);
    await harness.live.stop();
  });

  it("handles standalone executeLiveToolCall across code, math, annotate, step, and new page", async () => {
    useBoardStore.getState().reset();
    const queue = createStoreBoardQueue();
    const controller = new PacedBoardController({ queue, maxPending: 2 });

    const rMath = await executeLiveToolCall(
      { id: "m1", name: "board_write_math", args: { latex: "O((V+E)\\log V)" } },
      { board: controller },
    );
    const rCode = await executeLiveToolCall(
      {
        id: "c1",
        name: "board_write_code",
        args: { language: "ts", code: "dist[v] = dist[u] + w;", highlightLines: [1] },
      },
      { board: controller },
    );
    const rStep = await executeLiveToolCall(
      { id: "s1", name: "board_step", args: { index: 1, label: "Relax edge" } },
      { board: controller },
    );
    const rAnn = await executeLiveToolCall(
      {
        id: "a1",
        name: "board_annotate",
        args: { targetId: rMath.blockId, kind: "circle", note: "Exam formula" },
      },
      { board: controller },
    );
    const rPage = await executeLiveToolCall(
      { id: "p1", name: "board_new_page", args: {} },
      { board: controller },
    );

    expect(rMath.response.ok).toBe(true);
    expect(rCode.response.ok).toBe(true);
    expect(rStep.response.ok).toBe(true);
    expect(rAnn.response.ok).toBe(true);
    expect(rPage.response.ok).toBe(true);
    controller.skipToEnd();
    expect(useBoardStore.getState().blocks.length).toBeGreaterThanOrEqual(4);
  });
});
