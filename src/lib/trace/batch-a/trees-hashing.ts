import { z } from "zod";
import type { Frame, TraceEngine } from "../types";

// 16. BST (insert, delete, traversals)
export const bstInputSchema = z.object({
  inserts: z.array(z.number()).min(1).max(15),
  deletes: z.array(z.number()).default([]),
  traversal: z.enum(["inorder", "preorder", "postorder"]).default("inorder"),
});

interface BstNode {
  id: string;
  value: number;
  left: BstNode | null;
  right: BstNode | null;
}

export const bstEngine: TraceEngine<z.infer<typeof bstInputSchema>> = {
  name: "bst",
  label: "BST Operations & Traversals",
  batch: "A",
  category: "Trees",
  inputSchema: bstInputSchema,
  defaultInput: {
    inserts: [50, 30, 70, 20, 40, 60, 80],
    deletes: [30],
    traversal: "inorder",
  },
  run(rawInput) {
    const input = bstInputSchema.parse(rawInput);
    let root: BstNode | null = null;
    let idCounter = 1;
    const frames: Frame[] = [];

    for (const val of input.inserts) {
      const id = `bst-${idCounter++}`;
      const newNode: BstNode = { id, value: val, left: null, right: null };
      if (!root) {
        root = newNode;
        frames.push({
          id: `bst-ins-${val}`,
          explanation: `Insert ${val} as the root of the BST.`,
          pseudocodeLine: 2,
          state: { action: "insert", value: val },
          boardChanges: [{ action: "insert", id, value: val }],
        });
      } else {
        let curr: BstNode | null = root;
        let parent: BstNode = root;
        let side: "left" | "right" = "left";
        while (curr) {
          parent = curr;
          if (val < curr.value) {
            side = "left";
            curr = curr.left;
          } else {
            side = "right";
            curr = curr.right;
          }
        }
        if (side === "left") parent.left = newNode;
        else parent.right = newNode;

        frames.push({
          id: `bst-ins-${val}`,
          explanation: `Insert ${val} as ${side} child of ${parent.value}.`,
          pseudocodeLine: 4,
          state: { action: "insert", value: val, parent: parent.value, side },
          boardChanges: [
            { action: "insert", id, value: val, parentId: parent.id, side },
            { action: "highlightNode", id, color: "active" },
          ],
        });
      }
    }

    function deleteVal(node: BstNode | null, val: number): BstNode | null {
      if (!node) return null;
      if (val < node.value) {
        node.left = deleteVal(node.left, val);
        return node;
      }
      if (val > node.value) {
        node.right = deleteVal(node.right, val);
        return node;
      }
      if (!node.left && !node.right) {
        frames.push({
          id: `bst-del-leaf-${val}`,
          explanation: `Delete leaf node ${val}.`,
          pseudocodeLine: 7,
          state: { action: "delete", value: val },
          boardChanges: [{ action: "delete", id: node.id }],
        });
        return null;
      }
      if (!node.left || !node.right) {
        const child = node.left ?? node.right;
        frames.push({
          id: `bst-del-one-${val}`,
          explanation: `Delete node ${val} and promote its single child ${child?.value}.`,
          pseudocodeLine: 8,
          state: { action: "delete", value: val, promoted: child?.value },
          boardChanges: [{ action: "delete", id: node.id }],
        });
        return child;
      }
      let succ = node.right;
      while (succ.left) succ = succ.left;
      frames.push({
        id: `bst-del-two-${val}`,
        explanation: `Replace ${val} with inorder successor ${succ.value}, then remove duplicate leaf.`,
        pseudocodeLine: 9,
        state: { action: "delete", replaced: val, successor: succ.value },
        boardChanges: [
          { action: "swapValues", idA: node.id, idB: succ.id },
          { action: "delete", id: succ.id },
        ],
      });
      const succVal = succ.value;
      node.value = succVal;
      // Remove successor quietly from structural model
      const removeQuiet = (n: BstNode | null, targetId: string): BstNode | null => {
        if (!n) return null;
        if (n.id === targetId) return n.right;
        n.left = removeQuiet(n.left, targetId);
        n.right = removeQuiet(n.right, targetId);
        return n;
      };
      node.right = removeQuiet(node.right, succ.id);
      return node;
    }

    for (const del of input.deletes) {
      root = deleteVal(root, del);
    }

    const traversalOrder: number[] = [];
    const traverse = (n: BstNode | null) => {
      if (!n) return;
      if (input.traversal === "preorder") {
        traversalOrder.push(n.value);
        frames.push({
          id: `bst-vis-${n.id}`,
          explanation: `Preorder visit #${traversalOrder.length}: ${n.value}.`,
          pseudocodeLine: 11,
          state: { traversal: [...traversalOrder] },
          boardChanges: [
            { action: "highlightNode", id: n.id, color: "correct" },
            { action: "setVisitOrder", id: n.id, order: traversalOrder.length },
          ],
        });
      }
      traverse(n.left);
      if (input.traversal === "inorder") {
        traversalOrder.push(n.value);
        frames.push({
          id: `bst-vis-${n.id}`,
          explanation: `Inorder visit #${traversalOrder.length}: ${n.value}.`,
          pseudocodeLine: 11,
          state: { traversal: [...traversalOrder] },
          boardChanges: [
            { action: "highlightNode", id: n.id, color: "correct" },
            { action: "setVisitOrder", id: n.id, order: traversalOrder.length },
          ],
        });
      }
      traverse(n.right);
      if (input.traversal === "postorder") {
        traversalOrder.push(n.value);
        frames.push({
          id: `bst-vis-${n.id}`,
          explanation: `Postorder visit #${traversalOrder.length}: ${n.value}.`,
          pseudocodeLine: 11,
          state: { traversal: [...traversalOrder] },
          boardChanges: [
            { action: "highlightNode", id: n.id, color: "correct" },
            { action: "setVisitOrder", id: n.id, order: traversalOrder.length },
          ],
        });
      }
    };
    traverse(root);

    return {
      algorithm: "bst",
      title: `BST Operations & ${input.traversal} traversal`,
      input,
      initialDiagram: {
        id: "bst-tree",
        type: "tree",
        spec: { variant: "bst", rootId: null, nodes: [] },
      },
      code: {
        language: "ts",
        code: [
          "function insert(node, val) {",
          "  if (!node) return new Node(val);",
          "  if (val < node.val) node.left = insert(node.left, val);",
          "  else node.right = insert(node.right, val);",
          "  return node;",
          "}",
          "// Delete handles leaf, 1-child, and 2-child successor swap",
        ].join("\n"),
      },
      frames,
      result: { traversal: traversalOrder, rootValue: root?.value ?? null },
    };
  },
};

