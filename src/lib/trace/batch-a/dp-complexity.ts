import { z } from "zod";
import type { Frame, TraceEngine } from "../types";

// 20. 0/1 Knapsack DP Table
export const knapsackInputSchema = z.object({
  capacity: z.number().int().min(1).max(12),
  items: z
    .array(
      z.object({
        weight: z.number().int().positive(),
        value: z.number().nonnegative(),
      }),
    )
    .min(1)
    .max(8),
});

export const knapsackDPEngine: TraceEngine<z.infer<typeof knapsackInputSchema>> = {
  name: "knapsackDP",
  label: "0/1 Knapsack DP",
  batch: "A",
  category: "Dynamic Programming",
  inputSchema: knapsackInputSchema,
  defaultInput: {
    capacity: 5,
    items: [
      { weight: 2, value: 3 },
      { weight: 3, value: 4 },
      { weight: 4, value: 5 },
    ],
  },
  run(rawInput) {
    const input = knapsackInputSchema.parse(rawInput);
    const n = input.items.length;
    const W = input.capacity;
    const dp: number[][] = Array.from({ length: n + 1 }, () => Array(W + 1).fill(0));
    const frames: Frame[] = [];

    for (let i = 1; i <= n; i++) {
      const item = input.items[i - 1]!;
      for (let w = 0; w <= W; w++) {
        const exclude = dp[i - 1]![w]!;
        let chosen = exclude;
        let note = `w=${w} < weight=${item.weight}, copy above (${exclude}).`;

        if (item.weight <= w) {
          const include = item.value + dp[i - 1]![w - item.weight]!;
          chosen = Math.max(exclude, include);
          note = `max(skip=${exclude}, take=${item.value}+${dp[i - 1]![w - item.weight]}=${include}) = ${chosen}.`;
        }
        dp[i]![w] = chosen;
        frames.push({
          id: `ks-${i}-${w}`,
          explanation: `Item ${i} (w=${item.weight}, v=${item.value}), cap ${w}: ${note}`,
          pseudocodeLine: 4,
          state: { i, w, value: chosen, dp: dp.map((r) => [...r]) },
          boardChanges: [
            { action: "setCell", row: i, col: w, value: chosen },
            {
              action: "highlightCell",
              row: i,
              col: w,
              color: chosen > exclude ? "green" : "highlight",
            },
          ],
        });
      }
    }

    // Backtrack chosen item indices (1-based)
    const selectedItems: number[] = [];
    let rem = W;
    for (let i = n; i >= 1; i--) {
      if (dp[i]![rem]! !== dp[i - 1]![rem]!) {
        selectedItems.push(i);
        rem -= input.items[i - 1]!.weight;
      }
    }
    selectedItems.reverse();

    return {
      algorithm: "knapsackDP",
      title: `0/1 Knapsack DP (W=${W})`,
      input,
      initialDiagram: {
        id: "ks-table",
        type: "table",
        spec: {
          title: "DP[item][capacity]",
          headers: Array.from({ length: W + 1 }, (_, w) => `w=${w}`),
          rowLabels: [
            "i=0",
            ...input.items.map((it, idx) => `i=${idx + 1}(${it.weight},${it.value})`),
          ],
          rows: Array.from({ length: n + 1 }, (_, r) =>
            Array.from({ length: W + 1 }, () => (r === 0 ? 0 : "-")),
          ),
        },
      },
      code: {
        language: "ts",
        code: [
          "for (let i = 1; i <= n; i++) {",
          "  for (let w = 0; w <= W; w++) {",
          "    dp[i][w] = dp[i - 1][w];",
          "    if (wt[i] <= w) dp[i][w] = Math.max(dp[i][w], val[i] + dp[i - 1][w - wt[i]]);",
          "  }",
          "}",
        ].join("\n"),
      },
      frames,
      result: { maxValue: dp[n]![W]!, selectedItems, table: dp },
    };
  },
};

// 21. Longest Common Subsequence (LCS) DP Table
export const lcsInputSchema = z.object({
  a: z.string().min(1).max(10),
  b: z.string().min(1).max(10),
});

