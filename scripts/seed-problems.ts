import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

const draftedProblemSchema = z.object({
  text: z.string().min(1),
  marks: z.union([z.literal(3), z.literal(5), z.literal(10), z.literal(15)]),
  answer: z.string().min(1),
  solutionSteps: z.array(z.string().min(1)).min(1),
});

const draftedSetSchema = z.object({
  problems: z.array(draftedProblemSchema).length(4),
});

type DraftedSet = z.infer<typeof draftedSetSchema>;

interface SeedTopic {
  id: string;
  title: string;
  courseId: string;
  summary: string;
  traceEngine?: string;
}

function loadDotEnvLocal() {
  const envPath = resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function parseArg(prefix: string): string | undefined {
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function draftMockProblems(topic: SeedTopic): DraftedSet {
  return draftedSetSchema.parse({
    problems: [
      {
        text: `Define the core invariant behind ${topic.title} and give one small example.`,
        marks: 3,
        answer: `Core invariant for ${topic.title} explained cleanly with example.`,
        solutionSteps: ["State formal invariant", "Walk through 3-element example"],
      },
      {
        text: `Solve a short 5-mark numerical/trace problem on ${topic.title}.`,
        marks: 5,
        answer: `Intermediate state table and exact final answer for ${topic.title}.`,
        solutionSteps: ["Setup initial values", "Show 2 intermediate steps", "Box final answer"],
      },
      {
        text: `Full university midterm problem: perform a complete step-by-step dry run of ${topic.title} and analyze edge cases.`,
        marks: 10,
        answer: `Complete trace + complexity/edge-case justification for ${topic.title}.`,
        solutionSteps: [
          "Initial setup (2m)",
          "Full intermediate iterations (5m)",
          "Final answer + complexity proof (3m)",
        ],
      },
      {
        text: `Design & compare: solve an extended 15-mark ${topic.title} scenario and contrast it with its main alternative.`,
        marks: 15,
        answer: `Extended trace, optimality/correctness argument, and comparison table.`,
        solutionSteps: [
          "Formulate setup (3m)",
          "Complete worked trace (7m)",
          "Compare alternative tradeoffs (5m)",
        ],
      },
    ],
  });
}

async function main() {
  loadDotEnvLocal();

  const topicsPath = resolve(process.cwd(), "src/lib/curriculum/topics.json");
  const outPath = resolve(
    process.cwd(),
    parseArg("--out=") ?? "src/lib/curriculum/seeded-problems.review.json",
  );
  const courseFilter = parseArg("--course=");
  const limitRaw = parseArg("--limit=");
  const limit = limitRaw ? Math.max(1, Number.parseInt(limitRaw, 10)) : undefined;
  const useMock = hasFlag("--mock") || process.env.GEMINI_MOCK === "true";

  const allTopics = JSON.parse(readFileSync(topicsPath, "utf8")) as SeedTopic[];
  let targets = courseFilter ? allTopics.filter((t) => t.courseId === courseFilter) : allTopics;
  if (limit !== undefined) {
    targets = targets.slice(0, limit);
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.8-flash";

  if (!useMock && !apiKey) {
    console.error("Missing GEMINI_API_KEY in environment or .env.local (or pass --mock).");
    process.exit(1);
  }

  const ai = !useMock && apiKey ? new GoogleGenAI({ apiKey }) : null;
  const { $schema: _omit, ...responseJsonSchema } = z.toJSONSchema(draftedSetSchema) as Record<
    string,
    unknown
  >;
  void _omit;

  const reviewEntries: Array<{
    topicId: string;
    title: string;
    courseId: string;
    approved: false;
    problems: DraftedSet["problems"];
  }> = [];

  for (let i = 0; i < targets.length; i += 1) {
    const topic = targets[i]!;
    console.log(`[${i + 1}/${targets.length}] Drafting 4 problems for ${topic.id}...`);

    let drafted: DraftedSet;
    if (useMock || !ai) {
      drafted = draftMockProblems(topic);
    } else {
      const response = await ai.models.generateContent({
        model,
        contents: JSON.stringify({
          topicId: topic.id,
          title: topic.title,
          courseId: topic.courseId,
          summary: topic.summary,
          traceEngine: topic.traceEngine ?? null,
        }),
        config: {
          systemInstruction:
            "Draft 4 university CS/AI exam problems for this topic with marks from [3, 5, 10, 15], clear verified answers, and concise step-by-step solutionSteps.",
          responseMimeType: "application/json",
          responseJsonSchema,
        },
      });
      const text = response.text?.trim();
      if (!text) {
        throw new Error(`Empty Gemini response for topic ${topic.id}`);
      }
      drafted = draftedSetSchema.parse(JSON.parse(text));
    }

    reviewEntries.push({
      topicId: topic.id,
      title: topic.title,
      courseId: topic.courseId,
      approved: false,
      problems: drafted.problems,
    });
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    status: "pending_review",
    note: "Review and approve entries here before merging into src/lib/curriculum/topics.json.",
    count: reviewEntries.length,
    topics: reviewEntries,
  };

  writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(
    `Wrote ${reviewEntries.length} drafted topic sets to ${outPath} (live topics.json untouched).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