// 17. AVL Tree Rotations
export const avlInputSchema = z.object({
  values: z.array(z.number()).min(1).max(12),
});

interface AvlNode {
  id: string;
  value: number;
  height: number;
  left: AvlNode | null;
  right: AvlNode | null;
}

export const avlEngine: TraceEngine<z.infer<typeof avlInputSchema>> = {
  name: "avl",
  label: "AVL Tree Insertions & Rotations",
  batch: "A",
  category: "Trees",
  inputSchema: avlInputSchema,
  defaultInput: { values: [10, 20, 30, 40, 50, 25] },
  run(rawInput) {
    const input = avlInputSchema.parse(rawInput);
    let root: AvlNode | null = null;
    let idCounter = 1;
    const frames: Frame[] = [];
    const rotations: string[] = [];

    const h = (n: AvlNode | null) => (n ? n.height : 0);
    const updateH = (n: AvlNode) => {
      n.height = 1 + Math.max(h(n.left), h(n.right));
    };
    const bf = (n: AvlNode) => h(n.left) - h(n.right);

    function rotateRight(y: AvlNode, tag: string): AvlNode {
      const x = y.left!;
      const t2 = x.right;
      x.right = y;
      y.left = t2;
      updateH(y);
      updateH(x);
      rotations.push(`${tag}:R(${y.value})`);
      frames.push({
        id: `avl-rot-r-${frames.length + 1}`,
        explanation: `${tag} imbalance at ${y.value}: perform right rotation around ${y.value}.`,
        pseudocodeLine: 6,
        state: { rotation: "right", pivot: y.value, newTop: x.value },
        boardChanges: [
          { action: "rotate", nodeId: y.id, direction: "right" },
          { action: "highlightNode", id: x.id, color: "correct" },
        ],
      });
      return x;
    }

    function rotateLeft(x: AvlNode, tag: string): AvlNode {
      const y = x.right!;
      const t2 = y.left;
      y.left = x;
      x.right = t2;
      updateH(x);
      updateH(y);
      rotations.push(`${tag}:L(${x.value})`);
      frames.push({
        id: `avl-rot-l-${frames.length + 1}`,
        explanation: `${tag} imbalance at ${x.value}: perform left rotation around ${x.value}.`,
        pseudocodeLine: 7,
        state: { rotation: "left", pivot: x.value, newTop: y.value },
        boardChanges: [
          { action: "rotate", nodeId: x.id, direction: "left" },
          { action: "highlightNode", id: y.id, color: "correct" },
        ],
      });
      return y;
    }

    function insert(node: AvlNode | null, val: number): AvlNode {
      if (!node) {
        const id = `avl-${idCounter++}`;
        frames.push({
          id: `avl-ins-${val}`,
          explanation: `Insert ${val} into AVL tree.`,
          pseudocodeLine: 2,
          state: { inserted: val },
          boardChanges: [{ action: "insert", id, value: val }],
        });
        return { id, value: val, height: 1, left: null, right: null };
      }

      if (val < node.value) node.left = insert(node.left, val);
      else node.right = insert(node.right, val);

      updateH(node);
      const balance = bf(node);

      if (balance > 1 && val < node.left!.value) {
        return rotateRight(node, "LL");
      }
      if (balance < -1 && val > node.right!.value) {
        return rotateLeft(node, "RR");
      }
      if (balance > 1 && val > node.left!.value) {
        node.left = rotateLeft(node.left!, "LR-step1");
        return rotateRight(node, "LR-step2");
      }
      if (balance < -1 && val < node.right!.value) {
        node.right = rotateRight(node.right!, "RL-step1");
        return rotateLeft(node, "RL-step2");
      }
      return node;
    }

    for (const val of input.values) {
      root = insert(root, val);
    }

    const inorder: number[] = [];
    const walk = (n: AvlNode | null) => {
      if (!n) return;
      walk(n.left);
      inorder.push(n.value);
      walk(n.right);
    };
    walk(root);

    return {
      algorithm: "avl",
      title: `AVL Tree on [${input.values.join(", ")}]`,
      input,
      initialDiagram: {
        id: "avl-tree",
        type: "tree",
        spec: { variant: "bst", rootId: null, nodes: [] },
      },
      code: {
        language: "ts",
        code: [
          "node = bstInsert(node, val);",
          "const bf = height(node.left) - height(node.right);",
          "if (bf > 1 && val < node.left.val) return rotateRight(node);",
          "if (bf < -1 && val > node.right.val) return rotateLeft(node);",
          "if (bf > 1) { node.left = rotateLeft(node.left); return rotateRight(node); }",
          "if (bf < -1) { node.right = rotateRight(node.right); return rotateLeft(node); }",
        ].join("\n"),
      },
      frames,
      result: { rootValue: root?.value ?? null, height: h(root), rotations, inorder },
    };
  },
};

