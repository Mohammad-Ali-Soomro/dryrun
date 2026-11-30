import type { z } from "zod";
import type { DiagramType } from "@/lib/board/diagrams";

export type DiagramChange = Record<string, unknown> & { action: string };

export interface Frame {
  id: string;
  explanation: string;
  pseudocodeLine?: number;
  state: Record<string, unknown>;
  boardChanges: DiagramChange[];
}

export interface TraceInitialDiagram {
  id: string;
  type: DiagramType;
  spec: Record<string, unknown>;
}

export interface Trace {
  algorithm: string;
  title: string;
  input: unknown;
  initialDiagram: TraceInitialDiagram;
  code?: { language: string; code: string };
  frames: Frame[];
  result: unknown;
}

export interface TraceEngine<TInput = unknown> {
  name: string;
  label: string;
  batch: "A" | "B" | "C";
  category: string;
  inputSchema: z.ZodType<TInput>;
  defaultInput: TInput;
  run: (input: TInput) => Trace;
}
