import { describe, expect, it } from "vitest";
import { deriveBoardState } from "@/lib/board/derive";
import { parseBoardOps } from "@/lib/board/ops";
import { traceToBoardOps } from "../board-bridge";
import { runTrace } from "../registry";
import { BATCH_B_ENGINES } from "./index";

describe("Batch B: OS CPU scheduling (hand-verified textbook outputs)", () => {
  it("fcfs computes exact waiting & turnaround times for P1(0,4), P2(1,3), P3(2,1)", () => {
    // P1: 0..4 (TAT=4, WT=0), P2: 4..7 (TAT=6, WT=3), P3: 7..8 (TAT=6, WT=5) -> avgWT=8/3=2.67, avgTAT=16/3=5.33
    const trace = runTrace("fcfs", {
      processes: [
        { id: "P1", arrival: 0, burst: 4 },
        { id: "P2", arrival: 1, burst: 3 },
        { id: "P3", arrival: 2, burst: 1 },
      ],
    });
    const res = trace.result as { avgWaiting: number; avgTurnaround: number };
    expect(res.avgWaiting).toBe(2.67);
    expect(res.avgTurnaround).toBe(5.33);
  });

  it("sjf schedules shortest ready job next", () => {
    // P1(0,6): 0..6 (WT=0); then P2(1,2): 6..8 (WT=5); P3(2,4): 8..12 (WT=6) -> avgWT=11/3=3.67
    const trace = runTrace("sjf", {
      processes: [
        { id: "P1", arrival: 0, burst: 6 },
        { id: "P2", arrival: 1, burst: 2 },
        { id: "P3", arrival: 2, burst: 4 },
      ],
    });
    const res = trace.result as { avgWaiting: number; gantt: { processId: string }[] };
    expect(res.gantt.map((g) => g.processId)).toEqual(["P1", "P2", "P3"]);
    expect(res.avgWaiting).toBe(3.67);
  });

  it("srtf preempts P1 when shorter P2 and P3 arrive", () => {
    // t=0..1 P1(rem 7); t=1..2 P2(rem 3); t=2..4 P3(done at 4, WT=0); t=4..7 P2(done at 7, WT=2); t=7..14 P1(done at 14, WT=6)
    const trace = runTrace("srtf", {
      processes: [
        { id: "P1", arrival: 0, burst: 8 },
        { id: "P2", arrival: 1, burst: 4 },
        { id: "P3", arrival: 2, burst: 2 },
      ],
    });
    const res = trace.result as { avgWaiting: number };
    expect(res.avgWaiting).toBe(2.67);
  });

  it("roundRobin (q=2) produces exact Gantt sequence", () => {
    const trace = runTrace("roundRobin", {
      quantum: 2,
      processes: [
        { id: "P1", arrival: 0, burst: 5 },
        { id: "P2", arrival: 1, burst: 3 },
        { id: "P3", arrival: 2, burst: 1 },
      ],
    });
    const res = trace.result as { gantt: { processId: string; start: number; end: number }[] };
    expect(res.gantt).toEqual([
      { processId: "P1", start: 0, end: 2 },
      { processId: "P2", start: 2, end: 4 },
      { processId: "P3", start: 4, end: 5 },
      { processId: "P1", start: 5, end: 7 },
      { processId: "P2", start: 7, end: 8 },
      { processId: "P1", start: 8, end: 9 },
    ]);
  });

  it("priorityScheduling runs P2(p=1), P1(p=2), P3(p=3)", () => {
    const trace = runTrace("priorityScheduling", {
      preemptive: false,
      processes: [
        { id: "P1", arrival: 0, burst: 4, priority: 2 },
        { id: "P2", arrival: 0, burst: 3, priority: 1 },
        { id: "P3", arrival: 0, burst: 2, priority: 3 },
      ],
    });
    const res = trace.result as { gantt: { processId: string }[] };
    expect(res.gantt.map((g) => g.processId)).toEqual(["P2", "P1", "P3"]);
  });
});

