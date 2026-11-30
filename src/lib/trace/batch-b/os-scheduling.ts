import { z } from "zod";
import type { Frame, Trace, TraceEngine } from "../types";

const processSchema = z.object({
  id: z.string().min(1),
  arrival: z.number().int().nonnegative(),
  burst: z.number().int().positive(),
  priority: z.number().int().optional(),
});

const cpuSchedulingInputSchema = z.object({
  processes: z.array(processSchema).min(1).max(8),
});

const roundRobinInputSchema = z.object({
  processes: z.array(processSchema).min(1).max(8),
  quantum: z.number().int().positive().default(2),
});

const priorityInputSchema = z.object({
  processes: z.array(processSchema).min(1).max(8),
  preemptive: z.boolean().default(false),
});

interface GanttSlice {
  processId: string;
  start: number;
  end: number;
}

interface ProcessMetrics {
  id: string;
  arrival: number;
  burst: number;
  completion: number;
  turnaround: number;
  waiting: number;
}

function summarizeMetrics(
  processes: z.infer<typeof processSchema>[],
  completionMap: Map<string, number>,
) {
  const perProcess: ProcessMetrics[] = processes.map((p) => {
    const completion = completionMap.get(p.id) ?? 0;
    const turnaround = completion - p.arrival;
    const waiting = turnaround - p.burst;
    return { id: p.id, arrival: p.arrival, burst: p.burst, completion, turnaround, waiting };
  });
  const avgWaiting =
    Math.round((perProcess.reduce((s, p) => s + p.waiting, 0) / perProcess.length) * 100) / 100;
  const avgTurnaround =
    Math.round((perProcess.reduce((s, p) => s + p.turnaround, 0) / perProcess.length) * 100) / 100;
  return { perProcess, avgWaiting, avgTurnaround };
}

function buildScheduleTrace(
  algorithm: string,
  title: string,
  input: unknown,
  processes: z.infer<typeof processSchema>[],
  slices: GanttSlice[],
  code: string,
): Trace {
  const completionMap = new Map<string, number>();
  for (const s of slices) {
    if (s.processId !== "IDLE") {
      completionMap.set(s.processId, s.end);
    }
  }
  const metrics = summarizeMetrics(processes, completionMap);

  const frames: Frame[] = slices.map((slice, idx) => ({
    id: `${algorithm}-slice-${idx}`,
    explanation:
      slice.processId === "IDLE"
        ? `CPU is IDLE from t=${slice.start} to t=${slice.end}.`
        : `Run ${slice.processId} from t=${slice.start} to t=${slice.end}.`,
    pseudocodeLine: 3,
    state: { slice, gantt: slices.slice(0, idx + 1) },
    boardChanges: [
      { action: "setCell", row: idx, col: 0, value: slice.processId },
      { action: "setCell", row: idx, col: 1, value: `${slice.start} → ${slice.end}` },
      { action: "setCell", row: idx, col: 2, value: slice.end - slice.start },
      {
        action: "highlightCell",
        row: idx,
        col: 0,
        color: slice.processId === "IDLE" ? "red" : "green",
      },
    ],
  }));

  return {
    algorithm,
    title,
    input,
    initialDiagram: {
      id: `${algorithm}-gantt`,
      type: "table",
      spec: {
        title: `${title} — Gantt Slices`,
        headers: ["Process", "Interval", "Duration"],
        rowLabels: slices.map((_, i) => `Slot ${i + 1}`),
        rows: slices.map(() => ["-", "-", "-"]),
      },
    },
    code: { language: "ts", code },
    frames,
    result: { gantt: slices, ...metrics },
  };
}

// 1. FCFS
export const fcfsEngine: TraceEngine<z.infer<typeof cpuSchedulingInputSchema>> = {
  name: "fcfs",
  label: "FCFS CPU Scheduling",
  batch: "B",
  category: "OS Scheduling",
  inputSchema: cpuSchedulingInputSchema,
  defaultInput: {
    processes: [
      { id: "P1", arrival: 0, burst: 4 },
      { id: "P2", arrival: 1, burst: 3 },
      { id: "P3", arrival: 2, burst: 1 },
    ],
  },
  run(rawInput) {
    const input = cpuSchedulingInputSchema.parse(rawInput);
    const sorted = [...input.processes].sort((a, b) => a.arrival - b.arrival);
    const slices: GanttSlice[] = [];
    let t = 0;

    for (const p of sorted) {
      if (t < p.arrival) {
        slices.push({ processId: "IDLE", start: t, end: p.arrival });
        t = p.arrival;
      }
      slices.push({ processId: p.id, start: t, end: t + p.burst });
      t += p.burst;
    }

    return buildScheduleTrace(
      "fcfs",
      "FCFS Scheduling",
      input,
      input.processes,
      slices,
      "sort by arrival; for each p: run(p, max(t, p.arrival), burst);",
    );
  },
};

