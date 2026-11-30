import { describe, expect, it } from "vitest";
import { deriveBoardState } from "../derive";
import { parseBoardOps } from "../ops";
import { DIAGRAM_DEMO_PRESETS } from "./demos";
import {
  applyArrayChange,
  applyAutomatonChange,
  applyCallStackChange,
  applyDiagramChange,
  applyGraphChange,
  applyLinkedListChange,
  applyNeuralNetChange,
  applySearchTreeChange,
  applyStackQueueChange,
  applyTableChange,
  applyTreeChange,
} from "./index";

describe("1. array reducer", () => {
  it("handles swap, setPointer, highlight, setValue, and shadeRange", () => {
    let spec = applyArrayChange(
      { values: [8, 3, 7, 1, 5], showIndices: true, pointers: [], highlights: [] },
      { action: "swap", i: 0, j: 1 },
    );
    expect(spec.values).toEqual([3, 8, 7, 1, 5]);
    expect(spec.itemIds?.[0]).toBe("cell-1");
    expect(spec.itemIds?.[1]).toBe("cell-0");

    spec = applyArrayChange(spec, { action: "setPointer", name: "i", index: 1, color: "green" });
    expect(spec.pointers).toEqual([{ name: "i", index: 1, color: "green" }]);

    spec = applyArrayChange(spec, { action: "highlight", index: 2, color: "red" });
    expect(spec.highlights).toEqual([{ index: 2, color: "red" }]);

    spec = applyArrayChange(spec, { action: "setValue", index: 4, value: 99 });
    expect(spec.values[4]).toBe(99);

    spec = applyArrayChange(spec, { action: "shadeRange", start: 0, end: 2 });
    expect(spec.sortedRange).toEqual({ start: 0, end: 2 });
  });
});

describe("2. linkedList reducer", () => {
  it("handles insert, movePointer, reverseLink, and delete", () => {
    const base = {
      variant: "doubly",
      nodes: [
        { id: "n1", value: 10, nextId: "n2", prevId: null },
        { id: "n2", value: 20, nextId: null, prevId: "n1" },
      ],
      pointers: [{ name: "head", targetId: "n1" }],
    };

    let spec = applyLinkedListChange(base, {
      action: "insert",
      id: "n1b",
      value: 15,
      afterId: "n1",
    });
    expect(spec.nodes.map((n) => n.id)).toEqual(["n1", "n1b", "n2"]);
    expect(spec.nodes[1]?.prevId).toBe("n1");
    expect(spec.nodes[2]?.prevId).toBe("n1b");

    spec = applyLinkedListChange(spec, { action: "movePointer", name: "curr", targetId: "n1b" });
    expect(spec.pointers).toContainEqual({ name: "curr", targetId: "n1b" });

    spec = applyLinkedListChange(spec, {
      action: "reverseLink",
      nodeId: "n1b",
      newNextId: "n1",
    });
    expect(spec.nodes.find((n) => n.id === "n1b")?.nextId).toBe("n1");

    spec = applyLinkedListChange(spec, { action: "delete", id: "n1b" });
    expect(spec.nodes.map((n) => n.id)).toEqual(["n1", "n2"]);
  });
});

describe("3. tree reducer", () => {
  it("handles BST insert, AVL left/right rotate, delete, highlightNode, and setVisitOrder", () => {
    let spec = applyTreeChange(
      {
        variant: "bst",
        rootId: "n10",
        nodes: [
          { id: "n10", value: 10, leftId: null, rightId: "n20" },
          { id: "n20", value: 20, leftId: null, rightId: null },
        ],
      },
      { action: "insert", id: "n30", value: 30 },
    );
    expect(spec.nodes).toHaveLength(3);
    expect(spec.nodes.find((n) => n.id === "n20")?.rightId).toBe("n30");

    spec = applyTreeChange(spec, { action: "rotate", nodeId: "n10", direction: "left" });
    expect(spec.rootId).toBe("n20");
    expect(spec.nodes.find((n) => n.id === "n20")?.leftId).toBe("n10");
    expect(spec.nodes.find((n) => n.id === "n20")?.rightId).toBe("n30");

    spec = applyTreeChange(spec, { action: "rotate", nodeId: "n20", direction: "right" });
    expect(spec.rootId).toBe("n10");

    spec = applyTreeChange(spec, { action: "highlightNode", id: "n10", color: "correct" });
    spec = applyTreeChange(spec, { action: "setVisitOrder", id: "n10", order: 1 });
    const root = spec.nodes.find((n) => n.id === "n10");
    expect(root?.highlight).toBe("correct");
    expect(root?.visitOrder).toBe(1);

    spec = applyTreeChange(spec, { action: "delete", id: "n30" });
    expect(spec.nodes.find((n) => n.id === "n30")).toBeUndefined();
  });
});

