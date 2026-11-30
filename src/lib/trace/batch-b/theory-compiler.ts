import { z } from "zod";
import type { Frame, TraceEngine } from "../types";

// 13. DFA Run
export const dfaRunInputSchema = z.object({
  states: z.array(z.string().min(1)).min(1),
  startState: z.string().min(1),
  acceptStates: z.array(z.string().min(1)),
  transitions: z.array(
    z.object({
      from: z.string().min(1),
      symbol: z.string().min(1),
      to: z.string().min(1),
    }),
  ),
  inputString: z.string(),
});

export const dfaRunEngine: TraceEngine<z.infer<typeof dfaRunInputSchema>> = {
  name: "dfaRun",
  label: "DFA Execution Trace",
  batch: "B",
  category: "Automata",
  inputSchema: dfaRunInputSchema,
  defaultInput: {
    states: ["q0", "q1"],
    startState: "q0",
    acceptStates: ["q1"],
    transitions: [
      { from: "q0", symbol: "0", to: "q0" },
      { from: "q0", symbol: "1", to: "q1" },
      { from: "q1", symbol: "0", to: "q0" },
      { from: "q1", symbol: "1", to: "q1" },
    ],
    inputString: "0101",
  },
  run(rawInput) {
    const input = dfaRunInputSchema.parse(rawInput);
    let curr = input.startState;
    const path: string[] = [curr];
    const frames: Frame[] = [
      {
        id: "dfa-init",
        explanation: `Start DFA at initial state ${curr}.`,
        pseudocodeLine: 1,
        state: { currentState: curr, remaining: input.inputString },
        boardChanges: [{ action: "setCurrentState", stateIds: [curr] }],
      },
    ];

    for (let i = 0; i < input.inputString.length; i++) {
      const ch = input.inputString[i]!;
      const tr = input.transitions.find((t) => t.from === curr && t.symbol === ch);
      if (!tr) {
        frames.push({
          id: `dfa-halt-${i}`,
          explanation: `No transition from ${curr} on '${ch}'; DFA rejects.`,
          pseudocodeLine: 3,
          state: { currentState: curr, symbol: ch, accepted: false },
          boardChanges: [],
        });
        return {
          algorithm: "dfaRun",
          title: `DFA Run on "${input.inputString}"`,
          input,
          initialDiagram: {
            id: "dfa-auto",
            type: "automaton",
            spec: {
              variant: "DFA",
              states: input.states.map((id) => ({
                id,
                label: id,
                isStart: id === input.startState,
                isAccept: input.acceptStates.includes(id),
              })),
              transitions: input.transitions,
              currentStateIds: [input.startState],
            },
          },
          code: {
            language: "ts",
            code: "let q = start; for (const ch of w) q = delta(q, ch); return accept.has(q);",
          },
          frames,
          result: { accepted: false, finalState: curr, path },
        };
      }
      const prev = curr;
      curr = tr.to;
      path.push(curr);
      frames.push({
        id: `dfa-step-${i}`,
        explanation: `Read '${ch}': transition ${prev} → ${curr}.`,
        pseudocodeLine: 2,
        state: { step: i + 1, symbol: ch, from: prev, to: curr, path: [...path] },
        boardChanges: [
          { action: "highlightTransition", from: prev, to: curr, symbol: ch },
          { action: "setCurrentState", stateIds: [curr] },
        ],
      });
    }

    const accepted = input.acceptStates.includes(curr);
    frames.push({
      id: "dfa-done",
      explanation: `End of input at state ${curr} (${accepted ? "ACCEPT" : "REJECT"}).`,
      pseudocodeLine: 4,
      state: { finalState: curr, accepted },
      boardChanges: [],
    });

    return {
      algorithm: "dfaRun",
      title: `DFA Run on "${input.inputString}" → ${accepted ? "ACCEPT" : "REJECT"}`,
      input,
      initialDiagram: {
        id: "dfa-auto",
        type: "automaton",
        spec: {
          variant: "DFA",
          states: input.states.map((id) => ({
            id,
            label: id,
            isStart: id === input.startState,
            isAccept: input.acceptStates.includes(id),
          })),
          transitions: input.transitions,
          currentStateIds: [input.startState],
        },
      },
      code: {
        language: "ts",
        code: "let q = start; for (const ch of w) q = delta(q, ch); return accept.has(q);",
      },
      frames,
      result: { accepted, finalState: curr, path },
    };
  },
};

