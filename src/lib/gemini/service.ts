import type { Part } from "@google/genai";
import { frameToBoardOps, traceInitToBoardOps } from "@/lib/trace/board-bridge";
import { getTraceEngine, listTraceEngines, runTrace } from "@/lib/trace/registry";
import { generateStructuredWithRetry, getGeminiClient, type GeminiClient } from "./client";
import { verifyMathEquivalence } from "./math-verify";
import { MockGeminiClient } from "./mock-client";
import {
  lessonPlanSchema,
  problemSpecSchema,
  studyPlanSchema,
  traceLessonWordingSchema,
  transliterateResponseSchema,
  verifyResponseSchema,
  type IntakeRequest,
  type LessonPlan,
  type LessonPlanStep,
  type ProblemSpec,
  type StudyPlan,
  type TransliterateRequest,
  type TransliterateResponse,
  type VerifyRequest,
  type VerifyResponse,
} from "./schemas";

export function resolveClient(client?: GeminiClient): GeminiClient {
  if (client) return client;
  if (process.env.GEMINI_MOCK === "true") {
    return new MockGeminiClient();
  }
  return getGeminiClient();
}

export function inferTraceFromProblem(problem: ProblemSpec): {
  name: string;
  input: Record<string, unknown>;
} | null {
  if (problem.suggestedTrace && getTraceEngine(problem.suggestedTrace.name)) {
    return problem.suggestedTrace;
  }
  const haystack = `${problem.topic} ${problem.question}`.toLowerCase();
  const engines = listTraceEngines();

  const aliasMap: [RegExp, string][] = [
    [/dijkstra/, "dijkstra"],
    [/quicksort.*hoare|hoare/, "quickSortHoare"],
    [/quicksort|lomuto/, "quickSortLomuto"],
    [/mergesort|merge sort/, "mergeSort"],
    [/heapsort|heap sort/, "heapSort"],
    [/bubblesort|bubble sort/, "bubbleSort"],
    [/selectionsort|selection sort/, "selectionSort"],
    [/insertionsort|insertion sort/, "insertionSort"],
    [/binary search(?! tree)/, "binarySearch"],
    [/\bbfs\b|breadth[- ]first/, "bfs"],
    [/\bdfs\b|depth[- ]first/, "dfs"],
    [/\bprim\b/, "prim"],
    [/kruskal/, "kruskal"],
    [/bellman/, "bellmanFord"],
    [/topological|kahn/, "topologicalSort"],
    [/\bavl\b/, "avl"],
    [/\bbst\b|binary search tree/, "bst"],
    [/banker/, "bankersAlgorithm"],
    [/round robin/, "roundRobin"],
    [/srtf/, "srtf"],
    [/\bsjf\b/, "sjf"],
    [/\bfcfs\b/, "fcfs"],
    [/lru/, "lruPage"],
    [/fifo/, "fifoPage"],
    [/knapsack/, "knapsackDP"],
    [/\blcs\b/, "lcsDP"],
    [/alpha[- ]beta|minimax/, "minimaxAlphaBeta"],
    [/a\*|a star/, "aStar"],
    [/k-means|kmeans/, "kMeans"],
  ];

  for (const [re, name] of aliasMap) {
    if (re.test(haystack)) {
      const eng = getTraceEngine(name);
      if (eng) return { name, input: eng.defaultInput as Record<string, unknown> };
    }
  }

  for (const eng of engines) {
    if (haystack.includes(eng.name.toLowerCase())) {
      return { name: eng.name, input: eng.defaultInput as Record<string, unknown> };
    }
  }
  return null;
}