describe("4. graph reducer", () => {
  it("handles visit, enqueue, relaxEdge, markEdge, and setLabel", () => {
    const base = {
      directed: true,
      nodes: [
        { id: "A", distance: 0 },
        { id: "B", distance: "∞" },
      ],
      edges: [{ from: "A", to: "B", weight: 4 }],
    };

    let spec = applyGraphChange(base, { action: "visit", nodeId: "A" });
    expect(spec.nodes[0]?.state).toBe("visited");

    spec = applyGraphChange(spec, { action: "enqueue", nodeId: "B" });
    expect(spec.nodes[1]?.state).toBe("queued");

    spec = applyGraphChange(spec, {
      action: "relaxEdge",
      from: "A",
      to: "B",
      oldDist: "∞",
      newDist: 4,
    });
    expect(spec.nodes[1]?.distance).toBe(4);
    expect(spec.edges[0]?.oldDistLabel).toBe("∞ → 4");

    spec = applyGraphChange(spec, { action: "markEdge", from: "A", to: "B", status: "tree" });
    expect(spec.edges[0]?.state).toBe("tree");

    spec = applyGraphChange(spec, {
      action: "setLabel",
      nodeId: "B",
      label: "B*",
      distance: 3,
    });
    expect(spec.nodes[1]?.label).toBe("B*");
    expect(spec.nodes[1]?.distance).toBe(3);
  });
});

describe("5. stackQueue reducer", () => {
  it("handles push, pop, enqueue, and dequeue", () => {
    let stack = applyStackQueueChange(
      { variant: "stack", items: [{ id: "1", value: 10 }] },
      { action: "push", id: "2", value: 20 },
    );
    expect(stack.items.map((i) => i.value)).toEqual([10, 20]);

    stack = applyStackQueueChange(stack, { action: "pop" });
    expect(stack.items.map((i) => i.value)).toEqual([10]);

    let deque = applyStackQueueChange(
      { variant: "deque", items: [{ id: "1", value: "a" }] },
      { action: "enqueue", id: "2", value: "b", side: "front" },
    );
    expect(deque.items.map((i) => i.value)).toEqual(["b", "a"]);

    deque = applyStackQueueChange(deque, { action: "dequeue", side: "front" });
    expect(deque.items.map((i) => i.value)).toEqual(["a"]);
  });
});

describe("6. table reducer", () => {
  it("handles setCell, highlightCell, highlightRow, and fillRange", () => {
    let spec = applyTableChange(
      {
        headers: ["c0", "c1", "c2"],
        rows: [
          [0, 0, 0],
          [0, 0, 0],
        ],
      },
      { action: "setCell", row: 0, col: 1, value: 5 },
    );
    expect(spec.rows[0]?.[1]).toBe(5);

    spec = applyTableChange(spec, {
      action: "highlightCell",
      row: 0,
      col: 1,
      color: "green",
    });
    expect(spec.highlights).toContainEqual({ row: 0, col: 1, color: "green" });

    spec = applyTableChange(spec, { action: "highlightRow", row: 1 });
    expect(spec.highlightedRows).toContain(1);

    spec = applyTableChange(spec, {
      action: "fillRange",
      startRow: 1,
      startCol: 0,
      endRow: 1,
      endCol: 2,
      values: [[7, 8, 9]],
    });
    expect(spec.rows[1]).toEqual([7, 8, 9]);
  });
});

describe("7. automaton reducer", () => {
  it("handles setCurrentState, highlightTransition, and markAccept", () => {
    let spec = applyAutomatonChange(
      {
        variant: "DFA",
        states: [
          { id: "q0", label: "q0", isStart: true, isAccept: false },
          { id: "q1", label: "q1", isStart: false, isAccept: false },
        ],
        transitions: [{ from: "q0", to: "q1", symbol: "1" }],
        currentStateIds: ["q0"],
      },
      { action: "setCurrentState", stateIds: ["q1"] },
    );
    expect(spec.currentStateIds).toEqual(["q1"]);

    spec = applyAutomatonChange(spec, {
      action: "highlightTransition",
      from: "q0",
      to: "q1",
      symbol: "1",
    });
    expect(spec.highlightedTransition).toEqual({ from: "q0", to: "q1", symbol: "1" });

    spec = applyAutomatonChange(spec, {
      action: "markAccept",
      stateId: "q1",
      isAccept: true,
    });
    expect(spec.states[1]?.isAccept).toBe(true);
  });
});