// 14. NFA to DFA Subset Construction
export const nfaToDfaInputSchema = z.object({
  states: z.array(z.string().min(1)).min(1),
  alphabet: z.array(z.string().min(1)).min(1),
  startState: z.string().min(1),
  acceptStates: z.array(z.string().min(1)),
  transitions: z.array(
    z.object({
      from: z.string().min(1),
      symbol: z.string().min(1), // "ε" or "eps" for epsilon
      to: z.string().min(1),
    }),
  ),
});

export const nfaToDfaEngine: TraceEngine<z.infer<typeof nfaToDfaInputSchema>> = {
  name: "nfaToDfa",
  label: "NFA → DFA Subset Construction",
  batch: "B",
  category: "Automata",
  inputSchema: nfaToDfaInputSchema,
  defaultInput: {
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
  },
  run(rawInput) {
    const input = nfaToDfaInputSchema.parse(rawInput);

    function epsClosure(set: Set<string>): string[] {
      const res = new Set(set);
      const stack = [...set];
      while (stack.length > 0) {
        const s = stack.pop()!;
        for (const t of input.transitions) {
          if (t.from === s && (t.symbol === "ε" || t.symbol === "eps") && !res.has(t.to)) {
            res.add(t.to);
            stack.push(t.to);
          }
        }
      }
      return [...res].sort();
    }

    function move(states: string[], sym: string): Set<string> {
      const res = new Set<string>();
      for (const s of states) {
        for (const t of input.transitions) {
          if (t.from === s && t.symbol === sym) res.add(t.to);
        }
      }
      return res;
    }

    const startSubset = epsClosure(new Set([input.startState]));
    const keyOf = (arr: string[]) => (arr.length ? `{${arr.join(",")}}` : "∅");

    const dfaStates: string[] = [keyOf(startSubset)];
    const queue: string[][] = [startSubset];
    const seen = new Set<string>([keyOf(startSubset)]);
    const dfaTransitions: Record<string, Record<string, string>> = {};
    const dfaAccepts: string[] = [];
    const frames: Frame[] = [];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const currKey = keyOf(curr);
      dfaTransitions[currKey] = {};
      if (curr.some((s) => input.acceptStates.includes(s))) {
        dfaAccepts.push(currKey);
      }

      const rowIdx = dfaStates.indexOf(currKey);
      const changes: Frame["boardChanges"] = [];
      input.alphabet.forEach((sym, colIdx) => {
        const nextSet = epsClosure(move(curr, sym));
        const nextKey = keyOf(nextSet);
        dfaTransitions[currKey]![sym] = nextKey;
        if (!seen.has(nextKey)) {
          seen.add(nextKey);
          dfaStates.push(nextKey);
          queue.push(nextSet);
        }
        changes.push({ action: "setCell", row: rowIdx, col: colIdx, value: nextKey });
      });

      frames.push({
        id: `subset-${rowIdx}`,
        explanation: `Expand DFA state ${currKey}: ${input.alphabet
          .map((sym) => `on '${sym}' → ${dfaTransitions[currKey]![sym]}`)
          .join(", ")}.`,
        pseudocodeLine: 4,
        state: { subset: currKey, transitions: { ...dfaTransitions[currKey] } },
        boardChanges: changes,
      });
    }

    return {
      algorithm: "nfaToDfa",
      title: "NFA to DFA Subset Construction",
      input,
      initialDiagram: {
        id: "subset-table",
        type: "table",
        spec: {
          title: "DFA Subset Transition Table",
          headers: input.alphabet,
          rowLabels: dfaStates,
          rows: dfaStates.map(() => input.alphabet.map(() => "-")),
        },
      },
      code: {
        language: "ts",
        code: [
          "start = epsClosure({q0}); queue.push(start);",
          "while (S = queue.shift()) {",
          "  for (sym of alphabet) { T = epsClosure(move(S, sym)); addTransition(S, sym, T); }",
          "}",
        ].join("\n"),
      },
      frames,
      result: { dfaStates, dfaAccepts, transitions: dfaTransitions },
    };
  },
};

// 15. Regex to NFA (Thompson's Construction, small regex)
export const regexToNfaInputSchema = z.object({
  regex: z.string().min(1).max(16),
});

