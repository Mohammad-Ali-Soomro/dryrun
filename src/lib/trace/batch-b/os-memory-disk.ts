import { z } from "zod";
import type { Frame, Trace, TraceEngine } from "../types";

// Page Replacement (FIFO, LRU, Optimal)
const pageInputSchema = z.object({
  framesCount: z.number().int().min(1).max(6).default(3),
  references: z.array(z.number().int().nonnegative()).min(1).max(20),
});

function runPageReplacement(
  algorithm: "fifoPage" | "lruPage" | "optimalPage",
  title: string,
  input: z.infer<typeof pageInputSchema>,
): Trace {
  const framesArr: (number | null)[] = Array(input.framesCount).fill(null);
  const fifoOrder: number[] = [];
  const lastUsed = new Map<number, number>();
  let faults = 0;
  let hits = 0;
  const traceFrames: Frame[] = [];

  input.references.forEach((page, stepIdx) => {
    const isHit = framesArr.includes(page);
    if (isHit) {
      hits++;
      lastUsed.set(page, stepIdx);
      traceFrames.push({
        id: `${algorithm}-${stepIdx}`,
        explanation: `Reference ${page}: HIT! Frames remain [${framesArr.map((v) => v ?? "-").join(", ")}].`,
        pseudocodeLine: 2,
        state: { step: stepIdx, page, hit: true, frames: [...framesArr], faults, hits },
        boardChanges: [
          ...framesArr.map((v, r) => ({
            action: "setCell",
            row: r,
            col: stepIdx,
            value: v ?? "-",
          })),
          { action: "setCell", row: input.framesCount, col: stepIdx, value: "H" },
          { action: "highlightCell", row: input.framesCount, col: stepIdx, color: "green" },
        ],
      });
      return;
    }

    faults++;
    const emptyIdx = framesArr.indexOf(null);
    let replaced: number | null = null;
    if (emptyIdx !== -1) {
      framesArr[emptyIdx] = page;
      fifoOrder.push(page);
    } else if (algorithm === "fifoPage") {
      const victim = fifoOrder.shift()!;
      replaced = victim;
      const vIdx = framesArr.indexOf(victim);
      framesArr[vIdx] = page;
      fifoOrder.push(page);
    } else if (algorithm === "lruPage") {
      let victim = framesArr[0]!;
      let oldest = lastUsed.get(victim) ?? -1;
      for (const f of framesArr) {
        const used = lastUsed.get(f!) ?? -1;
        if (used < oldest) {
          oldest = used;
          victim = f!;
        }
      }
      replaced = victim;
      framesArr[framesArr.indexOf(victim)] = page;
    } else {
      // Optimal
      let victim = framesArr[0]!;
      let farthest = -1;
      for (const f of framesArr) {
        const nextIdx = input.references.indexOf(f!, stepIdx + 1);
        const dist = nextIdx === -1 ? Infinity : nextIdx;
        if (dist > farthest) {
          farthest = dist;
          victim = f!;
        }
      }
      replaced = victim;
      framesArr[framesArr.indexOf(victim)] = page;
    }
    lastUsed.set(page, stepIdx);

    traceFrames.push({
      id: `${algorithm}-${stepIdx}`,
      explanation: `Reference ${page}: FAULT${replaced !== null ? ` (evict ${replaced})` : ""}. Frames: [${framesArr.map((v) => v ?? "-").join(", ")}].`,
      pseudocodeLine: 4,
      state: { step: stepIdx, page, hit: false, replaced, frames: [...framesArr], faults, hits },
      boardChanges: [
        ...framesArr.map((v, r) => ({
          action: "setCell",
          row: r,
          col: stepIdx,
          value: v ?? "-",
        })),
        { action: "setCell", row: input.framesCount, col: stepIdx, value: "F" },
        { action: "highlightCell", row: input.framesCount, col: stepIdx, color: "red" },
      ],
    });
  });

  return {
    algorithm,
    title,
    input,
    initialDiagram: {
      id: `${algorithm}-table`,
      type: "table",
      spec: {
        title: `${title} (${input.framesCount} frames)`,
        headers: input.references.map((r) => String(r)),
        rowLabels: [...Array.from({ length: input.framesCount }, (_, i) => `F${i + 1}`), "H/F"],
        rows: Array.from({ length: input.framesCount + 1 }, () =>
          Array(input.references.length).fill("-"),
        ),
      },
    },
    code: {
      language: "ts",
      code: [
        "for (const page of references) {",
        "  if (frames.includes(page)) { hits++; continue; }",
        "  faults++;",
        `  evictAndReplace(${algorithm.replace("Page", "")}, page);`,
        "}",
      ].join("\n"),
    },
    frames: traceFrames,
    result: { faults, hits, finalFrames: framesArr },
  };
}

export const fifoPageEngine: TraceEngine<z.infer<typeof pageInputSchema>> = {
  name: "fifoPage",
  label: "FIFO Page Replacement",
  batch: "B",
  category: "OS Memory",
  inputSchema: pageInputSchema,
  defaultInput: { framesCount: 3, references: [7, 0, 1, 2, 0, 3, 0, 4] },
  run: (input) =>
    runPageReplacement("fifoPage", "FIFO Page Replacement", pageInputSchema.parse(input)),
};