// 18. Binary Heap (heapify, insert, extract)
export const heapOpsInputSchema = z.object({
  mode: z.enum(["max", "min"]).default("max"),
  initial: z.array(z.number()).default([4, 10, 3, 5, 1]),
  operations: z
    .array(
      z.union([
        z.object({ type: z.literal("insert"), value: z.number() }),
        z.object({ type: z.literal("extract") }),
      ]),
    )
    .default([{ type: "insert", value: 15 }, { type: "extract" }]),
});

export const heapOpsEngine: TraceEngine<z.infer<typeof heapOpsInputSchema>> = {
  name: "heapOps",
  label: "Binary Heap (Heapify, Insert, Extract)",
  batch: "A",
  category: "Trees",
  inputSchema: heapOpsInputSchema,
  defaultInput: {
    mode: "max",
    initial: [4, 10, 3, 5, 1],
    operations: [{ type: "insert", value: 15 }, { type: "extract" }],
  },
  run(rawInput) {
    const input = heapOpsInputSchema.parse(rawInput);
    const heap = [...input.initial];
    const nodeIds = heap.map((_, idx) => `h-${idx}`);
    let nextId = heap.length;
    const frames: Frame[] = [];
    const extracted: number[] = [];

    const better = (a: number, b: number) => (input.mode === "max" ? a > b : a < b);

    function siftDown(idx: number) {
      let curr = idx;
      while (true) {
        const left = 2 * curr + 1;
        const right = 2 * curr + 2;
        let best = curr;
        if (left < heap.length && better(heap[left]!, heap[best]!)) best = left;
        if (right < heap.length && better(heap[right]!, heap[best]!)) best = right;
        if (best === curr) break;
        [heap[curr], heap[best]] = [heap[best]!, heap[curr]!];
        frames.push({
          id: `heap-down-${frames.length + 1}`,
          explanation: `Sift down: swap index ${curr} (${heap[best]}) with index ${best} (${heap[curr]}).`,
          pseudocodeLine: 3,
          state: { heap: [...heap] },
          boardChanges: [{ action: "swapValues", idA: nodeIds[curr]!, idB: nodeIds[best]! }],
        });
        curr = best;
      }
    }

    for (let i = Math.floor(heap.length / 2) - 1; i >= 0; i--) {
      siftDown(i);
    }

    for (const op of input.operations) {
      if (op.type === "insert") {
        const newId = `h-${nextId++}`;
        const parentIdx = heap.length > 0 ? Math.floor((heap.length - 1) / 2) : null;
        const side = heap.length % 2 === 1 ? "left" : "right";
        heap.push(op.value);
        nodeIds.push(newId);
        frames.push({
          id: `heap-ins-${frames.length + 1}`,
          explanation: `Append ${op.value} at index ${heap.length - 1} and bubble up.`,
          pseudocodeLine: 5,
          state: { heap: [...heap] },
          boardChanges: [
            {
              action: "insert",
              id: newId,
              value: op.value,
              parentId: parentIdx !== null ? nodeIds[parentIdx]! : null,
              side: parentIdx !== null ? side : undefined,
            },
          ],
        });

        let curr = heap.length - 1;
        while (curr > 0) {
          const p = Math.floor((curr - 1) / 2);
          if (!better(heap[curr]!, heap[p]!)) break;
          [heap[curr], heap[p]] = [heap[p]!, heap[curr]!];
          frames.push({
            id: `heap-up-${frames.length + 1}`,
            explanation: `Bubble up: swap ${heap[p]} above parent ${heap[curr]}.`,
            pseudocodeLine: 6,
            state: { heap: [...heap] },
            boardChanges: [{ action: "swapValues", idA: nodeIds[curr]!, idB: nodeIds[p]! }],
          });
          curr = p;
        }
      } else if (heap.length > 0) {
        const top = heap[0]!;
        extracted.push(top);
        const lastIdx = heap.length - 1;
        const lastVal = heap.pop()!;
        const removedId = nodeIds.pop()!;
        if (lastIdx > 0) {
          heap[0] = lastVal;
          frames.push({
            id: `heap-ext-${frames.length + 1}`,
            explanation: `Extract ${input.mode} root ${top}; move last element ${lastVal} to root and sift down.`,
            pseudocodeLine: 8,
            state: { heap: [...heap], extracted: [...extracted] },
            boardChanges: [
              { action: "swapValues", idA: nodeIds[0]!, idB: removedId },
              { action: "delete", id: removedId },
            ],
          });
          siftDown(0);
        } else {
          frames.push({
            id: `heap-ext-${frames.length + 1}`,
            explanation: `Extract final root ${top}; heap is now empty.`,
            pseudocodeLine: 8,
            state: { heap: [], extracted: [...extracted] },
            boardChanges: [{ action: "delete", id: removedId }],
          });
        }
      }
    }

    const initialNodes = input.initial.map((value, idx) => ({
      id: `h-${idx}`,
      value,
      leftId: 2 * idx + 1 < input.initial.length ? `h-${2 * idx + 1}` : null,
      rightId: 2 * idx + 2 < input.initial.length ? `h-${2 * idx + 2}` : null,
    }));

    return {
      algorithm: "heapOps",
      title: `${input.mode === "max" ? "Max" : "Min"}-Heap Trace`,
      input,
      initialDiagram: {
        id: "heap-tree",
        type: "tree",
        spec: {
          variant: "heap",
          rootId: initialNodes[0]?.id ?? null,
          nodes: initialNodes,
          showArrayView: true,
        },
      },
      code: {
        language: "ts",
        code: [
          "for (let i = Math.floor(n / 2) - 1; i >= 0; i--) siftDown(i);",
          "insert(x) { heap.push(x); bubbleUp(heap.length - 1); }",
          "extract() { top = heap[0]; heap[0] = heap.pop(); siftDown(0); return top; }",
        ].join("\n"),
      },
      frames,
      result: { heap, extracted },
    };
  },
};

