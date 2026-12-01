import type { BoardOp } from "@/lib/board/ops";
import type { ProblemSpec } from "@/lib/gemini/schemas";
import { traceInitToBoardOps } from "@/lib/trace/board-bridge";
import type { Trace } from "@/lib/trace/types";
import type {
  CriterionScore,
  ExamMarkChoice,
  ExamQuestion,
  LostMarkItem,
  MarkResult,
  RawMarkOutput,
  RubricCriterion,
} from "./schemas";
import { getDefaultMinutesForMarks } from "./timer";

function roundHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

/**
 * Ensures rubric criterion weights sum strictly to `targetTotalMarks`
 * without altering criteria descriptions.
 */
export function normalizeRubricMarks(
  rubric: readonly RubricCriterion[],
  targetTotalMarks: number,
): RubricCriterion[] {
  if (rubric.length === 0) {
    return [{ id: "crit-1", criterion: "Complete solution", marks: targetTotalMarks }];
  }

  const rawSum = rubric.reduce((acc, c) => acc + Math.max(0.5, c.marks), 0);
  if (Math.abs(rawSum - targetTotalMarks) < 0.01) {
    return rubric.map((c) => ({ ...c, marks: roundHalf(c.marks) }));
  }

  const scaled = rubric.map((c) => ({
    ...c,
    marks: Math.max(0.5, roundHalf((c.marks / rawSum) * targetTotalMarks)),
  }));

  const currentSum = scaled.reduce((acc, c) => acc + c.marks, 0);
  const diff = roundHalf(targetTotalMarks - currentSum);
  if (diff !== 0) {
    const lastIdx = scaled.length - 1;
    scaled[lastIdx] = {
      ...scaled[lastIdx]!,
      marks: Math.max(0.5, roundHalf(scaled[lastIdx]!.marks + diff)),
    };
  }

  return scaled;
}

export function computeGradeLabel(percentage: number): string {
  if (percentage >= 85) return "A+";
  if (percentage >= 75) return "A";
  if (percentage >= 65) return "B";
  if (percentage >= 50) return "C";
  return "Needs Review";
}

/**
 * Deterministically clamps criterion scores to [0, maxMarks], computes total
 * awarded marks, percentage, grade label, and lostMarks[] items.
 */
export function aggregateMarkBreakdown(
  raw: RawMarkOutput,
  question: Pick<ExamQuestion, "marks" | "rubric">,
): MarkResult {
  const normalizedRubric = normalizeRubricMarks(question.rubric, question.marks);
  const rawById = new Map(raw.breakdown.map((b) => [b.criterionId, b]));

  const breakdown: CriterionScore[] = normalizedRubric.map((crit, idx) => {
    const matched = rawById.get(crit.id) ?? raw.breakdown[idx];
    const rawAwarded = matched ? matched.awardedMarks : 0;
    const clampedAwarded = Math.min(crit.marks, Math.max(0, roundHalf(rawAwarded)));
    const reason =
      matched?.reason?.trim() ||
      (clampedAwarded === crit.marks
        ? "Criterion satisfied."
        : "Missing or incomplete steps for this criterion.");

    return {
      criterionId: crit.id,
      criterion: crit.criterion,
      maxMarks: crit.marks,
      awardedMarks: clampedAwarded,
      reason,
    };
  });

  const totalMarks = roundHalf(breakdown.reduce((acc, item) => acc + item.maxMarks, 0));
  const awardedMarks = roundHalf(breakdown.reduce((acc, item) => acc + item.awardedMarks, 0));
  const percentage =
    totalMarks > 0 ? Math.min(100, Math.max(0, Math.round((awardedMarks / totalMarks) * 100))) : 0;

  const lostMarks: LostMarkItem[] = breakdown
    .filter((item) => item.awardedMarks < item.maxMarks)
    .map((item) => ({
      criterionId: item.criterionId,
      criterion: item.criterion,
      lostMarks: roundHalf(item.maxMarks - item.awardedMarks),
      reason: item.reason,
    }));

  return {
    totalMarks,
    awardedMarks,
    percentage,
    gradeLabel: computeGradeLabel(percentage),
    transcribedWork: raw.transcribedWork,
    breakdown,
    lostMarks,
    examinerComments: raw.examinerComments,
    modelAnswerSummary: raw.modelAnswerSummary,
  };
}

export function coerceExamMarkChoice(marks?: number | null): ExamMarkChoice {
  if (!marks || marks <= 3) return 3;
  if (marks <= 5) return 5;
  if (marks <= 10) return 10;
  return 15;
}

/**
 * Converts a parsed /api/intake ProblemSpec into a structured ExamQuestion with
 * rubric, expected structure, and viva prompts.
 */
