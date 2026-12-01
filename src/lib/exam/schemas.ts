import { z } from "zod";
import { suggestedTraceSchema } from "@/lib/gemini/schemas";

export const EXAM_MARK_CHOICES = [3, 5, 10, 15] as const;
export type ExamMarkChoice = (typeof EXAM_MARK_CHOICES)[number];

export const examMarkChoiceSchema = z.union([
  z.literal(3),
  z.literal(5),
  z.literal(10),
  z.literal(15),
]);

export const rubricCriterionSchema = z.object({
  id: z.string().min(1),
  criterion: z.string().min(1),
  marks: z.number().positive(),
});

export type RubricCriterion = z.infer<typeof rubricCriterionSchema>;

export const vivaPromptSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["definition", "why", "compare", "complexity"]),
  questionUrdu: z.string().min(1),
  questionEnglish: z.string().min(1),
  expectedKeyPoints: z.array(z.string().min(1)).min(1),
});

export type VivaPrompt = z.infer<typeof vivaPromptSchema>;

export const examQuestionSchema = z.object({
  id: z.string().min(1),
  course: z.string().min(1),
  topic: z.string().min(1),
  title: z.string().min(1),
  question: z.string().min(1),
  marks: z.number().int().positive(),
  timeLimitMinutes: z.number().int().positive().default(15),
  rubric: z.array(rubricCriterionSchema).min(1),
  expectedAnswerStructure: z.array(z.string().min(1)).min(1),
  commonMistakes: z.array(z.string().min(1)).min(1),
  examTips: z.array(z.string().min(1)).default([]),
  suggestedTrace: suggestedTraceSchema.nullable().optional(),
  vivaQuestions: z.array(vivaPromptSchema).default([]),
});

export type ExamQuestion = z.infer<typeof examQuestionSchema>;

export const examGenerateRequestSchema = z.object({
  course: z.string().trim().min(1),
  topic: z.string().trim().min(1),
  marks: examMarkChoiceSchema,
  count: z.number().int().min(1).max(5).default(2),
});

export type ExamGenerateRequest = z.infer<typeof examGenerateRequestSchema>;

export const examGenerateResponseSchema = z.object({
  questions: z.array(examQuestionSchema).min(1),
});

export type ExamGenerateResponse = z.infer<typeof examGenerateResponseSchema>;

export const markRequestSchema = z
  .object({
    question: examQuestionSchema,
    pngBase64: z.string().trim().optional(),
    typedText: z.string().trim().optional(),
    timeTakenSeconds: z.number().int().nonnegative().default(0),
  })
  .refine((data) => Boolean(data.pngBase64 || data.typedText), {
    message: "Provide handwritten strokes (pngBase64) or typedText to grade.",
  });

export type MarkRequest = z.infer<typeof markRequestSchema>;

export const rawCriterionEvaluationSchema = z.object({
  criterionId: z.string().min(1),
  awardedMarks: z.number().min(0),
  reason: z.string().min(1),
});

export const rawMarkOutputSchema = z.object({
  transcribedWork: z.string(),
  breakdown: z.array(rawCriterionEvaluationSchema).min(1),
  examinerComments: z.string().min(1),
  modelAnswerSummary: z.string().min(1),
});

export type RawMarkOutput = z.infer<typeof rawMarkOutputSchema>;

export const criterionScoreSchema = z.object({
  criterionId: z.string().min(1),
  criterion: z.string().min(1),
  maxMarks: z.number().positive(),
  awardedMarks: z.number().min(0),
  reason: z.string().min(1),
});

export type CriterionScore = z.infer<typeof criterionScoreSchema>;

export const lostMarkItemSchema = z.object({
  criterionId: z.string().min(1),
  criterion: z.string().min(1),
  lostMarks: z.number().positive(),
  reason: z.string().min(1),
});

export type LostMarkItem = z.infer<typeof lostMarkItemSchema>;

export const markResultSchema = z.object({
  totalMarks: z.number().positive(),
  awardedMarks: z.number().min(0),
  percentage: z.number().min(0).max(100),
  gradeLabel: z.string().min(1),
  transcribedWork: z.string(),
  breakdown: z.array(criterionScoreSchema).min(1),
  lostMarks: z.array(lostMarkItemSchema),
  examinerComments: z.string().min(1),
  modelAnswerSummary: z.string().min(1),
});

export type MarkResult = z.infer<typeof markResultSchema>;

export const vivaEvaluateRequestSchema = z.object({
  course: z.string().trim().min(1),
  topic: z.string().trim().min(1),
  prompt: vivaPromptSchema,
  studentAnswer: z.string().trim().min(1),
});

export type VivaEvaluateRequest = z.infer<typeof vivaEvaluateRequestSchema>;

export const vivaEvaluateResponseSchema = z.object({
  score: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  reason: z.string().min(1),
  idealKeyPoint: z.string().min(1),
});

export type VivaEvaluateResponse = z.infer<typeof vivaEvaluateResponseSchema>;
