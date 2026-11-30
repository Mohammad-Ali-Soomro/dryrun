import { z } from "zod";

export const tableHighlightColorSchema = z.enum(["highlight", "green", "red", "ink"]);

export const tableCellHighlightSchema = z.object({
  row: z.number().int().nonnegative(),
  col: z.number().int().nonnegative(),
  color: tableHighlightColorSchema.default("highlight"),
});

export const tableSpecSchema = z.object({
  title: z.string().optional(),
  headers: z.array(z.string()),
  rowLabels: z.array(z.string()).optional(),
  rows: z.array(z.array(z.union([z.string(), z.number()]))),
  highlights: z.array(tableCellHighlightSchema).default([]),
  highlightedRows: z.array(z.number().int().nonnegative()).default([]),
});

export type TableSpec = z.infer<typeof tableSpecSchema>;

export const tableChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("setCell"),
    row: z.number().int().nonnegative(),
    col: z.number().int().nonnegative(),
    value: z.union([z.string(), z.number()]),
  }),
  z.object({
    action: z.literal("highlightCell"),
    row: z.number().int().nonnegative(),
    col: z.number().int().nonnegative(),
    color: tableHighlightColorSchema.default("highlight"),
  }),
  z.object({
    action: z.literal("highlightRow"),
    row: z.number().int().nonnegative(),
  }),
  z.object({
    action: z.literal("fillRange"),
    startRow: z.number().int().nonnegative(),
    startCol: z.number().int().nonnegative(),
    endRow: z.number().int().nonnegative(),
    endCol: z.number().int().nonnegative(),
    values: z.array(z.array(z.union([z.string(), z.number()]))),
  }),
]);

export type TableChange = z.infer<typeof tableChangeSchema>;

export function applyTableChange(rawSpec: unknown, rawChange: unknown): TableSpec {
  const spec = tableSpecSchema.parse(rawSpec);
  const change = tableChangeSchema.parse(rawChange);

  switch (change.action) {
    case "setCell": {
      const rows = spec.rows.map((r) => [...r]);
      if (rows[change.row] && change.col < rows[change.row]!.length) {
        rows[change.row]![change.col] = change.value;
      }
      const highlights = [
        ...spec.highlights.filter((h) => !(h.row === change.row && h.col === change.col)),
        { row: change.row, col: change.col, color: "highlight" as const },
      ];
      return { ...spec, rows, highlights };
    }

    case "highlightCell": {
      const filtered = spec.highlights.filter(
        (h) => !(h.row === change.row && h.col === change.col),
      );
      return {
        ...spec,
        highlights: [...filtered, { row: change.row, col: change.col, color: change.color }],
      };
    }

    case "highlightRow": {
      const exists = spec.highlightedRows.includes(change.row);
      return {
        ...spec,
        highlightedRows: exists ? spec.highlightedRows : [...spec.highlightedRows, change.row],
      };
    }

    case "fillRange": {
      const rows = spec.rows.map((r) => [...r]);
      const highlights = [...spec.highlights];
      for (let r = change.startRow; r <= change.endRow && r < rows.length; r++) {
        for (let c = change.startCol; c <= change.endCol && c < rows[r]!.length; c++) {
          const val = change.values[r - change.startRow]?.[c - change.startCol];
          if (val !== undefined) {
            rows[r]![c] = val;
            if (!highlights.some((h) => h.row === r && h.col === c)) {
              highlights.push({ row: r, col: c, color: "green" });
            }
          }
        }
      }
      return { ...spec, rows, highlights };
    }
  }
}
