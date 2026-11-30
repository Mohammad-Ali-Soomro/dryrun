import { z } from "zod";

export const treeNodeHighlightSchema = z.enum(["none", "active", "correct", "wrong"]);

export const treeNodeSchema = z.object({
  id: z.string().min(1),
  value: z.union([z.number(), z.string()]),
  leftId: z.string().nullable().default(null),
  rightId: z.string().nullable().default(null),
  highlight: treeNodeHighlightSchema.default("none"),
  visitOrder: z.number().int().positive().optional(),
});

export const treeSpecSchema = z.object({
  variant: z.enum(["binary", "bst", "heap"]).default("bst"),
  rootId: z.string().nullable().default(null),
  nodes: z.array(treeNodeSchema),
  showArrayView: z.boolean().default(false),
});

export type TreeNode = z.infer<typeof treeNodeSchema>;
export type TreeSpec = z.infer<typeof treeSpecSchema>;

export const treeChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("insert"),
    id: z.string().min(1),
    value: z.union([z.number(), z.string()]),
    parentId: z.string().nullable().optional(),
    side: z.enum(["left", "right"]).optional(),
  }),
  z.object({
    action: z.literal("delete"),
    id: z.string().min(1),
  }),
  z.object({
    action: z.literal("rotate"),
    nodeId: z.string().min(1),
    direction: z.enum(["left", "right"]),
  }),
  z.object({
    action: z.literal("highlightNode"),
    id: z.string().min(1),
    color: treeNodeHighlightSchema.default("active"),
  }),
  z.object({
    action: z.literal("setVisitOrder"),
    id: z.string().min(1),
    order: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("swapValues"),
    idA: z.string().min(1),
    idB: z.string().min(1),
  }),
]);

export type TreeChange = z.infer<typeof treeChangeSchema>;

export interface TreePositionedNode {
  node: TreeNode;
  x: number;
  y: number;
}

export function computeTreeLayout(spec: TreeSpec): {
  positions: Record<string, TreePositionedNode>;
  width: number;
  height: number;
} {
  const byId = new Map(spec.nodes.map((n) => [n.id, n]));
  const positions: Record<string, TreePositionedNode> = {};
  if (!spec.rootId || !byId.has(spec.rootId)) {
    return { positions, width: 480, height: 200 };
  }

  let orderIndex = 0;
  let maxDepth = 0;
  const visited = new Set<string>();

  function assign(nodeId: string | null, depth: number) {
    if (!nodeId || visited.has(nodeId)) return;
    const node = byId.get(nodeId);
    if (!node) return;
    visited.add(nodeId);
    maxDepth = Math.max(maxDepth, depth);

    assign(node.leftId, depth + 1);
    const x = 48 + orderIndex * 56;
    const y = 40 + depth * 72;
    orderIndex += 1;
    positions[nodeId] = { node, x, y };
    assign(node.rightId, depth + 1);
  }

  assign(spec.rootId, 0);

  const count = Math.max(1, orderIndex);
  const width = Math.max(480, Math.ceil((count * 56 + 64) / 8) * 8);
  const height = Math.max(192, Math.ceil(((maxDepth + 1) * 72 + 48) / 8) * 8);

  return { positions, width, height };
}

function compareValues(a: number | string, b: number | string): number {
  if (typeof a === "number" && typeof b === "number") {
    return a - b;
  }
  return String(a).localeCompare(String(b));
}

