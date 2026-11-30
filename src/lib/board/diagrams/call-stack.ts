import { z } from "zod";

export const callFrameSchema = z.object({
  id: z.string().min(1),
  fnName: z.string().min(1),
  args: z.string().default(""),
  locals: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
  returnValue: z.union([z.string(), z.number()]).optional(),
});

export const callStackSpecSchema = z.object({
  frames: z.array(callFrameSchema),
});

export type CallStackSpec = z.infer<typeof callStackSpecSchema>;

export const callStackChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("pushFrame"),
    id: z.string().min(1),
    fnName: z.string().min(1),
    args: z.string().default(""),
    locals: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
  }),
  z.object({
    action: z.literal("popFrame"),
  }),
  z.object({
    action: z.literal("setVar"),
    frameId: z.string().min(1),
    name: z.string().min(1),
    value: z.union([z.string(), z.number()]),
  }),
  z.object({
    action: z.literal("returnValue"),
    frameId: z.string().min(1),
    value: z.union([z.string(), z.number()]),
  }),
]);

export type CallStackChange = z.infer<typeof callStackChangeSchema>;

export function applyCallStackChange(rawSpec: unknown, rawChange: unknown): CallStackSpec {
  const spec = callStackSpecSchema.parse(rawSpec);
  const change = callStackChangeSchema.parse(rawChange);

  switch (change.action) {
    case "pushFrame":
      return {
        frames: [
          ...spec.frames,
          {
            id: change.id,
            fnName: change.fnName,
            args: change.args,
            locals: { ...change.locals },
          },
        ],
      };

    case "popFrame":
      return {
        frames: spec.frames.slice(0, -1),
      };

    case "setVar":
      return {
        frames: spec.frames.map((frame) =>
          frame.id === change.frameId
            ? { ...frame, locals: { ...frame.locals, [change.name]: change.value } }
            : frame,
        ),
      };

    case "returnValue":
      return {
        frames: spec.frames.map((frame) =>
          frame.id === change.frameId ? { ...frame, returnValue: change.value } : frame,
        ),
      };
  }
}
