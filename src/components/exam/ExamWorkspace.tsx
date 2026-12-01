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
import type { LessonPlan, ProblemSpec, StudyPlan, StudyPlanTopic } from "@/lib/gemini/schemas";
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

type IntakeFilePayload = {
  fileName: string;
  mimeType:
    | "application/pdf"
    | "image/png"
    | "image/jpeg"
    | "image/webp"
    | "text/plain"
    | "text/markdown"
    | "text/csv";
  base64?: string;
  text?: string;
};

async function fileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.onload = () => resolve(String(reader.result ?? "").split(",")[1] ?? "");
    reader.readAsDataURL(file);
  });
}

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
    description: "The tutor explains each step by marks and ends with an exam-ready answer layout.",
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
      "Short English oral defense questions (definition, why, compare, complexity) scored 0 to 2 with instant feedback.",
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
  const [hasParsedQuestion, setHasParsedQuestion] = useState(Boolean(initialQuestion));
  const [studyPlan, setStudyPlan] = useState<StudyPlan | null>(null);
  const [selectedStudyTopic, setSelectedStudyTopic] = useState<string | null>(null);
  const [intakeMime, setIntakeMime] = useState<"image/png" | "image/jpeg" | "image/webp">(
    "image/png",
  );
  const [intakeAttachments, setIntakeAttachments] = useState<IntakeFilePayload[]>([]);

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
  const materialsInputRef = useRef<HTMLInputElement | null>(null);

  const attempts = useExamStore((s) => s.attempts);
  const recordMockAttempt = useExamStore((s) => s.recordMockAttempt);
  const recordTeachAttempt = useExamStore((s) => s.recordTeachAttempt);
  const clearAttempts = useExamStore((s) => s.clearAttempts);

  const progress = useMemo(() => computeExamProgress(attempts), [attempts]);
  const tutorTranscript = useLiveStore((s) => s.transcriptHistory);
  const tutorInputTranscript = useLiveStore((s) => s.userTranscript);
  const tutorOutputTranscript = useLiveStore((s) => s.modelTranscript);
  const tutorStatus = useLiveStore((s) => s.status);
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

  async function handleCourseFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    setErrorMessage(null);
    const files = Array.from(fileList);
    if (intakeAttachments.length + files.length > 6) {
      setErrorMessage("Add up to six files per lesson.");
      return;
    }
    const existingBytes = intakeAttachments.reduce(
      (sum, attachment) =>
        sum +
        (attachment.text !== undefined
          ? new TextEncoder().encode(attachment.text).byteLength
          : Math.floor(((attachment.base64?.length ?? 0) * 3) / 4)),
      0,
    );
    const totalBytes = existingBytes + files.reduce((sum, file) => sum + file.size, 0);
    if (totalBytes > 20 * 1024 * 1024 || files.some((file) => file.size > 8 * 1024 * 1024)) {
      setErrorMessage("Keep each file under 8 MB and the total under 20 MB.");
      return;
    }

    const mimeByExtension: Record<string, IntakeFilePayload["mimeType"]> = {
      pdf: "application/pdf",
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      webp: "image/webp",
      txt: "text/plain",
      md: "text/markdown",
      csv: "text/csv",
    };

    try {
      const loaded = await Promise.all(
        files.map(async (file): Promise<IntakeFilePayload> => {
          const extension = file.name.split(".").at(-1)?.toLowerCase() ?? "";
          const mimeType = mimeByExtension[extension];
          if (!mimeType) {
            throw new Error(`${file.name} is not supported yet. Use PDF, image, TXT, MD, or CSV.`);
          }
          if (mimeType.startsWith("text/")) {
            const text = await file.text();
            if (text.length > 250_000) throw new Error(`${file.name} is too long to attach.`);
            return { fileName: file.name, mimeType, text };
          }
          return { fileName: file.name, mimeType, base64: await fileAsBase64(file) };
        }),
      );
      setIntakeAttachments((current) => [...current, ...loaded]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not read one of those files.");
    }
    if (materialsInputRef.current) materialsInputRef.current.value = "";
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
    if (!pasteText.trim() && !intakeImageB64 && intakeAttachments.length === 0) {
      setErrorMessage("Paste a question or add at least one course file first.");
      return;
    }
    setBusyMessage("Parsing past paper via /api/intake...");
    setErrorMessage(null);
    try {
      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text:
            pasteText.trim() ||
            "Use the attached course material to create the first useful exam-preparation lesson. Identify its topic, explain the key idea, and choose a representative question to work through.",
          ...(intakeImageB64 ? { imageBase64: intakeImageB64, imageMimeType: intakeMime } : {}),
          ...(intakeAttachments.length > 0 ? { attachments: intakeAttachments } : {}),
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
      setHasParsedQuestion(true);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to parse past paper.");
    } finally {
      setBusyMessage(null);
    }
  }

  async function handleBuildStudyPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!pasteText.trim() && intakeAttachments.length === 0) {
      setErrorMessage("Add a question or at least one course file first.");
      return;
    }
    setBusyMessage("Reading your material and organizing the topics…");
    setErrorMessage(null);
    setHasParsedQuestion(false);
    try {
      const res = await fetch("/api/study-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: pasteText.trim() || "Create an exam study plan from the attached course material.",
          ...(intakeAttachments.length > 0 ? { attachments: intakeAttachments } : {}),
        }),
      });
      const payload = (await res.json()) as StudyPlan & { error?: string };
      if (!res.ok) throw new Error(payload.error || `Study plan failed (${res.status}).`);
      setStudyPlan(payload);
      setSelectedStudyTopic(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not create a study plan.");
    } finally {
      setBusyMessage(null);
    }
  }

  async function handleStartStudyTopic(topic: StudyPlanTopic) {
    setBusyMessage(`Preparing ${topic.title}…`);
    setErrorMessage(null);
    setSelectedStudyTopic(topic.id);
    setHasParsedQuestion(false);
    try {
      const prompt = [
        pasteText.trim(),
        `Create one clear, representative exam-style problem for this study-plan topic: ${topic.title}.`,
        `Use these learning goals: ${topic.learningGoals.join("; ")}. Keep the problem grounded in the supplied materials.`,
      ]
        .filter(Boolean)
        .join("\n\n");
      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: prompt,
          ...(intakeAttachments.length > 0 ? { attachments: intakeAttachments } : {}),
        }),
      });
      const spec = (await res.json()) as ProblemSpec & { error?: string };
      if (!res.ok) throw new Error(spec.error || `Lesson setup failed (${res.status}).`);
      const examQuestion = problemSpecToExamQuestion(spec, selectedMarks);
      setQuestionBank((previous) => [examQuestion, ...previous]);
      setSelectedQuestionId(examQuestion.id);
      setSelectedMinutes(examQuestion.timeLimitMinutes);
      setHasParsedQuestion(true);
      requestAnimationFrame(() =>
        document
          .getElementById("lesson-ready")
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not prepare this topic.");
      setSelectedStudyTopic(null);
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
        <header className="flex h-[62px] shrink-0 items-center justify-between gap-2 border-b border-[var(--chrome-border)] bg-white px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={exitToSetup}
              aria-label="Back to question"
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[var(--chrome-border)] text-[var(--muted-ink)] hover:bg-[var(--chrome)]"
            >
              <ArrowLeft className="size-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[10px] font-medium uppercase tracking-[0.13em] text-[#7c897d]">
                {selectedQuestion.course} · Learning room
              </div>
              <h1 className="truncate text-sm font-semibold text-[#27342a] sm:text-[15px]">
                {selectedQuestion.title}
              </h1>
            </div>
          </div>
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
            className="rounded-full bg-[#eaf2e1] px-4 py-2 text-xs font-semibold text-[#4c693e] transition hover:bg-[#e1edda]"
          >
            Finish lesson
          </button>
        </header>

        {teachLostMarksContext && teachLostMarksContext.length > 0 && (
          <div className="border-b border-[#e7c8c3] bg-[#fff5f3] px-4 py-2 text-xs text-[#934940]">
            We’ll focus on {teachLostMarksContext.length} areas to improve from your last attempt.
          </div>
        )}

        <div className="grid min-h-0 flex-1 gap-3 p-2 sm:p-3 lg:grid-cols-[minmax(0,1fr)_370px] xl:grid-cols-[minmax(0,1fr)_410px]">
          <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[var(--chrome-border)] bg-[#eef1eb]">
            <div className="flex min-h-0 flex-1">
              <PenToolbar />
              <main className="min-h-0 flex-1 overflow-auto px-2 py-3 sm:px-5 sm:py-5">
                <Board connectStore className="min-h-[820px]" />
              </main>
            </div>
            <div className="border-t border-[#dfe5dc] bg-white px-4 py-2 text-[11px] text-[#7b877c]">
              Write with your finger, mouse, or stylus. Your tutor will pause for your work.
            </div>
          </section>

          <aside
            aria-label="Tutor conversation"
            className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[var(--chrome-border)] bg-white"
          >
            <div className="flex shrink-0 items-center gap-3 border-b border-[#e9ede7] px-4 py-3.5">
              <span className="flex size-9 items-center justify-center rounded-full bg-[#edf4e6] text-[#5f8143]">
                <Sparkles className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-[#2c3b2f]">Your tutor</h2>
                <p className="mt-0.5 text-[11px] text-[#829084]">
                  {tutorStatus === "idle"
                    ? "Ready when you are"
                    : tutorStatus === "speaking"
                      ? "Explaining this step"
                      : tutorStatus === "listening"
                        ? "Listening to you"
                        : tutorStatus === "thinking"
                          ? "Thinking through your question…"
                          : "Getting ready…"}
                </p>
              </div>
              <span className="rounded-full bg-[#f0f4eb] px-2.5 py-1 text-[10px] font-medium text-[#708070]">
                English
              </span>
            </div>
            <div
              className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#fbfcfa] px-3 py-4 sm:px-4"
              aria-live="polite"
            >
              {tutorTranscript.length === 0 && !tutorInputTranscript && !tutorOutputTranscript && (
                <div className="rounded-2xl rounded-tl-md border border-[#e8ece5] bg-white p-3.5 text-xs leading-6 text-[#5f6f62]">
                  <p className="font-medium text-[#354638]">Let’s work through this together.</p>
                  <p className="mt-1">
                    I’ll explain the idea, write each step on the board, and pause so you can try
                    the important parts.
                  </p>
                </div>
              )}
              {tutorTranscript.map((entry) => (
                <div
                  key={entry.id}
                  className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-5 ${entry.role === "user" ? "ml-auto rounded-tr-md bg-[#e8f0df] text-[#44553f]" : "rounded-tl-md border border-[#e8ece5] bg-white text-[#58675b] shadow-sm"}`}
                >
                  {entry.text}
                </div>
              ))}
              {tutorInputTranscript && (
                <div className="ml-auto max-w-[92%] rounded-2xl rounded-tr-md bg-[#e8f0df] px-3.5 py-2.5 text-xs leading-5 text-[#44553f]">
                  {tutorInputTranscript}
                </div>
              )}
              {tutorOutputTranscript && (
                <div className="max-w-[92%] rounded-2xl rounded-tl-md border border-[#e8ece5] bg-white px-3.5 py-2.5 text-xs leading-5 text-[#58675b] shadow-sm">
                  {tutorOutputTranscript}
                </div>
              )}
            </div>
            <details className="group shrink-0 border-t border-[#e9ede7] bg-white">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-xs font-semibold text-[#5e6f60]">
                <span className="flex size-5 items-center justify-center rounded-full bg-[#eff4e9] font-mono text-[10px] text-[#648247]">
                  {selectedQuestion.rubric.length}
                </span>
                Lesson outline
                <ArrowRight className="ml-auto size-3.5 rotate-90 transition-transform group-open:rotate-[270deg]" />
              </summary>
              <ol className="max-h-36 space-y-1.5 overflow-y-auto px-4 pb-3">
                {selectedQuestion.rubric.map((criterion, index) => (
                  <li
                    key={criterion.id}
                    className="flex items-start gap-2 text-[11px] leading-5 text-[#718073]"
                  >
                    <span className="mt-1 flex size-4 shrink-0 items-center justify-center rounded-full bg-[#f1f3ef] font-mono text-[9px] text-[#718073]">
                      {index + 1}
                    </span>
                    {criterion.criterion}
                  </li>
                ))}
              </ol>
            </details>
            <div className="shrink-0 space-y-2 border-t border-[#e9ede7] bg-white p-3 sm:p-4">
              <SubtitleBar />
              <VoiceDock />
              <button
                type="button"
                onClick={handleShowModelAnswerLayout}
                className="w-full rounded-full px-3 py-2 text-[11px] font-semibold text-[#657a5d] transition hover:bg-[#f2f5ef]"
              >
                How to present this in an exam
              </button>
            </div>
          </aside>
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
  if (stage === "setup" && initialTab === "intake") {
    return (
      <div className="min-h-screen bg-[var(--chrome)] text-[var(--text)]">
        <header className="border-b border-[var(--chrome-border)] bg-white/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
            <DryRunLogo />
            <Link
              href="/"
              className="text-sm font-medium text-[var(--muted-ink)] transition hover:text-[var(--text)]"
            >
              Back to home
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-16">
          <div className="mb-9 flex items-center gap-2 text-xs font-medium text-[#7c897d]">
            <span className="flex size-6 items-center justify-center rounded-full bg-[#e6f0d9] font-mono text-[10px] text-[#52723c]">
              1
            </span>
            <span className="text-[#6d7b6e]">Your material</span>
            <span className="h-px w-8 bg-[#dfe6dc]" />
            <span
              className={`flex size-6 items-center justify-center rounded-full font-mono text-[10px] ${studyPlan ? "bg-[#e6f0d9] text-[#52723c]" : "bg-[#f0f3ed]"}`}
            >
              2
            </span>{" "}
            Study plan <span className="h-px w-8 bg-[#dfe6dc]" />
            <span className="flex size-6 items-center justify-center rounded-full bg-[#f0f3ed] font-mono text-[10px]">
              3
            </span>{" "}
            Whiteboard
          </div>

          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#dfe7d9] bg-white px-3 py-1.5 text-[11px] font-medium text-[#627b4d]">
              <Sparkles className="size-3.5" /> Your personal study room
            </div>
            <h1 className="mt-4 text-3xl font-semibold tracking-[-0.045em] text-[#202b23] sm:text-4xl">
              What are you working on?
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#6c7a6f] sm:text-base">
              Add your course notes or past papers. DryRun will organize the topics into a study
              plan, then teach them with worked problems on the whiteboard.
            </p>
          </div>

          <form
            onSubmit={handleBuildStudyPlan}
            className="mt-8 rounded-[22px] border border-[#dfe6dc] bg-white p-3 shadow-[0_18px_55px_rgba(42,62,44,0.08)] sm:p-5"
          >
            <label htmlFor="learning-question" className="sr-only">
              Paste your question
            </label>
            <textarea
              id="learning-question"
              rows={5}
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              placeholder="Add a question or say what you’re preparing for…"
              className="w-full resize-y rounded-2xl bg-[#fbfcfa] px-4 py-4 text-sm leading-6 text-[#29352c] placeholder:text-[#9aa59b] outline-none ring-1 ring-inset ring-[#e9ede6] transition focus:ring-2 focus:ring-[#9fc36e]"
            />
            {intakeAttachments.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {intakeAttachments.map((file, index) => (
                  <span
                    key={`${file.fileName}-${index}`}
                    className="inline-flex max-w-full items-center gap-2 rounded-full border border-[#e4eadf] bg-[#f8faf6] px-3 py-1.5 text-[11px] text-[#5c7055]"
                  >
                    <CheckCircle2 className="size-3.5 shrink-0 text-[#659147]" />
                    <span className="max-w-[220px] truncate">{file.fileName}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${file.fileName}`}
                      onClick={() =>
                        setIntakeAttachments((current) => current.filter((_, i) => i !== index))
                      }
                      className="font-semibold text-[#849083] hover:text-[#354536]"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            {intakeImageB64 && (
              <div className="mt-3 flex items-center justify-between rounded-xl border border-[#e4eadf] bg-[#f8faf6] px-3 py-2 text-xs text-[#5c7055]">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-[#659147]" /> Photo attached and ready to
                  read
                </span>
                <button
                  type="button"
                  onClick={() => setIntakeImageB64("")}
                  className="px-2 py-1 text-[#778579] hover:text-[#374738]"
                >
                  Remove
                </button>
              </div>
            )}
            <div className="mt-3 flex flex-col-reverse gap-3 border-t border-[#edf0eb] pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <input
                  ref={materialsInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,application/pdf,image/png,image/jpeg,image/webp,text/plain,text/markdown,text/csv"
                  onChange={(event) => void handleCourseFiles(event.target.files)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => materialsInputRef.current?.click()}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-[#e0e7dc] px-4 text-xs font-semibold text-[#596a5b] transition hover:bg-[#f7f9f5]"
                >
                  <ImagePlus className="size-4 text-[#708f50]" /> Add files
                </button>
                <span className="hidden text-[11px] text-[#939e93] sm:inline">
                  PDF, images, TXT, MD, CSV · up to 6
                </span>
              </div>
              <button
                type="submit"
                disabled={busyMessage !== null || (!pasteText.trim() && !intakeAttachments.length)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#a9d937] px-5 text-sm font-semibold text-[#26331d] shadow-sm transition hover:bg-[#b6e34b] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busyMessage ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4" />
                )}
                {busyMessage ? busyMessage : "Build my study plan"}
                {!busyMessage && <ArrowRight className="size-4" />}
              </button>
            </div>
            {errorMessage && (
              <p
                role="alert"
                className="mt-3 rounded-xl bg-[#fff3f1] px-3 py-2 text-xs text-[#a4463f]"
              >
                {errorMessage}
              </p>
            )}
          </form>

          {studyPlan && (
            <section aria-labelledby="study-plan-heading" className="mt-7">
              <div className="mb-4">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6d8657]">
                  Your study plan
                </p>
                <h2
                  id="study-plan-heading"
                  className="mt-1 text-xl font-semibold tracking-tight text-[#2b382d]"
                >
                  {studyPlan.title}
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#718073]">{studyPlan.sourceSummary}</p>
              </div>
              <ol className="space-y-2.5">
                {studyPlan.topics.map((topic, index) => (
                  <li
                    key={topic.id}
                    className="rounded-2xl border border-[#e2e9de] bg-white p-4 shadow-[0_4px_18px_rgba(42,62,44,0.03)] sm:p-5"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#edf4e6] font-mono text-xs font-semibold text-[#617f47]">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-[#2c392f]">{topic.title}</h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${topic.examPriority === "high" ? "bg-[#edf5e6] text-[#5e7b46]" : "bg-[#f3f5f1] text-[#758176]"}`}
                          >
                            {topic.examPriority} priority
                          </span>
                          <span className="text-[10px] text-[#89958a]">
                            {topic.estimatedMinutes} min
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-5 text-[#718073]">{topic.overview}</p>
                        <p className="mt-2 text-[11px] leading-5 text-[#879287]">{topic.reason}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busyMessage !== null}
                        onClick={() => void handleStartStudyTopic(topic)}
                        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-full bg-[#eef4e7] px-4 text-xs font-semibold text-[#54723e] transition hover:bg-[#e3edd7] disabled:opacity-50"
                      >
                        {busyMessage && selectedStudyTopic === topic.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <ArrowRight className="size-3.5" />
                        )}
                        Start this topic
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {hasParsedQuestion && (
            <section
              id="lesson-ready"
              aria-live="polite"
              className="mt-5 rounded-2xl border border-[#dfe8d7] bg-[#f8fbf5] p-4 sm:p-5"
            >
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#e7f0dc] text-[#5c7f40]">
                  <CheckCircle2 className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6d8657]">
                    Ready to learn
                  </p>
                  <h2 className="mt-1 font-semibold text-[#2b382d]">{selectedQuestion.title}</h2>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#728073]">
                    {selectedQuestion.question}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHasParsedQuestion(false)}
                  className="text-xs text-[#778579] hover:text-[#354536]"
                >
                  Edit
                </button>
              </div>
              <button
                type="button"
                onClick={() => enterTeachMode()}
                className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#304b31] px-5 text-sm font-semibold text-white transition hover:bg-[#253d28] sm:w-auto"
              >
                Open my whiteboard <ArrowRight className="size-4" />
              </button>
            </section>
          )}

          <div className="mt-7 flex flex-col items-start justify-between gap-3 rounded-2xl border border-dashed border-[#d8e1d4] px-4 py-4 sm:flex-row sm:items-center sm:px-5">
            <div>
              <p className="text-sm font-medium text-[#465847]">Just looking around?</p>
              <p className="mt-1 text-xs text-[#7e8a7f]">
                Try a guided Dijkstra lesson on the shared board.
              </p>
            </div>
            <Link
              href="/session/dijkstra-shortest-path?problem=0"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-[#536d43] shadow-sm ring-1 ring-inset ring-[#e1e8dc] transition hover:bg-[#f4f8ef]"
            >
              Try a sample lesson <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </main>
      </div>
    );
  }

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
