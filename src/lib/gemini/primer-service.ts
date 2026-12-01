import { getCourseById, getTopicById } from "@/lib/curriculum";
import { topicPrimerSchema, type CurriculumTopic, type TopicPrimer } from "@/lib/curriculum/schema";
import { generateStructuredWithRetry, type GeminiClient } from "./client";
import { resolveClient } from "./service";

// In-memory server cache so repeated primer requests return instantly
const primerCache = new Map<string, TopicPrimer>();

export function buildDeterministicPrimer(topic: CurriculumTopic): TopicPrimer {
  const course = getCourseById(topic.courseId);
  return {
    topicId: topic.id,
    overviewUrdu: `${topic.title} (${course?.code ?? topic.courseId}) ka core concept exam mein step-by-step table ya diagram ke sath solve karna hota hai. Har step likh kar marks secure karein.`,
    overviewEnglish: `${topic.summary} Focus on invariants, intermediate state updates, and stating exact time/space complexity.`,
    keyFormulaOrRule:
      topic.traceEngine !== undefined
        ? `Deterministic trace engine available: ${topic.traceEngine} — verify every intermediate state against code ground truth.`
        : `Structure your exam solution with: (1) Givens & setup, (2) Intermediate derivations/steps, (3) Boxed final answer.`,
    examChecklist: [
      "Write initial state / givens cleanly before starting iterations.",
      "Label every intermediate step, pointer, or table row clearly.",
      "Box your final answer and mention Big-O complexity or edge cases.",
    ],
    quickExample:
      topic.sampleProblems[0]?.text ?? `Practice solving a ${topic.title} problem step by step.`,
  };
}

export async function generateTopicPrimer(
  topicId: string,
  requestId: string,
  client?: GeminiClient,
): Promise<{ primer: TopicPrimer; cached: boolean }> {
  const existing = primerCache.get(topicId);
  if (existing) {
    return { primer: existing, cached: true };
  }

  const topic = getTopicById(topicId);
  if (!topic) {
    throw new Error(`Unknown curriculum topic: ${topicId}`);
  }

  const course = getCourseById(topic.courseId);
  const ai = resolveClient(client);

  const primer = await generateStructuredWithRetry(ai, {
    schema: topicPrimerSchema,
    contents: JSON.stringify({
      topicId: topic.id,
      title: topic.title,
      course: course ? `${course.code} - ${course.name}` : topic.courseId,
      summary: topic.summary,
      sampleProblem: topic.sampleProblems[0]?.text ?? "",
      traceEngine: topic.traceEngine ?? null,
    }),
    systemInstruction: [
      "You are Ustad writing a concise exam primer for a Pakistani CS/AI university student.",
      "Return: overviewUrdu (1-2 crisp sentences in Roman Urdu mixed with English CS technical terms),",
      "overviewEnglish (1-2 concise sentences), keyFormulaOrRule (exact formula, invariant, or algorithm rule),",
      "examChecklist (3 short bullet items examiners award marks for), and quickExample (a mini 2-line worked intuition).",
    ].join(" "),
    requestId,
    route: "/api/curriculum/primer",
    taskLabel: "primer",
  });

  const normalized = { ...primer, topicId: topic.id };
  primerCache.set(topic.id, normalized);
  return { primer: normalized, cached: false };
}

export function clearPrimerCache(): void {
  primerCache.clear();
}
