import { z } from "zod";

export const stackQueueItemSchema = z.object({
  id: z.string().min(1),
  value: z.union([z.string(), z.number()]),
  highlight: z.boolean().optional(),
});

export const stackQueueSpecSchema = z.object({
  variant: z.enum(["stack", "queue", "deque"]).default("stack"),
  items: z.array(stackQueueItemSchema),
  label: z.string().optional(),
  lastOp: z.string().optional(),
});

export type StackQueueSpec = z.infer<typeof stackQueueSpecSchema>;

export const stackQueueChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("push"),
    id: z.string().min(1).optional(),
    value: z.union([z.string(), z.number()]),
  }),
  z.object({
    action: z.literal("pop"),
  }),
  z.object({
    action: z.literal("enqueue"),
    id: z.string().min(1).optional(),
    value: z.union([z.string(), z.number()]),
    side: z.enum(["back", "front"]).optional(),
  }),
  z.object({
    action: z.literal("dequeue"),
    side: z.enum(["front", "back"]).optional(),
  }),
]);

export type StackQueueChange = z.infer<typeof stackQueueChangeSchema>;

export function applyStackQueueChange(rawSpec: unknown, rawChange: unknown): StackQueueSpec {
  const spec = stackQueueSpecSchema.parse(rawSpec);
  const change = stackQueueChangeSchema.parse(rawChange);
  const items = spec.items.map((item) => ({ ...item, highlight: false }));

  switch (change.action) {
    case "push": {
      const id = change.id ?? `sq-${items.length}-${String(change.value)}`;
      items.push({ id, value: change.value, highlight: true });
      return { ...spec, items, lastOp: `push(${change.value})` };
    }
    case "pop": {
      const popped = items.pop();
      return {
        ...spec,
        items,
        lastOp: popped ? `pop() -> ${popped.value}` : "pop() (empty)",
      };
    }
    case "enqueue": {
      const id = change.id ?? `sq-${items.length}-${String(change.value)}`;
      if (change.side === "front") {
        items.unshift({ id, value: change.value, highlight: true });
        return { ...spec, items, lastOp: `pushFront(${change.value})` };
      }
      items.push({ id, value: change.value, highlight: true });
      return { ...spec, items, lastOp: `enqueue(${change.value})` };
    }
    case "dequeue": {
      if (change.side === "back") {
        const removed = items.pop();
        return {
          ...spec,
          items,
          lastOp: removed ? `popBack() -> ${removed.value}` : "popBack() (empty)",
        };
      }
      const removed = items.shift();
      return {
        ...spec,
        items,
        lastOp: removed ? `dequeue() -> ${removed.value}` : "dequeue() (empty)",
      };
    }
  }
}
