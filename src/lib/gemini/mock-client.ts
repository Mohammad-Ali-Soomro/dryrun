import type { GeminiClient, StructuredGenerateParams } from "./client";

export interface MockGeminiClientOptions {
  failFirstAttempt?: boolean;
  overrideVerifyResponse?: Record<string, unknown>;
}

/**
 * Deterministic mock Gemini client for Vitest suites and offline testing.
 */
export class MockGeminiClient implements GeminiClient {
  private attempts = 0;
  private readonly options: MockGeminiClientOptions;

  constructor(options: MockGeminiClientOptions = {}) {
    this.options = options;
  }

  public get attemptCount(): number {
    return this.attempts;
  }

  public async generateStructured<T>(params: StructuredGenerateParams<T>): Promise<T> {
    this.attempts += 1;
    if (this.options.failFirstAttempt && this.attempts === 1) {
      // Simulate malformed schema response so retry logic is exercised
      return params.schema.parse({ invalid: true });
    }

    const label = params.taskLabel ?? params.route;

    if (label === "intake") {
      const promptText =
        typeof params.contents === "string" ? params.contents : JSON.stringify(params.contents);
      const wantsDijkstra = /dijkstra/i.test(promptText);
      const wantsQuick = /quicksort|lomuto/i.test(promptText);

      const mockSpec = wantsDijkstra
        ? {
            subject: "Algorithms",
            topic: "Dijkstra Shortest Path",
            question: "Run Dijkstra shortest path algorithm starting from vertex A.",
            marks: 10,
            givens: ["Nodes: A, B, C, D", "Start vertex: A"],
            kind: "trace",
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
          }
        : wantsQuick
          ? {
              subject: "DSA",
              topic: "QuickSort Lomuto Partition",
              question: "Trace QuickSort Lomuto partition on [8, 3, 7, 1, 5].",
              marks: 10,
              givens: ["Array: [8, 3, 7, 1, 5]"],
              kind: "trace",
              suggestedTrace: {
                name: "quickSortLomuto",
                input: { values: [8, 3, 7, 1, 5] },
              },
            }
          : {
              subject: "Algorithms",
              topic: "Asymptotic Analysis",
              question: "Solve the recurrence T(n) = 2T(n/2) + n.",
              marks: 5,
              givens: ["a = 2, b = 2, f(n) = n"],
              kind: "derivation",
              suggestedTrace: null,
            };

      return params.schema.parse(mockSpec);
    }

    if (label === "plan-trace") {
      const rawText =
        typeof params.contents === "string" ? params.contents : JSON.stringify(params.contents);
      const frameIds = [...rawText.matchAll(/"id":"([^"]+)"/g)].map((m) => m[1]!);
      const uniqueIds = frameIds.length > 0 ? frameIds : ["frame-1"];

      const mockWording = {
        title: "Step-by-Step Guided Dry Run",
        steps: uniqueIds.map((frameId, idx) => ({
          frameId,
          goal: `Execute step ${idx + 1} accurately`,
          spokenOutlineEnglish: `In step ${idx + 1}, update the table and verify the current values.`,
          tryThisStep: idx === Math.min(1, uniqueIds.length - 1),
          expectedStudentStep: idx === Math.min(1, uniqueIds.length - 1) ? "dist[D] = 5" : null,
          commonMistakes: ["Forgetting to check already settled vertices"],
          marks: 2,
        })),
        examTips: ["Always show intermediate table values for partial marks."],
      };

      return params.schema.parse(mockWording);
    }

    if (label === "plan-general") {
      const mockPlan = {
        title: "Master Theorem Derivation",
        steps: [
          {
            id: "step-1",
            goal: "Identify a, b, and f(n)",
            boardOps: [
              { op: "step", id: "s1", index: 1, label: "Extract recurrence parameters" },
              { op: "math", id: "m1", latex: "a = 2,\\; b = 2,\\; f(n) = n" },
            ],
            spokenOutlineEnglish: "Read a, b, and f(n) directly from the recurrence.",
            expectedStudentStep: "n^(log_2(2)) = n",
            commonMistakes: ["Confusing log_b(a) with log_a(b)"],
            marks: 2,
          },
          {
            id: "step-2",
            goal: "Apply Case 2 of Master Theorem",
            boardOps: [
              { op: "step", id: "s2", index: 2, label: "Compare f(n) with n^{log_b a}" },
              {
                op: "text",
                id: "t2",
                text: "f(n) = Theta(n), so Case 2 gives T(n) = Theta(n log n).",
                style: "answer",
                color: "green",
              },
            ],
            spokenOutlineEnglish: "Since both match, multiply by log n.",
            expectedStudentStep: null,
            commonMistakes: ["Missing the extra log n factor"],
            marks: 3,
          },
        ],
        finalAnswer: "T(n) = Θ(n log n)",
        examTips: ["Explicitly state which Master Theorem case applies."],
      };
      return params.schema.parse(mockPlan);
    }

    if (label === "verify") {
      const base = this.options.overrideVerifyResponse ?? {
        verdict: "correct",
        transcribedWork: "6",
        whatsWrong: "",
        hintLadder: [
          "Check the edge weight you added to dist[B].",
          "Add dist[B] = 2 and edge weight 4.",
          "The updated distance is 6.",
        ],
        nextStep: "Proceed to relax the remaining neighbors.",
      };
      return params.schema.parse(base);
    }

    if (label === "transliterate") {
      const text =
        typeof params.contents === "string" ? params.contents : JSON.stringify(params.contents);
      let sentences: string[] = ["Salam"];
      try {
        const match = text.match(/\[[\s\S]*\]/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (Array.isArray(parsed)) sentences = parsed.map(String);
        }
      } catch {
        // fallback
      }
      return params.schema.parse({
        romanized: sentences.map((s) =>
          s
            .replace(/اب/g, "Ab")
            .replace(/ذرا/g, "zara")
            .replace(/چیک کریں/g, "check karein"),
        ),
      });
    }

    throw new Error(`MockGeminiClient: unknown taskLabel "${label}"`);
  }
}
