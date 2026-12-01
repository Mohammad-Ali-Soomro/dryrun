"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  HelpCircle,
  ImagePlus,
  Loader2,
  Mic,
  Pause,
  Play,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Board } from "@/components/board/Board";
import { PenToolbar } from "@/components/board/PenToolbar";
import { TypedAnswerBox } from "@/components/board/TypedAnswerBox";
import { ScoreCardView } from "@/components/exam/ScoreCardView";
import { VivaModeView } from "@/components/exam/VivaModeView";
import { SubtitleBar } from "@/components/session/SubtitleBar";
import { VoiceDock } from "@/components/session/VoiceDock";
import { DryRunLogo } from "@/components/ui/DryRunLogo";
import { captureStudentWork } from "@/lib/board/capture";
import { CURRICULUM_COURSES } from "@/lib/curriculum";
import type { ExamModeType } from "@/lib/curriculum/mock-data";
import {
  buildModelAnswerBoardOps,
  coerceExamMarkChoice,
  problemSpecToExamQuestion,
} from "@/lib/exam/rubric";
import {
  EXAM_MARK_CHOICES,
  type ExamGenerateResponse,
  type ExamMarkChoice,
  type ExamQuestion,
  type LostMarkItem,
  type MarkResult,
} from "@/lib/exam/schemas";
import {
  createExamTimer,
  formatTimerClock,
  getDefaultMinutesForMarks,
  pauseExamTimer,
  resumeExamTimer,
  tickExamTimer,
  type ExamTimerState,
} from "@/lib/exam/timer";
import type { LessonPlan, ProblemSpec } from "@/lib/gemini/schemas";
import { getSharedLiveSession } from "@/lib/live/LiveSession";
import { getSharedPacedBoard } from "@/lib/live/paced-board";
import { frameToBoardOps, traceInitToBoardOps } from "@/lib/trace/board-bridge";
import { getTraceEngine, runTrace } from "@/lib/trace/registry";
import type { Trace } from "@/lib/trace/types";
import { cn } from "@/lib/utils";
import { useBoardStore } from "@/store/board-store";
import { computeExamProgress, useExamStore } from "@/store/exam-store";
import { useLiveStore } from "@/store/live-store";
import { useStrokeStore } from "@/store/stroke-store";

const DEFAULT_DIJKSTRA_EXAM_QUESTION: ExamQuestion = {
  id: "default-dijkstra-10",
  course: "Algorithms",
  topic: "Dijkstra Shortest Path",
  title: "Dijkstra's Shortest Path Trace & Complexity (10 marks)",
  question:
    "Run Dijkstra's shortest path algorithm starting from vertex A on the directed weighted graph (A->B: 2, A->C: 5, B->C: 1, B->D: 4, C->D: 2). Show each vertex selection, edge relaxations, final shortest distances, and state time complexity.",
  marks: 10,
  timeLimitMinutes: 15,
  rubric: [
    { id: "c1", criterion: "Initial distance setup (dist[A]=0, others infinity)", marks: 2 },
    { id: "c2", criterion: "Step-by-step vertex selection & edge relaxations", marks: 5 },
    { id: "c3", criterion: "Final shortest distances to all nodes & Big-O complexity", marks: 3 },
  ],
  expectedAnswerStructure: [
    "1. Initial distance table (dist[A] = 0, B = inf, C = inf, D = inf)",
    "2. Iteration table showing settled vertex & relaxed neighbor distances",
    "3. Boxed final answer (A=0, B=2, C=3, D=5) + O((V + E) log V)",
  ],
  commonMistakes: [
    "Settling C directly from A as 5 without relaxing B->C (which gives 3)",
    "Forgetting to relax C->D (3 + 2 = 5 < 6)",
  ],
  examTips: [
    "Frame each stage clearly ('Step 1: 2 marks for initial setup, Step 2: 5 marks for relaxations').",
    "Box your final distance array and write O((V + E) log V) with a binary heap.",
  ],
  suggestedTrace: {
    name: "dijkstra",
    input: {
      nodes: ["A", "B", "C", "D"],
      edges: [
        { from: "A", to: "B", weight: 2 },
        { from: "A", to: "C", weight: 5 },
        { from: "B", to: "C", weight: 1 },
        { from: "B", to: "D", weight: 4 },
        { from: "C", to: "D", weight: 2 },
      ],
      start: "A",
      directed: true,
    },
  },
  vivaQuestions: [
    {
      id: "v1",
      kind: "definition",
      questionUrdu: "Dijkstra algorithm mein greedy choice property kya hoti hai?",
      questionEnglish: "What is the greedy choice property in Dijkstra's algorithm?",
      expectedKeyPoints: ["minimum tentative distance unvisited vertex"],
    },
    {
      id: "v2",
      kind: "why",
      questionUrdu: "Dijkstra negative edge weights par fail kyun ho jata hai?",
      questionEnglish: "Why can Dijkstra fail when negative edge weights exist?",
      expectedKeyPoints: ["settled vertex never revisited", "later negative path"],
    },
    {
      id: "v3",
      kind: "compare",
      questionUrdu: "Dijkstra aur Bellman-Ford mein kab kaun sa algorithm use karein?",
      questionEnglish: "Compare Dijkstra vs Bellman-Ford.",
      expectedKeyPoints: ["non-negative edges vs negative weights/cycle detection"],
    },
    {
      id: "v4",
      kind: "complexity",
      questionUrdu: "Binary min-heap ke saath Dijkstra ki time complexity kya hai?",
      questionEnglish: "What is Dijkstra's time complexity using a binary heap?",
      expectedKeyPoints: ["O((V + E) log V)"],
    },
  ],
};