// 2. SJF (Non-preemptive)
export const sjfEngine: TraceEngine<z.infer<typeof cpuSchedulingInputSchema>> = {
  name: "sjf",
  label: "SJF CPU Scheduling",
  batch: "B",
  category: "OS Scheduling",
  inputSchema: cpuSchedulingInputSchema,
  defaultInput: {
    processes: [
      { id: "P1", arrival: 0, burst: 6 },
      { id: "P2", arrival: 1, burst: 2 },
      { id: "P3", arrival: 2, burst: 4 },
    ],
  },
  run(rawInput) {
    const input = cpuSchedulingInputSchema.parse(rawInput);
    const remaining = [...input.processes];
    const slices: GanttSlice[] = [];
    let t = 0;

    while (remaining.length > 0) {
      const ready = remaining.filter((p) => p.arrival <= t);
      if (ready.length === 0) {
        const nextArrival = Math.min(...remaining.map((p) => p.arrival));
        slices.push({ processId: "IDLE", start: t, end: nextArrival });
        t = nextArrival;
        continue;
      }
      ready.sort((a, b) => a.burst - b.burst || a.arrival - b.arrival);
      const chosen = ready[0]!;
      slices.push({ processId: chosen.id, start: t, end: t + chosen.burst });
      t += chosen.burst;
      remaining.splice(
        remaining.findIndex((p) => p.id === chosen.id),
        1,
      );
    }

    return buildScheduleTrace(
      "sjf",
      "SJF (Non-Preemptive)",
      input,
      input.processes,
      slices,
      "while (remaining) pick ready process with smallest burst and run to completion;",
    );
  },
};

// 3. SRTF (Preemptive SJF)
export const srtfEngine: TraceEngine<z.infer<typeof cpuSchedulingInputSchema>> = {
  name: "srtf",
  label: "SRTF CPU Scheduling",
  batch: "B",
  category: "OS Scheduling",
  inputSchema: cpuSchedulingInputSchema,
  defaultInput: {
    processes: [
      { id: "P1", arrival: 0, burst: 8 },
      { id: "P2", arrival: 1, burst: 4 },
      { id: "P3", arrival: 2, burst: 2 },
    ],
  },
  run(rawInput) {
    const input = cpuSchedulingInputSchema.parse(rawInput);
    const rem = new Map(input.processes.map((p) => [p.id, p.burst]));
    const totalBurst = input.processes.reduce((s, p) => s + p.burst, 0);
    let doneCount = 0;
    let t = 0;
    const slices: GanttSlice[] = [];

    while (doneCount < input.processes.length && t <= totalBurst + 100) {
      const ready = input.processes.filter((p) => p.arrival <= t && (rem.get(p.id) ?? 0) > 0);
      if (ready.length === 0) {
        const last = slices[slices.length - 1];
        if (last && last.processId === "IDLE") last.end = t + 1;
        else slices.push({ processId: "IDLE", start: t, end: t + 1 });
        t++;
        continue;
      }
      ready.sort((a, b) => (rem.get(a.id) ?? 0) - (rem.get(b.id) ?? 0) || a.arrival - b.arrival);
      const chosen = ready[0]!;
      const last = slices[slices.length - 1];
      if (last && last.processId === chosen.id && last.end === t) {
        last.end = t + 1;
      } else {
        slices.push({ processId: chosen.id, start: t, end: t + 1 });
      }
      const nextRem = (rem.get(chosen.id) ?? 0) - 1;
      rem.set(chosen.id, nextRem);
      if (nextRem === 0) doneCount++;
      t++;
    }

    return buildScheduleTrace(
      "srtf",
      "SRTF (Preemptive)",
      input,
      input.processes,
      slices,
      "at each time unit t, run ready process with smallest remaining time;",
    );
  },
};