describe("8. callStack reducer", () => {
  it("handles pushFrame, setVar, returnValue, and popFrame", () => {
    let spec = applyCallStackChange(
      { frames: [{ id: "f1", fnName: "fib", args: "n=3", locals: { n: 3 } }] },
      { action: "pushFrame", id: "f2", fnName: "fib", args: "n=2", locals: { n: 2 } },
    );
    expect(spec.frames).toHaveLength(2);

    spec = applyCallStackChange(spec, {
      action: "setVar",
      frameId: "f2",
      name: "res",
      value: 1,
    });
    expect(spec.frames[1]?.locals.res).toBe(1);

    spec = applyCallStackChange(spec, {
      action: "returnValue",
      frameId: "f2",
      value: 1,
    });
    expect(spec.frames[1]?.returnValue).toBe(1);

    spec = applyCallStackChange(spec, { action: "popFrame" });
    expect(spec.frames).toHaveLength(1);
  });
});

describe("9. searchTree reducer", () => {
  it("handles setValue, prune (cascade), and selectBest (path to root)", () => {
    const base = {
      variant: "game",
      rootId: "root",
      nodes: [
        { id: "root", label: "MAX", parentId: null },
        { id: "c1", label: "MIN1", parentId: "root" },
        { id: "c2", label: "MIN2", parentId: "root" },
        { id: "c2a", label: "9", parentId: "c2" },
      ],
    };

    let spec = applySearchTreeChange(base, {
      action: "setValue",
      nodeId: "c1",
      value: 4,
      beta: 4,
    });
    expect(spec.nodes.find((n) => n.id === "c1")?.value).toBe(4);
    expect(spec.nodes.find((n) => n.id === "c1")?.beta).toBe(4);

    spec = applySearchTreeChange(spec, { action: "prune", nodeId: "c2" });
    expect(spec.nodes.find((n) => n.id === "c2")?.pruned).toBe(true);
    expect(spec.nodes.find((n) => n.id === "c2a")?.pruned).toBe(true);

    spec = applySearchTreeChange(spec, { action: "selectBest", nodeId: "c1" });
    expect(spec.nodes.find((n) => n.id === "c1")?.selected).toBe(true);
    expect(spec.nodes.find((n) => n.id === "root")?.selected).toBe(true);
  });
});

describe("10. neuralNet reducer", () => {
  it("handles showActivation, showGradient, and updateWeight", () => {
    const base = {
      layers: [
        { id: "l1", neurons: [{ id: "x1" }] },
        { id: "l2", neurons: [{ id: "y1" }] },
      ],
      weights: [{ from: "x1", to: "y1", weight: 0.5 }],
    };

    let spec = applyNeuralNetChange(base, {
      action: "showActivation",
      activations: { x1: 1, y1: 0.5 },
    });
    expect(spec.mode).toBe("forward");
    expect(spec.layers[1]?.neurons[0]?.activation).toBe(0.5);

    spec = applyNeuralNetChange(spec, {
      action: "showGradient",
      neuronId: "y1",
      gradient: -0.2,
      from: "x1",
      to: "y1",
      edgeGradient: -0.2,
    });
    expect(spec.mode).toBe("backward");
    expect(spec.weights[0]?.gradient).toBe(-0.2);

    spec = applyNeuralNetChange(spec, {
      action: "updateWeight",
      from: "x1",
      to: "y1",
      weight: 0.72,
    });
    expect(spec.weights[0]?.weight).toBe(0.72);
  });
});

describe("diagram registry & demo presets integration", () => {
  it("validates and replays every demo preset cleanly through deriveBoardState", () => {
    expect(DIAGRAM_DEMO_PRESETS).toHaveLength(11);
    for (const preset of DIAGRAM_DEMO_PRESETS) {
      const ops = parseBoardOps(preset.ops);
      const state = deriveBoardState(ops);
      expect(state.blocks.length).toBeGreaterThan(0);
    }

    const sampleApply = applyDiagramChange(
      "array",
      { values: [1, 2] },
      { action: "swap", i: 0, j: 1 },
    );
    expect(sampleApply.values).toEqual([2, 1]);
  });
});
