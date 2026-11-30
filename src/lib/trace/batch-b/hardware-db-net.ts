import { z } from "zod";
import type { Frame, TraceEngine } from "../types";

// 18. Binary, Hex, Two's Complement & IEEE 754 Conversions
export const numberConversionsInputSchema = z.object({
  value: z.number(),
  bitWidth: z.number().int().min(4).max(32).default(8),
});

export const numberConversionsEngine: TraceEngine<z.infer<typeof numberConversionsInputSchema>> = {
  name: "numberConversions",
  label: "Binary, Hex, Two's Complement & IEEE 754",
  batch: "B",
  category: "Hardware",
  inputSchema: numberConversionsInputSchema,
  defaultInput: { value: -13.625, bitWidth: 8 },
  run(rawInput) {
    const input = numberConversionsInputSchema.parse(rawInput);
    const intVal = Math.trunc(input.value);
    const unsignedMask = (1 << input.bitWidth) - 1;
    const twosCompVal = intVal < 0 ? (intVal & unsignedMask) >>> 0 : (intVal & unsignedMask) >>> 0;
    const twosBin = twosCompVal.toString(2).padStart(input.bitWidth, "0");
    const absBin = Math.abs(intVal).toString(2);
    const hexStr = `0x${twosCompVal
      .toString(16)
      .toUpperCase()
      .padStart(Math.ceil(input.bitWidth / 4), "0")}`;

    // IEEE 754 single-precision 32-bit
    const buf = new ArrayBuffer(4);
    const view = new DataView(buf);
    view.setFloat32(0, input.value, false);
    const bits32 = view.getUint32(0, false);
    const ieeeBin = bits32.toString(2).padStart(32, "0");
    const signBit = ieeeBin.slice(0, 1);
    const expBits = ieeeBin.slice(1, 9);
    const mantBits = ieeeBin.slice(9);
    const ieeeHex = `0x${bits32.toString(16).toUpperCase().padStart(8, "0")}`;

    const frames: Frame[] = [
      {
        id: "conv-bin",
        explanation: `Integer magnitude |${intVal}| in binary is ${absBin}; ${input.bitWidth}-bit two's complement is ${twosBin}.`,
        pseudocodeLine: 1,
        state: { intVal, absBin, twosBin },
        boardChanges: [
          { action: "setCell", row: 0, col: 0, value: absBin },
          { action: "setCell", row: 1, col: 0, value: twosBin },
          { action: "highlightCell", row: 1, col: 0, color: "highlight" },
        ],
      },
      {
        id: "conv-hex",
        explanation: `Group ${twosBin} into 4-bit nibbles to obtain hex ${hexStr}.`,
        pseudocodeLine: 2,
        state: { hexStr },
        boardChanges: [
          { action: "setCell", row: 2, col: 0, value: hexStr },
          { action: "highlightCell", row: 2, col: 0, color: "green" },
        ],
      },
      {
        id: "conv-ieee",
        explanation: `IEEE 754 float32 for ${input.value}: sign=${signBit}, exp=${expBits} (${parseInt(expBits, 2)}), mantissa=${mantBits.slice(0, 8)}... (${ieeeHex}).`,
        pseudocodeLine: 3,
        state: { signBit, expBits, mantBits, ieeeHex },
        boardChanges: [
          {
            action: "setCell",
            row: 3,
            col: 0,
            value: `${signBit} | ${expBits} | ${mantBits.slice(0, 8)}...`,
          },
          { action: "setCell", row: 4, col: 0, value: ieeeHex },
          { action: "highlightRow", row: 3 },
        ],
      },
    ];

    return {
      algorithm: "numberConversions",
      title: `Number Representations for ${input.value}`,
      input,
      initialDiagram: {
        id: "conv-table",
        type: "table",
        spec: {
          title: `Representations (${input.bitWidth}-bit & Float32)`,
          headers: ["Value"],
          rowLabels: ["|int| Bin", "2's Comp", "Hex", "IEEE 754", "Float Hex"],
          rows: [["-"], ["-"], ["-"], ["-"], ["-"]],
        },
      },
      code: {
        language: "ts",
        code: [
          "twosComp = (intVal & ((1 << W) - 1)).toString(2);",
          "hex = '0x' + twosComp.toString(16);",
          "ieee754 = new DataView(buf).setFloat32(0, x).getUint32(0);",
        ].join("\n"),
      },
      frames,
      result: {
        absBinary: absBin,
        twosComplement: twosBin,
        hex: hexStr,
        ieee754: { sign: signBit, exponent: expBits, mantissa: mantBits, hex: ieeeHex },
      },
    };
  },
};

