import { z } from "zod";

export const linkedListNodeSchema = z.object({
  id: z.string().min(1),
  value: z.union([z.string(), z.number()]),
  nextId: z.string().nullable().default(null),
  prevId: z.string().nullable().optional(),
  highlight: z.boolean().optional(),
});

export const linkedListPointerSchema = z.object({
  name: z.string().min(1),
  targetId: z.string().nullable(),
});

export const linkedListSpecSchema = z.object({
  variant: z.enum(["singly", "doubly"]).default("singly"),
  nodes: z.array(linkedListNodeSchema),
  pointers: z.array(linkedListPointerSchema).default([]),
});

export type LinkedListSpec = z.infer<typeof linkedListSpecSchema>;

export const linkedListChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("insert"),
    id: z.string().min(1),
    value: z.union([z.string(), z.number()]),
    afterId: z.string().nullable().optional(),
  }),
  z.object({
    action: z.literal("delete"),
    id: z.string().min(1),
  }),
  z.object({
    action: z.literal("reverseLink"),
    nodeId: z.string().min(1),
    newNextId: z.string().nullable(),
    newPrevId: z.string().nullable().optional(),
  }),
  z.object({
    action: z.literal("movePointer"),
    name: z.string().min(1),
    targetId: z.string().nullable(),
  }),
]);

export type LinkedListChange = z.infer<typeof linkedListChangeSchema>;

export function applyLinkedListChange(rawSpec: unknown, rawChange: unknown): LinkedListSpec {
  const spec = linkedListSpecSchema.parse(rawSpec);
  const change = linkedListChangeSchema.parse(rawChange);

  switch (change.action) {
    case "insert": {
      const nodes = spec.nodes.map((n) => ({ ...n }));
      const newNode: z.infer<typeof linkedListNodeSchema> = {
        id: change.id,
        value: change.value,
        nextId: null,
        prevId: spec.variant === "doubly" ? null : undefined,
        highlight: true,
      };

      if (change.afterId === undefined || change.afterId === null) {
        // Insert at head if head pointer exists, else append
        const headPtr = spec.pointers.find((p) => p.name === "head");
        if (change.afterId === null && headPtr) {
          newNode.nextId = headPtr.targetId;
          if (spec.variant === "doubly" && headPtr.targetId) {
            const oldHead = nodes.find((n) => n.id === headPtr.targetId);
            if (oldHead) oldHead.prevId = newNode.id;
          }
          const updatedPointers = spec.pointers.map((p) =>
            p.name === "head" ? { ...p, targetId: newNode.id } : p,
          );
          return { ...spec, nodes: [newNode, ...nodes], pointers: updatedPointers };
        }
        const tail = nodes[nodes.length - 1];
        if (tail) {
          tail.nextId = newNode.id;
          if (spec.variant === "doubly") {
            newNode.prevId = tail.id;
          }
        }
        nodes.push(newNode);
        return { ...spec, nodes };
      }

      const afterIdx = nodes.findIndex((n) => n.id === change.afterId);
      if (afterIdx !== -1) {
        const afterNode = nodes[afterIdx]!;
        newNode.nextId = afterNode.nextId;
        afterNode.nextId = newNode.id;
        if (spec.variant === "doubly") {
          newNode.prevId = afterNode.id;
          if (newNode.nextId) {
            const nextNode = nodes.find((n) => n.id === newNode.nextId);
            if (nextNode) nextNode.prevId = newNode.id;
          }
        }
        nodes.splice(afterIdx + 1, 0, newNode);
      } else {
        nodes.push(newNode);
      }
      return { ...spec, nodes };
    }

    case "delete": {
      const target = spec.nodes.find((n) => n.id === change.id);
      if (!target) {
        return spec;
      }
      const nextAfterTarget = target.nextId;
      const nodes = spec.nodes
        .filter((n) => n.id !== change.id)
        .map((n) => {
          const updated = { ...n };
          if (updated.nextId === change.id) {
            updated.nextId = nextAfterTarget;
          }
          if (spec.variant === "doubly" && updated.prevId === change.id) {
            updated.prevId = target.prevId ?? null;
          }
          return updated;
        });

      const pointers = spec.pointers.map((p) =>
        p.targetId === change.id ? { ...p, targetId: nextAfterTarget } : p,
      );
      return { ...spec, nodes, pointers };
    }

    case "reverseLink": {
      const nodes = spec.nodes.map((n) => {
        if (n.id !== change.nodeId) return n;
        return {
          ...n,
          nextId: change.newNextId,
          prevId:
            change.newPrevId !== undefined
              ? change.newPrevId
              : spec.variant === "doubly"
                ? n.nextId
                : n.prevId,
          highlight: true,
        };
      });
      return { ...spec, nodes };
    }

    case "movePointer": {
      const exists = spec.pointers.some((p) => p.name === change.name);
      const pointers = exists
        ? spec.pointers.map((p) =>
            p.name === change.name ? { ...p, targetId: change.targetId } : p,
          )
        : [...spec.pointers, { name: change.name, targetId: change.targetId }];
      return { ...spec, pointers };
    }
  }
}