const QUICK_TOPICS = [
  "Dijkstra Shortest Path",
  "QuickSort Lomuto Partition",
  "Banker's Algorithm Safety Check",
  "LRU Page Replacement",
  "NFA to DFA Subset Construction",
];

const MODE_CARDS: {
  id: ExamModeType;
  title: string;
  subtitle: string;
  description: string;
  icon: typeof BookOpenCheck;
}[] = [
  {
    id: "teach",
    title: "Teach me",
    subtitle: "Marks-framed walkthrough",
    description:
      "Ustad explains each step by marks ('yeh step 2 marks ka hai') and ends with an exam model answer layout.",
    icon: BookOpenCheck,
  },
  {
    id: "mock",
    title: "Mock exam",
    subtitle: "Timed · Rubric graded",
    description:
      "Strict countdown timer with no hints. Submit written/typed work for criterion-by-criterion marking.",
    icon: FileCheck2,
  },
  {
    id: "viva",
    title: "Viva",
    subtitle: "Oral 0–2 drill",
    description:
      "Short Urdu oral defense questions (definition, why, compare, complexity) scored 0 to 2 with instant feedback.",
    icon: Mic,
  },
];

type ExamViewStage = "setup" | "teach" | "mock" | "scorecard" | "viva";

function runSafeTrace(question: ExamQuestion): Trace | null {
  if (!question.suggestedTrace) return null;
  const eng = getTraceEngine(question.suggestedTrace.name);
  if (!eng) return null;
  try {
    const rawInput =
      question.suggestedTrace.input && Object.keys(question.suggestedTrace.input).length > 0
        ? question.suggestedTrace.input
        : eng.defaultInput;
    return runTrace(question.suggestedTrace.name, rawInput);
  } catch {
    return null;
  }
}

interface ExamWorkspaceProps {
  initialQuestion?: ExamQuestion;
  initialTab?: "generate" | "intake";
}

