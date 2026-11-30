"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FastForward, Play, RotateCcw, Sparkles, Zap } from "lucide-react";
import { Board } from "@/components/board/Board";
import { DryRunLogo } from "@/components/ui/DryRunLogo";
import { parseBoardOps } from "@/lib/board/ops";
import { QUICKSORT_LOMUTO_SAMPLE } from "@/lib/board/sample-lesson";
import { createStoreBoardQueue, useBoardStore } from "@/store/board-store";

const INITIAL_JSON = JSON.stringify(QUICKSORT_LOMUTO_SAMPLE, null, 2);

export function BoardDevSandbox() {
  const [jsonText, setJsonText] = useState(INITIAL_JSON);
  const [error, setError] = useState<string | null>(null);

  const ops = useBoardStore((s) => s.ops);
  const blocks = useBoardStore((s) => s.blocks);
  const annotations = useBoardStore((s) => s.annotations);
  const isPlaying = useBoardStore((s) => s.isPlaying);
  const activeOpId = useBoardStore((s) => s.activeOpId);

  const queueRef = useRef<ReturnType<typeof createStoreBoardQueue> | null>(null);

  if (!queueRef.current) {
    queueRef.current = createStoreBoardQueue();
  }

  useEffect(() => {
    const queue = queueRef.current;
    return () => {
      queue?.reset();
    };
  }, []);

  const parsedCount = useMemo(() => {
    try {
      const raw = JSON.parse(jsonText);
      return parseBoardOps(raw).length;
    } catch {
      return null;
    }
  }, [jsonText]);

  function parseInput() {
    try {
      const raw = JSON.parse(jsonText);
      const validated = parseBoardOps(raw);
      setError(null);
      return validated;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid BoardOp JSON");
      return null;
    }
  }

  function handlePlay() {
    const validated = parseInput();
    if (!validated || !queueRef.current) {
      return;
    }
    queueRef.current.reset();
    queueRef.current.enqueueMany(validated);
  }

  function handleSkip() {
    queueRef.current?.skipToEnd();
  }

  function handleReset() {
    setError(null);
    queueRef.current?.reset();
  }

  function handleApplyInstant() {
    const validated = parseInput();
    if (!validated || !queueRef.current) {
      return;
    }
    queueRef.current.applyInstant(validated);
  }

  function handleLoadSample() {
    setError(null);
    setJsonText(INITIAL_JSON);
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--chrome)] text-[var(--text)]">
      <header className="sticky top-0 z-30 border-b border-[var(--chrome-border)] bg-[var(--chrome)]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-3 sm:px-6">
          <div className="flex items-center gap-3">
            <DryRunLogo compact />
            <div>
              <h1 className="text-sm font-semibold text-[var(--text)] sm:text-base">
                Board Engine Sandbox
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 py-1 font-mono text-xs text-[#A0A8B8] sm:inline-flex">
              {isPlaying ? `Playing ${activeOpId ?? ""}` : "Idle"} · {ops.length} ops ·{" "}
              {blocks.length} blocks · {annotations.length} ann
            </span>

            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Home
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 px-3 py-4 sm:px-6 sm:py-6 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-6">
        {/* Controls + JSON Ops Input */}
        <section
          aria-label="BoardOp JSON controls"
          className="flex flex-col gap-3 rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-3.5 sm:p-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6.5rem)]"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePlay}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 text-xs font-semibold text-[var(--chrome)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              <Play className="size-3.5" aria-hidden="true" />
              Play
            </button>

            <button
              type="button"
              onClick={handleSkip}
              disabled={!isPlaying}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              <FastForward className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
              Skip
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset
            </button>

            <button
              type="button"
              onClick={handleApplyInstant}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              <Zap className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
              Apply instant
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-[#A0A8B8]">
            <label htmlFor="board-ops-json" className="font-semibold text-[var(--text)]">
              BoardOp[] JSON
            </label>
            <div className="flex items-center gap-2">
              <span className="font-mono">
                {parsedCount !== null ? `${parsedCount} valid ops` : "Invalid JSON"}
              </span>
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--chrome-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-lime)] hover:bg-[var(--chrome)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
              >
                <Sparkles className="size-3" aria-hidden="true" />
                QuickSort sample
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[10px] border border-[var(--wrong)] bg-[#281215] px-3 py-2 font-mono text-xs text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          <textarea
            id="board-ops-json"
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            spellCheck={false}
            rows={14}
            className="min-h-[240px] w-full flex-1 resize-y rounded-[12px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3 font-mono text-xs leading-relaxed text-[var(--text)] focus-visible:border-[var(--accent-lime)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
          />

          <p className="font-mono text-[11px] text-[#A0A8B8] sm:hidden">
            {isPlaying ? `Playing ${activeOpId ?? ""}` : "Idle"} · {ops.length} ops ·{" "}
            {blocks.length} blocks
          </p>
        </section>

        {/* Live Paper Board */}
        <div className="min-w-0">
          <Board connectStore />
        </div>
      </main>
    </div>
  );
}