// 4. Round Robin
export const roundRobinEngine: TraceEngine<z.infer<typeof roundRobinInputSchema>> = {
  name: "roundRobin",
  label: "Round Robin Scheduling",
  batch: "B",
  category: "OS Scheduling",
  inputSchema: roundRobinInputSchema,
  defaultInput: {
    quantum: 2,
    processes: [
      { id: "P1", arrival: 0, burst: 5 },
      { id: "P2", arrival: 1, burst: 3 },
      { id: "P3", arrival: 2, burst: 1 },
    ],
  },
  run(rawInput) {
    const input = roundRobinInputSchema.parse(rawInput);
    const sorted = [...input.processes].sort((a, b) => a.arrival - b.arrival);
    const rem = new Map(sorted.map((p) => [p.id, p.burst]));
    const queue: z.infer<typeof processSchema>[] = [];
    const slices: GanttSlice[] = [];
    let nextIdx = 0;
    let t = 0;

    const enqueueArrived = (upTo: number) => {
      while (nextIdx < sorted.length && sorted[nextIdx]!.arrival <= upTo) {
        queue.push(sorted[nextIdx]!);
        nextIdx++;
      }
    };

    enqueueArrived(0);

    while (queue.length > 0 || nextIdx < sorted.length) {
      if (queue.length === 0) {
        const nextArr = sorted[nextIdx]!.arrival;
        slices.push({ processId: "IDLE", start: t, end: nextArr });
        t = nextArr;
        enqueueArrived(t);
        continue;
      }

      const curr = queue.shift()!;
      const left = rem.get(curr.id) ?? 0;
      const runFor = Math.min(input.quantum, left);
      slices.push({ processId: curr.id, start: t, end: t + runFor });
      t += runFor;
      rem.set(curr.id, left - runFor);
      enqueueArrived(t);
      if (left - runFor > 0) {
        queue.push(curr);
      }
    }

    return buildScheduleTrace(
      "roundRobin",
      `Round Robin (q=${input.quantum})`,
      input,
      input.processes,
      slices,
      `while (queue) { run(curr, min(q=${input.quantum}, rem[curr])); enqueueArrivals(); if (rem > 0) requeue; }`,
    );
  },
};

// 5. Priority Scheduling
export const prioritySchedulingEngine: TraceEngine<z.infer<typeof priorityInputSchema>> = {
  name: "priorityScheduling",
  label: "Priority CPU Scheduling",
  batch: "B",
  category: "OS Scheduling",
  inputSchema: priorityInputSchema,
  defaultInput: {
    preemptive: false,
    processes: [
      { id: "P1", arrival: 0, burst: 4, priority: 2 },
      { id: "P2", arrival: 0, burst: 3, priority: 1 },
      { id: "P3", arrival: 0, burst: 2, priority: 3 },
    ],
  },
  run(rawInput) {
    const input = priorityInputSchema.parse(rawInput);
    const rem = new Map(input.processes.map((p) => [p.id, p.burst]));
    const slices: GanttSlice[] = [];
    let t = 0;
    let done = 0;

    if (!input.preemptive) {
      const remaining = [...input.processes];
      while (remaining.length > 0) {
        const ready = remaining.filter((p) => p.arrival <= t);
        if (ready.length === 0) {
          const nextArr = Math.min(...remaining.map((p) => p.arrival));
          slices.push({ processId: "IDLE", start: t, end: nextArr });
          t = nextArr;
          continue;
        }
        ready.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0) || a.arrival - b.arrival);
        const chosen = ready[0]!;
        slices.push({ processId: chosen.id, start: t, end: t + chosen.burst });
        t += chosen.burst;
        remaining.splice(
          remaining.findIndex((p) => p.id === chosen.id),
          1,
        );
      }
    } else {
      while (done < input.processes.length) {
        const ready = input.processes.filter((p) => p.arrival <= t && (rem.get(p.id) ?? 0) > 0);
        if (ready.length === 0) {
          const last = slices[slices.length - 1];
          if (last && last.processId === "IDLE") last.end = t + 1;
          else slices.push({ processId: "IDLE", start: t, end: t + 1 });
          t++;
          continue;
        }
        ready.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0) || a.arrival - b.arrival);
        const chosen = ready[0]!;
        const last = slices[slices.length - 1];
        if (last && last.processId === chosen.id && last.end === t) last.end = t + 1;
        else slices.push({ processId: chosen.id, start: t, end: t + 1 });
        const nextRem = (rem.get(chosen.id) ?? 0) - 1;
        rem.set(chosen.id, nextRem);
        if (nextRem === 0) done++;
        t++;
      }
    }

    return buildScheduleTrace(
      "priorityScheduling",
      `Priority Scheduling (lower number = higher priority)`,
      input,
      input.processes,
      slices,
      "pick ready process with smallest priority value;",
    );
  },
};