// 19. Truth Table & K-Map Simplification (up to 4 variables via Quine-McCluskey)
export const kmapInputSchema = z.object({
  variables: z.array(z.string().min(1)).min(2).max(4).default(["A", "B", "C"]),
  minterms: z.array(z.number().int().nonnegative()),
  dontCares: z.array(z.number().int().nonnegative()).default([]),
});

interface Implicant {
  bits: string; // e.g. "1-0"
  minterms: Set<number>;
}

function combineBits(a: string, b: string): string | null {
  let diff = 0;
  let out = "";
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) {
      out += a[i];
    } else if (a[i] !== "-" && b[i] !== "-") {
      diff++;
      if (diff > 1) return null;
      out += "-";
    } else {
      return null;
    }
  }
  return diff === 1 ? out : null;
}

function implicantToTerm(bits: string, vars: string[]): string {
  const parts: string[] = [];
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === "1") parts.push(vars[i]!);
    else if (bits[i] === "0") parts.push(`${vars[i]}'`);
  }
  return parts.length > 0 ? parts.join("") : "1";
}

export const truthTableKMapEngine: TraceEngine<z.infer<typeof kmapInputSchema>> = {
  name: "truthTableKMap",
  label: "Truth Table & K-Map Simplification",
  batch: "B",
  category: "Digital Logic",
  inputSchema: kmapInputSchema,
  defaultInput: { variables: ["A", "B", "C"], minterms: [1, 3, 5, 7], dontCares: [] },
  run(rawInput) {
    const input = kmapInputSchema.parse(rawInput);
    const numVars = input.variables.length;
    const maxTerm = 1 << numVars;
    const mintermSet = new Set(input.minterms.filter((m) => m < maxTerm));
    const dcSet = new Set(input.dontCares.filter((m) => m < maxTerm && !mintermSet.has(m)));

    const allOnes = [...mintermSet, ...dcSet];
    if (allOnes.length === 0) {
      return {
        algorithm: "truthTableKMap",
        title: "K-Map Simplification → F = 0",
        input,
        initialDiagram: {
          id: "kmap-table",
          type: "table",
          spec: {
            title: "Truth Table",
            headers: [...input.variables, "F"],
            rows: Array.from({ length: maxTerm }, (_, m) => [
              ...m.toString(2).padStart(numVars, "0").split(""),
              0,
            ]),
          },
        },
        code: { language: "ts", code: "F = 0 (no minterms)" },
        frames: [
          {
            id: "kmap-zero",
            explanation: "No minterms present; simplified SOP expression is 0.",
            state: { expression: "0" },
            boardChanges: [],
          },
        ],
        result: { expression: "0", primeImplicants: [] },
      };
    }

    let current: Implicant[] = allOnes.map((m) => ({
      bits: m.toString(2).padStart(numVars, "0"),
      minterms: new Set([m]),
    }));

    const primeImplicants: Implicant[] = [];
    while (current.length > 0) {
      const used = new Set<number>();
      const nextMap = new Map<string, Implicant>();
      for (let i = 0; i < current.length; i++) {
        for (let j = i + 1; j < current.length; j++) {
          const combined = combineBits(current[i]!.bits, current[j]!.bits);
          if (combined) {
            used.add(i);
            used.add(j);
            if (!nextMap.has(combined)) {
              nextMap.set(combined, {
                bits: combined,
                minterms: new Set([...current[i]!.minterms, ...current[j]!.minterms]),
              });
            }
          }
        }
      }
      current.forEach((imp, idx) => {
        if (!used.has(idx) && !primeImplicants.some((p) => p.bits === imp.bits)) {
          primeImplicants.push(imp);
        }
      });
      current = [...nextMap.values()];
    }

    // Cover required minterms greedily after essential prime implicants
    const uncovered = new Set(mintermSet);
    const chosen: Implicant[] = [];

    for (const m of mintermSet) {
      const covering = primeImplicants.filter((p) => p.minterms.has(m));
      if (covering.length === 1 && !chosen.includes(covering[0]!)) {
        chosen.push(covering[0]!);
        for (const cm of covering[0]!.minterms) uncovered.delete(cm);
      }
    }
    while (uncovered.size > 0) {
      let best: Implicant | null = null;
      let bestCover = -1;
      for (const p of primeImplicants) {
        if (chosen.includes(p)) continue;
        const count = [...uncovered].filter((m) => p.minterms.has(m)).length;
        if (count > bestCover) {
          bestCover = count;
          best = p;
        }
      }
      if (!best || bestCover <= 0) break;
      chosen.push(best);
      for (const cm of best.minterms) uncovered.delete(cm);
    }

    const terms = chosen.map((c) => implicantToTerm(c.bits, input.variables));
    const expression = terms.join(" + ");

    const frames: Frame[] = chosen.map((c, idx) => ({
      id: `kmap-pi-${idx}`,
      explanation: `Select implicant ${c.bits} covering minterms {${[...c.minterms].join(", ")}} → term ${implicantToTerm(c.bits, input.variables)}.`,
      pseudocodeLine: 3,
      state: { bits: c.bits, term: implicantToTerm(c.bits, input.variables) },
      boardChanges: [...c.minterms]
        .filter((m) => mintermSet.has(m))
        .map((m) => ({
          action: "highlightCell",
          row: m,
          col: numVars,
          color: "green",
        })),
    }));

    return {
      algorithm: "truthTableKMap",
      title: `Truth Table & K-Map → F = ${expression}`,
      input,
      initialDiagram: {
        id: "kmap-table",
        type: "table",
        spec: {
          title: `F(${input.variables.join(",")}) = ${expression}`,
          headers: [...input.variables, "F"],
          rowLabels: Array.from({ length: maxTerm }, (_, m) => `m${m}`),
          rows: Array.from({ length: maxTerm }, (_, m) => [
            ...m.toString(2).padStart(numVars, "0").split(""),
            mintermSet.has(m) ? 1 : dcSet.has(m) ? "X" : 0,
          ]),
        },
      },
      code: {
        language: "ts",
        code: `// Group adjacent minterms in K-Map -> SOP: ${expression}`,
      },
      frames,
      result: { expression, terms, primeImplicants: primeImplicants.map((p) => p.bits) },
    };
  },
};

