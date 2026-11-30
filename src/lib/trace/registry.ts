import { BATCH_A_ENGINES } from "./batch-a";
import { BATCH_B_ENGINES } from "./batch-b";
import { BATCH_C_ENGINES } from "./batch-c";
import type { Trace, TraceEngine } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ALL_TRACE_ENGINES: TraceEngine<any>[] = [
  ...BATCH_A_ENGINES,
  ...BATCH_B_ENGINES,
  ...BATCH_C_ENGINES,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ENGINE_MAP = new Map<string, TraceEngine<any>>(
  ALL_TRACE_ENGINES.map((engine) => [engine.name, engine]),
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getTraceEngine(name: string): TraceEngine<any> | undefined {
  return ENGINE_MAP.get(name);
}

export function listTraceEngines() {
  return ALL_TRACE_ENGINES;
}

export function runTrace(name: string, input: unknown): Trace {
  const engine = ENGINE_MAP.get(name);
  if (!engine) {
    throw new Error(`Unknown trace algorithm: ${name}`);
  }
  const validated = engine.inputSchema.parse(input);
  return engine.run(validated);
}
