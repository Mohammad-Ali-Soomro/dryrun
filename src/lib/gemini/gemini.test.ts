import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as intakePost } from "@/app/api/intake/route";
import { POST as planPost } from "@/app/api/plan/route";
import { POST as translitPost } from "@/app/api/transliterate/route";
import { POST as verifyPost } from "@/app/api/verify/route";
import { setGeminiClientForTesting } from "./client";
import { verifyMathEquivalence } from "./math-verify";
import { MockGeminiClient } from "./mock-client";
import { apiRateLimiter, IpRateLimiter } from "./rate-limit";
import { problemSpecSchema, zodToGeminiJsonSchema } from "./schemas";
import { intakeProblem, planLesson, transliterateBatch, verifyStudentWork } from "./service";

describe("Gemini schemas & rate limiter", () => {
  it("strips top-level $schema for Gemini compatibility", () => {
    const jsonSchema = zodToGeminiJsonSchema(problemSpecSchema);
    expect(jsonSchema.$schema).toBeUndefined();
    expect(jsonSchema.type).toBe("object");
  });

  it("enforces per-IP rate limits and resets cleanly after window", () => {
    const limiter = new IpRateLimiter(2, 60_000);
    expect(limiter.check("1.2.3.4", 1000).allowed).toBe(true);
    expect(limiter.check("1.2.3.4", 1500).allowed).toBe(true);
    const blocked = limiter.check("1.2.3.4", 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(59);

    // Different IP still allowed
    expect(limiter.check("5.6.7.8", 2000).allowed).toBe(true);
    // Window reset
    expect(limiter.check("1.2.3.4", 62_000).allowed).toBe(true);
  });
});

describe("mathjs deterministic verification override", () => {
  it("verifies numeric fractions/decimals and equivalent algebraic expressions", () => {
    expect(verifyMathEquivalence("dist[D] = 5", "2 + 3")).toMatchObject({
      isNumericOrAlgebraic: true,
      matches: true,
    });
    expect(verifyMathEquivalence("1/2", "0.5")).toMatchObject({
      isNumericOrAlgebraic: true,
      matches: true,
    });
    expect(verifyMathEquivalence("x^2 + 2*x + 1", "(x + 1)^2")).toMatchObject({
      isNumericOrAlgebraic: true,
      matches: true,
    });
    expect(verifyMathEquivalence("dist[D] = 5", "7")).toMatchObject({
      isNumericOrAlgebraic: true,
      matches: false,
    });
    expect(verifyMathEquivalence("O(n log n)", "O(n^2)")).toMatchObject({
      isNumericOrAlgebraic: false,
    });
  });
});

describe("Gemini services with MockGeminiClient", () => {
  afterEach(() => {
    setGeminiClientForTesting(null);
  });

  it("intake + plan for 'Run Dijkstra from A' uses deterministic trace engine distances", async () => {
    const mock = new MockGeminiClient();
    const spec = await intakeProblem(
      { text: "Run Dijkstra from A", imageMimeType: "image/png" },
      "req-1",
      mock,
    );
    expect(spec.kind).toBe("trace");
    expect(spec.suggestedTrace?.name).toBe("dijkstra");

    const plan = await planLesson(spec, "req-2", mock);
    expect(plan.steps.length).toBe(4);
    expect(JSON.parse(plan.finalAnswer)).toMatchObject({
      distances: { A: 0, B: 2, C: 3, D: 5 },
    });
  });

  it("retries once on malformed schema output", async () => {
    const mock = new MockGeminiClient({ failFirstAttempt: true });
    const res = await transliterateBatch({ sentences: ["اب ذرا چیک کریں"] }, "req-3", mock);
    expect(mock.attemptCount).toBe(2);
    expect(res.romanized[0]).toContain("Ab");
  });

  it("verifyStudentWork overrides Gemini verdict when mathjs disagrees", async () => {
    // Model claims "incorrect", but student typed "2 + 3" matching expected "dist[D] = 5"
    const mockSaysWrong = new MockGeminiClient({
      overrideVerifyResponse: {
        verdict: "incorrect",
        transcribedWork: "2 + 3",
        whatsWrong: "Model mistakenly rejected.",
        hintLadder: ["nudge", "hint", "reveal"],
        nextStep: "Next",
      },
    });
    const fixedToCorrect = await verifyStudentWork(
      {
        lessonPlanStepId: "s1",
        expectedStep: "dist[D] = 5",
        typedText: "2 + 3",
        context: "Dijkstra",
      },
      "req-4",
      mockSaysWrong,
    );
    expect(fixedToCorrect.verdict).toBe("correct");
    expect(fixedToCorrect.whatsWrong).toBe("");

    // Model claims "correct", but student typed "9" when expected is "5"
    const mockSaysRight = new MockGeminiClient({
      overrideVerifyResponse: {
        verdict: "correct",
        transcribedWork: "9",
        whatsWrong: "",
        hintLadder: ["nudge", "hint", "reveal"],
        nextStep: "Next",
      },
    });
    const fixedToIncorrect = await verifyStudentWork(
      {
        lessonPlanStepId: "s1",
        expectedStep: "5",
        typedText: "9",
        context: "Arithmetic",
      },
      "req-5",
      mockSaysRight,
    );
    expect(fixedToIncorrect.verdict).toBe("incorrect");
    expect(fixedToIncorrect.whatsWrong).toContain("expected 5, got 9");
  });
});

describe("API routes (/api/intake, /api/plan, /api/verify, /api/transliterate)", () => {
  beforeEach(() => {
    apiRateLimiter.reset();
    setGeminiClientForTesting(new MockGeminiClient());
  });

  afterEach(() => {
    setGeminiClientForTesting(null);
  });

  it("POST /api/intake -> POST /api/plan end-to-end returns exact Dijkstra trace numbers", async () => {
    const intakeReq = new Request("http://localhost/api/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Run Dijkstra from A" }),
    });
    const intakeRes = await intakePost(intakeReq);
    expect(intakeRes.status).toBe(200);
    expect(intakeRes.headers.get("x-request-id")).toBeTruthy();
    const spec = await intakeRes.json();

    const planReq = new Request("http://localhost/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(spec),
    });
    const planRes = await planPost(planReq);
    expect(planRes.status).toBe(200);
    const plan = await planRes.json();
    expect(JSON.parse(plan.finalAnswer).distances).toEqual({ A: 0, B: 2, C: 3, D: 5 });
  });

  it("POST /api/verify and /api/transliterate validate input and return structured JSON", async () => {
    const badRes = await verifyPost(
      new Request("http://localhost/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonPlanStepId: "s1", expectedStep: "5" }),
      }),
    );
    expect(badRes.status).toBe(400);

    const okVerify = await verifyPost(
      new Request("http://localhost/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lessonPlanStepId: "s1",
          expectedStep: "6",
          pngBase64:
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
        }),
      }),
    );
    expect(okVerify.status).toBe(200);
    expect((await okVerify.json()).verdict).toBe("correct");

    const okTranslit = await translitPost(
      new Request("http://localhost/api/transliterate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentences: ["اب ذرا stack چیک کریں"] }),
      }),
    );
    expect(okTranslit.status).toBe(200);
    expect((await okTranslit.json()).romanized).toHaveLength(1);
  });
});