// 20. B+ Tree Insertion (Order 3: maxKeys = 2)
export const bPlusTreeInputSchema = z.object({
  keys: z.array(z.number()).min(1).max(12),
});

interface BPlusNode {
  keys: number[];
  isLeaf: boolean;
  children: BPlusNode[];
}

export const bPlusTreeEngine: TraceEngine<z.infer<typeof bPlusTreeInputSchema>> = {
  name: "bPlusTree",
  label: "B+ Tree Insertion (Order 3)",
  batch: "B",
  category: "Databases",
  inputSchema: bPlusTreeInputSchema,
  defaultInput: { keys: [10, 20, 30, 40, 25] },
  run(rawInput) {
    const input = bPlusTreeInputSchema.parse(rawInput);
    let root: BPlusNode = { keys: [], isLeaf: true, children: [] };
    const frames: Frame[] = [];

    function insertRecursive(
      node: BPlusNode,
      key: number,
    ): { splitKey: number; right: BPlusNode } | null {
      if (node.isLeaf) {
        node.keys.push(key);
        node.keys.sort((a, b) => a - b);
        if (node.keys.length <= 2) return null;
        // Order 3 leaf split: left keeps [0], right keeps [1, 2], promote [1]
        const rightKeys = node.keys.splice(1);
        const right: BPlusNode = { keys: rightKeys, isLeaf: true, children: [] };
        return { splitKey: rightKeys[0]!, right };
      }

      let childIdx = 0;
      while (childIdx < node.keys.length && key >= node.keys[childIdx]!) childIdx++;
      const split = insertRecursive(node.children[childIdx]!, key);
      if (!split) return null;

      node.keys.splice(childIdx, 0, split.splitKey);
      node.children.splice(childIdx + 1, 0, split.right);
      if (node.keys.length <= 2) return null;

      // Internal split: left keeps [0], promote [1], right keeps [2]
      const promote = node.keys.splice(1, 1)[0]!;
      const rightKeys = node.keys.splice(1);
      const rightChildren = node.children.splice(2);
      const right: BPlusNode = { keys: rightKeys, isLeaf: false, children: rightChildren };
      return { splitKey: promote, right };
    }

    function collectLeaves(n: BPlusNode): number[][] {
      if (n.isLeaf) return [n.keys.slice()];
      return n.children.flatMap(collectLeaves);
    }

    input.keys.forEach((key, idx) => {
      const split = insertRecursive(root, key);
      if (split) {
        root = { keys: [split.splitKey], isLeaf: false, children: [root, split.right] };
      }
      const leaves = collectLeaves(root);
      const leavesStr = leaves.map((l) => `[${l.join(",")}]`).join(" → ");
      const rootStr = `[${root.keys.join(",")}]`;

      frames.push({
        id: `bpt-${idx}`,
        explanation: `Insert ${key}${split ? ` (root split, promoted ${split.splitKey})` : ""}: root=${rootStr}, leaves=${leavesStr}.`,
        pseudocodeLine: 2,
        state: { inserted: key, rootKeys: [...root.keys], leaves },
        boardChanges: [
          { action: "setCell", row: idx, col: 0, value: key },
          { action: "setCell", row: idx, col: 1, value: rootStr },
          { action: "setCell", row: idx, col: 2, value: leavesStr },
          { action: "highlightRow", row: idx },
        ],
      });
    });

    return {
      algorithm: "bPlusTree",
      title: "B+ Tree Insertion (Order 3, maxKeys=2)",
      input,
      initialDiagram: {
        id: "bpt-table",
        type: "table",
        spec: {
          title: "B+ Tree Level Trace",
          headers: ["Key", "Root", "Leaf Chain"],
          rowLabels: input.keys.map((_, i) => `Ins ${i + 1}`),
          rows: input.keys.map(() => ["-", "-", "-"]),
        },
      },
      code: {
        language: "ts",
        code: [
          "insert into leaf; if (leaf.keys.length > 2) splitLeaf(copy middle key up);",
          "if (internal.keys.length > 2) splitInternal(move middle key up);",
        ].join("\n"),
      },
      frames,
      result: { rootKeys: root.keys, leaves: collectLeaves(root) },
    };
  },
};