describe("Batch B: OS memory, Banker's, and disk scheduling", () => {
  it("fifoPage, lruPage, optimalPage match classic 3-frame page fault counts", () => {
    const refs = [7, 0, 1, 2, 0, 3, 0, 4];
    // FIFO: [7], [7,0], [7,0,1], [2,0,1], hit(0), [2,3,1], [2,3,0], [4,3,0] => 7 faults, 1 hit
    expect(runTrace("fifoPage", { framesCount: 3, references: refs }).result).toMatchObject({
      faults: 7,
      hits: 1,
    });
    // LRU: [7], [7,0], [7,0,1], [2,0,1], hit(0), [2,0,3], hit(0), [4,0,3] => 6 faults, 2 hits
    expect(runTrace("lruPage", { framesCount: 3, references: refs }).result).toMatchObject({
      faults: 6,
      hits: 2,
    });
    // Optimal: [7], [7,0], [7,0,1], [2,0,1], hit(0), [2,0,3], hit(0), [4,0,3] => 6 faults, 2 hits
    expect(runTrace("optimalPage", { framesCount: 3, references: refs }).result).toMatchObject({
      faults: 6,
      hits: 2,
    });
  });

  it("bankersAlgorithm finds Silberschatz textbook safe sequence P1, P3, P4, P0, P2", () => {
    const trace = runTrace("bankersAlgorithm", {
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
    });
    expect(trace.result).toMatchObject({
      safe: true,
      safeSequence: ["P1", "P3", "P4", "P0", "P2"],
    });
  });

  it("sstfDisk, scanDisk, cscanDisk compute exact Silberschatz total seek distances", () => {
    const input = {
      head: 53,
      requests: [98, 183, 37, 122, 14, 124, 65, 67],
      maxCylinder: 199,
      direction: "down" as const,
    };
    // SSTF: 53->65(12)->67(2)->37(30)->14(23)->98(84)->122(24)->124(2)->183(59) = 236
    expect((runTrace("sstfDisk", input).result as { totalSeek: number }).totalSeek).toBe(236);
    // SCAN down: 53->37->14->0 (53) + 0->65->67->98->122->124->183 (183) = 236
    expect((runTrace("scanDisk", input).result as { totalSeek: number }).totalSeek).toBe(236);
    // C-SCAN up: 53->65..183->199 (146) + 199->0 (199) + 0->14->37 (37) = 382
    expect(
      (runTrace("cscanDisk", { ...input, direction: "up" }).result as { totalSeek: number })
        .totalSeek,
    ).toBe(382);
  });
});

describe("Batch B: automata & compilers", () => {
  it("dfaRun accepts strings ending in '1' and rejects ending in '0'", () => {
    const base = {
      states: ["q0", "q1"],
      startState: "q0",
      acceptStates: ["q1"],
      transitions: [
        { from: "q0", symbol: "0", to: "q0" },
        { from: "q0", symbol: "1", to: "q1" },
        { from: "q1", symbol: "0", to: "q0" },
        { from: "q1", symbol: "1", to: "q1" },
      ],
    };
    expect(runTrace("dfaRun", { ...base, inputString: "0101" }).result).toMatchObject({
      accepted: true,
      finalState: "q1",
    });
    expect(runTrace("dfaRun", { ...base, inputString: "0110" }).result).toMatchObject({
      accepted: false,
      finalState: "q0",
    });
  });

  it("nfaToDfa constructs exact reachable DFA subsets for ending in '10'", () => {
    const trace = runTrace("nfaToDfa", {
      states: ["q0", "q1", "q2"],
      alphabet: ["0", "1"],
      startState: "q0",
      acceptStates: ["q2"],
      transitions: [
        { from: "q0", symbol: "0", to: "q0" },
        { from: "q0", symbol: "1", to: "q0" },
        { from: "q0", symbol: "1", to: "q1" },
        { from: "q1", symbol: "0", to: "q2" },
      ],
    });
    expect(trace.result).toMatchObject({
      dfaStates: ["{q0}", "{q0,q1}", "{q0,q2}"],
      dfaAccepts: ["{q0,q2}"],
    });
  });

  it("regexToNfa converts '(a|b)*a' via Thompson construction", () => {
    const trace = runTrace("regexToNfa", { regex: "(a|b)*a" });
    const res = trace.result as { postfix: string; stateCount: number };
    expect(res.postfix).toBe("ab|*a.");
    expect(res.stateCount).toBe(10);
  });

  it("firstFollow and ll1Table compute exact Dragon Book sets and table", () => {
    const ff = runTrace("firstFollow", {
      startSymbol: "E",
      productions: [
        { lhs: "E", rhs: ["T", "E'"] },
        { lhs: "E'", rhs: ["+", "T", "E'"] },
        { lhs: "E'", rhs: ["ε"] },
        { lhs: "T", rhs: ["id"] },
      ],
    });
    expect(ff.result).toEqual({
      first: { E: ["id"], "E'": ["+", "ε"], T: ["id"] },
      follow: { E: ["$"], "E'": ["$"], T: ["$", "+"] },
    });

    const ll1 = runTrace("ll1Table", {
      startSymbol: "S",
      productions: [
        { lhs: "S", rhs: ["a", "A"] },
        { lhs: "A", rhs: ["b"] },
        { lhs: "A", rhs: ["ε"] },
      ],
    });
    expect(ll1.result).toMatchObject({ isLL1: true, conflicts: 0 });
  });
});