// 19. Hash Table (chaining, linear probing, quadratic probing)
export const hashTableInputSchema = z.object({
  size: z.number().int().min(3).max(13).default(7),
  strategy: z.enum(["chaining", "linear", "quadratic"]).default("linear"),
  keys: z.array(z.number().int()).min(1).max(12),
});

export const hashTableEngine: TraceEngine<z.infer<typeof hashTableInputSchema>> = {
  name: "hashTable",
  label: "Hash Table (Chaining / Linear / Quadratic)",
  batch: "A",
  category: "Hashing",
  inputSchema: hashTableInputSchema,
  defaultInput: {
    size: 7,
    strategy: "linear",
    keys: [50, 700, 76, 85, 92, 73],
  },
  run(rawInput) {
    const input = hashTableInputSchema.parse(rawInput);
    const buckets: (string | number)[][] = Array.from({ length: input.size }, () => []);
    const slots: (number | null)[] = Array.from({ length: input.size }, () => null);
    const frames: Frame[] = [];
    let collisions = 0;

    for (const key of input.keys) {
      const h0 = ((key % input.size) + input.size) % input.size;

      if (input.strategy === "chaining") {
        if (buckets[h0]!.length > 0) collisions++;
        buckets[h0]!.push(key);
        const chainStr = buckets[h0]!.join(" → ");
        frames.push({
          id: `hash-${key}`,
          explanation: `h(${key}) = ${key} mod ${input.size} = ${h0}. Append ${key} to bucket ${h0} chain.`,
          pseudocodeLine: 2,
          state: { key, bucket: h0, table: buckets.map((b) => [...b]), collisions },
          boardChanges: [
            { action: "setCell", row: h0, col: 0, value: chainStr },
            {
              action: "setCell",
              row: h0,
              col: 1,
              value: buckets[h0]!.length > 1 ? "collision" : "ok",
            },
            {
              action: "highlightCell",
              row: h0,
              col: 0,
              color: buckets[h0]!.length > 1 ? "highlight" : "green",
            },
          ],
        });
      } else {
        let placed = -1;
        const probes: number[] = [];
        for (let i = 0; i < input.size; i++) {
          const offset: number = input.strategy === "linear" ? i : i * i;
          const idx = (h0 + offset) % input.size;
          probes.push(idx);
          if (slots[idx] === null) {
            placed = idx;
            slots[idx] = key;
            break;
          }
          collisions++;
        }

        if (placed !== -1) {
          frames.push({
            id: `hash-${key}`,
            explanation: `h(${key})=${h0}, probes=[${probes.join(", ")}]: place ${key} in slot ${placed}.`,
            pseudocodeLine: 4,
            state: { key, probes, placed, slots: [...slots], collisions },
            boardChanges: [
              { action: "setCell", row: placed, col: 0, value: key },
              { action: "setCell", row: placed, col: 1, value: probes.join(" → ") },
              {
                action: "highlightCell",
                row: placed,
                col: 0,
                color: probes.length > 1 ? "highlight" : "green",
              },
            ],
          });
        } else {
          frames.push({
            id: `hash-full-${key}`,
            explanation: `Table probe failed for ${key} after checking [${probes.join(", ")}].`,
            pseudocodeLine: 6,
            state: { key, probes, placed: -1, slots: [...slots] },
            boardChanges: [],
          });
        }
      }
    }

    return {
      algorithm: "hashTable",
      title: `Hash Table (${input.strategy}, m=${input.size})`,
      input,
      initialDiagram: {
        id: "hash-table",
        type: "table",
        spec: {
          title: `h(k) = k mod ${input.size} (${input.strategy})`,
          headers: ["Slot / Chain", "Probe / Status"],
          rowLabels: Array.from({ length: input.size }, (_, i) => `[${i}]`),
          rows: Array.from({ length: input.size }, () => ["-", "-"]),
        },
      },
      code: {
        language: "ts",
        code: [
          "const h0 = key % size;",
          "if (strategy === 'chaining') table[h0].push(key);",
          "for (let i = 0; i < size; i++) {",
          "  const idx = (h0 + (strategy === 'linear' ? i : i * i)) % size;",
          "  if (table[idx] === null) { table[idx] = key; break; }",
          "}",
        ].join("\n"),
      },
      frames,
      result: {
        table: input.strategy === "chaining" ? buckets : slots,
        collisions,
      },
    };
  },
};
