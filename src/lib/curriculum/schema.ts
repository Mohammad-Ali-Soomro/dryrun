import { z } from "zod";

export const examFrequencySchema = z.enum(["high", "medium", "low"]);
export type ExamFrequency = z.infer<typeof examFrequencySchema>;

export const sampleProblemSchema = z.object({
  text: z.string().min(1),
  marks: z.number().int().positive(),
});
export type SampleProblem = z.infer<typeof sampleProblemSchema>;

export const curriculumCourseSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  highYieldTag: z.string().min(1),
  description: z.string().min(1),
});
export type CurriculumCourse = z.infer<typeof curriculumCourseSchema>;

export const curriculumTopicSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  courseId: z.string().min(1),
  prerequisites: z.array(z.string()),
  examFrequency: examFrequencySchema,
  traceEngine: z.string().min(1).optional(),
  summary: z.string().min(1),
  sampleProblems: z.array(sampleProblemSchema).min(1),
});
export type CurriculumTopic = z.infer<typeof curriculumTopicSchema>;

export const topicPrimerSchema = z.object({
  topicId: z.string().min(1),
  overviewUrdu: z.string().min(1),
  overviewEnglish: z.string().min(1),
  keyFormulaOrRule: z.string().min(1),
  examChecklist: z.array(z.string().min(1)).min(1),
  quickExample: z.string().min(1),
});
export type TopicPrimer = z.infer<typeof topicPrimerSchema>;
