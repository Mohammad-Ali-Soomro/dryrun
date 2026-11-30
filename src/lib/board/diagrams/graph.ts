import { z } from "zod";

export const graphNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  distance: z.union([z.string(), z.number()]).optional(),
  state: z.enum(["unvisited", "queued", "visited"]).default("unvisited"),
});

export const graphEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  weight: z.number().optional(),
  state: z.enum(["default", "tree", "rejected", "relaxed"]).default("default"),
  oldDistLabel: z.string().optional(),
});

export const graphSpecSchema = z.object({
  nodes: z.array(graphNodeSchema),
  edges: z.array(graphEdgeSchema),
  directed: z.boolean().default(true),
  layout: z.enum(["circular", "force"]).default("circular"),
});

export type GraphSpec = z.infer<typeof graphSpecSchema>;

export const graphChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("visit"),
    nodeId: z.string().min(1),
  }),
  z.object({
    action: z.literal("enqueue"),
    nodeId: z.string().min(1),
  }),
  z.object({
    action: z.literal("relaxEdge"),
    from: z.string().min(1),
    to: z.string().min(1),
    oldDist: z.union([z.string(), z.number()]),
    newDist: z.union([z.string(), z.number()]),
    targetNodeId: z.string().optional(),
  }),
  z.object({
    action: z.literal("markEdge"),
    from: z.string().min(1),
    to: z.string().min(1),
    status: z.enum(["tree", "rejected", "default"]),
  }),
  z.object({
    action: z.literal("setLabel"),
    nodeId: z.string().min(1),
    label: z.string().optional(),
    distance: z.union([z.string(), z.number()]).optional(),
  }),
]);

export type GraphChange = z.infer<typeof graphChangeSchema>;

export function computeGraphPositions(
  spec: GraphSpec,
  width = 560,
  height = 280,
): Record<string, { x: number; y: number }> {
  const n = spec.nodes.length;
  const cx = width / 2;
  const cy = height / 2;
  const rx = Math.max(80, width * 0.34);
  const ry = Math.max(64, height * 0.34);

  const pos: Record<string, { x: number; y: number }> = {};
  spec.nodes.forEach((node, idx) => {
    if (typeof node.x === "number" && typeof node.y === "number") {
      pos[node.id] = { x: node.x, y: node.y };
      return;
    }
    const angle = (idx / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
    pos[node.id] = {
      x: Math.round((cx + Math.cos(angle) * rx) / 8) * 8,
      y: Math.round((cy + Math.sin(angle) * ry) / 8) * 8,
    };
  });

  if (spec.layout === "force" && n > 2) {
    // Deterministic lightweight spring-repulsion relaxation
    for (let iter = 0; iter < 30; iter++) {
      const disp: Record<string, { dx: number; dy: number }> = {};
      for (const node of spec.nodes) disp[node.id] = { dx: 0, dy: 0 };

      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = spec.nodes[i]!;
          const b = spec.nodes[j]!;
          const pa = pos[a.id]!;
          const pb = pos[b.id]!;
          const dx = pa.x - pb.x;
          const dy = pa.y - pb.y;
          const dist = Math.max(24, Math.hypot(dx, dy));
          const rep = 900 / (dist * dist);
          disp[a.id]!.dx += (dx / dist) * rep;
          disp[a.id]!.dy += (dy / dist) * rep;
          disp[b.id]!.dx -= (dx / dist) * rep;
          disp[b.id]!.dy -= (dy / dist) * rep;
        }
      }

      for (const edge of spec.edges) {
        const pa = pos[edge.from];
        const pb = pos[edge.to];
        if (!pa || !pb) continue;
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const attract = (dist - 120) * 0.04;
        disp[edge.from]!.dx += (dx / dist) * attract;
        disp[edge.from]!.dy += (dy / dist) * attract;
        disp[edge.to]!.dx -= (dx / dist) * attract;
        disp[edge.to]!.dy -= (dy / dist) * attract;
      }

      for (const node of spec.nodes) {
        if (typeof node.x === "number" && typeof node.y === "number") continue;
        const p = pos[node.id]!;
        const d = disp[node.id]!;
        p.x = Math.max(56, Math.min(width - 56, p.x + d.dx));
        p.y = Math.max(48, Math.min(height - 48, p.y + d.dy));
      }
    }
  }

  return pos;
}

export function applyGraphChange(rawSpec: unknown, rawChange: unknown): GraphSpec {
  const spec = graphSpecSchema.parse(rawSpec);
  const change = graphChangeSchema.parse(rawChange);

  switch (change.action) {
    case "visit":
      return {
        ...spec,
        nodes: spec.nodes.map((n) => (n.id === change.nodeId ? { ...n, state: "visited" } : n)),
      };

    case "enqueue":
      return {
        ...spec,
        nodes: spec.nodes.map((n) => (n.id === change.nodeId ? { ...n, state: "queued" } : n)),
      };

    case "relaxEdge": {
      const targetId = change.targetNodeId ?? change.to;
      return {
        ...spec,
        nodes: spec.nodes.map((n) =>
          n.id === targetId ? { ...n, distance: change.newDist, state: "queued" } : n,
        ),
        edges: spec.edges.map((e) =>
          e.from === change.from && e.to === change.to
            ? {
                ...e,
                state: "relaxed",
                oldDistLabel: `${change.oldDist} → ${change.newDist}`,
              }
            : e,
        ),
      };
    }

    case "markEdge":
      return {
        ...spec,
        edges: spec.edges.map((e) =>
          (e.from === change.from && e.to === change.to) ||
          (!spec.directed && e.from === change.to && e.to === change.from)
            ? { ...e, state: change.status }
            : e,
        ),
      };

    case "setLabel":
      return {
        ...spec,
        nodes: spec.nodes.map((n) =>
          n.id === change.nodeId
            ? {
                ...n,
                label: change.label !== undefined ? change.label : n.label,
                distance: change.distance !== undefined ? change.distance : n.distance,
              }
            : n,
        ),
      };
  }
}
