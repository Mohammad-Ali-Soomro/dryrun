import type { BoardOp } from "@/lib/board/ops";
import type { SessionMockData, SessionStepItem } from "@/lib/curriculum/mock-data";
import { getMockSession } from "@/lib/curriculum/mock-data";
import type { CurriculumTopic } from "@/lib/curriculum/schema";
import { getCourseById, getTopicById } from "@/lib/curriculum";
import { normalizeRubricMarks } from "@/lib/exam/rubric";
import type { ExamQuestion } from "@/lib/exam/schemas";
import { getDefaultMinutesForMarks } from "@/lib/exam/timer";
import type { LessonPlan, ProblemSpec } from "@/lib/gemini/schemas";
import type { SessionContextPayload } from "@/lib/live/prompt";
import { frameToBoardOps, traceInitToBoardOps } from "@/lib/trace/board-bridge";
import { getTraceEngine, runTrace } from "@/lib/trace/registry";
import type { Trace } from "@/lib/trace/types";

export interface CurriculumLaunchBundle {
  session: SessionMockData;
  initialBoardOps: BoardOp[];
  sessionContext: SessionContextPayload;
  examQuestion: ExamQuestion;
}

export function buildCurriculumExamQuestion(
  topic: CurriculumTopic,
  problemIndex = 0,
): ExamQuestion {
  const course = getCourseById(topic.courseId);
  const problem = topic.sampleProblems[problemIndex] ?? topic.sampleProblems[0]!;
  const engine = topic.traceEngine ? getTraceEngine(topic.traceEngine) : undefined;
  const marks = problem.marks;

  const rubric = normalizeRubricMarks(
    [
      { id: "c1", criterion: "Problem setup & initial state / definitions", marks: marks * 0.2 },
      {
        id: "c2",
        criterion: `Step-by-step execution of ${topic.title}`,
        marks: marks * 0.5,
      },
      {
        id: "c3",
        criterion: "Final answer verification, edge cases & complexity",
        marks: marks * 0.3,
      },
    ],
    marks,
  );

  return {
    id: `${topic.id}-p${problemIndex}`,
    course: course?.code ?? topic.courseId,
    topic: topic.title,
    title: `${topic.title} (${marks} marks)`,
    question: problem.text,
    marks,
    timeLimitMinutes: getDefaultMinutesForMarks(marks),
    rubric,
    expectedAnswerStructure: [
      "1. State givens & initial state cleanly",
      "2. Show every intermediate iteration / derivation step",
      "3. Box final answer with time/space complexity",
    ],
    commonMistakes: [
      "Skipping intermediate table/pointer states needed for partial marks",
      "Omitting Big-O complexity or boundary cases",
    ],
    examTips: ["Write each rubric milestone under a labelled heading for maximum marks."],
    suggestedTrace: engine
      ? { name: engine.name, input: engine.defaultInput as Record<string, unknown> }
      : null,
    vivaQuestions: [
      {
        id: "v1",
        kind: "definition",
        questionUrdu: `${topic.title} ka core rule aur goal ek line mein batayein.`,
        questionEnglish: `State the core rule of ${topic.title}.`,
        expectedKeyPoints: [topic.title],
      },
      {
        id: "v2",
        kind: "complexity",
        questionUrdu: `${topic.title} ki time aur space complexity kya hai?`,
        questionEnglish: `What are the time and space complexities for ${topic.title}?`,
        expectedKeyPoints: ["Big-O time", "space complexity"],
      },
    ],
  };
}

