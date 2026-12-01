import { beforeEach, describe, expect, it } from "vitest";
import {
  evaluateVivaAnswer,
  generateExamQuestionSet,
  markMockExamSubmission,
} from "@/lib/gemini/exam-service";
import { MockGeminiClient } from "@/lib/gemini/mock-client";
import { runTrace } from "@/lib/trace/registry";
import { computeExamProgress, useExamStore } from "@/store/exam-store";
import {
  aggregateMarkBreakdown,
  buildModelAnswerBoardOps,
  computeGradeLabel,
  normalizeRubricMarks,
  problemSpecToExamQuestion,
} from "./rubric";
import {
  createExamTimer,
  formatTimerClock,
  getDefaultMinutesForMarks,
  pauseExamTimer,
  resumeExamTimer,
  tickExamTimer,
} from "./timer";

describe("Rubric normalization & deterministic mark aggregation", () => {
  it("normalizes criterion weights to match exact total marks (3, 5, 10, 15)", () => {
    const raw = [
      { id: "c1", criterion: "Setup", marks: 1 },
      { id: "c2", criterion: "Execution", marks: 3 },
      { id: "c3", criterion: "Complexity", marks: 2 },
    ];
    for (const total of [3, 5, 10, 15] as const) {
      const normalized = normalizeRubricMarks(raw, total);
      const sum = normalized.reduce((acc, c) => acc + c.marks, 0);
      expect(sum).toBe(total);
    }
  });

  it("clamps criterion scores, computes percentage/grade, and extracts lostMarks", () => {
    const question = {
      marks: 10,
      rubric: [
        { id: "c1", criterion: "Setup dist[A]=0", marks: 2 },
        { id: "c2", criterion: "Relax edges step by step", marks: 5 },
        { id: "c3", criterion: "Final answer & Big-O", marks: 3 },
      ],
    };

    const result = aggregateMarkBreakdown(
      {
        transcribedWork: "dist[A]=0, dist[D]=99",
        breakdown: [
          { criterionId: "c1", awardedMarks: 5, reason: "Correct setup" }, // exceeds max 2 -> clamps to 2
          { criterionId: "c2", awardedMarks: 2.5, reason: "Skipped relaxing B->C" },
          {
            criterionId: "c3",
            awardedMarks: -1,
            reason: "Wrong dist[D] and missing O((V+E) log V)",
          }, // negative -> clamps to 0
        ],
        examinerComments: "Check B->C before settling D.",
        modelAnswerSummary: "dist[D]=5, O((V+E) log V)",
      },
      question,
    );

    expect(result.totalMarks).toBe(10);
    expect(result.awardedMarks).toBe(4.5);
    expect(result.percentage).toBe(45);
    expect(result.gradeLabel).toBe("Needs Review");
    expect(result.lostMarks).toEqual([
      {
        criterionId: "c2",
        criterion: "Relax edges step by step",
        lostMarks: 2.5,
        reason: "Skipped relaxing B->C",
      },
      {
        criterionId: "c3",
        criterion: "Final answer & Big-O",
        lostMarks: 3,
        reason: "Wrong dist[D] and missing O((V+E) log V)",
      },
    ]);
    expect(computeGradeLabel(86)).toBe("A+");
    expect(computeGradeLabel(78)).toBe("A");
  });

  it("builds clean model answer BoardOps layout with headings, diagram, green answer, and exam tips", () => {
    const q = problemSpecToExamQuestion(
      {
        subject: "Algorithms",
        topic: "Dijkstra",
        question: "Run Dijkstra from A",
        marks: 10,
        givens: ["Start A"],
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
      },
      10,
    );
    const trace = runTrace("dijkstra", q.suggestedTrace!.input);
    const ops = buildModelAnswerBoardOps(q, trace);

    expect(ops.some((o) => o.op === "text" && o.style === "heading")).toBe(true);
    expect(ops.some((o) => o.op === "diagram")).toBe(true);
    expect(ops.some((o) => o.op === "text" && o.style === "answer" && o.color === "green")).toBe(
      true,
    );
  });
});

describe("Exam timer state machine", () => {
  it("ticks, pauses, resumes, formats MM:SS, and expires cleanly at zero", () => {
    expect(getDefaultMinutesForMarks(3)).toBe(5);
    expect(getDefaultMinutesForMarks(10)).toBe(15);

    let timer = createExamTimer(1, true); // 60s
    expect(formatTimerClock(timer.remainingSeconds)).toBe("01:00");

    timer = tickExamTimer(timer, 15);
    expect(timer.remainingSeconds).toBe(45);
    expect(timer.elapsedSeconds).toBe(15);
    expect(formatTimerClock(timer.remainingSeconds)).toBe("00:45");

    timer = pauseExamTimer(timer);
    expect(timer.status).toBe("paused");
    timer = tickExamTimer(timer, 20);
    expect(timer.remainingSeconds).toBe(45); // unchanged while paused

    timer = resumeExamTimer(timer);
    timer = tickExamTimer(timer, 100); // overshoot clamps to 0
    expect(timer.remainingSeconds).toBe(0);
    expect(timer.elapsedSeconds).toBe(60);
    expect(timer.status).toBe("expired");
  });
});

