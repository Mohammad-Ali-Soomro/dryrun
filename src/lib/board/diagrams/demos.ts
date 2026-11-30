import type { BoardOp } from "../ops";
import { QUICKSORT_LOMUTO_SAMPLE } from "../sample-lesson";

export interface DiagramDemoPreset {
  id: string;
  label: string;
  ops: BoardOp[];
}

export const DIAGRAM_DEMO_PRESETS: DiagramDemoPreset[] = [
  {
    id: "quicksort",
    label: "QuickSort Lesson",
    ops: QUICKSORT_LOMUTO_SAMPLE,
  },
  {
    id: "array",
    label: "1. Array",
    ops: [
      { op: "text", id: "arr-h", text: "Array: Swap, Pointers & Sorted Range", style: "heading" },
      {
        op: "diagram",
        id: "arr-d",
        type: "array",
        spec: {
          values: [8, 3, 7, 1, 5],
          showIndices: true,
          pointers: [
            { name: "i", index: 0, color: "ink" },
            { name: "j", index: 1, color: "green" },
          ],
          highlights: [{ index: 4, color: "highlight" }],
        },
      },
      {
        op: "diagramUpdate",
        id: "arr-u1",
        targetId: "arr-d",
        changes: { action: "swap", i: 0, j: 1 },
      },
      {
        op: "diagramUpdate",
        id: "arr-u2",
        targetId: "arr-d",
        changes: { action: "setPointer", name: "j", index: 3, color: "green" },
      },
      {
        op: "diagramUpdate",
        id: "arr-u3",
        targetId: "arr-d",
        changes: { action: "highlight", index: 1, color: "green" },
      },
      {
        op: "diagramUpdate",
        id: "arr-u4",
        targetId: "arr-d",
        changes: { action: "setValue", index: 4, value: 5 },
      },
      {
        op: "diagramUpdate",
        id: "arr-u5",
        targetId: "arr-d",
        changes: { action: "shadeRange", start: 0, end: 1 },
      },
    ],
  },
  {
    id: "linkedList",
    label: "2. Linked List",
    ops: [
      {
        op: "text",
        id: "ll-h",
        text: "Linked List: Insert, Pointer & Reverse Link",
        style: "heading",
      },
      {
        op: "diagram",
        id: "ll-d",
        type: "linkedList",
        spec: {
          variant: "singly",
          nodes: [
            { id: "n1", value: 10, nextId: "n2" },
            { id: "n2", value: 20, nextId: "n3" },
            { id: "n3", value: 30, nextId: null },
          ],
          pointers: [
            { name: "head", targetId: "n1" },
            { name: "curr", targetId: "n2" },
          ],
        },
      },
      {
        op: "diagramUpdate",
        id: "ll-u1",
        targetId: "ll-d",
        changes: { action: "insert", id: "n4", value: 25, afterId: "n2" },
      },
      {
        op: "diagramUpdate",
        id: "ll-u2",
        targetId: "ll-d",
        changes: { action: "movePointer", name: "prev", targetId: "n1" },
      },
      {
        op: "diagramUpdate",
        id: "ll-u3",
        targetId: "ll-d",
        changes: { action: "reverseLink", nodeId: "n2", newNextId: "n1" },
      },
      {
        op: "diagramUpdate",
        id: "ll-u4",
        targetId: "ll-d",
        changes: { action: "delete", id: "n4" },
      },
    ],
  },
  {
    id: "tree",
    label: "3. Tree / AVL",
    ops: [
      {
        op: "text",
        id: "tr-h",
        text: "BST / AVL Tree: Insert, Rotate & Visit Order",
        style: "heading",
      },
      {
        op: "diagram",
        id: "tr-d",
        type: "tree",
        spec: {
          variant: "bst",
          rootId: "t1",
          nodes: [
            { id: "t1", value: 10, leftId: null, rightId: "t2" },
            { id: "t2", value: 20, leftId: null, rightId: null },
          ],
        },
      },
      {
        op: "diagramUpdate",
        id: "tr-u1",
        targetId: "tr-d",
        changes: { action: "insert", id: "t3", value: 30 },
      },
      {
        op: "diagramUpdate",
        id: "tr-u2",
        targetId: "tr-d",
        changes: { action: "rotate", nodeId: "t1", direction: "left" },
      },
      {
        op: "diagramUpdate",
        id: "tr-u3",
        targetId: "tr-d",
        changes: { action: "highlightNode", id: "t2", color: "correct" },
      },
      {
        op: "diagramUpdate",
        id: "tr-u4",
        targetId: "tr-d",
        changes: { action: "setVisitOrder", id: "t2", order: 1 },
      },
    ],
  },
  {
    id: "graph",
    label: "4. Graph",
    ops: [
      {
        op: "text",
        id: "gr-h",
        text: "Graph: Dijkstra Visit, Relax & Mark Edges",
        style: "heading",
      },
      {
        op: "diagram",
        id: "gr-d",
        type: "graph",
        spec: {
          directed: true,
          layout: "circular",
          nodes: [
            { id: "A", distance: 0, state: "unvisited" },
            { id: "B", distance: "∞", state: "unvisited" },
            { id: "C", distance: "∞", state: "unvisited" },
            { id: "D", distance: "∞", state: "unvisited" },
          ],
          edges: [
            { from: "A", to: "B", weight: 2 },
            { from: "A", to: "C", weight: 5 },
            { from: "B", to: "D", weight: 4 },
            { from: "C", to: "D", weight: 9 },
          ],
        },
      },
      {
        op: "diagramUpdate",
        id: "gr-u1",
        targetId: "gr-d",
        changes: { action: "visit", nodeId: "A" },
      },
      {
        op: "diagramUpdate",
        id: "gr-u2",
        targetId: "gr-d",
        changes: { action: "relaxEdge", from: "A", to: "B", oldDist: "∞", newDist: 2 },
      },
      {
        op: "diagramUpdate",
        id: "gr-u3",
        targetId: "gr-d",
        changes: { action: "markEdge", from: "A", to: "B", status: "tree" },
      },
      {
        op: "diagramUpdate",
        id: "gr-u4",
        targetId: "gr-d",
        changes: { action: "markEdge", from: "C", to: "D", status: "rejected" },
      },
      {
        op: "diagramUpdate",
        id: "gr-u5",
        targetId: "gr-d",
        changes: { action: "setLabel", nodeId: "D", distance: 6 },
      },
    ],
  },
  {
    id: "stackQueue",
    label: "5. Stack / Queue",
    ops: [
      { op: "text", id: "sq-h", text: "Stack: Push & Pop Trace", style: "heading" },
      {
        op: "diagram",
        id: "sq-d",
        type: "stackQueue",
        spec: {
          variant: "stack",
          items: [
            { id: "s1", value: 12 },
            { id: "s2", value: 7 },
          ],
        },
      },
      {
        op: "diagramUpdate",
        id: "sq-u1",
        targetId: "sq-d",
        changes: { action: "push", id: "s3", value: 42 },
      },
      { op: "diagramUpdate", id: "sq-u2", targetId: "sq-d", changes: { action: "pop" } },
      {
        op: "diagramUpdate",
        id: "sq-u3",
        targetId: "sq-d",
        changes: { action: "push", id: "s4", value: 99 },
      },
    ],
  },
  {
    id: "table",
    label: "6. Table / DP",
    ops: [
      { op: "text", id: "tb-h", text: "DP Table: Fill Range & Highlight Cell", style: "heading" },
      {
        op: "diagram",
        id: "tb-d",
        type: "table",
        spec: {
          title: "0/1 Knapsack DP[i][w]",
          headers: ["w=0", "w=1", "w=2", "w=3"],
          rowLabels: ["i=0", "i=1"],
          rows: [
            [0, 0, 0, 0],
            [0, "-", "-", "-"],
          ],
        },
      },
      {
        op: "diagramUpdate",
        id: "tb-u1",
        targetId: "tb-d",
        changes: { action: "setCell", row: 1, col: 1, value: 0 },
      },
      {
        op: "diagramUpdate",
        id: "tb-u2",
        targetId: "tb-d",
        changes: {
          action: "fillRange",
          startRow: 1,
          startCol: 2,
          endRow: 1,
          endCol: 3,
          values: [[6, 6]],
        },
      },
      {
        op: "diagramUpdate",
        id: "tb-u3",
        targetId: "tb-d",
        changes: { action: "highlightRow", row: 1 },
      },
    ],
  },
  {
    id: "automaton",
    label: "7. Automaton",
    ops: [
      { op: "text", id: "au-h", text: "DFA: Ends with '1' Trace", style: "heading" },
      {
        op: "diagram",
        id: "au-d",
        type: "automaton",
        spec: {
          variant: "DFA",
          states: [
            { id: "q0", label: "q0", isStart: true, isAccept: false },
            { id: "q1", label: "q1", isStart: false, isAccept: false },
          ],
          transitions: [
            { from: "q0", to: "q0", symbol: "0" },
            { from: "q0", to: "q1", symbol: "1" },
            { from: "q1", to: "q0", symbol: "0" },
            { from: "q1", to: "q1", symbol: "1" },
          ],
          currentStateIds: ["q0"],
        },
      },
      {
        op: "diagramUpdate",
        id: "au-u1",
        targetId: "au-d",
        changes: { action: "markAccept", stateId: "q1", isAccept: true },
      },
      {
        op: "diagramUpdate",
        id: "au-u2",
        targetId: "au-d",
        changes: { action: "highlightTransition", from: "q0", to: "q1", symbol: "1" },
      },
      {
        op: "diagramUpdate",
        id: "au-u3",
        targetId: "au-d",
        changes: { action: "setCurrentState", stateIds: ["q1"] },
      },
    ],
  },
  {
    id: "callStack",
    label: "8. Call Stack",
    ops: [
      { op: "text", id: "cs-h", text: "Recursion Call Stack: fact(3)", style: "heading" },
      {
        op: "diagram",
        id: "cs-d",
        type: "callStack",
        spec: {
          frames: [{ id: "f3", fnName: "fact", args: "n=3", locals: { n: 3 } }],
        },
      },
      {
        op: "diagramUpdate",
        id: "cs-u1",
        targetId: "cs-d",
        changes: { action: "pushFrame", id: "f2", fnName: "fact", args: "n=2", locals: { n: 2 } },
      },
      {
        op: "diagramUpdate",
        id: "cs-u2",
        targetId: "cs-d",
        changes: { action: "pushFrame", id: "f1", fnName: "fact", args: "n=1", locals: { n: 1 } },
      },
      {
        op: "diagramUpdate",
        id: "cs-u3",
        targetId: "cs-d",
        changes: { action: "returnValue", frameId: "f1", value: 1 },
      },
      { op: "diagramUpdate", id: "cs-u4", targetId: "cs-d", changes: { action: "popFrame" } },
      {
        op: "diagramUpdate",
        id: "cs-u5",
        targetId: "cs-d",
        changes: { action: "setVar", frameId: "f2", name: "res", value: 2 },
      },
    ],
  },
  {
    id: "searchTree",
    label: "9. Search Tree",
    ops: [
      { op: "text", id: "st-h", text: "Alpha-Beta Pruning Game Tree", style: "heading" },
      {
        op: "diagram",
        id: "st-d",
        type: "searchTree",
        spec: {
          variant: "game",
          rootId: "root",
          nodes: [
            { id: "root", label: "MAX", parentId: null, alpha: "-∞", beta: "+∞", role: "max" },
            { id: "L", label: "MIN", parentId: "root", role: "min" },
            { id: "R", label: "MIN", parentId: "root", role: "min" },
            { id: "L1", label: "3", value: 3, parentId: "L" },
            { id: "L2", label: "5", value: 5, parentId: "L" },
            { id: "R1", label: "2", value: 2, parentId: "R" },
            { id: "R2", label: "9", value: 9, parentId: "R" },
          ],
        },
      },
      {
        op: "diagramUpdate",
        id: "st-u1",
        targetId: "st-d",
        changes: { action: "setValue", nodeId: "L", value: 3, beta: 3 },
      },
      {
        op: "diagramUpdate",
        id: "st-u2",
        targetId: "st-d",
        changes: { action: "setValue", nodeId: "root", alpha: 3 },
      },
      {
        op: "diagramUpdate",
        id: "st-u3",
        targetId: "st-d",
        changes: { action: "prune", nodeId: "R2" },
      },
      {
        op: "diagramUpdate",
        id: "st-u4",
        targetId: "st-d",
        changes: { action: "selectBest", nodeId: "L1" },
      },
    ],
  },
  {
    id: "neuralNet",
    label: "10. Neural Net",
    ops: [
      { op: "text", id: "nn-h", text: "Neural Net: Forward & Backprop", style: "heading" },
      {
        op: "diagram",
        id: "nn-d",
        type: "neuralNet",
        spec: {
          layers: [
            {
              id: "in",
              name: "Input",
              neurons: [
                { id: "x1", label: "x1" },
                { id: "x2", label: "x2" },
              ],
            },
            {
              id: "hid",
              name: "Hidden",
              neurons: [{ id: "h1", label: "h1" }],
            },
            {
              id: "out",
              name: "Output",
              neurons: [{ id: "y", label: "ŷ" }],
            },
          ],
          weights: [
            { from: "x1", to: "h1", weight: 0.6 },
            { from: "x2", to: "h1", weight: -0.4 },
            { from: "h1", to: "y", weight: 0.8 },
          ],
        },
      },
      {
        op: "diagramUpdate",
        id: "nn-u1",
        targetId: "nn-d",
        changes: {
          action: "showActivation",
          activations: { x1: 1.0, x2: 0.5, h1: 0.4, y: 0.32 },
        },
      },
      {
        op: "diagramUpdate",
        id: "nn-u2",
        targetId: "nn-d",
        changes: {
          action: "showGradient",
          neuronId: "h1",
          gradient: -0.18,
          from: "h1",
          to: "y",
          edgeGradient: -0.07,
        },
      },
      {
        op: "diagramUpdate",
        id: "nn-u3",
        targetId: "nn-d",
        changes: { action: "updateWeight", from: "h1", to: "y", weight: 0.85 },
      },
    ],
  },
];