export async function intakeProblem(
  input: IntakeRequest,
  requestId: string,
  client?: GeminiClient,
): Promise<ProblemSpec> {
  const ai = resolveClient(client);
  const availableTraces = listTraceEngines()
    .map((e) => `${e.name} (${e.label})`)
    .join(", ");

  const parts: Part[] = [];
  if (input.imageBase64) {
    parts.push({
      inlineData: {
        mimeType: input.imageMimeType,
        data: input.imageBase64,
      },
    });
  }
  if (input.attachments?.length) {
    for (const attachment of input.attachments) {
      if (attachment.text !== undefined) {
        parts.push({ text: `Source file: ${attachment.fileName}\n${attachment.text}` });
      } else if (attachment.base64) {
        parts.push({
          inlineData: {
            mimeType: attachment.mimeType,
            data: attachment.base64,
          },
        });
        parts.push({ text: `The preceding document is named ${attachment.fileName}.` });
      }
    }
  }
  if (input.text) {
    parts.push({ text: input.text });
  } else if (!input.attachments?.length && !input.imageBase64) {
    parts.push({
      text: "Extract the CS/AI/Math exam problem from this image. Preserve code blocks, tables, and LaTeX math.",
    });
  }

  return generateStructuredWithRetry(ai, {
    schema: problemSpecSchema,
    contents: [{ role: "user", parts }],
    systemInstruction: [
      "You are the DryRun exam intake parser for CS & AI undergraduates.",
      "Read the user's question and attached course material as context, then return one clear ProblemSpec JSON for the first useful guided lesson. If the request names a topic or exam goal, honor it; otherwise choose a representative topic and question from the uploaded material.",
      "Preserve code formatting, table rows, and math equations in LaTeX. Add relevant source facts to givens so the next lesson steps stay grounded in the material.",
      `If the problem asks to trace/dry-run an algorithm, set kind='trace' and populate suggestedTrace with one of: ${availableTraces}.`,
    ].join(" "),
    requestId,
    route: "/api/intake",
    taskLabel: "intake",
  });
}

export async function buildStudyPlan(
  input: IntakeRequest,
  requestId: string,
  client?: GeminiClient,
): Promise<StudyPlan> {
  const ai = resolveClient(client);
  const parts: Part[] = [];
  if (input.text) parts.push({ text: input.text });
  if (input.imageBase64) {
    parts.push({ inlineData: { mimeType: input.imageMimeType, data: input.imageBase64 } });
  }
  for (const attachment of input.attachments ?? []) {
    if (attachment.text !== undefined) {
      parts.push({ text: `Source file: ${attachment.fileName}\n${attachment.text}` });
    } else if (attachment.base64) {
      parts.push({
        inlineData: { mimeType: attachment.mimeType, data: attachment.base64 },
      });
      parts.push({ text: `The preceding document is named ${attachment.fileName}.` });
    }
  }

  return generateStructuredWithRetry(ai, {
    schema: studyPlanSchema,
    contents: [{ role: "user", parts }],
    systemInstruction: [
      "You are DryRun, an expert exam-preparation tutor. Inspect the supplied course material and create a concise study roadmap grounded only in that material.",
      "Group overlapping ideas into clear topics, put prerequisites before dependent topics, and rank exam priority from explicit emphasis in the material. Do not invent syllabus topics, past-paper frequency, or exam guarantees.",
      "Return 1 to 12 topics. Keep each overview and reason to one sentence, give 2 to 5 concrete learning goals, and estimate focused study minutes for each topic.",
    ].join(" "),
    requestId,
    route: "/api/study-plan",
    taskLabel: "study-plan",
  });
}