export const lcsDPEngine: TraceEngine<z.infer<typeof lcsInputSchema>> = {
  name: "lcsDP",
  label: "Longest Common Subsequence (LCS)",
  batch: "A",
  category: "Dynamic Programming",
  inputSchema: lcsInputSchema,
  defaultInput: { a: "ABCBDAB", b: "BDCAB" },
  run(rawInput) {
    const input = lcsInputSchema.parse(rawInput);
    const { a, b } = input;
    const m = a.length;
    const n = b.length;
    const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
    const frames: Frame[] = [];

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const match = a[i - 1] === b[j - 1];
        dp[i]![j] = match ? dp[i - 1]![j - 1]! + 1 : Math.max(dp[i - 1]![j]!, dp[i]![j - 1]!);

        frames.push({
          id: `lcs-${i}-${j}`,
          explanation: match
            ? `Match '${a[i - 1]}': dp[${i}][${j}] = 1 + dp[${i - 1}][${j - 1}] = ${dp[i]![j]}.`
            : `Mismatch '${a[i - 1]}' != '${b[j - 1]}': max(${dp[i - 1]![j]}, ${dp[i]![j - 1]}) = ${dp[i]![j]}.`,
          pseudocodeLine: match ? 3 : 4,
          state: { i, j, value: dp[i]![j], match },
          boardChanges: [
            { action: "setCell", row: i, col: j, value: dp[i]![j]! },
            {
              action: "highlightCell",
              row: i,
              col: j,
              color: match ? "green" : "highlight",
            },
          ],
        });
      }
    }

    let i = m;
    let j = n;
    const chars: string[] = [];
    while (i > 0 && j > 0) {
      if (a[i - 1] === b[j - 1]) {
        chars.push(a[i - 1]!);
        i--;
        j--;
      } else if (dp[i - 1]![j]! >= dp[i]![j - 1]!) {
        i--;
      } else {
        j--;
      }
    }
    chars.reverse();

    return {
      algorithm: "lcsDP",
      title: `LCS("${a}", "${b}")`,
      input,
      initialDiagram: {
        id: "lcs-table",
        type: "table",
        spec: {
          title: "LCS DP Table",
          headers: ["∅", ...b.split("")],
          rowLabels: ["∅", ...a.split("")],
          rows: Array.from({ length: m + 1 }, (_, r) =>
            Array.from({ length: n + 1 }, (__, c) => (r === 0 || c === 0 ? 0 : "-")),
          ),
        },
      },
      code: {
        language: "ts",
        code: [
          "for (let i = 1; i <= m; i++)",
          "  for (let j = 1; j <= n; j++)",
          "    if (a[i - 1] === b[j - 1]) dp[i][j] = 1 + dp[i - 1][j - 1];",
          "    else dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);",
        ].join("\n"),
      },
      frames,
      result: { length: dp[m]![n]!, lcs: chars.join(""), table: dp },
    };
  },
};

// 22. Big-O Loop Counting
export const bigOCountingInputSchema = z.object({
  loops: z
    .array(
      z.object({
        label: z.string().min(1),
        kind: z.enum(["constant", "log", "linear"]),
        nestedDepth: z.number().int().min(0).max(5).default(0),
      }),
    )
    .min(1)
    .max(8),
});

interface TermCounts {
  linear: number;
  log: number;
}

function formatTerm(t: TermCounts): string {
  const parts: string[] = [];
  if (t.linear === 1) parts.push("n");
  else if (t.linear > 1) parts.push(`n^${t.linear}`);
  if (t.log === 1) parts.push("log n");
  else if (t.log > 1) parts.push(`(log n)^${t.log}`);
  return parts.length > 0 ? parts.join(" ") : "1";
}

function compareTerms(a: TermCounts, b: TermCounts): number {
  if (a.linear !== b.linear) return a.linear - b.linear;
  return a.log - b.log;
}

export const bigOCountingEngine: TraceEngine<z.infer<typeof bigOCountingInputSchema>> = {
  name: "bigOCounting",
  label: "Big-O Loop Counting",
  batch: "A",
  category: "Complexity",
  inputSchema: bigOCountingInputSchema,
  defaultInput: {
    loops: [
      { label: "outer: for i = 1..n", kind: "linear", nestedDepth: 0 },
      { label: "inner: for j = 1..n (j *= 2)", kind: "log", nestedDepth: 1 },
      { label: "tail: for k = 1..n", kind: "linear", nestedDepth: 0 },
    ],
  },
  run(rawInput) {
    const input = bigOCountingInputSchema.parse(rawInput);
    const frames: Frame[] = [];
    const stack: TermCounts[] = [];
    let dominant: TermCounts = { linear: 0, log: 0 };

    input.loops.forEach((loop, idx) => {
      stack.length = loop.nestedDepth;
      const parent: TermCounts = stack[loop.nestedDepth - 1] ?? { linear: 0, log: 0 };
      const contrib: TermCounts = {
        linear: parent.linear + (loop.kind === "linear" ? 1 : 0),
        log: parent.log + (loop.kind === "log" ? 1 : 0),
      };
      stack[loop.nestedDepth] = contrib;

      if (compareTerms(contrib, dominant) > 0) {
        dominant = contrib;
      }

      const selfCost = loop.kind === "linear" ? "n" : loop.kind === "log" ? "log n" : "1";
      const cumulative = `O(${formatTerm(contrib)})`;

      frames.push({
        id: `bigo-${idx}`,
        explanation: `${loop.label}: executes ${selfCost} times at depth ${loop.nestedDepth}, contributing ${cumulative}.`,
        pseudocodeLine: idx + 1,
        state: { loop: loop.label, selfCost, cumulative, dominant: `O(${formatTerm(dominant)})` },
        boardChanges: [
          { action: "setCell", row: idx, col: 0, value: selfCost },
          { action: "setCell", row: idx, col: 1, value: cumulative },
          {
            action: "highlightCell",
            row: idx,
            col: 1,
            color: compareTerms(contrib, dominant) === 0 ? "green" : "highlight",
          },
        ],
      });
    });

    const bigO = `O(${formatTerm(dominant)})`;
    return {
      algorithm: "bigOCounting",
      title: `Big-O Loop Analysis → ${bigO}`,
      input,
      initialDiagram: {
        id: "bigo-table",
        type: "table",
        spec: {
          title: "Loop Cost Breakdown",
          headers: ["Iterations", "Nested Cost"],
          rowLabels: input.loops.map((l, i) => `L${i + 1} (d=${l.nestedDepth})`),
          rows: input.loops.map(() => ["-", "-"]),
        },
      },
      code: {
        language: "ts",
        code: input.loops.map((l) => `${"  ".repeat(l.nestedDepth)}${l.label}`).join("\n"),
      },
      frames,
      result: { bigO },
    };
  },
};