describe("Batch B: hardware, databases, and networking", () => {
  it("numberConversions computes 8-bit two's complement and IEEE 754 float32 for -13.625", () => {
    // -13 in 8-bit 2's comp = 11110011 (0xF3); -13.625 = -1.101101 * 2^3 => 0xC15A0000
    const trace = runTrace("numberConversions", { value: -13.625, bitWidth: 8 });
    expect(trace.result).toMatchObject({
      twosComplement: "11110011",
      hex: "0xF3",
      ieee754: { sign: "1", hex: "0xC15A0000" },
    });
  });

  it("truthTableKMap simplifies F(A,B,C) = Σm(1,3,5,7) -> C", () => {
    const trace = runTrace("truthTableKMap", {
      variables: ["A", "B", "C"],
      minterms: [1, 3, 5, 7],
      dontCares: [],
    });
    expect((trace.result as { expression: string }).expression).toBe("C");
  });

  it("bPlusTree inserts [10, 20, 30, 40, 25] order-3 accurately", () => {
    const trace = runTrace("bPlusTree", { keys: [10, 20, 30, 40, 25] });
    expect(trace.result).toEqual({
      rootKeys: [20, 30],
      leaves: [[10], [20, 25], [30, 40]],
    });
  });

  it("relationalAlgebra filters, joins, and projects cleanly", () => {
    const trace = runTrace("relationalAlgebra", {
      leftName: "Student",
      leftRows: [
        { sid: 1, name: "Ali", dept: "CS" },
        { sid: 2, name: "Sara", dept: "AI" },
        { sid: 3, name: "Zain", dept: "CS" },
      ],
      rightName: "Enroll",
      rightRows: [
        { sid: 1, course: "DSA" },
        { sid: 3, course: "OS" },
      ],
      selectColumn: "dept",
      selectValue: "CS",
      projectColumns: ["sid", "name", "course"],
      joinOn: "sid",
    });
    expect(trace.result).toEqual({
      rows: [
        { sid: 1, name: "Ali", course: "DSA" },
        { sid: 3, name: "Zain", course: "OS" },
      ],
    });
  });

  it("normalization finds candidate keys AB, BC, BD and detects BCNF violations", () => {
    const trace = runTrace("normalization", {
      attributes: ["A", "B", "C", "D"],
      fds: [
        { lhs: ["A", "B"], rhs: ["C"] },
        { lhs: ["C"], rhs: ["D"] },
        { lhs: ["D"], rhs: ["A"] },
      ],
    });
    expect(trace.result).toMatchObject({
      candidateKeys: ["AB", "BC", "BD"],
      isBCNF: false,
      is3NF: true,
    });
  });

  it("subnettingCidr computes exact mask, network, broadcast, usable hosts, and /28 splits for 192.168.10.65/26", () => {
    const trace = runTrace("subnettingCidr", {
      cidr: "192.168.10.65/26",
      subnetsNeeded: 4,
    });
    expect(trace.result).toMatchObject({
      mask: "255.255.255.192",
      network: "192.168.10.64",
      broadcast: "192.168.10.127",
      firstHost: "192.168.10.65",
      lastHost: "192.168.10.126",
      usableHosts: 62,
      newPrefix: 28,
    });
  });

  it("every Batch B engine replays cleanly through traceToBoardOps and deriveBoardState", () => {
    for (const engine of BATCH_B_ENGINES) {
      const trace = runTrace(engine.name, engine.defaultInput);
      const ops = parseBoardOps(traceToBoardOps(trace));
      const derived = deriveBoardState(ops);
      expect(derived.blocks.length).toBeGreaterThan(0);
    }
  });
});