export const lruPageEngine: TraceEngine<z.infer<typeof pageInputSchema>> = {
  name: "lruPage",
  label: "LRU Page Replacement",
  batch: "B",
  category: "OS Memory",
  inputSchema: pageInputSchema,
  defaultInput: { framesCount: 3, references: [7, 0, 1, 2, 0, 3, 0, 4] },
  run: (input) =>
    runPageReplacement("lruPage", "LRU Page Replacement", pageInputSchema.parse(input)),
};

export const optimalPageEngine: TraceEngine<z.infer<typeof pageInputSchema>> = {
  name: "optimalPage",
  label: "Optimal Page Replacement",
  batch: "B",
  category: "OS Memory",
  inputSchema: pageInputSchema,
  defaultInput: { framesCount: 3, references: [7, 0, 1, 2, 0, 3, 0, 4] },
  run: (input) =>
    runPageReplacement("optimalPage", "Optimal Page Replacement", pageInputSchema.parse(input)),
};

// Banker's Algorithm Safety Check
const bankersInputSchema = z.object({
  available: z.array(z.number().int().nonnegative()).min(1).max(5),
  allocation: z.array(z.array(z.number().int().nonnegative())).min(1).max(8),
  max: z.array(z.array(z.number().int().nonnegative())).min(1).max(8),
});

export const bankersAlgorithmEngine: TraceEngine<z.infer<typeof bankersInputSchema>> = {
  name: "bankersAlgorithm",
  label: "Banker's Safety Algorithm",
  batch: "B",
  category: "OS Deadlock",
  inputSchema: bankersInputSchema,
  defaultInput: {
    available: [3, 3, 2],
    allocation: [
      [0, 1, 0],
      [2, 0, 0],
      [3, 0, 2],
      [2, 1, 1],
      [0, 0, 2],
    ],
    max: [
      [7, 5, 3],
      [3, 2, 2],
      [9, 0, 2],
      [2, 2, 2],
      [4, 3, 3],
    ],
  },
  run(rawInput) {
    const input = bankersInputSchema.parse(rawInput);
    const n = input.allocation.length;
    const m = input.available.length;
    const need = input.max.map((row, i) =>
      row.map((val, j) => val - (input.allocation[i]?.[j] ?? 0)),
    );
    const work = [...input.available];
    const finish = Array<boolean>(n).fill(false);
    const safeSequence: string[] = [];
    const frames: Frame[] = [];

    let progress = true;
    let cursor = 0;
    while (progress && safeSequence.length < n) {
      progress = false;
      for (let offset = 0; offset < n; offset++) {
        const i = (cursor + offset) % n;
        if (finish[i]) continue;
        const canRun = need[i]!.every((req, j) => req <= work[j]!);
        if (canRun) {
          for (let j = 0; j < m; j++) {
            work[j] = work[j]! + input.allocation[i]![j]!;
          }
          finish[i] = true;
          safeSequence.push(`P${i}`);
          progress = true;
          cursor = (i + 1) % n;
          frames.push({
            id: `banker-p${i}`,
            explanation: `P${i} need [${need[i]!.join(",")}] <= work: run P${i}, new work = [${work.join(",")}].`,
            pseudocodeLine: 5,
            state: { process: `P${i}`, work: [...work], safeSequence: [...safeSequence] },
            boardChanges: [
              { action: "setCell", row: i, col: 2, value: "Done" },
              { action: "setCell", row: i, col: 3, value: work.join(",") },
              { action: "highlightRow", row: i },
            ],
          });
          break;
        }
      }
    }

    const safe = finish.every(Boolean);
    if (!safe) {
      frames.push({
        id: "banker-unsafe",
        explanation: `No remaining process can satisfy Need <= Work [${work.join(",")}]; system is UNSAFE.`,
        pseudocodeLine: 8,
        state: { safe: false, safeSequence },
        boardChanges: [],
      });
    }

    return {
      algorithm: "bankersAlgorithm",
      title: `Banker's Algorithm (${safe ? "SAFE" : "UNSAFE"})`,
      input,
      initialDiagram: {
        id: "banker-table",
        type: "table",
        spec: {
          title: `Work init: [${input.available.join(", ")}]`,
          headers: ["Alloc", "Need", "Status", "Work After"],
          rowLabels: Array.from({ length: n }, (_, i) => `P${i}`),
          rows: Array.from({ length: n }, (_, i) => [
            input.allocation[i]!.join(","),
            need[i]!.join(","),
            "Wait",
            "-",
          ]),
        },
      },
      code: {
        language: "ts",
        code: [
          "need[i] = max[i] - allocation[i];",
          "work = [...available];",
          "while (find i where !finish[i] && need[i] <= work) {",
          "  work += allocation[i]; finish[i] = true; safeSeq.push(i);",
          "}",
        ].join("\n"),
      },
      frames,
      result: { safe, safeSequence, finalWork: work, need },
    };
  },
};

