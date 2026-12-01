import type { Part } from "@google/genai";
import { aggregateMarkBreakdown, normalizeRubricMarks } from "@/lib/exam/rubric";
import {
  examGenerateResponseSchema,
  rawMarkOutputSchema,
  vivaEvaluateResponseSchema,
  type ExamGenerateRequest,
  type ExamGenerateResponse,
  type MarkRequest,
  type MarkResult,
  type VivaEvaluateRequest,
  type VivaEvaluateResponse,
} from "@/lib/exam/schemas";
import { getDefaultMinutesForMarks } from "@/lib/exam/timer";
import { getTraceEngine, runTrace } from "@/lib/trace/registry";
import { generateStructuredWithRetry, type GeminiClient } from "./client";
import { inferTraceFromProblem, resolveClient } from "./service";

export async function generateExamQuestionSet(
  input: ExamGenerateRequest,
  requestId: string,
  client?: GeminiClient,
): Promise<ExamGenerateResponse> {
  const ai = resolveClient(client);

  const generated = await generateStructuredWithRetry(ai, {
    schema: examGenerateResponseSchema,
    contents: JSON.stringify(input),
    systemInstruction: [
      "You are an exam question author for Pakistani CS and AI university exams (FAST/GIKI/LUMS/NUST style).",
      `Generate ${input.count} exam-style question(s) for course "${input.course}", topic "${input.topic}", each worth exactly ${input.marks} marks.`,
      "For each question, include: a clear problem statement, rubric [{id, criterion, marks}] whose marks sum strictly to the total marks, expectedAnswerStructure[], commonMistakes[], examTips[], and 4 short oral vivaQuestions (definition, why, compare, complexity) in natural Pakistani Roman Urdu + English.",
      "If the topic maps to a standard algorithm trace (e.g. dijkstra, bfs, dfs, quickSortLomuto, bellmanFord, lruPage, fcfs), set suggestedTrace accordingly.",
    ].join(" "),
    requestId,
    route: "/api/exam/generate",
    taskLabel: "exam-generate",
  });

  const normalizedQuestions = generated.questions.map((q) => {
    const inferred =
      q.suggestedTrace && getTraceEngine(q.suggestedTrace.name)
        ? q.suggestedTrace
        : inferTraceFromProblem({
            subject: q.course,
            topic: q.topic,
            question: q.question,
            marks: input.marks,
            givens: [],
            kind: "trace",
            suggestedTrace: null,
          });

    return {
      ...q,
      marks: input.marks,
      timeLimitMinutes: q.timeLimitMinutes || getDefaultMinutesForMarks(input.marks),
      rubric: normalizeRubricMarks(q.rubric, input.marks),
      suggestedTrace: inferred,
    };
  });

  return { questions: normalizedQuestions };
}

export async function markMockExamSubmission(
  input: MarkRequest,
  requestId: string,
  client?: GeminiClient,
): Promise<MarkResult> {
  const ai = resolveClient(client);
  const normalizedRubric = normalizeRubricMarks(input.question.rubric, input.question.marks);

  let deterministicGroundTruth: unknown = null;
  if (input.question.suggestedTrace && getTraceEngine(input.question.suggestedTrace.name)) {
    try {
      const trace = runTrace(
        input.question.suggestedTrace.name,
        input.question.suggestedTrace.input,
      );
      deterministicGroundTruth = {
        algorithm: trace.algorithm,
        result: trace.result,
        finalExplanation: trace.frames[trace.frames.length - 1]?.explanation,
      };
    } catch {
      deterministicGroundTruth = null;
    }
  }

  const parts: Part[] = [];
  if (input.pngBase64) {
    parts.push({
      inlineData: {
        mimeType: "image/png",
        data: input.pngBase64,
      },
    });
  }

  parts.push({
    text: JSON.stringify({
      question: input.question.question,
      totalMarks: input.question.marks,
      rubric: normalizedRubric,
      expectedAnswerStructure: input.question.expectedAnswerStructure,
      commonMistakes: input.question.commonMistakes,
      deterministicGroundTruth,
      typedText: input.typedText ?? "",
      timeTakenSeconds: input.timeTakenSeconds,
    }),
  });

  const rawMark = await generateStructuredWithRetry(ai, {
    schema: rawMarkOutputSchema,
    contents: [{ role: "user", parts }],
    systemInstruction: [
      "You are a strict yet constructive Pakistani CS/AI university examiner marking a written mock exam.",
      "Read the student's handwritten whiteboard PNG (if attached) and/or typedText, transcribe key steps into transcribedWork, and score EACH criterionId in the rubric cleanly from 0 up to its max marks.",
      "Give specific reasons for every deducted mark (e.g., which vertex, edge relaxation, base case, or complexity term was wrong or missing).",
      "If deterministicGroundTruth is provided, never contradict its numeric results.",
    ].join(" "),
    requestId,
    route: "/api/mark",
    taskLabel: "exam-mark",
  });

  // TypeScript aggregates, clamps, computes percentages and exact lostMarks[]
  return aggregateMarkBreakdown(rawMark, {
    marks: input.question.marks,
    rubric: normalizedRubric,
  });
}

export async function evaluateVivaAnswer(
  input: VivaEvaluateRequest,
  requestId: string,
  client?: GeminiClient,
): Promise<VivaEvaluateResponse> {
  const ai = resolveClient(client);
  return generateStructuredWithRetry(ai, {
    schema: vivaEvaluateResponseSchema,
    contents: JSON.stringify(input),
    systemInstruction: [
      "You are Ustad conducting a quick CS/AI viva voce.",
      "Score the student's answer from 0 to 2 (0 = incorrect/off-track, 1 = partially right or missing key detail, 2 = clear and accurate).",
      "Return a concise 1-line reason in conversational Pakistani Roman Urdu mixed with English CS technical terms, plus the idealKeyPoint.",
    ].join(" "),
    requestId,
    route: "/api/exam/viva",
    taskLabel: "exam-viva",
  });
}