export function buildTopicSessionBundle(
  topic: CurriculumTopic,
  problemIndex = 0,
): CurriculumLaunchBundle {
  const course = getCourseById(topic.courseId);
  const problem = topic.sampleProblems[problemIndex] ?? topic.sampleProblems[0]!;
  const engine = topic.traceEngine ? getTraceEngine(topic.traceEngine) : undefined;
  const trace: Trace | null = engine ? runTrace(engine.name, engine.defaultInput) : null;
  const examQuestion = buildCurriculumExamQuestion(topic, problemIndex);

  const initialBoardOps: BoardOp[] = [
    {
      op: "text",
      id: `topic-head-${topic.id}`,
      text: `${topic.title} (${problem.marks} marks)`,
      style: "heading",
      color: "ink",
    },
    {
      op: "text",
      id: `topic-prob-${topic.id}`,
      text: problem.text,
      style: "note",
      color: "ink",
    },
    ...(trace ? traceInitToBoardOps(trace).filter((o) => o.op !== "text") : []),
  ];

  const steps: SessionStepItem[] = trace
    ? trace.frames.slice(0, 8).map((frame, idx) => ({
        number: idx + 1,
        label: frame.explanation,
        status: idx === 0 ? "active" : "pending",
      }))
    : examQuestion.rubric.map((crit, idx) => ({
        number: idx + 1,
        label: `${crit.criterion} (${crit.marks}m)`,
        status: idx === 0 ? "active" : "pending",
      }));

  const fallback = getMockSession(topic.id);
  const minutes = getDefaultMinutesForMarks(problem.marks);

  const session: SessionMockData = {
    ...fallback,
    id: topic.id,
    title: topic.title,
    course: course?.code ?? topic.courseId,
    mode: "teach",
    currentStep: 1,
    totalSteps: steps.length,
    examTimerLabel: `${String(minutes).padStart(2, "0")}:00`,
    steps,
    subtitles: {
      urdu: `${topic.title} شروع کرتے ہیں — ${problem.marks} marks کا سوال ہے۔`,
      roman: `${topic.title} shuru karte hain — yeh ${problem.marks} marks ka sawal hai.`,
      english: `Starting ${topic.title} (${problem.marks} marks): ${problem.text}`,
    },
  };

  const problemSpec: ProblemSpec = {
    subject: course?.code ?? topic.courseId,
    topic: topic.title,
    question: problem.text,
    marks: problem.marks,
    givens: [topic.summary],
    kind: trace ? "trace" : "conceptual",
    suggestedTrace: examQuestion.suggestedTrace ?? null,
  };

  const lessonPlan: LessonPlan = {
    title: topic.title,
    steps: trace
      ? trace.frames.map((frame, idx) => ({
          id: frame.id,
          goal: frame.explanation,
          boardOps: frameToBoardOps(trace, frame, idx),
          spokenOutlineEnglish: frame.explanation,
          expectedStudentStep: idx === 1 ? "Write the updated step on the board" : null,
          commonMistakes: examQuestion.commonMistakes,
          marks: Math.max(1, Math.round(problem.marks / Math.max(1, trace.frames.length))),
        }))
      : examQuestion.rubric.map((crit, idx) => ({
          id: crit.id,
          goal: crit.criterion,
          boardOps: [
            {
              op: "step",
              id: `plan-step-${idx + 1}`,
              index: idx + 1,
              label: crit.criterion,
            },
          ],
          spokenOutlineEnglish: crit.criterion,
          expectedStudentStep: idx === 1 ? "Write the intermediate step" : null,
          commonMistakes: examQuestion.commonMistakes,
          marks: crit.marks,
        })),
    finalAnswer: trace ? JSON.stringify(trace.result) : topic.summary,
    examTips: examQuestion.examTips,
  };

  const sessionContext: SessionContextPayload = {
    problemSpec,
    lessonPlan,
    trace,
    settings: {
      examMode: true,
      tryFrequency: "key_steps",
      subtitleLanguage: "english",
    },
  };

  return {
    session,
    initialBoardOps,
    sessionContext,
    examQuestion,
  };
}

export function resolveSessionBundleFromParams(params: {
  id: string;
  problemParam?: string;
  queryText?: string;
}): Partial<CurriculumLaunchBundle> & { session: SessionMockData } {
  const topic = getTopicById(params.id);
  if (topic) {
    const idx = params.problemParam
      ? Math.max(0, Number.parseInt(params.problemParam, 10) || 0)
      : 0;
    return buildTopicSessionBundle(topic, idx);
  }

  if (params.id === "custom" && params.queryText?.trim()) {
    const cleanQ = params.queryText.trim();
    const base = getMockSession("custom");
    return {
      session: {
        ...base,
        id: "custom",
        title: cleanQ.slice(0, 60),
        subtitles: {
          urdu: "آپ کا سوال board پر لکھ دیا گیا ہے — آئیے step by step حل کرتے ہیں۔",
          roman: "Aap ka sawal board par likh diya hai — aaiye step by step solve karte hain.",
          english: `Solving: ${cleanQ}`,
        },
      },
      initialBoardOps: [
        {
          op: "text",
          id: "custom-q-heading",
          text: "Custom Exam Problem",
          style: "heading",
          color: "ink",
        },
        {
          op: "text",
          id: "custom-q-body",
          text: cleanQ,
          style: "note",
          color: "ink",
        },
      ],
    };
  }

  return { session: getMockSession(params.id) };
}