export function applyTreeChange(rawSpec: unknown, rawChange: unknown): TreeSpec {
  const spec = treeSpecSchema.parse(rawSpec);
  const change = treeChangeSchema.parse(rawChange);
  const nodes = spec.nodes.map((n) => ({ ...n }));

  switch (change.action) {
    case "insert": {
      const newNode: TreeNode = {
        id: change.id,
        value: change.value,
        leftId: null,
        rightId: null,
        highlight: "active",
      };

      if (!spec.rootId || nodes.length === 0) {
        return { ...spec, rootId: newNode.id, nodes: [newNode] };
      }

      if (change.parentId && change.side) {
        const parent = nodes.find((n) => n.id === change.parentId);
        if (parent) {
          if (change.side === "left") parent.leftId = newNode.id;
          else parent.rightId = newNode.id;
          nodes.push(newNode);
          return { ...spec, nodes };
        }
      }

      if (spec.variant === "bst") {
        let curr = nodes.find((n) => n.id === spec.rootId);
        while (curr) {
          if (compareValues(newNode.value, curr.value) < 0) {
            if (!curr.leftId) {
              curr.leftId = newNode.id;
              break;
            }
            curr = nodes.find((n) => n.id === curr!.leftId);
          } else {
            if (!curr.rightId) {
              curr.rightId = newNode.id;
              break;
            }
            curr = nodes.find((n) => n.id === curr!.rightId);
          }
        }
        nodes.push(newNode);
        return { ...spec, nodes };
      }

      // Level-order insertion for binary/heap
      const queue: TreeNode[] = [];
      const root = nodes.find((n) => n.id === spec.rootId);
      if (root) queue.push(root);
      while (queue.length > 0) {
        const curr = queue.shift()!;
        if (!curr.leftId) {
          curr.leftId = newNode.id;
          break;
        }
        if (!curr.rightId) {
          curr.rightId = newNode.id;
          break;
        }
        const left = nodes.find((n) => n.id === curr.leftId);
        const right = nodes.find((n) => n.id === curr.rightId);
        if (left) queue.push(left);
        if (right) queue.push(right);
      }
      nodes.push(newNode);
      return { ...spec, nodes };
    }

    case "delete": {
      const target = nodes.find((n) => n.id === change.id);
      if (!target) return spec;
      const replacementId = target.leftId ?? target.rightId ?? null;
      const filtered = nodes
        .filter((n) => n.id !== change.id)
        .map((n) => ({
          ...n,
          leftId: n.leftId === change.id ? replacementId : n.leftId,
          rightId: n.rightId === change.id ? replacementId : n.rightId,
        }));
      const nextRoot = spec.rootId === change.id ? replacementId : spec.rootId;
      return { ...spec, rootId: nextRoot, nodes: filtered };
    }

    case "rotate": {
      const pivot = nodes.find((n) => n.id === change.nodeId);
      if (!pivot) return spec;

      const parent = nodes.find((n) => n.leftId === pivot.id || n.rightId === pivot.id);

      if (change.direction === "left") {
        if (!pivot.rightId) return spec;
        const newTop = nodes.find((n) => n.id === pivot.rightId);
        if (!newTop) return spec;

        pivot.rightId = newTop.leftId;
        newTop.leftId = pivot.id;

        if (parent) {
          if (parent.leftId === pivot.id) parent.leftId = newTop.id;
          else parent.rightId = newTop.id;
        }
        return {
          ...spec,
          rootId: spec.rootId === pivot.id ? newTop.id : spec.rootId,
          nodes,
        };
      } else {
        if (!pivot.leftId) return spec;
        const newTop = nodes.find((n) => n.id === pivot.leftId);
        if (!newTop) return spec;

        pivot.leftId = newTop.rightId;
        newTop.rightId = pivot.id;

        if (parent) {
          if (parent.leftId === pivot.id) parent.leftId = newTop.id;
          else parent.rightId = newTop.id;
        }
        return {
          ...spec,
          rootId: spec.rootId === pivot.id ? newTop.id : spec.rootId,
          nodes,
        };
      }
    }

    case "highlightNode": {
      return {
        ...spec,
        nodes: nodes.map((n) => (n.id === change.id ? { ...n, highlight: change.color } : n)),
      };
    }

    case "setVisitOrder": {
      return {
        ...spec,
        nodes: nodes.map((n) => (n.id === change.id ? { ...n, visitOrder: change.order } : n)),
      };
    }

    case "swapValues": {
      const a = nodes.find((n) => n.id === change.idA);
      const b = nodes.find((n) => n.id === change.idB);
      if (a && b) {
        [a.value, b.value] = [b.value, a.value];
      }
      return {
        ...spec,
        nodes: nodes.map((n) =>
          n.id === change.idA || n.id === change.idB ? { ...n, highlight: "active" } : n,
        ),
      };
    }
  }
}
