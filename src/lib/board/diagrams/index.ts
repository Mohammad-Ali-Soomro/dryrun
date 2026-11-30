import { z } from "zod";
import { applyArrayChange, arrayChangeSchema, arraySpecSchema, normalizeArraySpec } from "./array";
import { applyAutomatonChange, automatonChangeSchema, automatonSpecSchema } from "./automaton";
import { applyCallStackChange, callStackChangeSchema, callStackSpecSchema } from "./call-stack";
import { applyGraphChange, graphChangeSchema, graphSpecSchema } from "./graph";
import { applyLinkedListChange, linkedListChangeSchema, linkedListSpecSchema } from "./linked-list";
import { applyNeuralNetChange, neuralNetChangeSchema, neuralNetSpecSchema } from "./neural-net";
import { applySearchTreeChange, searchTreeChangeSchema, searchTreeSpecSchema } from "./search-tree";
import { applyStackQueueChange, stackQueueChangeSchema, stackQueueSpecSchema } from "./stack-queue";
import { applyTableChange, tableChangeSchema, tableSpecSchema } from "./table";
import { applyTreeChange, treeChangeSchema, treeSpecSchema } from "./tree";

export const DIAGRAM_TYPES = [
  "array",
  "linkedList",
  "tree",
  "graph",
  "stackQueue",
  "table",
  "automaton",
  "callStack",
  "searchTree",
  "neuralNet",
] as const;

export const diagramTypeSchema = z.enum(DIAGRAM_TYPES);
export type DiagramType = z.infer<typeof diagramTypeSchema>;

export function isDiagramType(value: string): value is DiagramType {
  return (DIAGRAM_TYPES as readonly string[]).includes(value);
}

const SPEC_PARSERS: Record<DiagramType, (raw: unknown) => Record<string, unknown>> = {
  array: (raw) => normalizeArraySpec(raw),
  linkedList: (raw) => linkedListSpecSchema.parse(raw),
  tree: (raw) => treeSpecSchema.parse(raw),
  graph: (raw) => graphSpecSchema.parse(raw),
  stackQueue: (raw) => stackQueueSpecSchema.parse(raw),
  table: (raw) => tableSpecSchema.parse(raw),
  automaton: (raw) => automatonSpecSchema.parse(raw),
  callStack: (raw) => callStackSpecSchema.parse(raw),
  searchTree: (raw) => searchTreeSpecSchema.parse(raw),
  neuralNet: (raw) => neuralNetSpecSchema.parse(raw),
};

const CHANGE_PARSERS: Record<DiagramType, (raw: unknown) => Record<string, unknown>> = {
  array: (raw) => arrayChangeSchema.parse(raw),
  linkedList: (raw) => linkedListChangeSchema.parse(raw),
  tree: (raw) => treeChangeSchema.parse(raw),
  graph: (raw) => graphChangeSchema.parse(raw),
  stackQueue: (raw) => stackQueueChangeSchema.parse(raw),
  table: (raw) => tableChangeSchema.parse(raw),
  automaton: (raw) => automatonChangeSchema.parse(raw),
  callStack: (raw) => callStackChangeSchema.parse(raw),
  searchTree: (raw) => searchTreeChangeSchema.parse(raw),
  neuralNet: (raw) => neuralNetChangeSchema.parse(raw),
};

const REDUCERS: Record<DiagramType, (spec: unknown, change: unknown) => Record<string, unknown>> = {
  array: (s, c) => applyArrayChange(s, c),
  linkedList: (s, c) => applyLinkedListChange(s, c),
  tree: (s, c) => applyTreeChange(s, c),
  graph: (s, c) => applyGraphChange(s, c),
  stackQueue: (s, c) => applyStackQueueChange(s, c),
  table: (s, c) => applyTableChange(s, c),
  automaton: (s, c) => applyAutomatonChange(s, c),
  callStack: (s, c) => applyCallStackChange(s, c),
  searchTree: (s, c) => applySearchTreeChange(s, c),
  neuralNet: (s, c) => applyNeuralNetChange(s, c),
};

export function parseDiagramSpec(type: string, rawSpec: unknown): Record<string, unknown> {
  if (!isDiagramType(type)) {
    throw new Error(`Unsupported diagram type: ${type}`);
  }
  return SPEC_PARSERS[type](rawSpec);
}

export function parseDiagramChange(type: string, rawChange: unknown): Record<string, unknown> {
  if (!isDiagramType(type)) {
    throw new Error(`Unsupported diagram type: ${type}`);
  }
  return CHANGE_PARSERS[type](rawChange);
}

export function applyDiagramChange(
  type: string,
  rawSpec: unknown,
  rawChange: unknown,
): Record<string, unknown> {
  if (!isDiagramType(type)) {
    throw new Error(`Unsupported diagram type: ${type}`);
  }
  return REDUCERS[type](rawSpec, rawChange);
}

export {
  arraySpecSchema,
  arrayChangeSchema,
  applyArrayChange,
  linkedListSpecSchema,
  linkedListChangeSchema,
  applyLinkedListChange,
  treeSpecSchema,
  treeChangeSchema,
  applyTreeChange,
  graphSpecSchema,
  graphChangeSchema,
  applyGraphChange,
  stackQueueSpecSchema,
  stackQueueChangeSchema,
  applyStackQueueChange,
  tableSpecSchema,
  tableChangeSchema,
  applyTableChange,
  automatonSpecSchema,
  automatonChangeSchema,
  applyAutomatonChange,
  callStackSpecSchema,
  callStackChangeSchema,
  applyCallStackChange,
  searchTreeSpecSchema,
  searchTreeChangeSchema,
  applySearchTreeChange,
  neuralNetSpecSchema,
  neuralNetChangeSchema,
  applyNeuralNetChange,
};