export function problemSpecToExamQuestion(spec: ProblemSpec, overrideMarks?: number): ExamQuestion {
  const marks = overrideMarks && overrideMarks > 0 ? overrideMarks : (spec.marks ?? 10);
  const rubric = normalizeRubricMarks(
    [
      { id: "c1", criterion: "Problem setup & initial state / givens", marks: marks * 0.2 },
      {
        id: "c2",
        criterion: "Intermediate step-by-step execution & state transitions",
        marks: marks * 0.5,
      },
      {
        id: "c3",
        criterion: "Final result, verification & complexity/conclusion",
        marks: marks * 0.3,
      },
    ],
    marks,
  );

  return {
    id: `intake-${Date.now().toString(36)}`,
    course: spec.subject,
    topic: spec.topic,
    title: `${spec.topic} (${marks} marks)`,
    question: spec.question,
    marks,
    timeLimitMinutes: getDefaultMinutesForMarks(marks),
    rubric,
    expectedAnswerStructure: [
      "1. State givens & initial configuration clearly",
      "2. Show intermediate tables/steps neatly with labelled transitions",
      "3. Box final answer and state time/space complexity if applicable",
    ],
    commonMistakes: [
      "Skipping intermediate steps or tables",
      "Not boxing or labelling the final answer clearly",
    ],
    examTips: [
      "Write each rubric milestone under a clear heading so partial marks are easy to award.",
    ],
    suggestedTrace: spec.suggestedTrace ?? null,
    vivaQuestions: [
      {
        id: "viva-1",
        kind: "definition",
        questionUrdu: `${spec.topic} ka bunyadi maqsad aur core idea ek line mein batayein.`,
        questionEnglish: `Explain the core goal of ${spec.topic} in one line.`,
        expectedKeyPoints: [spec.topic, "core mechanism"],
      },
      {
        id: "viva-2",
        kind: "complexity",
        questionUrdu: `${spec.topic} ki time aur space complexity kya hoti hai aur kyun?`,
        questionEnglish: `What is the time and space complexity of ${spec.topic} and why?`,
        expectedKeyPoints: ["Big-O time complexity", "data structure cost"],
      },
    ],
  };
}

/**
 * Builds the "How to write this in the exam" model-answer BoardOps layout:
 * clear headings, rubric marks callouts, labelled diagram (from deterministic trace),
 * boxed green final answer, and examiner tips.
 */
export function buildModelAnswerBoardOps(question: ExamQuestion, trace?: Trace | null): BoardOp[] {
  const ops: BoardOp[] = [
    {
      op: "text",
      id: `model-head-${question.id}`,
      text: `Model Exam Layout — ${question.title} (${question.marks} Marks)`,
      style: "heading",
      color: "ink",
    },
    {
      op: "text",
      id: `model-sub-${question.id}`,
      text: "Follow these headings on your answer sheet to secure full rubric marks:",
      style: "note",
      color: "ink",
    },
  ];

  question.expectedAnswerStructure.forEach((heading, idx) => {
    const critMarks = question.rubric[idx]?.marks;
    const markSuffix = critMarks ? ` [${critMarks} marks]` : "";
    ops.push({
      op: "step",
      id: `model-step-${question.id}-${idx + 1}`,
      index: idx + 1,
      label: `${heading}${markSuffix}`,
    });
  });

  if (trace) {
    const traceOps = traceInitToBoardOps(trace);
    const diagramOp = traceOps.find((o) => o.op === "diagram");
    if (diagramOp) {
      ops.push(diagramOp);
    }
    const finalFrame = trace.frames[trace.frames.length - 1];
    if (finalFrame) {
      finalFrame.boardChanges.forEach((chg, idx) => {
        ops.push({
          op: "diagramUpdate",
          id: `model-diag-final-${idx}`,
          targetId: trace.initialDiagram.id,
          changes: chg,
        });
      });
    }
    ops.push({
      op: "text",
      id: `model-final-${question.id}`,
      text: `Final Answer: ${JSON.stringify(trace.result)}`,
      style: "answer",
      color: "green",
    });
  } else {
    ops.push({
      op: "text",
      id: `model-final-${question.id}`,
      text: `Boxed Final Answer: Summarize exact output + complexity for full ${question.marks} marks.`,
      style: "answer",
      color: "green",
    });
  }

  question.examTips.forEach((tip, idx) => {
    ops.push({
      op: "text",
      id: `model-tip-${question.id}-${idx}`,
      text: `Exam Tip: ${tip}`,
      style: "note",
      color: "ink",
    });
  });

  return ops;
}