export const regexToNfaEngine: TraceEngine<z.infer<typeof regexToNfaInputSchema>> = {
  name: "regexToNfa",
  label: "Regex → NFA (Thompson)",
  batch: "B",
  category: "Automata",
  inputSchema: regexToNfaInputSchema,
  defaultInput: { regex: "(a|b)*a" },
  run(rawInput) {
    const input = regexToNfaInputSchema.parse(rawInput);

    // Insert explicit concatenation '.'
    const isAtomEnd = (c: string) => /[a-zA-Z0-9)*]/.test(c);
    const isAtomStart = (c: string) => /[a-zA-Z0-9(]/.test(c);
    let explicit = "";
    for (let i = 0; i < input.regex.length; i++) {
      const c1 = input.regex[i]!;
      explicit += c1;
      if (i + 1 < input.regex.length) {
        const c2 = input.regex[i + 1]!;
        if (isAtomEnd(c1) && isAtomStart(c2)) explicit += ".";
      }
    }

    // Shunting-yard to postfix
    const prec: Record<string, number> = { "|": 1, ".": 2, "*": 3 };
    const out: string[] = [];
    const ops: string[] = [];
    for (const ch of explicit) {
      if (ch === "(") ops.push(ch);
      else if (ch === ")") {
        while (ops.length > 0 && ops[ops.length - 1] !== "(") out.push(ops.pop()!);
        ops.pop();
      } else if (prec[ch] !== undefined) {
        while (
          ops.length > 0 &&
          ops[ops.length - 1] !== "(" &&
          (prec[ops[ops.length - 1]!] ?? 0) >= prec[ch]!
        ) {
          out.push(ops.pop()!);
        }
        ops.push(ch);
      } else {
        out.push(ch);
      }
    }
    while (ops.length > 0) out.push(ops.pop()!);

    let nextState = 0;
    const newState = () => `s${nextState++}`;
    interface Frag {
      start: string;
      end: string;
    }
    const transitions: { from: string; symbol: string; to: string }[] = [];
    const stack: Frag[] = [];
    const stepsDesc: string[] = [];

    for (const tok of out) {
      if (tok === ".") {
        const b = stack.pop()!;
        const a = stack.pop()!;
        transitions.push({ from: a.end, symbol: "ε", to: b.start });
        stack.push({ start: a.start, end: b.end });
        stepsDesc.push(`Concat: ${a.end} --ε--> ${b.start}`);
      } else if (tok === "|") {
        const b = stack.pop()!;
        const a = stack.pop()!;
        const s = newState();
        const e = newState();
        transitions.push(
          { from: s, symbol: "ε", to: a.start },
          { from: s, symbol: "ε", to: b.start },
          { from: a.end, symbol: "ε", to: e },
          { from: b.end, symbol: "ε", to: e },
        );
        stack.push({ start: s, end: e });
        stepsDesc.push(`Union: new ${s} splits to ${a.start},${b.start} merging at ${e}`);
      } else if (tok === "*") {
        const a = stack.pop()!;
        const s = newState();
        const e = newState();
        transitions.push(
          { from: s, symbol: "ε", to: a.start },
          { from: s, symbol: "ε", to: e },
          { from: a.end, symbol: "ε", to: a.start },
          { from: a.end, symbol: "ε", to: e },
        );
        stack.push({ start: s, end: e });
        stepsDesc.push(`Kleene*: ${s} loops around ${a.start}..${a.end} to ${e}`);
      } else {
        const s = newState();
        const e = newState();
        transitions.push({ from: s, symbol: tok, to: e });
        stack.push({ start: s, end: e });
        stepsDesc.push(`Literal '${tok}': ${s} --${tok}--> ${e}`);
      }
    }

    const finalFrag = stack[0] ?? { start: "s0", end: "s0" };
    const stateCount = nextState;
    const states = Array.from({ length: stateCount }, (_, i) => {
      const id = `s${i}`;
      return {
        id,
        label: id,
        isStart: id === finalFrag.start,
        isAccept: id === finalFrag.end,
        x: 64 + (i % 5) * 96,
        y: 72 + Math.floor(i / 5) * 80,
      };
    });

    const frames: Frame[] = stepsDesc.map((desc, idx) => ({
      id: `thomp-${idx}`,
      explanation: desc,
      pseudocodeLine: 2,
      state: { step: idx + 1, desc },
      boardChanges:
        idx === stepsDesc.length - 1
          ? [{ action: "setCurrentState", stateIds: [finalFrag.start, finalFrag.end] }]
          : [],
    }));

    return {
      algorithm: "regexToNfa",
      title: `Thompson NFA for /${input.regex}/`,
      input,
      initialDiagram: {
        id: "thomp-auto",
        type: "automaton",
        spec: {
          variant: "NFA",
          states,
          transitions,
          currentStateIds: [finalFrag.start],
        },
      },
      code: {
        language: "ts",
        code: "postfix(regex).forEach(tok => buildThompsonFragment(tok));",
      },
      frames,
      result: {
        postfix: out.join(""),
        startState: finalFrag.start,
        acceptState: finalFrag.end,
        stateCount,
        transitions,
      },
    };
  },
};