describe("Exam store progress tracking & weak criteria aggregation", () => {
  beforeEach(() => {
    useExamStore.getState().clearAttempts();
  });

  it("persists mock & viva attempts and aggregates weak rubric criteria", () => {
    const store = useExamStore.getState();
    store.recordMockAttempt({
      course: "Algorithms",
      topic: "Dijkstra",
      questionTitle: "Dijkstra 10m",
      timeTakenSeconds: 420,
      markResult: {
        totalMarks: 10,
        awardedMarks: 6,
        percentage: 60,
        gradeLabel: "C",
        transcribedWork: "dist[D]=6",
        breakdown: [
          { criterionId: "c1", criterion: "Setup", maxMarks: 2, awardedMarks: 2, reason: "OK" },
          {
            criterionId: "c2",
            criterion: "Edge relaxations",
            maxMarks: 5,
            awardedMarks: 2,
            reason: "Missed B->C",
          },
          {
            criterionId: "c3",
            criterion: "Complexity",
            maxMarks: 3,
            awardedMarks: 2,
            reason: "Missing E term",
          },
        ],
        lostMarks: [
          { criterionId: "c2", criterion: "Edge relaxations", lostMarks: 3, reason: "Missed B->C" },
          { criterionId: "c3", criterion: "Complexity", lostMarks: 1, reason: "Missing E term" },
        ],
        examinerComments: "Check relaxations.",
        modelAnswerSummary: "dist[D]=5",
      },
    });

    store.recordVivaAttempt({
      course: "Algorithms",
      topic: "Dijkstra",
      questionTitle: "Dijkstra Oral Viva",
      timeTakenSeconds: 90,
      items: [
        {
          questionId: "v1",
          questionText: "Why non-negative?",
          studentAnswer: "Because greedy settles vertices permanently",
          evaluation: { score: 2, reason: "Sahi!", idealKeyPoint: "Greedy invariant" },
        },
        {
          questionId: "v2",
          questionText: "Complexity?",
          studentAnswer: "O(V^2)",
          evaluation: { score: 1, reason: "Heap reduces it", idealKeyPoint: "O((V+E) log V)" },
        },
      ],
    });

    const summary = computeExamProgress(useExamStore.getState().attempts);
    expect(summary.totalAttempts).toBe(2);
    expect(summary.bestPercentage).toBe(75);
    expect(summary.averagePercentage).toBe(68);
    expect(summary.weakCriteria[0]?.criterion).toBe("Edge relaxations");
  });
});

describe("Exam services (generate, mark, viva) with MockGeminiClient", () => {
  it("generates a 10-mark Dijkstra question set and marks a weak submission with specific lost marks", async () => {
    const client = new MockGeminiClient();
    const generated = await generateExamQuestionSet(
      { course: "Algorithms", topic: "Dijkstra Shortest Path", marks: 10, count: 2 },
      "req-gen-1",
      client,
    );

    expect(generated.questions).toHaveLength(2);
    const q1 = generated.questions[0]!;
    expect(q1.marks).toBe(10);
    expect(q1.rubric.reduce((acc, c) => acc + c.marks, 0)).toBe(10);
    expect(q1.suggestedTrace?.name).toBe("dijkstra");
    expect(q1.vivaQuestions.length).toBeGreaterThanOrEqual(4);

    const mark = await markMockExamSubmission(
      {
        question: q1,
        typedText: "dist[A]=0, dist[B]=2, dist[D]=99 wrong",
        timeTakenSeconds: 300,
      },
      "req-mark-1",
      client,
    );
    expect(mark.totalMarks).toBe(10);
    expect(mark.awardedMarks).toBe(5);
    expect(mark.lostMarks.length).toBeGreaterThanOrEqual(1);
    expect(mark.examinerComments).toContain("B->C");

    const viva = await evaluateVivaAnswer(
      {
        course: "Algorithms",
        topic: "Dijkstra",
        prompt: q1.vivaQuestions[0]!,
        studentAnswer:
          "Dijkstra greedy algorithm har step par minimum unvisited vertex settle karta hai aur binary heap ke saath O((V+E) log V) time leta hai.",
      },
      "req-viva-1",
      client,
    );
    expect(viva.score).toBe(2);
    expect(viva.reason.length).toBeGreaterThan(5);
  });
});
