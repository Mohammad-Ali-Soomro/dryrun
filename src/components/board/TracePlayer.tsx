"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, FastForward, Play, RotateCcw, Zap } from "lucide-react";
import type { BoardQueue } from "@/lib/board/queue";
import { traceToBoardOps } from "@/lib/trace/board-bridge";
import { getTraceEngine, listTraceEngines, runTrace } from "@/lib/trace/registry";
import type { Trace } from "@/lib/trace/types";

interface TracePlayerProps {
  queue: BoardQueue;
  isPlaying: boolean;
}

export function TracePlayer({ queue, isPlaying }: TracePlayerProps) {
  const engines = useMemo(() => listTraceEngines(), []);
  const [selectedName, setSelectedName] = useState<string>(engines[0]?.name ?? "bubbleSort");
  const [inputJson, setInputJson] = useState<string>(() =>
    JSON.stringify(engines[0]?.defaultInput ?? {}, null, 2),
  );
  const [trace, setTrace] = useState<Trace | null>(null);
  const [frameIndex, setFrameIndex] = useState<number>(-1);
  const [error, setError] = useState<string | null>(null);

  const grouped = useMemo(() => {
    return {
      A: engines.filter((e) => e.batch === "A"),
      B: engines.filter((e) => e.batch === "B"),
      C: engines.filter((e) => e.batch === "C"),
    };
  }, [engines]);

  function handleSelectAlgorithm(name: string) {
    const engine = getTraceEngine(name);
    if (!engine) return;
    setSelectedName(name);
    setInputJson(JSON.stringify(engine.defaultInput, null, 2));
    setError(null);
    setTrace(null);
    setFrameIndex(-1);
    queue.reset();
  }

  function computeTrace(): Trace | null {
    try {
      const parsed = JSON.parse(inputJson);
      const nextTrace = runTrace(selectedName, parsed);
      setError(null);
      setTrace(nextTrace);
      return nextTrace;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid algorithm input");
      return null;
    }
  }

  function handlePlayAll() {
    const nextTrace = computeTrace();
    if (!nextTrace) return;
    setFrameIndex(nextTrace.frames.length - 1);
    queue.reset();
    queue.enqueueMany(traceToBoardOps(nextTrace));
  }

  function handleApplyInstantAll() {
    const nextTrace = computeTrace();
    if (!nextTrace) return;
    const lastIdx = nextTrace.frames.length - 1;
    setFrameIndex(lastIdx);
    queue.applyInstant(traceToBoardOps(nextTrace));
  }

  function handleStepTo(nextIndex: number) {
    const activeTrace = trace ?? computeTrace();
    if (!activeTrace || activeTrace.frames.length === 0) return;
    const clamped = Math.max(-1, Math.min(activeTrace.frames.length - 1, nextIndex));
    setFrameIndex(clamped);
    if (clamped < 0) {
      queue.applyInstant(traceToBoardOps(activeTrace, -1));
    } else {
      queue.applyInstant(traceToBoardOps(activeTrace, clamped));
    }
  }

  function handleReset() {
    setError(null);
    setFrameIndex(-1);
    queue.reset();
  }

  const activeFrame =
    trace && frameIndex >= 0 && frameIndex < trace.frames.length ? trace.frames[frameIndex] : null;

  return (
    <div className="flex flex-col gap-3">
      <div>
        <label
          htmlFor="trace-algorithm-select"
          className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
        >
          Algorithm ({engines.length} engines)
        </label>
        <select
          id="trace-algorithm-select"
          value={selectedName}
          onChange={(e) => handleSelectAlgorithm(e.target.value)}
          className="h-10 w-full rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3.5 text-xs font-medium text-[var(--text)] focus-visible:border-[var(--accent-lime)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
        >
          <optgroup label="Batch A — DSA & Algorithms">
            {grouped.A.map((e) => (
              <option key={e.name} value={e.name}>
                [{e.category}] {e.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Batch B — OS, DB, Networks, Theory, HW">
            {grouped.B.map((e) => (
              <option key={e.name} value={e.name}>
                [{e.category}] {e.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Batch C — AI & Machine Learning">
            {grouped.C.map((e) => (
              <option key={e.name} value={e.name}>
                [{e.category}] {e.label}
              </option>
            ))}
          </optgroup>
        </select>
      </div>

      {/* Transport Controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handlePlayAll}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-3.5 text-xs font-semibold text-[var(--chrome)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
        >
          <Play className="size-3.5" aria-hidden="true" />
          Play trace
        </button>

        <button
          type="button"
          onClick={handleApplyInstantAll}
          className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-lime)]/70"
        >
          <Zap className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
          Instant
        </button>

        <button
          type="button"
          onClick={() => queue.skipToEnd()}
          disabled={!isPlaying}
          aria-label="Skip trace animation"
          className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 text-xs font-semibold text-[var(--text)] disabled:opacity-40"
        >
          <FastForward className="size-3.5" aria-hidden="true" />
          Skip
        </button>

        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset trace"
          className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 text-xs font-semibold text-[var(--text)]"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>

      {/* Frame Stepper */}
      <div className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--chrome-border)] bg-[var(--chrome)]/80 px-3 py-2">
        <button
          type="button"
          onClick={() => handleStepTo(frameIndex - 1)}
          disabled={!trace || frameIndex <= -1}
          aria-label="Previous frame"
          className="flex size-8 items-center justify-center rounded-full border border-[var(--chrome-border)] text-[var(--text)] disabled:opacity-40"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>

        <span className="font-mono text-xs text-[var(--text)]">
          {trace ? `Frame ${frameIndex + 1} / ${trace.frames.length}` : "Ready to run"}
        </span>

        <button
          type="button"
          onClick={() => handleStepTo(frameIndex + 1)}
          disabled={Boolean(trace && frameIndex >= trace.frames.length - 1)}
          aria-label="Next frame"
          className="flex size-8 items-center justify-center rounded-full border border-[var(--chrome-border)] text-[var(--text)] disabled:opacity-40"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>

      {activeFrame && (
        <div className="rounded-[12px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-2.5 text-xs">
          <p className="font-semibold text-[var(--accent-lime)]">
            {activeFrame.id}
            {activeFrame.pseudocodeLine ? ` · line ${activeFrame.pseudocodeLine}` : ""}
          </p>
          <p className="mt-1 leading-relaxed text-[var(--text)]">{activeFrame.explanation}</p>
        </div>
      )}

      {trace && (
        <div className="rounded-[12px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-2.5 text-xs">
          <p className="font-semibold text-[var(--text)]">Result</p>
          <pre className="mt-1 max-h-24 overflow-auto font-mono text-[11px] text-[#A0A8B8]">
            {JSON.stringify(trace.result, null, 2)}
          </pre>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[10px] border border-[var(--wrong)] bg-[#281215] px-3 py-2 font-mono text-xs text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="trace-input-json"
          className="mb-1 block text-xs font-semibold text-[var(--text)]"
        >
          Input JSON (zod validated)
        </label>
        <textarea
          id="trace-input-json"
          rows={7}
          value={inputJson}
          onChange={(e) => setInputJson(e.target.value)}
          spellCheck={false}
          className="w-full resize-y rounded-[12px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-2.5 font-mono text-xs text-[var(--text)] focus-visible:border-[var(--accent-lime)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
        />
      </div>
    </div>
  );
}
