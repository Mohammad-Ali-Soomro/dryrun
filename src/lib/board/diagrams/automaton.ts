import { z } from "zod";

export const automatonStateSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  isStart: z.boolean().default(false),
  isAccept: z.boolean().default(false),
  x: z.number().optional(),
  y: z.number().optional(),
});

export const automatonTransitionSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  symbol: z.string().min(1),
});

export const automatonSpecSchema = z.object({
  variant: z.enum(["DFA", "NFA"]).default("DFA"),
  states: z.array(automatonStateSchema),
  transitions: z.array(automatonTransitionSchema),
  currentStateIds: z.array(z.string()).default([]),
  highlightedTransition: z
    .object({
      from: z.string(),
      to: z.string(),
      symbol: z.string().optional(),
    })
    .nullable()
    .optional(),
});

export type AutomatonSpec = z.infer<typeof automatonSpecSchema>;

export const automatonChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("setCurrentState"),
    stateIds: z.array(z.string()).optional(),
    stateId: z.string().optional(),
  }),
  z.object({
    action: z.literal("highlightTransition"),
    from: z.string().min(1),
    to: z.string().min(1),
    symbol: z.string().optional(),
  }),
  z.object({
    action: z.literal("markAccept"),
    stateId: z.string().min(1),
    isAccept: z.boolean().default(true),
  }),
]);

export type AutomatonChange = z.infer<typeof automatonChangeSchema>;

export function applyAutomatonChange(rawSpec: unknown, rawChange: unknown): AutomatonSpec {
  const spec = automatonSpecSchema.parse(rawSpec);
  const change = automatonChangeSchema.parse(rawChange);

  switch (change.action) {
    case "setCurrentState": {
      const next = change.stateIds ?? (change.stateId ? [change.stateId] : []);
      return { ...spec, currentStateIds: next };
    }
    case "highlightTransition": {
      return {
        ...spec,
        highlightedTransition: {
          from: change.from,
          to: change.to,
          symbol: change.symbol,
        },
      };
    }
    case "markAccept": {
      return {
        ...spec,
        states: spec.states.map((s) =>
          s.id === change.stateId ? { ...s, isAccept: change.isAccept } : s,
        ),
      };
    }
  }
}