export async function planLesson(
  problem: ProblemSpec,
  requestId: string,
  client?: GeminiClient,
): Promise<LessonPlan> {
  const ai = resolveClient(client);
  const traceSpec =
    problem.kind === "trace" || problem.suggestedTrace ? inferTraceFromProblem(problem) : null;

  if (traceSpec) {
    // Ground truth comes deterministically from the TypeScript trace engine
    const trace = runTrace(traceSpec.name, traceSpec.input);
    const initOps = traceInitToBoardOps(trace);

    let wording;
    try {
      wording = await generateStructuredWithRetry(ai, {
        schema: traceLessonWordingSchema,
        contents: JSON.stringify({
          problem,
          algorithm: trace.algorithm,
          title: trace.title,
          frames: trace.frames.map((f) => ({
            id: f.id,
            explanation: f.explanation,
            state: f.state,
          })),
          result: trace.result,
        }),
        systemInstruction: [
          "You are the DryRun exam lesson planner.",
          "An exact deterministic trace has ALREADY been computed. NEVER alter any numbers or results.",
          "For each frameId, provide a concise exam goal, spokenOutlineEnglish, commonMistakes, and mark 1-2 pivotal steps with tryThisStep=true and expectedStudentStep.",
        ].join(" "),
        requestId,
        route: "/api/plan",
        taskLabel: "plan-trace",
      });
    } catch {
      // Deterministic fallback wording if model wording fails while trace succeeded
      wording = {
        title: trace.title,
        steps: trace.frames.map((f, idx) => ({
          frameId: f.id,
          goal: f.explanation,
          spokenOutlineEnglish: f.explanation,
          tryThisStep: idx === Math.min(1, trace.frames.length - 1),
          expectedStudentStep: null,
          commonMistakes: [],
          marks: null,
        })),
        examTips: ["Write every intermediate table/pointer update cleanly for full credit."],
      };
    }

    const wordingByFrame = new Map(wording.steps.map((s) => [s.frameId, s]));
    const steps: LessonPlanStep[] = trace.frames.map((frame, idx) => {
      const w = wordingByFrame.get(frame.id);
      const stepOps = [
        ...(idx === 0 ? initOps : []),
        ...frameToBoardOps(trace, frame, idx),
        ...(w?.tryThisStep && w.expectedStudentStep
          ? [
              {
                op: "tryStep" as const,
                id: `${frame.id}-try`,
                prompt: w.goal,
              },
            ]
          : []),
      ];

      return {
        id: frame.id,
        goal: w?.goal ?? frame.explanation,
        boardOps: stepOps,
        spokenOutlineEnglish: w?.spokenOutlineEnglish ?? frame.explanation,
        expectedStudentStep: w?.expectedStudentStep ?? null,
        commonMistakes: w?.commonMistakes ?? [],
        marks: w?.marks ?? null,
      };
    });

    return lessonPlanSchema.parse({
      title: wording.title || trace.title,
      steps,
      finalAnswer: JSON.stringify(trace.result),
      examTips: wording.examTips,
    });
  }

  return generateStructuredWithRetry(ai, {
    schema: lessonPlanSchema,
    contents: JSON.stringify(problem),
    systemInstruction: [
      "You are the DryRun exam lesson planner for CS & AI undergraduates.",
      "Break the problem into clear exam-oriented steps with typed BoardOps (text, math, code, step, tryStep) and expectedStudentStep where appropriate.",
    ].join(" "),
    requestId,
    route: "/api/plan",
    taskLabel: "plan-general",
  });
}

export async function verifyStudentWork(
  input: VerifyRequest,
  requestId: string,
  client?: GeminiClient,
): Promise<VerifyResponse> {
  const ai = resolveClient(client);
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
      lessonPlanStepId: input.lessonPlanStepId,
      expectedStep: input.expectedStep,
      typedText: input.typedText ?? "",
      context: input.context,
    }),
  });

  const modelResult = await generateStructuredWithRetry(ai, {
    schema: verifyResponseSchema,
    contents: [{ role: "user", parts }],
    systemInstruction: [
      "You are the DryRun handwriting & step verifier.",
      "Read the student's handwritten PNG (if provided) and/or typedText, transcribe it cleanly into transcribedWork, compare against expectedStep, and return verdict, whatsWrong, a 3-tier hintLadder [nudge, hint, reveal], and nextStep.",
    ].join(" "),
    requestId,
    route: "/api/verify",
    taskLabel: "verify",
  });

  // Deterministic mathjs override for numeric/algebraic steps
  const studentExpr = input.typedText?.trim() || modelResult.transcribedWork.trim();
  const mathCheck = verifyMathEquivalence(input.expectedStep, studentExpr);

  if (mathCheck.isNumericOrAlgebraic) {
    if (mathCheck.matches && modelResult.verdict !== "correct") {
      return {
        ...modelResult,
        verdict: "correct",
        whatsWrong: "",
      };
    }
    if (!mathCheck.matches && modelResult.verdict === "correct") {
      return {
        ...modelResult,
        verdict: "incorrect",
        whatsWrong: `Computed check mismatch: expected ${mathCheck.expectedNormalized}, got ${mathCheck.studentNormalized}.`,
      };
    }
  }

  return modelResult;
}

export async function transliterateBatch(
  input: TransliterateRequest,
  requestId: string,
  client?: GeminiClient,
): Promise<TransliterateResponse> {
  const ai = resolveClient(client);
  return generateStructuredWithRetry(ai, {
    schema: transliterateResponseSchema,
    contents: JSON.stringify(input.sentences),
    systemInstruction: [
      "Transliterate each Pakistani Urdu sentence into natural Roman Urdu.",
      "Keep English CS technical terms (stack, pointer, recursion, O(n log n), heap, graph) intact in English.",
      "Return the exact same number of strings in romanized[].",
    ].join(" "),
    requestId,
    route: "/api/transliterate",
    taskLabel: "transliterate",
  });
}