// 21. Relational Algebra on small tables
const rowSchema = z.record(z.string(), z.union([z.string(), z.number()]));
export const relationalAlgebraInputSchema = z.object({
  leftName: z.string().default("Student"),
  leftRows: z.array(rowSchema),
  rightName: z.string().default("Enroll"),
  rightRows: z.array(rowSchema).default([]),
  selectColumn: z.string().optional(),
  selectValue: z.union([z.string(), z.number()]).optional(),
  projectColumns: z.array(z.string()).min(1),
  joinOn: z.string().optional(),
});

export const relationalAlgebraEngine: TraceEngine<z.infer<typeof relationalAlgebraInputSchema>> = {
  name: "relationalAlgebra",
  label: "Relational Algebra (σ, π, ⋈)",
  batch: "B",
  category: "Databases",
  inputSchema: relationalAlgebraInputSchema,
  defaultInput: {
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
  },
  run(rawInput) {
    const input = relationalAlgebraInputSchema.parse(rawInput);
    let working = input.leftRows.map((r) => ({ ...r }));
    const frames: Frame[] = [];

    if (input.selectColumn && input.selectValue !== undefined) {
      working = working.filter((r) => r[input.selectColumn!] === input.selectValue);
      frames.push({
        id: "ra-select",
        explanation: `Apply selection σ_${input.selectColumn}=${input.selectValue}(${input.leftName}) → ${working.length} matching row(s).`,
        pseudocodeLine: 1,
        state: { step: "select", rows: working },
        boardChanges: working.map((r, rIdx) => ({
          action: "setCell",
          row: rIdx,
          col: 0,
          value: String(r[input.projectColumns[0]!] ?? ""),
        })),
      });
    }

    if (input.joinOn && input.rightRows.length > 0) {
      const joined: Record<string, string | number>[] = [];
      for (const l of working) {
        for (const r of input.rightRows) {
          if (l[input.joinOn] === r[input.joinOn]) {
            joined.push({ ...l, ...r });
          }
        }
      }
      working = joined;
      frames.push({
        id: "ra-join",
        explanation: `Natural join on '${input.joinOn}' with ${input.rightName} produces ${working.length} tuple(s).`,
        pseudocodeLine: 2,
        state: { step: "join", rows: working },
        boardChanges: [],
      });
    }

    // Projection (with set deduplication)
    const seen = new Set<string>();
    const projected: Record<string, string | number>[] = [];
    for (const row of working) {
      const proj: Record<string, string | number> = {};
      for (const col of input.projectColumns) {
        proj[col] = row[col] ?? "-";
      }
      const key = JSON.stringify(proj);
      if (!seen.has(key)) {
        seen.add(key);
        projected.push(proj);
      }
    }

    const rowCount = Math.max(1, projected.length);
    frames.push({
      id: "ra-project",
      explanation: `Project π_{${input.projectColumns.join(",")}} yields ${projected.length} unique tuple(s).`,
      pseudocodeLine: 3,
      state: { step: "project", rows: projected },
      boardChanges: projected.flatMap((row, rIdx) =>
        input.projectColumns.map((col, cIdx) => ({
          action: "setCell",
          row: rIdx,
          col: cIdx,
          value: row[col] ?? "-",
        })),
      ),
    });

    return {
      algorithm: "relationalAlgebra",
      title: `Relational Algebra π(${input.projectColumns.join(",")})`,
      input,
      initialDiagram: {
        id: "ra-table",
        type: "table",
        spec: {
          title: "Result Relation",
          headers: input.projectColumns,
          rows: Array.from({ length: rowCount }, () => input.projectColumns.map(() => "-")),
        },
      },
      code: {
        language: "sql",
        code: `π ${input.projectColumns.join(", ")} (σ ${input.selectColumn ?? "true"}=${input.selectValue ?? "*"} (${input.leftName}) ⋈ ${input.rightName})`,
      },
      frames,
      result: { rows: projected },
    };
  },
};

