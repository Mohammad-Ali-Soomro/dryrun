import { z } from "zod";

export const searchTreeNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  parentId: z.string().nullable().default(null),
  value: z.union([z.number(), z.string()]).optional(),
  alpha: z.union([z.number(), z.string()]).optional(),
  beta: z.union([z.number(), z.string()]).optional(),
  f: z.number().optional(),
  g: z.number().optional(),
  h: z.number().optional(),
  role: z.enum(["max", "min", "chance"]).optional(),
  pruned: z.boolean().default(false),
  selected: z.boolean().default(false),
});

export const searchTreeSpecSchema = z.object({
  variant: z.enum(["game", "astar"]).default("game"),
  rootId: z.string().nullable().default(null),
  nodes: z.array(searchTreeNodeSchema),
});

export type SearchTreeNode = z.infer<typeof searchTreeNodeSchema>;
export type SearchTreeSpec = z.infer<typeof searchTreeSpecSchema>;

export const searchTreeChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("setValue"),
    nodeId: z.string().min(1),
    value: z.union([z.number(), z.string()]).optional(),
    alpha: z.union([z.number(), z.string()]).optional(),
    beta: z.union([z.number(), z.string()]).optional(),
    f: z.number().optional(),
  }),
  z.object({
    action: z.literal("prune"),
    nodeId: z.string().min(1),
  }),
  z.object({
    action: z.literal("selectBest"),
    nodeId: z.string().min(1),
  }),
]);

export type SearchTreeChange = z.infer<typeof searchTreeChangeSchema>;

export function computeSearchTreeLayout(spec: SearchTreeSpec): {
  positions: Record<string, { node: SearchTreeNode; x: number; y: number }>;
  width: number;
  height: number;
} {
  const childrenByParent = new Map<string | null, SearchTreeNode[]>();
  for (const node of spec.nodes) {
    const list = childrenByParent.get(node.parentId) ?? [];
    list.push(node);
    childrenByParent.set(node.parentId, list);
  }

  const rootId = spec.rootId ?? spec.nodes.find((n) => n.parentId === null)?.id ?? null;
  const positions: Record<string, { node: SearchTreeNode; x: number; y: number }> = {};
  if (!rootId) return { positions, width: 520, height: 220 };

  const nodeMap = new Map(spec.nodes.map((n) => [n.id, n]));
  let leafIndex = 0;
  let maxDepth = 0;

  function layout(nodeId: string, depth: number): number {
    const node = nodeMap.get(nodeId);
    if (!node) return 0;
    maxDepth = Math.max(maxDepth, depth);
    const children = childrenByParent.get(nodeId) ?? [];
    const y = 48 + depth * 80;
    let x: number;
    if (children.length === 0) {
      x = 56 + leafIndex * 88;
      leafIndex += 1;
    } else {
      const childXs = children.map((child) => layout(child.id, depth + 1));
      x = (childXs[0]! + childXs[childXs.length - 1]!) / 2;
    }
    positions[nodeId] = { node, x, y };
    return x;
  }

  layout(rootId, 0);
  const width = Math.max(520, Math.ceil((Math.max(1, leafIndex) * 88 + 48) / 8) * 8);
  const height = Math.max(224, Math.ceil(((maxDepth + 1) * 80 + 48) / 8) * 8);
  return { positions, width, height };
}

export function applySearchTreeChange(rawSpec: unknown, rawChange: unknown): SearchTreeSpec {
  const spec = searchTreeSpecSchema.parse(rawSpec);
  const change = searchTreeChangeSchema.parse(rawChange);

  switch (change.action) {
    case "setValue":
      return {
        ...spec,
        nodes: spec.nodes.map((n) =>
          n.id === change.nodeId
            ? {
                ...n,
                value: change.value !== undefined ? change.value : n.value,
                alpha: change.alpha !== undefined ? change.alpha : n.alpha,
                beta: change.beta !== undefined ? change.beta : n.beta,
                f: change.f !== undefined ? change.f : n.f,
              }
            : n,
        ),
      };

    case "prune": {
      const prunedIds = new Set<string>([change.nodeId]);
      let added = true;
      while (added) {
        added = false;
        for (const n of spec.nodes) {
          if (n.parentId && prunedIds.has(n.parentId) && !prunedIds.has(n.id)) {
            prunedIds.add(n.id);
            added = true;
          }
        }
      }
      return {
        ...spec,
        nodes: spec.nodes.map((n) => (prunedIds.has(n.id) ? { ...n, pruned: true } : n)),
      };
    }

    case "selectBest": {
      const selectedIds = new Set<string>();
      const byId = new Map(spec.nodes.map((n) => [n.id, n]));
      let curr: SearchTreeNode | undefined = byId.get(change.nodeId);
      while (curr) {
        selectedIds.add(curr.id);
        curr = curr.parentId ? byId.get(curr.parentId) : undefined;
      }
      return {
        ...spec,
        nodes: spec.nodes.map((n) => ({
          ...n,
          selected: selectedIds.has(n.id),
        })),
      };
    }
  }
}
