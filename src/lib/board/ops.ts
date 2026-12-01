import { z } from "zod";
import { isDiagramType, parseDiagramSpec } from "./diagrams";

export const textStyleSchema = z.enum(["heading", "line", "note", "answer"]);
export type TextStyle = z.infer<typeof textStyleSchema>;

export const inkColorSchema = z.enum(["ink", "red", "green"]);
export type InkColor = z.infer<typeof inkColorSchema>;

export const annotationKindSchema = z.enum(["underline", "circle", "arrow", "highlight", "strike"]);
export type AnnotationKind = z.infer<typeof annotationKindSchema>;

export const textOpSchema = z.object({
  op: z.literal("text"),
  id: z.string().min(1),
  text: z.string(),
  style: textStyleSchema,
  color: inkColorSchema.optional(),
});

export const mathOpSchema = z.object({
  op: z.literal("math"),
  id: z.string().min(1),
  latex: z.string().min(1),
});

export const codeOpSchema = z.object({
  op: z.literal("code"),
  id: z.string().min(1),
  language: z.string().min(1),
  code: z.string(),
  highlightLines: z.array(z.number().int().positive()).optional(),
});

export const diagramOpSchema = z
  .object({
    op: z.literal("diagram"),
    id: z.string().min(1),
    type: z.string().min(1),
    spec: z.record(z.string(), z.unknown()),
  })
  .superRefine((val, ctx) => {
    if (isDiagramType(val.type)) {
      try {
        parseDiagramSpec(val.type, val.spec);
      } catch (err) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["spec"],
          message: err instanceof Error ? err.message : "Invalid diagram spec",
        });
      }
    }
  });

export const diagramUpdateOpSchema = z.object({
  op: z.literal("diagramUpdate"),
  id: z.string().min(1),
  targetId: z.string().min(1),
  changes: z.record(z.string(), z.unknown()),
});

export const annotateOpSchema = z.object({
  op: z.literal("annotate"),
  id: z.string().min(1),
  targetId: z.string().min(1),
  kind: annotationKindSchema,
  note: z.string().optional(),
  color: inkColorSchema.optional(),
});

export const stepOpSchema = z.object({
  op: z.literal("step"),
  id: z.string().min(1),
  index: z.number().int().nonnegative(),
  label: z.string().min(1),
});

export const tryStepOpSchema = z.object({
  op: z.literal("tryStep"),
  id: z.string().min(1),
  prompt: z.string().min(1),
});

export const pageBreakOpSchema = z.object({
  op: z.literal("pageBreak"),
  id: z.string().min(1),
});

export const boardOpSchema = z.discriminatedUnion("op", [
  textOpSchema,
  mathOpSchema,
  codeOpSchema,
  diagramOpSchema,
  diagramUpdateOpSchema,
  annotateOpSchema,
  stepOpSchema,
  tryStepOpSchema,
  pageBreakOpSchema,
]);

export type TextOp = z.infer<typeof textOpSchema>;
export type MathOp = z.infer<typeof mathOpSchema>;
export type CodeOp = z.infer<typeof codeOpSchema>;
export type DiagramOp = z.infer<typeof diagramOpSchema>;
export type DiagramUpdateOp = z.infer<typeof diagramUpdateOpSchema>;
export type AnnotateOp = z.infer<typeof annotateOpSchema>;
export type StepOp = z.infer<typeof stepOpSchema>;
export type TryStepOp = z.infer<typeof tryStepOpSchema>;
export type PageBreakOp = z.infer<typeof pageBreakOpSchema>;
export type BoardOp = z.infer<typeof boardOpSchema>;

export const boardOpsSchema = z.array(boardOpSchema);

export function parseBoardOp(input: unknown): BoardOp {
  return boardOpSchema.parse(input);
}

export function parseBoardOps(input: unknown): BoardOp[] {
  return boardOpsSchema.parse(input);
}