// 22. Normalization (Attribute Closure, Candidate Keys & BCNF Check)
export const normalizationInputSchema = z.object({
  attributes: z.array(z.string().min(1)).min(2).max(8),
  fds: z.array(
    z.object({
      lhs: z.array(z.string().min(1)).min(1),
      rhs: z.array(z.string().min(1)).min(1),
    }),
  ),
});

export const normalizationEngine: TraceEngine<z.infer<typeof normalizationInputSchema>> = {
  name: "normalization",
  label: "Normalization (Keys & BCNF)",
  batch: "B",
  category: "Databases",
  inputSchema: normalizationInputSchema,
  defaultInput: {
    attributes: ["A", "B", "C", "D"],
    fds: [
      { lhs: ["A", "B"], rhs: ["C"] },
      { lhs: ["C"], rhs: ["D"] },
      { lhs: ["D"], rhs: ["A"] },
    ],
  },
  run(rawInput) {
    const input = normalizationInputSchema.parse(rawInput);

    function closure(seed: string[]): string[] {
      const res = new Set(seed);
      let changed = true;
      while (changed) {
        changed = false;
        for (const fd of input.fds) {
          if (fd.lhs.every((a) => res.has(a))) {
            for (const b of fd.rhs) {
              if (!res.has(b)) {
                res.add(b);
                changed = true;
              }
            }
          }
        }
      }
      return input.attributes.filter((a) => res.has(a));
    }

    // Find all candidate keys by subset size
    const n = input.attributes.length;
    const candidateKeys: string[][] = [];
    for (let size = 1; size <= n; size++) {
      const combine = (start: number, curr: string[]) => {
        if (curr.length === size) {
          if (candidateKeys.some((ck) => ck.every((a) => curr.includes(a)))) return;
          if (closure(curr).length === n) candidateKeys.push([...curr]);
          return;
        }
        for (let i = start; i < n; i++) {
          curr.push(input.attributes[i]!);
          combine(i + 1, curr);
          curr.pop();
        }
      };
      combine(0, []);
    }

    const isSuperkey = (attrs: string[]) =>
      candidateKeys.some((ck) => ck.every((k) => attrs.includes(k)));
    const primeSet = new Set(candidateKeys.flat());

    const bcnfViolations: string[] = [];
    const thirdNfViolations: string[] = [];
    const frames: Frame[] = [];

    input.fds.forEach((fd, idx) => {
      const fdLabel = `${fd.lhs.join("")} → ${fd.rhs.join("")}`;
      const lhsClosure = closure(fd.lhs);
      const trivial = fd.rhs.every((a) => fd.lhs.includes(a));
      const lhsSuper = isSuperkey(fd.lhs);
      const bcnfOk = trivial || lhsSuper;
      const thirdOk = bcnfOk || fd.rhs.every((a) => primeSet.has(a));

      if (!bcnfOk) bcnfViolations.push(fdLabel);
      if (!thirdOk) thirdNfViolations.push(fdLabel);

      frames.push({
        id: `norm-fd-${idx}`,
        explanation: `FD ${fdLabel}: (${fd.lhs.join("")})+ = {${lhsClosure.join(",")}}. ${
          bcnfOk
            ? "Satisfies BCNF."
            : thirdOk
              ? "In 3NF (RHS prime), violates BCNF."
              : "Violates both 3NF and BCNF."
        }`,
        pseudocodeLine: 3,
        state: { fd: fdLabel, closure: lhsClosure, bcnfOk, thirdOk },
        boardChanges: [
          { action: "setCell", row: idx, col: 0, value: lhsClosure.join("") },
          {
            action: "setCell",
            row: idx,
            col: 1,
            value: bcnfOk ? "BCNF" : thirdOk ? "3NF only" : "Violation",
          },
          { action: "highlightCell", row: idx, col: 1, color: bcnfOk ? "green" : "red" },
        ],
      });
    });

    const isBCNF = bcnfViolations.length === 0;
    const is3NF = thirdNfViolations.length === 0;

    return {
      algorithm: "normalization",
      title: `Normalization Check (${isBCNF ? "BCNF" : is3NF ? "3NF" : "Not 3NF"})`,
      input,
      initialDiagram: {
        id: "norm-table",
        type: "table",
        spec: {
          title: `Candidate Keys: ${candidateKeys.map((k) => k.join("")).join(", ")}`,
          headers: ["LHS+", "Normal Form"],
          rowLabels: input.fds.map((fd) => `${fd.lhs.join("")}→${fd.rhs.join("")}`),
          rows: input.fds.map(() => ["-", "-"]),
        },
      },
      code: {
        language: "ts",
        code: "for (X -> Y of FDs) check trivial(Y <= X) || isSuperkey(X);",
      },
      frames,
      result: {
        candidateKeys: candidateKeys.map((k) => k.join("")),
        isBCNF,
        is3NF,
        bcnfViolations,
        thirdNfViolations,
      },
    };
  },
};

