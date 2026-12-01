import { describe, expect, it } from "vitest";
import problems from "./problems.json";
import { runAllEvals, runEvalCase, type EvalProblemCase } from "./runner";

const evalCases = problems as EvalProblemCase[];

describe("DryRun 30-Problem Deterministic Evals (Intake -> Plan -> Trace)", () => {
  it("contains exactly 30 curated eval problems", () => {
    expect(evalCases).toHaveLength(30);
  });

  it("passes all 30 problems through intake, plan, and trace with zero answer mismatches", async () => {
    const summary = await runAllEvals(evalCases);
    const failures = summary.results.filter((r) => !r.passed);
    expect(failures).toEqual([]);
    expect(summary.passed).toBe(30);
  });

  it("fails cleanly if an expected final answer mismatches the computed trace", async () => {
    const tampered: EvalProblemCase = {
      ...evalCases[0]!,
      id: "tampered-mismatch",
      expectedFinalAnswer: { distances: { A: 0, B: 99, C: 99, D: 99 } },
    };
    const res = await runEvalCase(tampered);
    expect(res.passed).toBe(false);
    expect(res.reason).toContain("Mismatch");
  });
});
