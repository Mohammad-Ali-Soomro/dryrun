import { z } from "zod";

export const arrayHighlightColorSchema = z.enum(["highlight", "green", "red", "ink"]);
export type ArrayHighlightColor = z.infer<typeof arrayHighlightColorSchema>;

export const arrayPointerSchema = z.object({
  name: z.string().min(1),
  index: z.number().int().nonnegative(),
  color: z.enum(["ink", "red", "green"]).optional(),
});

export const arrayHighlightSchema = z.object({
  index: z.number().int().nonnegative(),
  color: arrayHighlightColorSchema.default("highlight"),
});

export const arraySpecSchema = z.object({
  values: z.array(z.union([z.string(), z.number()])),
  itemIds: z.array(z.string()).optional(),
  showIndices: z.boolean().default(true),
  pointers: z.array(arrayPointerSchema).default([]),
  highlights: z.array(arrayHighlightSchema).default([]),
  sortedRange: z
    .object({
      start: z.number().int().nonnegative(),
      end: z.number().int().nonnegative(),
    })
    .nullable()
    .optional(),
});

export type ArraySpec = z.infer<typeof arraySpecSchema>;

export const arrayChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("swap"),
    i: z.number().int().nonnegative(),
    j: z.number().int().nonnegative(),
  }),
  z.object({
    action: z.literal("setPointer"),
    name: z.string().min(1),
    index: z.number().int().nonnegative(),
    color: z.enum(["ink", "red", "green"]).optional(),
  }),
  z.object({
    action: z.literal("highlight"),
    index: z.number().int().nonnegative(),
    color: arrayHighlightColorSchema.optional(),
    clear: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("setValue"),
    index: z.number().int().nonnegative(),
    value: z.union([z.string(), z.number()]),
  }),
  z.object({
    action: z.literal("shadeRange"),
    start: z.number().int().nonnegative(),
    end: z.number().int().nonnegative(),
  }),
]);

export type ArrayChange = z.infer<typeof arrayChangeSchema>;

export function normalizeArraySpec(raw: unknown): ArraySpec {
  const parsed = arraySpecSchema.parse(raw);
  const itemIds =
    parsed.itemIds && parsed.itemIds.length === parsed.values.length
      ? parsed.itemIds
      : parsed.values.map((_, idx) => `cell-${idx}`);
  return { ...parsed, itemIds };
}

export function applyArrayChange(rawSpec: unknown, rawChange: unknown): ArraySpec {
  const spec = normalizeArraySpec(rawSpec);
  const change = arrayChangeSchema.parse(rawChange);
  const values = [...spec.values];
  const itemIds = [...(spec.itemIds ?? values.map((_, idx) => `cell-${idx}`))];

  switch (change.action) {
    case "swap": {
      const { i, j } = change;
      if (i < values.length && j < values.length && i !== j) {
        [values[i], values[j]] = [values[j]!, values[i]!];
        [itemIds[i], itemIds[j]] = [itemIds[j]!, itemIds[i]!];
      }
      return { ...spec, values, itemIds };
    }
    case "setPointer": {
      const filtered = spec.pointers.filter((p) => p.name !== change.name);
      return {
        ...spec,
        itemIds,
        pointers: [...filtered, { name: change.name, index: change.index, color: change.color }],
      };
    }
    case "highlight": {
      const filtered = spec.highlights.filter((h) => h.index !== change.index);
      if (change.clear) {
        return { ...spec, itemIds, highlights: filtered };
      }
      return {
        ...spec,
        itemIds,
        highlights: [...filtered, { index: change.index, color: change.color ?? "highlight" }],
      };
    }
    case "setValue": {
      if (change.index < values.length) {
        values[change.index] = change.value;
      }
      return { ...spec, values, itemIds };
    }
    case "shadeRange": {
      const start = Math.min(change.start, change.end);
      const end = Math.max(change.start, change.end);
      return { ...spec, itemIds, sortedRange: { start, end } };
    }
  }
}