// 23. Subnetting & CIDR
export const subnettingInputSchema = z.object({
  cidr: z.string().regex(/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/),
  subnetsNeeded: z.number().int().min(1).max(16).default(4),
});

function ipToUint(ip: string): number {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    throw new Error(`Invalid IPv4 address: ${ip}`);
  }
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0;
}

function uintToIp(n: number): string {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
}

export const subnettingCidrEngine: TraceEngine<z.infer<typeof subnettingInputSchema>> = {
  name: "subnettingCidr",
  label: "IPv4 Subnetting & CIDR",
  batch: "B",
  category: "Networks",
  inputSchema: subnettingInputSchema,
  defaultInput: { cidr: "192.168.10.65/26", subnetsNeeded: 4 },
  run(rawInput) {
    const input = subnettingInputSchema.parse(rawInput);
    const [ipStr, prefixStr] = input.cidr.split("/");
    const prefix = Number(prefixStr);
    if (prefix < 0 || prefix > 32) {
      throw new Error(`Invalid CIDR prefix: /${prefix}`);
    }

    const ipUint = ipToUint(ipStr!);
    const maskUint = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    const networkUint = (ipUint & maskUint) >>> 0;
    const broadcastUint = (networkUint | (~maskUint >>> 0)) >>> 0;
    const totalAddrs = 2 ** (32 - prefix);
    const usableHosts = prefix >= 31 ? 0 : totalAddrs - 2;
    const firstHost = prefix >= 31 ? uintToIp(networkUint) : uintToIp((networkUint + 1) >>> 0);
    const lastHost = prefix >= 31 ? uintToIp(broadcastUint) : uintToIp((broadcastUint - 1) >>> 0);

    const borrowedBits = Math.ceil(Math.log2(input.subnetsNeeded));
    const newPrefix = Math.min(30, prefix + borrowedBits);
    const subnetSize = 2 ** (32 - newPrefix);
    const subnets = Array.from({ length: input.subnetsNeeded }, (_, i) => {
      const sNet = (networkUint + i * subnetSize) >>> 0;
      const sBcast = (sNet + subnetSize - 1) >>> 0;
      return {
        cidr: `${uintToIp(sNet)}/${newPrefix}`,
        network: uintToIp(sNet),
        broadcast: uintToIp(sBcast),
      };
    });

    const frames: Frame[] = [
      {
        id: "cidr-mask",
        explanation: `/${prefix} mask is ${uintToIp(maskUint)}; Network = ${uintToIp(networkUint)}, Broadcast = ${uintToIp(broadcastUint)}.`,
        pseudocodeLine: 1,
        state: {
          mask: uintToIp(maskUint),
          network: uintToIp(networkUint),
          broadcast: uintToIp(broadcastUint),
          usableHosts,
        },
        boardChanges: [
          { action: "setCell", row: 0, col: 0, value: uintToIp(maskUint) },
          { action: "setCell", row: 1, col: 0, value: uintToIp(networkUint) },
          { action: "setCell", row: 2, col: 0, value: uintToIp(broadcastUint) },
          { action: "setCell", row: 3, col: 0, value: `${firstHost} – ${lastHost}` },
          { action: "setCell", row: 4, col: 0, value: usableHosts },
        ],
      },
      {
        id: "cidr-split",
        explanation: `To make ${input.subnetsNeeded} subnets, borrow ${borrowedBits} bit(s) → /${newPrefix} (size ${subnetSize}, first subnet ${subnets[0]?.cidr}).`,
        pseudocodeLine: 3,
        state: { borrowedBits, newPrefix, subnets },
        boardChanges: [
          { action: "setCell", row: 5, col: 0, value: subnets.map((s) => s.cidr).join(", ") },
          { action: "highlightRow", row: 5 },
        ],
      },
    ];

    return {
      algorithm: "subnettingCidr",
      title: `CIDR Analysis: ${input.cidr}`,
      input,
      initialDiagram: {
        id: "cidr-table",
        type: "table",
        spec: {
          title: input.cidr,
          headers: ["Value"],
          rowLabels: ["Mask", "Network", "Broadcast", "Usable", "Hosts", "Subnets"],
          rows: [["-"], ["-"], ["-"], ["-"], ["-"], ["-"]],
        },
      },
      code: {
        language: "ts",
        code: [
          "mask = 0xFFFFFFFF << (32 - prefix);",
          "network = ip & mask; broadcast = network | ~mask;",
          "newPrefix = prefix + Math.ceil(Math.log2(subnetsNeeded));",
        ].join("\n"),
      },
      frames,
      result: {
        mask: uintToIp(maskUint),
        network: uintToIp(networkUint),
        broadcast: uintToIp(broadcastUint),
        firstHost,
        lastHost,
        usableHosts,
        newPrefix,
        subnets,
      },
    };
  },
};