// Shared CFG helper for FIRST / FOLLOW and LL(1)
const productionSchema = z.object({
  lhs: z.string().min(1),
  rhs: z.array(z.string().min(1)).min(1), // use "ε" for epsilon
});

export const cfgInputSchema = z.object({
  startSymbol: z.string().min(1),
  productions: z.array(productionSchema).min(1),
});

function computeFirstAndFollow(input: z.infer<typeof cfgInputSchema>) {
  const nonTerminals = Array.from(new Set(input.productions.map((p) => p.lhs)));
  const ntSet = new Set(nonTerminals);
  const first = new Map<string, Set<string>>();
  const follow = new Map<string, Set<string>>();
  for (const nt of nonTerminals) {
    first.set(nt, new Set());
    follow.set(nt, new Set());
  }
  follow.get(input.startSymbol)?.add("$");

  const firstOfSeq = (seq: string[]): Set<string> => {
    const out = new Set<string>();
    let allNullable = true;
    for (const sym of seq) {
      if (sym === "ε") {
        continue;
      }
      if (!ntSet.has(sym)) {
        out.add(sym);
        allNullable = false;
        break;
      }
      const f = first.get(sym)!;
      for (const t of f) {
        if (t !== "ε") out.add(t);
      }
      if (!f.has("ε")) {
        allNullable = false;
        break;
      }
    }
    if (allNullable) out.add("ε");
    return out;
  };

  let changed = true;
  while (changed) {
    changed = false;
    for (const p of input.productions) {
      const f = first.get(p.lhs)!;
      const seqFirst = firstOfSeq(p.rhs);
      for (const sym of seqFirst) {
        if (!f.has(sym)) {
          f.add(sym);
          changed = true;
        }
      }
    }
  }

  changed = true;
  while (changed) {
    changed = false;
    for (const p of input.productions) {
      for (let i = 0; i < p.rhs.length; i++) {
        const B = p.rhs[i]!;
        if (!ntSet.has(B)) continue;
        const beta = p.rhs.slice(i + 1);
        const fBeta = firstOfSeq(beta.length > 0 ? beta : ["ε"]);
        const followB = follow.get(B)!;
        for (const t of fBeta) {
          if (t !== "ε" && !followB.has(t)) {
            followB.add(t);
            changed = true;
          }
        }
        if (fBeta.has("ε")) {
          for (const t of follow.get(p.lhs)!) {
            if (!followB.has(t)) {
              followB.add(t);
              changed = true;
            }
          }
        }
      }
    }
  }

  return { nonTerminals, ntSet, first, follow, firstOfSeq };
}

// 16. FIRST and FOLLOW Sets
export const firstFollowEngine: TraceEngine<z.infer<typeof cfgInputSchema>> = {
  name: "firstFollow",
  label: "FIRST & FOLLOW Sets",
  batch: "B",
  category: "Compilers",
  inputSchema: cfgInputSchema,
  defaultInput: {
    startSymbol: "E",
    productions: [
      { lhs: "E", rhs: ["T", "E'"] },
      { lhs: "E'", rhs: ["+", "T", "E'"] },
      { lhs: "E'", rhs: ["ε"] },
      { lhs: "T", rhs: ["id"] },
    ],
  },
  run(rawInput) {
    const input = cfgInputSchema.parse(rawInput);
    const { nonTerminals, first, follow } = computeFirstAndFollow(input);
    const firstObj: Record<string, string[]> = {};
    const followObj: Record<string, string[]> = {};
    const frames: Frame[] = [];

    nonTerminals.forEach((nt, idx) => {
      const f = [...(first.get(nt) ?? [])].sort();
      const fl = [...(follow.get(nt) ?? [])].sort();
      firstObj[nt] = f;
      followObj[nt] = fl;
      frames.push({
        id: `ff-${nt}`,
        explanation: `For ${nt}: FIRST = {${f.join(", ")}}, FOLLOW = {${fl.join(", ")}}.`,
        pseudocodeLine: 3,
        state: { nonTerminal: nt, FIRST: f, FOLLOW: fl },
        boardChanges: [
          { action: "setCell", row: idx, col: 0, value: f.join(", ") },
          { action: "setCell", row: idx, col: 1, value: fl.join(", ") },
          { action: "highlightRow", row: idx },
        ],
      });
    });

    return {
      algorithm: "firstFollow",
      title: "CFG FIRST & FOLLOW Sets",
      input,
      initialDiagram: {
        id: "ff-table",
        type: "table",
        spec: {
          title: "FIRST / FOLLOW",
          headers: ["FIRST", "FOLLOW"],
          rowLabels: nonTerminals,
          rows: nonTerminals.map(() => ["-", "-"]),
        },
      },
      code: {
        language: "ts",
        code: "repeat until fixed point: update FIRST(A) then FOLLOW(B);",
      },
      frames,
      result: { first: firstObj, follow: followObj },
    };
  },
};