// Disk Scheduling (SSTF, SCAN, C-SCAN)
const diskInputSchema = z.object({
  head: z.number().int().nonnegative(),
  requests: z.array(z.number().int().nonnegative()).min(1).max(16),
  maxCylinder: z.number().int().positive().default(199),
  direction: z.enum(["up", "down"]).default("up"),
});

function buildDiskTrace(
  algorithm: "sstfDisk" | "scanDisk" | "cscanDisk",
  title: string,
  input: z.infer<typeof diskInputSchema>,
  order: number[],
): Trace {
  const frames: Frame[] = [];
  let prev = input.head;
  let totalSeek = 0;

  order.forEach((cyl, idx) => {
    const dist = Math.abs(cyl - prev);
    totalSeek += dist;
    frames.push({
      id: `${algorithm}-${idx}`,
      explanation: `Move head from ${prev} to ${cyl} (seek = ${dist}, cumulative = ${totalSeek}).`,
      pseudocodeLine: 3,
      state: { from: prev, to: cyl, seek: dist, totalSeek },
      boardChanges: [
        { action: "setCell", row: idx, col: 0, value: prev },
        { action: "setCell", row: idx, col: 1, value: cyl },
        { action: "setCell", row: idx, col: 2, value: dist },
        { action: "highlightCell", row: idx, col: 1, color: "green" },
      ],
    });
    prev = cyl;
  });

  return {
    algorithm,
    title,
    input,
    initialDiagram: {
      id: `${algorithm}-table`,
      type: "table",
      spec: {
        title: `${title} (head=${input.head})`,
        headers: ["From", "To", "Seek"],
        rowLabels: order.map((_, i) => `Step ${i + 1}`),
        rows: order.map(() => ["-", "-", "-"]),
      },
    },
    code: {
      language: "ts",
      code: `// ${title}: sum |nextCylinder - currentHead|`,
    },
    frames,
    result: { sequence: [input.head, ...order], totalSeek },
  };
}

export const sstfDiskEngine: TraceEngine<z.infer<typeof diskInputSchema>> = {
  name: "sstfDisk",
  label: "SSTF Disk Scheduling",
  batch: "B",
  category: "OS Disk",
  inputSchema: diskInputSchema,
  defaultInput: {
    head: 53,
    requests: [98, 183, 37, 122, 14, 124, 65, 67],
    maxCylinder: 199,
    direction: "up",
  },
  run(rawInput) {
    const input = diskInputSchema.parse(rawInput);
    const rem = [...input.requests];
    const order: number[] = [];
    let curr = input.head;
    while (rem.length > 0) {
      let bestIdx = 0;
      for (let i = 1; i < rem.length; i++) {
        if (Math.abs(rem[i]! - curr) < Math.abs(rem[bestIdx]! - curr)) bestIdx = i;
      }
      curr = rem.splice(bestIdx, 1)[0]!;
      order.push(curr);
    }
    return buildDiskTrace("sstfDisk", "SSTF Disk Scheduling", input, order);
  },
};

export const scanDiskEngine: TraceEngine<z.infer<typeof diskInputSchema>> = {
  name: "scanDisk",
  label: "SCAN Disk Scheduling",
  batch: "B",
  category: "OS Disk",
  inputSchema: diskInputSchema,
  defaultInput: {
    head: 53,
    requests: [98, 183, 37, 122, 14, 124, 65, 67],
    maxCylinder: 199,
    direction: "down",
  },
  run(rawInput) {
    const input = diskInputSchema.parse(rawInput);
    const left = input.requests.filter((r) => r < input.head).sort((a, b) => b - a);
    const right = input.requests.filter((r) => r >= input.head).sort((a, b) => a - b);
    const order =
      input.direction === "down"
        ? [...left, ...(right.length > 0 ? [0, ...right] : [])]
        : [...right, ...(left.length > 0 ? [input.maxCylinder, ...left] : [])];
    return buildDiskTrace("scanDisk", "SCAN Disk Scheduling", input, order);
  },
};

export const cscanDiskEngine: TraceEngine<z.infer<typeof diskInputSchema>> = {
  name: "cscanDisk",
  label: "C-SCAN Disk Scheduling",
  batch: "B",
  category: "OS Disk",
  inputSchema: diskInputSchema,
  defaultInput: {
    head: 53,
    requests: [98, 183, 37, 122, 14, 124, 65, 67],
    maxCylinder: 199,
    direction: "up",
  },
  run(rawInput) {
    const input = diskInputSchema.parse(rawInput);
    const left = input.requests.filter((r) => r < input.head).sort((a, b) => a - b);
    const right = input.requests.filter((r) => r >= input.head).sort((a, b) => a - b);
    const order =
      input.direction === "up"
        ? [...right, ...(left.length > 0 ? [input.maxCylinder, 0, ...left] : [])]
        : [
            ...left.reverse(),
            ...(right.length > 0 ? [0, input.maxCylinder, ...right.reverse()] : []),
          ];
    return buildDiskTrace("cscanDisk", "C-SCAN Disk Scheduling", input, order);
  },
};
