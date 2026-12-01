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

export const intakeAttachmentSchema = z
  .object({
    fileName: z.string().trim().min(1).max(160),
    mimeType: z.enum([
      "application/pdf",
      "image/png",
      "image/jpeg",
      "image/webp",
      "text/plain",
      "text/markdown",
      "text/csv",
    ]),
    base64: z.string().trim().optional(),
    text: z.string().max(250_000).optional(),
  })
  .refine((file) => Boolean(file.base64 || file.text), {
    message: "Each attachment needs readable content.",
  });

export const intakeRequestSchema = z
  .object({
    text: z.string().trim().max(12_000).optional(),
    imageBase64: z.string().trim().optional(),
    imageMimeType: z.enum(["image/png", "image/jpeg", "image/webp"]).default("image/png"),
    attachments: z.array(intakeAttachmentSchema).max(6).optional(),
  })
  .refine((data) => Boolean(data.text || data.imageBase64 || data.attachments?.length), {
    message: "Add a question or at least one course file.",
  });

export type IntakeRequest = z.infer<typeof intakeRequestSchema>;

export const studyPlanTopicSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  overview: z.string().min(1),
  examPriority: z.enum(["high", "medium", "low"]),
  reason: z.string().min(1),
  learningGoals: z.array(z.string().min(1)).min(1).max(5),
  estimatedMinutes: z.number().int().min(5).max(180),
});

export const studyPlanSchema = z.object({
  title: z.string().min(1),
  sourceSummary: z.string().min(1),
  topics: z.array(studyPlanTopicSchema).min(1).max(12),
});

export type StudyPlanTopic = z.infer<typeof studyPlanTopicSchema>;
export type StudyPlan = z.infer<typeof studyPlanSchema>;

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
