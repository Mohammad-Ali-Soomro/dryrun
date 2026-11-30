import { z } from "zod";
import { boardOpsSchema } from "@/lib/board/ops";

export const problemKindSchema = z.enum([
  "trace",
  "derivation",
  "proof",
  "code",
  "conceptual",
  "numerical",
]);

export const suggestedTraceSchema = z.object({
  name: z.string().min(1),
  input: z.record(z.string(), z.unknown()),
});

export const problemSpecSchema = z.object({
  subject: z.string().min(1),
  topic: z.string().min(1),
  question: z.string().min(1),
  marks: z.number().int().positive().nullable().optional(),
  givens: z.array(z.string()),
  kind: problemKindSchema,
  suggestedTrace: suggestedTraceSchema.nullable().optional(),
});

export type ProblemSpec = z.infer<typeof problemSpecSchema>;

export const intakeRequestSchema = z
  .object({
    text: z.string().trim().optional(),
    imageBase64: z.string().trim().optional(),
    imageMimeType: z.enum(["image/png", "image/jpeg", "image/webp"]).default("image/png"),
  })
  .refine((data) => Boolean(data.text || data.imageBase64), {
    message: "Provide either problem text or an image.",
  });

export type IntakeRequest = z.infer<typeof intakeRequestSchema>;

export const lessonPlanStepSchema = z.object({
  id: z.string().min(1),
  goal: z.string().min(1),
  boardOps: boardOpsSchema,
  spokenOutlineEnglish: z.string().min(1),
  expectedStudentStep: z.string().nullable().optional(),
  commonMistakes: z.array(z.string()),
  marks: z.number().int().positive().nullable().optional(),
});

export const lessonPlanSchema = z.object({
  title: z.string().min(1),
  steps: z.array(lessonPlanStepSchema).min(1),
  finalAnswer: z.string().min(1),
  examTips: z.array(z.string()),
});

export type LessonPlanStep = z.infer<typeof lessonPlanStepSchema>;
export type LessonPlan = z.infer<typeof lessonPlanSchema>;

// Compact wording-only schema used when deterministic trace frames supply boardOps
export const traceStepWordingSchema = z.object({
  frameId: z.string().min(1),
  goal: z.string().min(1),
  spokenOutlineEnglish: z.string().min(1),
  tryThisStep: z.boolean().default(false),
  expectedStudentStep: z.string().nullable().optional(),
  commonMistakes: z.array(z.string()),
  marks: z.number().int().positive().nullable().optional(),
});

export const traceLessonWordingSchema = z.object({
  title: z.string().min(1),
  steps: z.array(traceStepWordingSchema).min(1),
  examTips: z.array(z.string()),
});

export type TraceLessonWording = z.infer<typeof traceLessonWordingSchema>;

export const verifyRequestSchema = z
  .object({
    lessonPlanStepId: z.string().min(1),
    expectedStep: z.string().min(1),
    pngBase64: z.string().trim().optional(),
    typedText: z.string().trim().optional(),
    context: z.string().default(""),
  })
  .refine((data) => Boolean(data.pngBase64 || data.typedText), {
    message: "Provide either pngBase64 or typedText.",
  });

export const verifyVerdictSchema = z.enum(["correct", "partial", "incorrect", "unreadable"]);

export const verifyResponseSchema = z.object({
  verdict: verifyVerdictSchema,
  transcribedWork: z.string(),
  whatsWrong: z.string(),
  hintLadder: z.tuple([z.string(), z.string(), z.string()]),
  nextStep: z.string(),
});

export type VerifyRequest = z.infer<typeof verifyRequestSchema>;
export type VerifyResponse = z.infer<typeof verifyResponseSchema>;

export const transliterateRequestSchema = z.object({
  sentences: z.array(z.string().min(1)).min(1).max(30),
});

export const transliterateResponseSchema = z.object({
  romanized: z.array(z.string()),
});

export type TransliterateRequest = z.infer<typeof transliterateRequestSchema>;
export type TransliterateResponse = z.infer<typeof transliterateResponseSchema>;

/**
 * Converts a Zod v4 schema into a Gemini-compatible JSON Schema object,
 * removing top-level `$schema` metadata that Gemini rejects.
 */
export function zodToGeminiJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  const { $schema: _omit, ...rest } = json;
  void _omit;
  return rest;
}
