import type { GeminiClient } from "@/lib/gemini/client";
import { MockGeminiClient } from "@/lib/gemini/mock-client";
import { intakeProblem, planLesson } from "@/lib/gemini/service";
import { runTrace } from "@/lib/trace/registry";

export interface EvalProblemCase {
  id: string;
  course: string;
  expectedTraceEngine: string;
  prompt: string;
  expectedFinalAnswer: Record<string, unknown>;
}

export interface EvalCaseResult {
  id: string;
  passed: boolean;
  traceEngine: string | null;
  reason?: string;
}

function isObjectSubsetMatch(expected: unknown, actual: unknown): boolean {
  if (expected === actual) return true;
  if (expected === null || actual === null) return expected === actual;
  if (typeof expected !== typeof actual) return false;

  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || expected.length !== actual.length) return false;
    return expected.every((item, idx) => isObjectSubsetMatch(item, actual[idx]));
  }

  if (typeof expected === "object") {
    const expObj = expected as Record<string, unknown>;
    const actObj = actual as Record<string, unknown>;
    return Object.entries(expObj).every(([key, val]) => isObjectSubsetMatch(val, actObj[key]));
  }

  return false;
}

export async function runEvalCase(
  problem: EvalProblemCase,
  client: GeminiClient = new MockGeminiClient(),
): Promise<EvalCaseResult> {
  const reqId = `eval-${problem.id}`;
  const spec = await intakeProblem(
    { text: problem.prompt, imageMimeType: "image/png" },
    reqId,
    client,
  );

  if (!spec.suggestedTrace) {
    return {
      id: problem.id,
      passed: false,
      traceEngine: null,
      reason: `Intake did not map suggestedTrace for prompt "${problem.prompt}"`,
    };
  }

  if (spec.suggestedTrace.name !== problem.expectedTraceEngine) {
    return {
      id: problem.id,
      passed: false,
      traceEngine: spec.suggestedTrace.name,
      reason: `Expected traceEngine "${problem.expectedTraceEngine}", got "${spec.suggestedTrace.name}"`,
    };
  }

  const plan = await planLesson(spec, reqId, client);
  const directTrace = runTrace(spec.suggestedTrace.name, spec.suggestedTrace.input);

  let parsedPlanFinal: unknown;
  try {
    parsedPlanFinal = JSON.parse(plan.finalAnswer);
  } catch {
    return {
      id: problem.id,
      passed: false,
      traceEngine: spec.suggestedTrace.name,
      reason: `plan.finalAnswer is not valid JSON: ${plan.finalAnswer}`,
    };
  }

  if (!isObjectSubsetMatch(directTrace.result, parsedPlanFinal)) {
    return {
      id: problem.id,
      passed: false,
      traceEngine: spec.suggestedTrace.name,
      reason: `Plan finalAnswer drifted from trace engine result`,
    };
  }

  if (!isObjectSubsetMatch(problem.expectedFinalAnswer, parsedPlanFinal)) {
    return {
      id: problem.id,
      passed: false,
      traceEngine: spec.suggestedTrace.name,
      reason: `Mismatch: expected ${JSON.stringify(problem.expectedFinalAnswer)}, got ${JSON.stringify(parsedPlanFinal)}`,
    };
  }

  return {
    id: problem.id,
    passed: true,
    traceEngine: spec.suggestedTrace.name,
  };
}

export async function runAllEvals(
  cases: readonly EvalProblemCase[],
  client: GeminiClient = new MockGeminiClient(),
): Promise<{ total: number; passed: number; failed: number; results: EvalCaseResult[] }> {
  const results: EvalCaseResult[] = [];
  for (const item of cases) {
    results.push(await runEvalCase(item, client));
  }
  const passed = results.filter((r) => r.passed).length;
  return {
    total: results.length,
    passed,
    failed: results.length - passed,
    results,
  };
}