// 17. LL(1) Parsing Table
export const ll1TableEngine: TraceEngine<z.infer<typeof cfgInputSchema>> = {
  name: "ll1Table",
  label: "LL(1) Parsing Table",
  batch: "B",
  category: "Compilers",
  inputSchema: cfgInputSchema,
  defaultInput: {
    startSymbol: "S",
    productions: [
      { lhs: "S", rhs: ["a", "A"] },
      { lhs: "A", rhs: ["b"] },
      { lhs: "A", rhs: ["ε"] },
    ],
  },
  run(rawInput) {
    const input = cfgInputSchema.parse(rawInput);
    const { nonTerminals, ntSet, follow, firstOfSeq } = computeFirstAndFollow(input);
    const terminalsSet = new Set<string>(["$"]);
    for (const p of input.productions) {
      for (const sym of p.rhs) {
        if (sym !== "ε" && !ntSet.has(sym)) terminalsSet.add(sym);
      }
    }
    const terminals = [...terminalsSet];

    const table: Record<string, Record<string, string[]>> = {};
    for (const nt of nonTerminals) {
      table[nt] = {};
      for (const t of terminals) table[nt]![t] = [];
    }

    const frames: Frame[] = [];
    let conflicts = 0;

    input.productions.forEach((p, idx) => {
      const prodStr = `${p.lhs} → ${p.rhs.join(" ")}`;
      const fAlpha = firstOfSeq(p.rhs);
      const targets = new Set<string>();
      for (const t of fAlpha) {
        if (t !== "ε") targets.add(t);
      }
      if (fAlpha.has("ε")) {
        for (const b of follow.get(p.lhs)!) targets.add(b);
      }

      const rIdx = nonTerminals.indexOf(p.lhs);
      const changes: Frame["boardChanges"] = [];
      for (const t of targets) {
        const cell = table[p.lhs]![t]!;
        if (cell.length > 0) conflicts++;
        cell.push(prodStr);
        const cIdx = terminals.indexOf(t);
        changes.push({
          action: "setCell",
          row: rIdx,
          col: cIdx,
          value: cell.join(" | "),
        });
        changes.push({
          action: "highlightCell",
          row: rIdx,
          col: cIdx,
          color: cell.length > 1 ? "red" : "green",
        });
      }

      frames.push({
        id: `ll1-p${idx}`,
        explanation: `Place "${prodStr}" in row ${p.lhs} for terminals {${[...targets].join(", ")}}.`,
        pseudocodeLine: 2,
        state: { production: prodStr, terminals: [...targets] },
        boardChanges: changes,
      });
    });

    return {
      algorithm: "ll1Table",
      title: `LL(1) Parsing Table (${conflicts === 0 ? "Valid LL(1)" : `${conflicts} conflict(s)`})`,
      input,
      initialDiagram: {
        id: "ll1-table",
        type: "table",
        spec: {
          title: "LL(1) Table M[NT, Terminal]",
          headers: terminals,
          rowLabels: nonTerminals,
          rows: nonTerminals.map(() => terminals.map(() => "-")),
        },
      },
      code: {
        language: "ts",
        code: [
          "for (A -> alpha) {",
          "  for (a in FIRST(alpha) - {ε}) M[A, a].push(A -> alpha);",
          "  if (ε in FIRST(alpha)) for (b in FOLLOW(A)) M[A, b].push(A -> alpha);",
          "}",
        ].join("\n"),
      },
      frames,
      result: { isLL1: conflicts === 0, conflicts, table, terminals },
    };
  },
};
