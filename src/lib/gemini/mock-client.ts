import { listTraceEngines } from "@/lib/trace/registry";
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

    if (label === "study-plan") {
      const text =
        typeof params.contents === "string" ? params.contents : JSON.stringify(params.contents);
      const topic = /dijkstra/i.test(text)
        ? "Dijkstra’s shortest path"
        : "Core concepts in your material";
      return params.schema.parse({
        title: "Your exam study plan",
        sourceSummary:
          "This preview uses a deterministic sample plan while Gemini mock mode is enabled.",
        topics: [
          {
            id: "topic-foundations",
            title: `${topic}: foundations`,
            overview: "Start with the core idea and the information each step needs.",
            examPriority: "high",
            reason: "Builds the understanding needed for the later worked examples.",
            learningGoals: ["Explain the main idea", "Identify the input and initial state"],
            estimatedMinutes: 15,
          },
          {
            id: "topic-worked-example",
            title: `${topic}: worked example`,
            overview: "Trace a representative problem and record each intermediate state.",
            examPriority: "high",
            reason: "Showing intermediate work is central to a complete exam answer.",
            learningGoals: ["Work through each transition", "Check the final result"],
            estimatedMinutes: 25,
          },
          {
            id: "topic-exam-practice",
            title: `${topic}: exam practice`,
            overview: "Apply the method independently and explain why each step is valid.",
            examPriority: "medium",
            reason: "Independent practice helps reveal which steps need more review.",
            learningGoals: ["Solve a new example", "State complexity or key limitations"],
            estimatedMinutes: 20,
          },
        ],
      });
    }

    if (label === "intake") {
      const promptText =
        typeof params.contents === "string" ? params.contents : JSON.stringify(params.contents);
      const wantsDijkstra = /dijkstra/i.test(promptText);
      const wantsQuick = /quicksort|lomuto/i.test(promptText);
      const lowerPrompt = promptText.toLowerCase();

      const aliasRules: [RegExp, string, string][] = [
        [/hoare/, "quickSortHoare", "Sorting"],
        [/merge\s*sort|mergesort/, "mergeSort", "Algorithms"],
        [/heap\s*sort|heapsort/, "heapSort", "Algorithms"],
        [/bubble\s*sort|bubblesort/, "bubbleSort", "DSA"],
        [/selection\s*sort|selectionsort/, "selectionSort", "DSA"],
        [/insertion\s*sort|insertionsort/, "insertionSort", "DSA"],
        [/binary\s*search(?!\s+tree)/, "binarySearch", "DSA"],
        [/\bbfs\b|breadth[- ]first/, "bfs", "Algorithms"],
        [/\bdfs\b|depth[- ]first/, "dfs", "Algorithms"],
        [/\bprim\b|prim's/, "prim", "Algorithms"],
        [/kruskal/, "kruskal", "Algorithms"],
        [/bellman/, "bellmanFord", "Algorithms"],
        [/topological|kahn/, "topologicalSort", "Algorithms"],
        [/\bavl\b/, "avl", "DSA"],
        [/\bbst\b|binary search tree/, "bst", "DSA"],
        [/heap\s*ops|max[- ]heap|min[- ]heap/, "heapOps", "DSA"],
        [/hash\s*table|linear\s*probing/, "hashTable", "DSA"],
        [/knapsack/, "knapsackDP", "Algorithms"],
        [/\blcs\b|longest common subsequence/, "lcsDP", "Algorithms"],
        [/big[- ]?o|loop complexity/, "bigOCounting", "Algorithms"],
        [/\bfcfs\b|first come first/, "fcfs", "OS"],
        [/\bsjf\b|shortest job first/, "sjf", "OS"],
        [/\bsrtf\b/, "srtf", "OS"],
        [/round[- ]robin/, "roundRobin", "OS"],
        [/fifo\s*page/, "fifoPage", "OS"],
        [/lru\s*page|least recently used/, "lruPage", "OS"],
        [/optimal\s*page|belady/, "optimalPage", "OS"],
        [/banker/, "bankersAlgorithm", "OS"],
        [/sstf/, "sstfDisk", "OS"],
        [/\bnfa\b.*dfa|subset construction/, "nfaToDfa", "TOC"],
        [/first.*follow/, "firstFollow", "Compilers"],
        [/ll\(1\)/, "ll1Table", "Compilers"],
        [/k-?map|karnaugh/, "truthTableKMap", "Digital Logic"],
        [/subnet|cidr/, "subnettingCidr", "Computer Networks"],
        [/b\+[- ]?tree|bplus/, "bPlusTree", "DBMS"],
        [/a\*|a-star/, "aStar", "AI"],
        [/minimax|alpha[- ]?beta/, "minimaxAlphaBeta", "AI"],
        [/k-?means|kmeans/, "kMeans", "ML"],
        [/perceptron/, "perceptron", "ML"],
        [/gradient\s*descent/, "gradientDescent", "ML"],
        [/naive\s*bayes/, "naiveBayes", "ML"],
      ];

      let matchedEngine = null as ReturnType<typeof listTraceEngines>[number] | null;
      let matchedSubject = "Algorithms";
      if (!wantsDijkstra && !wantsQuick) {
        const allEngines = listTraceEngines();
        for (const [regex, engName, subj] of aliasRules) {
          if (regex.test(lowerPrompt)) {
            matchedEngine = allEngines.find((e) => e.name === engName) ?? null;
            matchedSubject = subj;
            if (matchedEngine) break;
          }
        }
        if (!matchedEngine) {
          const direct = allEngines.find((e) => lowerPrompt.includes(e.name.toLowerCase()));
          if (direct) matchedEngine = direct;
        }
      }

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
          : matchedEngine
            ? {
                subject: matchedSubject,
                topic: matchedEngine.label,
                question: promptText,
                marks: 10,
                givens: [`Trace engine: ${matchedEngine.name}`],
                kind: "trace",
                suggestedTrace: {
                  name: matchedEngine.name,
                  input: matchedEngine.defaultInput as Record<string, unknown>,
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

    if (label === "exam-generate") {
      const text =
        typeof params.contents === "string" ? params.contents : JSON.stringify(params.contents);
      let course = "Algorithms";
      let topic = "Dijkstra Shortest Path";
      let marks = 10;
      let count = 2;
      try {
        const parsed = JSON.parse(text) as {
          course?: string;
          topic?: string;
          marks?: number;
          count?: number;
        };
        if (parsed.course) course = parsed.course;
        if (parsed.topic) topic = parsed.topic;
        if (parsed.marks) marks = parsed.marks;
        if (parsed.count) count = parsed.count;
      } catch {
        // use defaults
      }

      const isDijkstra = /dijkstra|shortest/i.test(topic);
      const questions = Array.from({ length: count }, (_, idx) => ({
        id: `q-${idx + 1}`,
        course,
        topic,
        title:
          idx === 0
            ? `${topic}: Full Trace & Analysis (${marks} marks)`
            : `${topic}: Edge Case & Complexity (${marks} marks)`,
        question: isDijkstra
          ? "Given directed weighted graph with nodes A, B, C, D and edges (A->B:2, A->C:5, B->C:1, B->D:4, C->D:2), run Dijkstra's algorithm starting at A. Show the distance array after each relaxation and give the final shortest path to D."
          : `Solve a ${marks}-mark university exam question on ${topic} (${course}), showing all intermediate steps, diagrams, and final complexity.`,
        marks,
        timeLimitMinutes: marks <= 3 ? 5 : marks <= 5 ? 10 : marks <= 10 ? 15 : 25,
        rubric: [
          {
            id: "c1",
            criterion: "Initial distance / state setup",
            marks: Math.max(1, Math.round(marks * 0.2)),
          },
          {
            id: "c2",
            criterion: "Step-by-step vertex selection & edge relaxations",
            marks: Math.max(1, Math.round(marks * 0.5)),
          },
          {
            id: "c3",
            criterion: "Final shortest distances, path & complexity proof",
            marks: Math.max(1, marks - Math.round(marks * 0.2) - Math.round(marks * 0.5)),
          },
        ],
        expectedAnswerStructure: [
          "1. Initial distance table (dist[A]=0, others infinity)",
          "2. Iteration table showing settled vertex and relaxed edges",
          "3. Boxed final distance array & O((V+E) log V) complexity",
        ],
        commonMistakes: [
          "Relaxing outgoing edges from an already finalized vertex twice",
          "Forgetting to update parent/predecessor pointers for the shortest path",
        ],
        examTips: [
          "Write the relaxation formula d[v] = min(d[v], d[u] + w) explicitly for 1-2 guaranteed setup marks.",
        ],
        suggestedTrace: isDijkstra
          ? {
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
            }
          : null,
        vivaQuestions: [
          {
            id: "v1",
            kind: "definition",
            questionUrdu: `${topic} mein greedy choice property kya hoti hai?`,
            questionEnglish: `What is the greedy choice in ${topic}?`,
            expectedKeyPoints: ["minimum unvisited distance", "finalized vertex"],
          },
          {
            id: "v2",
            kind: "why",
            questionUrdu: "Dijkstra negative edge weights par fail kyun ho jata hai?",
            questionEnglish: "Why does Dijkstra fail on negative edge weights?",
            expectedKeyPoints: ["settled vertex assumption", "future negative relaxation"],
          },
          {
            id: "v3",
            kind: "compare",
            questionUrdu: "Dijkstra aur Bellman-Ford mein kab kaun sa choose karein?",
            questionEnglish: "When do you choose Dijkstra vs Bellman-Ford?",
            expectedKeyPoints: ["non-negative edges", "negative weights / cycles"],
          },
          {
            id: "v4",
            kind: "complexity",
            questionUrdu: "Binary heap ke saath Dijkstra ki time complexity kya hai?",
            questionEnglish: "What is Dijkstra's time complexity with a binary heap?",
            expectedKeyPoints: ["O((V + E) log V)"],
          },
        ],
      }));

      return params.schema.parse({ questions });
    }

    if (label === "exam-mark") {
      const text =
        typeof params.contents === "string" ? params.contents : JSON.stringify(params.contents);
      const isWeakWork = /wrong|missing|incomplete|99/i.test(text);
      return params.schema.parse({
        transcribedWork: isWeakWork
          ? "dist[A]=0, dist[B]=2, dist[D]=99"
          : "dist[A]=0, dist[B]=2, dist[C]=3, dist[D]=5; O((V+E) log V)",
        breakdown: [
          {
            criterionId: "c1",
            awardedMarks: 2,
            reason: "Initial source distance correctly set to 0.",
          },
          {
            criterionId: "c2",
            awardedMarks: isWeakWork ? 2 : 5,
            reason: isWeakWork
              ? "Skipped relaxing B->C (weight 1) before settling D."
              : "All intermediate relaxations accurately shown.",
          },
          {
            criterionId: "c3",
            awardedMarks: isWeakWork ? 1 : 3,
            reason: isWeakWork
              ? "Final dist[D] was incorrect and complexity analysis omitted."
              : "Final distances and complexity clearly stated.",
          },
        ],
        examinerComments: isWeakWork
          ? "Setup was clear, but relaxing edge B->C gives dist[C]=3 which improves dist[D] to 5."
          : "Clean, well-structured exam solution covering all rubric points.",
        modelAnswerSummary:
          "Final distances from A: A=0, B=2, C=3, D=5 via path A->B->C->D. Complexity: O((V+E) log V).",
      });
    }

    if (label === "exam-viva") {
      const text =
        typeof params.contents === "string" ? params.contents : JSON.stringify(params.contents);
      const hasGoodAnswer = text.length > 55 && !/idk|don't know|skip/i.test(text);
      return params.schema.parse({
        score: hasGoodAnswer ? 2 : 1,
        reason: hasGoodAnswer
          ? "You explained the concept and its key complexity clearly."
          : "You have the main idea. Check the exact complexity or edge condition.",
        idealKeyPoint: "Dijkstra picks the minimum unvisited vertex in O((V + E) log V).",
      });
    }

    if (label === "primer") {
      const text =
        typeof params.contents === "string" ? params.contents : JSON.stringify(params.contents);
      let topicId = "topic-1";
      let title = "Topic Primer";
      try {
        const parsed = JSON.parse(text) as { topicId?: string; title?: string };
        if (parsed.topicId) topicId = parsed.topicId;
        if (parsed.title) title = parsed.title;
      } catch {
        // default
      }
      return params.schema.parse({
        topicId,
        overviewUrdu: `${title} exam mein har step table ya pointer ke sath dikhana zaroori hai.`,
        overviewEnglish: `Master ${title} by tracking state invariants and verifying final bounds.`,
        keyFormulaOrRule: "Track intermediate states cleanly before boxing the final output.",
        examChecklist: [
          "Show initial configuration explicitly",
          "Record each state transition step",
          "Box the final answer and Big-O complexity",
        ],
        quickExample: `Apply ${title} on a small 4-element or 4-node test instance first.`,
      });
    }

    throw new Error(`MockGeminiClient: unknown taskLabel "${label}"`);
  }
}