export function ExamWorkspace({
  initialQuestion,
  initialTab = "generate",
}: ExamWorkspaceProps = {}) {
  const starterQuestion = initialQuestion ?? DEFAULT_DIJKSTRA_EXAM_QUESTION;
  const [stage, setStage] = useState<ExamViewStage>("setup");
  const [inputTab, setInputTab] = useState<"generate" | "intake">(initialTab);

  // Generator controls
  const [selectedCourse, setSelectedCourse] = useState<string>(starterQuestion.course);
  const [topicInput, setTopicInput] = useState<string>(starterQuestion.topic);
  const [selectedMarks, setSelectedMarks] = useState<ExamMarkChoice>(
    coerceExamMarkChoice(starterQuestion.marks),
  );
  const [selectedMinutes, setSelectedMinutes] = useState<number>(starterQuestion.timeLimitMinutes);
  const [selectedMode, setSelectedMode] = useState<ExamModeType>("mock");

  // Past paper intake controls
  const [pasteText, setPasteText] = useState("");
  const [intakeImageB64, setIntakeImageB64] = useState("");
  const [intakeMime, setIntakeMime] = useState<"image/png" | "image/jpeg" | "image/webp">(
    "image/png",
  );

  // Question bank & selection
  const [questionBank, setQuestionBank] = useState<ExamQuestion[]>(
    initialQuestion
      ? [initialQuestion, DEFAULT_DIJKSTRA_EXAM_QUESTION]
      : [DEFAULT_DIJKSTRA_EXAM_QUESTION],
  );
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(starterQuestion.id);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Mock exam state
  const [timer, setTimer] = useState<ExamTimerState>(() => createExamTimer(15, false));
  const [clarifyText, setClarifyText] = useState<string | null>(null);
  const [mockResult, setMockResult] = useState<MarkResult | null>(null);
  const [lastElapsedSeconds, setLastElapsedSeconds] = useState(0);
  const [teachLostMarksContext, setTeachLostMarksContext] = useState<LostMarkItem[] | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const attempts = useExamStore((s) => s.attempts);
  const recordMockAttempt = useExamStore((s) => s.recordMockAttempt);
  const recordTeachAttempt = useExamStore((s) => s.recordTeachAttempt);
  const clearAttempts = useExamStore((s) => s.clearAttempts);

  const progress = useMemo(() => computeExamProgress(attempts), [attempts]);
  const selectedQuestion = useMemo(
    () => questionBank.find((q) => q.id === selectedQuestionId) ?? questionBank[0]!,
    [questionBank, selectedQuestionId],
  );

  // Mock exam 1-second timer tick
  useEffect(() => {
    if (stage !== "mock" || timer.status !== "running") return;
    const id = setInterval(() => {
      setTimer((prev) => tickExamTimer(prev, 1));
    }, 1000);
    return () => clearInterval(id);
  }, [stage, timer.status]);

  function handleSelectMarks(marks: ExamMarkChoice) {
    setSelectedMarks(marks);
    setSelectedMinutes(getDefaultMinutesForMarks(marks));
  }

  function handlePastPaperImage(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      const base64 = dataUrl.split(",")[1] ?? "";
      const mime =
        file.type === "image/jpeg"
          ? "image/jpeg"
          : file.type === "image/webp"
            ? "image/webp"
            : "image/png";
      setIntakeImageB64(base64);
      setIntakeMime(mime);
    };
    reader.readAsDataURL(file);
  }

  async function handleGenerateQuestions(e: React.FormEvent) {
    e.preventDefault();
    if (!topicInput.trim()) return;
    setBusyMessage("Generating rubric-backed exam questions...");
    setErrorMessage(null);
    try {
      const res = await fetch("/api/exam/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          course: selectedCourse,
          topic: topicInput.trim(),
          marks: selectedMarks,
          count: 2,
        }),
      });
      const payload = (await res.json()) as ExamGenerateResponse & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || `Generation failed (${res.status}).`);
      }
      setQuestionBank(payload.questions);
      if (payload.questions[0]) {
        setSelectedQuestionId(payload.questions[0].id);
        setSelectedMinutes(payload.questions[0].timeLimitMinutes);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to generate exam set.");
    } finally {
      setBusyMessage(null);
    }
  }

  async function handleParsePastPaper(e: React.FormEvent) {
    e.preventDefault();
    if (!pasteText.trim() && !intakeImageB64) {
      setErrorMessage("Paste a past-paper question or upload an image first.");
      return;
    }
    setBusyMessage("Parsing past paper via /api/intake...");
    setErrorMessage(null);
    try {
      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(pasteText.trim() ? { text: pasteText.trim() } : {}),
          ...(intakeImageB64 ? { imageBase64: intakeImageB64, imageMimeType: intakeMime } : {}),
        }),
      });
      const spec = (await res.json()) as ProblemSpec & { error?: string };
      if (!res.ok) {
        throw new Error(spec.error || `Intake failed (${res.status}).`);
      }
      const examQ = problemSpecToExamQuestion(spec, selectedMarks);
      setQuestionBank((prev) => [examQ, ...prev]);
      setSelectedQuestionId(examQ.id);
      setSelectedMinutes(examQ.timeLimitMinutes);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to parse past paper.");
    } finally {
      setBusyMessage(null);
    }
  }

  function enterTeachMode(lostMarksReview?: LostMarkItem[] | null) {
    useStrokeStore.getState().setFreeDraw(false);
    useStrokeStore.getState().clearStrokes();
    useStrokeStore.getState().setTypedAnswer("");
    getSharedPacedBoard().reset();

    const trace = runSafeTrace(selectedQuestion);
    const reviewNotes =
      lostMarksReview && lostMarksReview.length > 0
        ? ` Focus specifically on the lost marks from the mock exam: ${lostMarksReview
            .map((l) => `${l.criterion} (-${l.lostMarks}m: ${l.reason})`)
            .join("; ")}.`
        : "";

    const problemSpec: ProblemSpec = {
      subject: selectedQuestion.course,
      topic: selectedQuestion.topic,
      question: selectedQuestion.question,
      marks: selectedQuestion.marks,
      givens: selectedQuestion.expectedAnswerStructure,
      kind: trace ? "trace" : "conceptual",
      suggestedTrace: selectedQuestion.suggestedTrace ?? null,
    };

    const initOps = trace ? traceInitToBoardOps(trace) : [];
    const lessonPlan: LessonPlan = {
      title: selectedQuestion.title,
      steps: selectedQuestion.rubric.map((crit, idx) => {
        const frame = trace?.frames[idx];
        return {
          id: crit.id,
          goal: `(${crit.marks} marks) ${crit.criterion}`,
          boardOps:
            idx === 0
              ? [...initOps, ...(frame ? frameToBoardOps(trace!, frame, idx) : [])]
              : frame
                ? frameToBoardOps(trace!, frame, idx)
                : [],
          spokenOutlineEnglish: `This step carries ${crit.marks} marks: ${crit.criterion}.${reviewNotes}`,
          expectedStudentStep: idx === 1 ? "Update intermediate state" : null,
          commonMistakes: selectedQuestion.commonMistakes,
          marks: crit.marks,
        };
      }),
      finalAnswer: trace
        ? JSON.stringify(trace.result)
        : selectedQuestion.expectedAnswerStructure.join(" | "),
      examTips: [
        ...selectedQuestion.examTips,
        "Frame every step by marks ('yeh step X marks ka hai') and finish with how to write it cleanly in the exam.",
      ],
    };

    getSharedLiveSession().injectSessionContext({
      problemSpec,
      lessonPlan,
      trace,
      settings: {
        examMode: true,
        tryFrequency: "key_steps",
        subtitleLanguage: useLiveStore.getState().subtitleLanguage,
      },
    });

    if (trace) {
      useBoardStore.getState().applyInstant(initOps);
    } else {
      useBoardStore.getState().applyInstant([
        {
          op: "text",
          id: `teach-q-${selectedQuestion.id}`,
          text: `${selectedQuestion.title}`,
          style: "heading",
          color: "ink",
        },
        {
          op: "text",
          id: `teach-body-${selectedQuestion.id}`,
          text: selectedQuestion.question,
          style: "note",
          color: "ink",
        },
      ]);
    }

    setTeachLostMarksContext(lostMarksReview ?? null);
    setStage("teach");
  }

  function enterMockExamMode() {
    useStrokeStore.getState().clearStrokes();
    useStrokeStore.getState().setTypedAnswer("");
    useStrokeStore.getState().markPromptTimestamp(0);
    useStrokeStore.getState().setFreeDraw(true);
    setClarifyText(null);
    setMockResult(null);
    setErrorMessage(null);

    const trace = runSafeTrace(selectedQuestion);
    const seedOps = [
      {
        op: "text" as const,
        id: `mock-head-${selectedQuestion.id}`,
        text: `Mock Exam Question (${selectedQuestion.marks} Marks)`,
        style: "heading" as const,
        color: "ink" as const,
      },
      {
        op: "text" as const,
        id: `mock-q-${selectedQuestion.id}`,
        text: selectedQuestion.question,
        style: "note" as const,
        color: "ink" as const,
      },
      ...(trace
        ? [
            {
              op: "diagram" as const,
              id: trace.initialDiagram.id,
              type: trace.initialDiagram.type,
              spec: trace.initialDiagram.spec,
            },
          ]
        : []),
    ];
    useBoardStore.getState().applyInstant(seedOps);

    setTimer(createExamTimer(selectedMinutes || selectedQuestion.timeLimitMinutes, true));
    setStage("mock");
  }

  function handleStartSelectedMode() {
    if (selectedMode === "teach") {
      enterTeachMode(null);
    } else if (selectedMode === "mock") {
      enterMockExamMode();
    } else {
      setStage("viva");
    }
  }

  function handleShowModelAnswerLayout() {
    const trace = runSafeTrace(selectedQuestion);
    const ops = buildModelAnswerBoardOps(selectedQuestion, trace);
    const paced = getSharedPacedBoard();
    for (const op of ops) {
      paced.enqueue(op);
    }
  }

  async function handleSubmitMockExam() {
    const paused = pauseExamTimer(timer);
    setTimer(paused);
    const elapsed = paused.elapsedSeconds;
    setLastElapsedSeconds(elapsed);

    const work = captureStudentWork();
    if (!work.pngBase64 && !work.typedText.trim()) {
      setErrorMessage("Write on the whiteboard or type your answer before submitting.");
      setTimer(resumeExamTimer(paused));
      return;
    }

    setBusyMessage("Marking your submission against the exam rubric...");
    setErrorMessage(null);
    try {
      const res = await fetch("/api/mark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: selectedQuestion,
          ...(work.pngBase64 ? { pngBase64: work.pngBase64 } : {}),
          ...(work.typedText.trim() ? { typedText: work.typedText.trim() } : {}),
          timeTakenSeconds: elapsed,
        }),
      });
      const result = (await res.json()) as MarkResult & { error?: string };
      if (!res.ok) {
        throw new Error(result.error || `Marking failed (${res.status}).`);
      }

      useStrokeStore.getState().setFreeDraw(false);
      recordMockAttempt({
        course: selectedQuestion.course,
        topic: selectedQuestion.topic,
        questionTitle: selectedQuestion.title,
        timeTakenSeconds: elapsed,
        markResult: result,
      });
      setMockResult(result);
      setStage("scorecard");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to mark exam.");
      setTimer(resumeExamTimer(paused));
    } finally {
      setBusyMessage(null);
    }
  }

  function exitToSetup() {
    void getSharedLiveSession().stop();
    useStrokeStore.getState().setFreeDraw(false);
    setErrorMessage(null);
    setClarifyText(null);
    setStage("setup");
  }

  // ==================== TEACH ME STAGE ====================
  if (stage === "teach") {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[var(--chrome)] text-[var(--text)]">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--chrome-border)] px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={exitToSetup}
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)] hover:border-[var(--accent-lime)]/60"
              aria-label="Back to exam hub"
            >
              <ArrowLeft className="size-4" />
            </button>
            <span className="rounded-full bg-[var(--accent-lime)]/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-lime)]">
              Teach Me · {selectedQuestion.marks} marks
            </span>
            <h1 className="truncate text-sm font-semibold sm:text-base">
              {selectedQuestion.title}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleShowModelAnswerLayout}
              className="rounded-full border border-[var(--accent-lime)]/60 bg-[var(--accent-lime)]/10 px-3 py-1.5 text-xs font-semibold text-[var(--accent-lime)] hover:bg-[var(--accent-lime)]/20"
            >
              How to write in exam
            </button>
            <button
              type="button"
              onClick={() => {
                recordTeachAttempt({
                  course: selectedQuestion.course,
                  topic: selectedQuestion.topic,
                  questionTitle: selectedQuestion.title,
                  marks: selectedQuestion.marks,
                  timeTakenSeconds: 0,
                });
                exitToSetup();
              }}
              className="rounded-full bg-[var(--accent-lime)] px-3.5 py-1.5 text-xs font-semibold text-[var(--chrome)]"
            >
              Finish
            </button>
          </div>
        </header>

        {teachLostMarksContext && teachLostMarksContext.length > 0 && (
          <div className="border-b border-[var(--wrong)]/30 bg-[var(--wrong)]/10 px-4 py-2 text-xs text-[#FCA5A5]">
            Reviewing {teachLostMarksContext.length} lost-mark criteria with Ustad:{" "}
            {teachLostMarksContext.map((m) => `${m.criterion} (-${m.lostMarks}m)`).join(" · ")}
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <PenToolbar />
          <div className="relative flex min-w-0 flex-1 flex-col">
            <main className="flex-1 overflow-y-auto px-2 pt-3 pb-48 sm:px-6 sm:pt-6 md:pl-20 lg:px-8">
              <Board connectStore />
            </main>
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2.5 px-3 sm:bottom-5">
              <div className="pointer-events-auto w-full max-w-2xl">
                <SubtitleBar />
              </div>
              <div className="pointer-events-auto">
                <VoiceDock />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== MOCK EXAM STAGE ====================
  if (stage === "mock") {
    const isLowTime = timer.remainingSeconds <= 120;
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[var(--chrome)] text-[var(--text)]">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--chrome-border)] bg-[var(--chrome)] px-3 py-2 sm:h-14 sm:px-5 sm:py-0">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={exitToSetup}
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)] hover:border-[var(--accent-lime)]/60"
              aria-label="Exit mock exam"
            >
              <ArrowLeft className="size-4" />
            </button>
            <span className="rounded-full bg-[var(--accent-lime)]/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-lime)]">
              Mock Exam · {selectedQuestion.marks} marks
            </span>
            <span className="hidden truncate text-sm font-semibold sm:inline">
              {selectedQuestion.title}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              data-testid="mock-exam-timer"
              aria-live="polite"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-semibold",
                timer.status === "expired" || isLowTime
                  ? "border-[var(--wrong)]/60 bg-[var(--wrong)]/15 text-[#FCA5A5]"
                  : "border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)]",
              )}
            >
              <Clock className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
              {formatTimerClock(timer.remainingSeconds)}
            </span>

            <button
              type="button"
              onClick={() =>
                setTimer((prev) =>
                  prev.status === "running" ? pauseExamTimer(prev) : resumeExamTimer(prev),
                )
              }
              aria-label={timer.status === "running" ? "Pause timer" : "Resume timer"}
              className="flex size-8 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)]"
            >
              {timer.status === "running" ? (
                <Pause className="size-3.5" />
              ) : (
                <Play className="size-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setClarifyText(
                  `Question clarification (${selectedQuestion.marks} marks): ${selectedQuestion.question} (No hints allowed during Mock Exam — focus on your rubric steps.)`,
                )
              }
              className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 text-xs font-medium text-[var(--text)] hover:border-[var(--accent-lime)]/60"
            >
              <HelpCircle className="size-3.5 text-[var(--accent-lime)]" />
              <span className="hidden sm:inline">Clarify Question</span>
            </button>

            <button
              type="button"
              disabled={busyMessage !== null}
              onClick={() => void handleSubmitMockExam()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 text-xs font-semibold text-[var(--chrome)] disabled:opacity-50"
            >
              {busyMessage ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              Submit Exam
            </button>
          </div>
        </header>

        {(clarifyText || errorMessage || timer.status === "expired") && (
          <div className="border-b border-[var(--chrome-border)] bg-[var(--chrome-2)] px-4 py-2 text-xs">
            {timer.status === "expired" && (
              <p className="font-semibold text-[#FCA5A5]">
                Time is up! Review your work and click Submit Exam for grading.
              </p>
            )}
            {clarifyText && <p className="text-[var(--text)]">{clarifyText}</p>}
            {errorMessage && (
              <p role="alert" className="text-[#FCA5A5]">
                {errorMessage}
              </p>
            )}
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <PenToolbar />
          <div className="relative flex min-w-0 flex-1 flex-col">
            <main className="flex-1 overflow-y-auto px-2 pt-3 pb-44 sm:px-6 sm:pt-6 md:pl-20 lg:px-8">
              <Board connectStore />
            </main>
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 px-3 sm:bottom-5">
              <div className="pointer-events-auto mx-auto w-full max-w-2xl">
                <TypedAnswerBox />
              </div>
            </div>
          </div>

          {/* Rubric Weight Sidebar (no hints!) */}
          <aside className="hidden w-72 shrink-0 border-l border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 lg:block">
            <h2 className="text-sm font-semibold">Marking Scheme ({selectedQuestion.marks}m)</h2>
            <p className="mt-1 text-xs text-[var(--muted-ink)]">
              No hints or AI help in Mock Exam mode. Write directly on the paper or type below.
            </p>
            <ul className="mt-3 space-y-2">
              {selectedQuestion.rubric.map((crit) => (
                <li
                  key={crit.id}
                  className="flex items-start justify-between gap-2 rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-2.5 text-xs"
                >
                  <span className="text-[var(--text)]">{crit.criterion}</span>
                  <span className="shrink-0 font-mono font-semibold text-[var(--accent-lime)]">
                    {crit.marks}m
                  </span>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    );
  }

  // ==================== SCORECARD STAGE ====================
  if (stage === "scorecard" && mockResult) {
    return (
      <div className="min-h-screen bg-[var(--chrome)] text-[var(--text)]">
        <header className="border-b border-[var(--chrome-border)] bg-[var(--chrome)]">
          <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
            <DryRunLogo />
            <button
              type="button"
              onClick={exitToSetup}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-4 text-xs font-semibold text-[var(--text)]"
            >
              <ArrowLeft className="size-3.5" />
              Back to Exam Hub
            </button>
          </div>
        </header>
        <ScoreCardView
          question={selectedQuestion}
          result={mockResult}
          timeTakenSeconds={lastElapsedSeconds}
          onWalkThroughLostMarks={() => enterTeachMode(mockResult.lostMarks)}
          onRetake={exitToSetup}
        />
      </div>
    );
  }

  // ==================== VIVA STAGE ====================
  if (stage === "viva") {
    return (
      <div className="min-h-screen bg-[var(--chrome)] text-[var(--text)]">
        <header className="border-b border-[var(--chrome-border)] bg-[var(--chrome)]">
          <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
            <DryRunLogo />
            <button
              type="button"
              onClick={exitToSetup}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-4 text-xs font-semibold text-[var(--text)]"
            >
              <ArrowLeft className="size-3.5" />
              Back to Exam Hub
            </button>
          </div>
        </header>
        <VivaModeView question={selectedQuestion} onExit={exitToSetup} />
      </div>
    );
  }

  // ==================== SETUP / HUB STAGE ====================
  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--chrome)] text-[var(--text)]">
      <header className="border-b border-[var(--chrome-border)] bg-[var(--chrome)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <DryRunLogo />
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Exam Prep & Timed Mock Studio
            </h1>
            <p className="mt-1.5 text-sm text-[var(--muted-ink)]">
              Paste a past paper or generate rubric-backed questions, then train in Teach Me, Mock
              Exam, or Oral Viva mode.
            </p>
          </div>
        </div>

        {/* Inputs Section: (a) Past paper intake OR (b) Generate exam set */}
        <section className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--chrome-border)] pb-3">
            <div className="inline-flex rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] p-0.5">
              <button
                type="button"
                onClick={() => setInputTab("generate")}
                className={cn(
                  "rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                  inputTab === "generate"
                    ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                    : "text-[var(--muted-ink)] hover:text-[var(--text)]",
                )}
              >
                Generate Question Set
              </button>
              <button
                type="button"
                onClick={() => setInputTab("intake")}
                className={cn(
                  "rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                  inputTab === "intake"
                    ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                    : "text-[var(--muted-ink)] hover:text-[var(--text)]",
                )}
              >
                Paste / Photo Past Paper
              </button>
            </div>

            <div className="flex items-center gap-2" role="group" aria-label="Question marks">
              {EXAM_MARK_CHOICES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleSelectMarks(m)}
                  aria-pressed={selectedMarks === m}
                  className={cn(
                    "rounded-full px-3 py-1 font-mono text-xs font-semibold transition-colors",
                    selectedMarks === m
                      ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                      : "border border-[var(--chrome-border)] bg-[var(--chrome)] text-[var(--text)]",
                  )}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          {inputTab === "generate" ? (
            <form onSubmit={handleGenerateQuestions} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="text-xs font-medium text-[var(--muted-ink)]">Course</span>
                  <select
                    value={selectedCourse}
                    onChange={(e) => setSelectedCourse(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 text-sm text-[var(--text)]"
                  >
                    {CURRICULUM_COURSES.map((c) => (
                      <option key={c.id} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block sm:col-span-2">
                  <span className="text-xs font-medium text-[var(--muted-ink)]">Topic</span>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      value={topicInput}
                      onChange={(e) => setTopicInput(e.target.value)}
                      placeholder="e.g. Dijkstra Shortest Path"
                      className="h-10 min-w-0 flex-1 rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 text-sm text-[var(--text)]"
                    />
                    <button
                      type="submit"
                      disabled={busyMessage !== null}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 text-xs font-semibold text-[var(--chrome)] disabled:opacity-50"
                    >
                      {busyMessage ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="size-3.5" />
                      )}
                      Generate Set
                    </button>
                  </div>
                </label>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_TOPICS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTopicInput(t)}
                    className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 py-1 text-xs text-[var(--muted-ink)] hover:border-[var(--accent-lime)]/60 hover:text-[var(--text)]"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </form>
          ) : (
            <form onSubmit={handleParsePastPaper} className="mt-4 space-y-3">
              <textarea
                rows={3}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Paste your university midterm/final question here..."
                className="w-full rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3 text-sm text-[var(--text)]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handlePastPaperImage(e.target.files?.[0])}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3.5 text-xs font-medium text-[var(--text)]"
                  >
                    <ImagePlus className="size-3.5 text-[var(--accent-lime)]" />
                    {intakeImageB64 ? "Photo attached" : "Upload Past Paper Photo"}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={busyMessage !== null}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 text-xs font-semibold text-[var(--chrome)] disabled:opacity-50"
                >
                  {busyMessage ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <FileText className="size-3.5" />
                  )}
                  Parse Question
                </button>
              </div>
            </form>
          )}

          {errorMessage && (
            <p role="alert" className="mt-3 text-xs text-[#FCA5A5]">
              {errorMessage}
            </p>
          )}
        </section>

        {/* Generated / Active Question & Rubric Preview */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <h2 className="text-sm font-semibold">1. Select Question & Inspect Rubric</h2>
            <div className="space-y-2.5">
              {questionBank.map((q) => {
                const active = q.id === selectedQuestion.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setSelectedQuestionId(q.id);
                      setSelectedMinutes(q.timeLimitMinutes);
                    }}
                    className={cn(
                      "w-full rounded-[14px] border p-4 text-left transition-colors",
                      active
                        ? "border-[var(--accent-lime)] bg-[var(--accent-lime)]/10"
                        : "border-[var(--chrome-border)] bg-[var(--chrome-2)] hover:border-[var(--accent-lime)]/50",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--accent-lime)]">
                        {q.course} · {q.marks} Marks · {q.timeLimitMinutes} min
                      </span>
                      {active && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-lime)]">
                          <CheckCircle2 className="size-3.5" /> Selected
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-[var(--text)]">{q.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--muted-ink)]">
                      {q.question}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 lg:col-span-5">
            <h3 className="text-sm font-semibold">
              Rubric Breakdown ({selectedQuestion.marks} marks)
            </h3>
            <ul className="mt-3 space-y-2">
              {selectedQuestion.rubric.map((crit) => (
                <li
                  key={crit.id}
                  className="flex items-start justify-between gap-2 rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 py-2 text-xs"
                >
                  <span>{crit.criterion}</span>
                  <span className="shrink-0 font-mono font-semibold text-[var(--accent-lime)]">
                    {crit.marks}m
                  </span>
                </li>
              ))}
            </ul>

            <h4 className="mt-4 text-xs font-semibold uppercase tracking-wider text-[var(--muted-ink)]">
              Common Mistakes Examiners Penalize
            </h4>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[var(--muted-ink)]">
              {selectedQuestion.commonMistakes.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* Mode Picker + Timer Launch */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">2. Choose Exam Mode</h2>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--muted-ink)]">Timer:</span>
              {[5, 10, 15, 25, 30].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => setSelectedMinutes(min)}
                  className={cn(
                    "rounded-full px-2.5 py-1 font-mono text-xs",
                    selectedMinutes === min
                      ? "bg-[var(--accent-lime)] font-semibold text-[var(--chrome)]"
                      : "border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)]",
                  )}
                >
                  {min}m
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {MODE_CARDS.map((mode) => {
              const Icon = mode.icon;
              const active = selectedMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSelectedMode(mode.id)}
                  aria-pressed={active}
                  className={cn(
                    "flex flex-col items-start rounded-[14px] border p-4 text-left transition-colors",
                    active
                      ? "border-[var(--accent-lime)] bg-[var(--accent-lime)]/10"
                      : "border-[var(--chrome-border)] bg-[var(--chrome-2)] hover:border-[var(--accent-lime)]/60",
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={cn(
                        "flex size-9 items-center justify-center rounded-full",
                        active
                          ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                          : "border border-[var(--chrome-border)] bg-[var(--chrome)]",
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="font-mono text-[11px] text-[var(--muted-ink)]">
                      {mode.subtitle}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-semibold">{mode.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--muted-ink)]">
                    {mode.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleStartSelectedMode}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-lime)] px-6 text-sm font-semibold text-[var(--chrome)] transition-opacity hover:opacity-90"
            >
              Start{" "}
              {selectedMode === "teach"
                ? "Teach Me"
                : selectedMode === "mock"
                  ? "Timed Mock Exam"
                  : "Oral Viva"}
              <ArrowRight className="size-4" />
            </button>
          </div>
        </section>

        {/* Progress Dashboard */}
        <section className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="size-4 text-[var(--accent-lime)]" />
              <h2 className="text-sm font-semibold">Exam Progress Dashboard</h2>
            </div>
            {attempts.length > 0 && (
              <button
                type="button"
                onClick={clearAttempts}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--chrome-border)] px-3 py-1 text-xs text-[var(--muted-ink)] hover:text-[#FCA5A5]"
              >
                <Trash2 className="size-3" />
                Clear history
              </button>
            )}
          </div>

          <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3">
              <dt className="text-[11px] text-[var(--muted-ink)]">Attempts</dt>
              <dd className="mt-1 font-mono text-lg font-semibold">{progress.totalAttempts}</dd>
            </div>
            <div className="rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3">
              <dt className="text-[11px] text-[var(--muted-ink)]">Avg Score</dt>
              <dd className="mt-1 font-mono text-lg font-semibold text-[var(--accent-lime)]">
                {progress.averagePercentage}%
              </dd>
            </div>
            <div className="rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3">
              <dt className="text-[11px] text-[var(--muted-ink)]">Best</dt>
              <dd className="mt-1 font-mono text-lg font-semibold">{progress.bestPercentage}%</dd>
            </div>
          </dl>

          {attempts.length === 0 ? (
            <p className="mt-4 text-center text-xs text-[var(--muted-ink)]">
              No exam attempts saved yet. Complete a Mock Exam, Teach Me, or Viva session to track
              rubric progress.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {attempts.slice(0, 6).map((att) => (
                <div
                  key={att.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="mr-2 rounded-full bg-[var(--accent-lime)]/15 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--accent-lime)]">
                      {att.mode}
                    </span>
                    <span className="font-medium text-[var(--text)]">{att.questionTitle}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    <span className="text-[var(--text)]">
                      {att.awardedMarks}/{att.totalMarks} ({att.percentage}%)
                    </span>
                    {att.markResult && att.markResult.lostMarks.length > 0 && (
                      <span className="text-[#FCA5A5]">
                        {att.markResult.lostMarks.length} lost-mark items
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
