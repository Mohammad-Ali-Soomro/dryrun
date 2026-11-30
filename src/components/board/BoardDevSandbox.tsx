"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  Eraser,
  FastForward,
  Pen,
  PencilLine,
  Play,
  Redo2,
  RotateCcw,
  Type,
  Undo2,
  Zap,
} from "lucide-react";
import { Board } from "@/components/board/Board";
import { TracePlayer } from "@/components/board/TracePlayer";
import { TypedAnswerBox } from "@/components/board/TypedAnswerBox";
import { DryRunLogo } from "@/components/ui/DryRunLogo";
import { captureStudentWork, type CapturedStudentWork } from "@/lib/board/capture";
import { DIAGRAM_DEMO_PRESETS } from "@/lib/board/diagrams/demos";
import { parseBoardOps } from "@/lib/board/ops";
import { createStoreBoardQueue, useBoardStore } from "@/store/board-store";
import { STUDENT_INK_COLORS, useStrokeStore } from "@/store/stroke-store";
import { cn } from "@/lib/utils";

const INITIAL_PRESET = DIAGRAM_DEMO_PRESETS[0]!;

export function BoardDevSandbox() {
  const [sandboxTab, setSandboxTab] = useState<"trace" | "json">("trace");
  const [activePresetId, setActivePresetId] = useState(INITIAL_PRESET.id);
  const [jsonText, setJsonText] = useState(() => JSON.stringify(INITIAL_PRESET.ops, null, 2));
  const [error, setError] = useState<string | null>(null);
  const [captured, setCaptured] = useState<CapturedStudentWork | null>(null);

  const ops = useBoardStore((s) => s.ops);
  const blocks = useBoardStore((s) => s.blocks);
  const annotations = useBoardStore((s) => s.annotations);
  const isPlaying = useBoardStore((s) => s.isPlaying);
  const activeOpId = useBoardStore((s) => s.activeOpId);

  const strokes = useStrokeStore((s) => s.strokes);
  const activeTool = useStrokeStore((s) => s.activeTool);
  const activeColor = useStrokeStore((s) => s.activeColor);
  const freeDraw = useStrokeStore((s) => s.freeDraw);
  const pastCount = useStrokeStore((s) => s.past.length);
  const futureCount = useStrokeStore((s) => s.future.length);
  const typedFallbackOpen = useStrokeStore((s) => s.typedFallbackOpen);
  const setTool = useStrokeStore((s) => s.setTool);
  const setColor = useStrokeStore((s) => s.setColor);
  const toggleFreeDraw = useStrokeStore((s) => s.toggleFreeDraw);
  const setTypedFallbackOpen = useStrokeStore((s) => s.setTypedFallbackOpen);
  const undo = useStrokeStore((s) => s.undo);
  const redo = useStrokeStore((s) => s.redo);
  const resetStrokes = useStrokeStore((s) => s.reset);

  const queueRef = useRef<ReturnType<typeof createStoreBoardQueue> | null>(null);

  if (!queueRef.current) {
    queueRef.current = createStoreBoardQueue();
  }

  useEffect(() => {
    const queue = queueRef.current;
    return () => {
      queue?.reset();
      resetStrokes();
    };
  }, [resetStrokes]);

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
    setCaptured(null);
    queueRef.current?.reset();
    resetStrokes();
  }

  function handleApplyInstant() {
    const validated = parseInput();
    if (!validated || !queueRef.current) {
      return;
    }
    queueRef.current.applyInstant(validated);
  }

  function handleSelectPreset(presetId: string) {
    const preset = DIAGRAM_DEMO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setError(null);
    setJsonText(JSON.stringify(preset.ops, null, 2));
    queueRef.current?.reset();
    queueRef.current?.enqueueMany(preset.ops);
  }

  function handleCapture() {
    setCaptured(captureStudentWork());
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--chrome)] text-[var(--text)]">
      <header className="sticky top-0 z-30 border-b border-[var(--chrome-border)] bg-[var(--chrome)]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-3 sm:px-6">
          <div className="flex items-center gap-3">
            <DryRunLogo compact />
            <h1 className="text-sm font-semibold text-[var(--text)] sm:text-base">
              Board Engine Sandbox
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 py-1 font-mono text-xs text-[#A0A8B8] sm:inline-flex">
              {isPlaying ? `Playing ${activeOpId ?? ""}` : "Idle"} · {ops.length} ops ·{" "}
              {blocks.length} blocks · {annotations.length} ann · {strokes.length} strokes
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

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 px-3 py-4 sm:px-6 sm:py-6 lg:grid-cols-[420px_minmax(0,1fr)] lg:gap-6">
        {/* Controls + Trace Player / JSON Ops */}
        <section
          aria-label="BoardOp JSON controls"
          className="flex flex-col gap-3 rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-3.5 sm:p-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto"
        >
          <div
            role="tablist"
            aria-label="Sandbox mode"
            className="grid grid-cols-2 gap-1 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sandboxTab === "trace"}
              onClick={() => setSandboxTab("trace")}
              className={cn(
                "rounded-full py-1.5 text-xs font-semibold transition-colors",
                sandboxTab === "trace"
                  ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                  : "text-[#A0A8B8] hover:text-[var(--text)]",
              )}
            >
              Trace Player
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sandboxTab === "json"}
              onClick={() => setSandboxTab("json")}
              className={cn(
                "rounded-full py-1.5 text-xs font-semibold transition-colors",
                sandboxTab === "json"
                  ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                  : "text-[#A0A8B8] hover:text-[var(--text)]",
              )}
            >
              JSON &amp; Demos
            </button>
          </div>

          {sandboxTab === "trace" && queueRef.current ? (
            <TracePlayer queue={queueRef.current} isPlaying={isPlaying} />
          ) : (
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
          )}

          {/* Student Drawing & Capture Controls */}
          <div className="rounded-[12px] border border-[var(--chrome-border)] bg-[var(--chrome)]/70 p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text)]">Student ink layer</span>
              <button
                type="button"
                onClick={toggleFreeDraw}
                aria-pressed={freeDraw}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
                  freeDraw
                    ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                    : "border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)]",
                )}
              >
                <PencilLine className="size-3" aria-hidden="true" />
                Free draw {freeDraw ? "ON" : "OFF"}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTool("pen")}
                aria-pressed={activeTool === "pen"}
                aria-label="Pen tool"
                className={cn(
                  "inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium",
                  activeTool === "pen"
                    ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                    : "border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)]",
                )}
              >
                <Pen className="size-3" aria-hidden="true" />
                Pen
              </button>

              <button
                type="button"
                onClick={() => setTool("eraser")}
                aria-pressed={activeTool === "eraser"}
                aria-label="Eraser tool"
                className={cn(
                  "inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium",
                  activeTool === "eraser"
                    ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                    : "border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)]",
                )}
              >
                <Eraser className="size-3" aria-hidden="true" />
                Eraser
              </button>

              <button
                type="button"
                onClick={() => setTypedFallbackOpen(!typedFallbackOpen)}
                aria-pressed={typedFallbackOpen}
                className={cn(
                  "inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium",
                  typedFallbackOpen
                    ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                    : "border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)]",
                )}
              >
                <Type className="size-3" aria-hidden="true" />
                Type
              </button>

              <button
                type="button"
                onClick={undo}
                disabled={pastCount === 0}
                aria-label="Undo stroke"
                className="flex size-8 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)] disabled:opacity-40"
              >
                <Undo2 className="size-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={redo}
                disabled={futureCount === 0}
                aria-label="Redo stroke"
                className="flex size-8 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)] disabled:opacity-40"
              >
                <Redo2 className="size-3.5" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-1 pl-1">
                {STUDENT_INK_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColor(c.hex)}
                    aria-label={c.label}
                    aria-pressed={activeColor === c.hex}
                    className={cn(
                      "size-5 rounded-full border",
                      activeColor === c.hex
                        ? "border-[var(--accent-lime)] ring-2 ring-[var(--accent-lime)]"
                        : "border-[var(--chrome-border)]",
                    )}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={handleCapture}
                className="ml-auto inline-flex h-8 items-center gap-1 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-2.5 text-xs font-semibold text-[var(--accent-lime)] hover:border-[var(--accent-lime)]/70"
              >
                <Camera className="size-3" aria-hidden="true" />
                Capture
              </button>
            </div>
          </div>

          {typedFallbackOpen && <TypedAnswerBox />}

          {captured && (
            <div className="rounded-[12px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-2.5 text-xs">
              <p className="font-semibold text-[var(--text)]">Captured student work</p>
              <p className="mt-1 font-mono text-[#A0A8B8]">
                typedText: {captured.typedText ? JSON.stringify(captured.typedText) : "(empty)"}
              </p>
              {captured.pngBase64 ? (
                <div className="mt-2 overflow-hidden rounded-[8px] border border-[var(--chrome-border)] bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`data:image/png;base64,${captured.pngBase64}`}
                    alt="Captured student strokes preview"
                    className="max-h-36 w-auto object-contain"
                  />
                </div>
              ) : (
                <p className="mt-1 font-mono text-[#A0A8B8]">pngBase64: (no strokes)</p>
              )}
            </div>
          )}

          {sandboxTab === "json" && (
            <>
              {/* 10 Diagram Mini Demos */}
              <div>
                <p className="mb-2 text-xs font-semibold text-[var(--text)]">
                  Lesson &amp; diagram demos
                </p>
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Diagram demo presets"
                >
                  {DIAGRAM_DEMO_PRESETS.map((preset) => {
                    const active = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        aria-pressed={active}
                        className={cn(
                          "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
                          active
                            ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                            : "border border-[var(--chrome-border)] bg-[var(--chrome)] text-[var(--text)] hover:border-[var(--accent-lime)]/70",
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-[#A0A8B8]">
                <label htmlFor="board-ops-json" className="font-semibold text-[var(--text)]">
                  BoardOp[] JSON
                </label>
                <span className="font-mono">
                  {parsedCount !== null ? `${parsedCount} valid ops` : "Invalid JSON"}
                </span>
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
                rows={10}
                className="min-h-[160px] w-full flex-1 resize-y rounded-[12px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3 font-mono text-xs leading-relaxed text-[var(--text)] focus-visible:border-[var(--accent-lime)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
              />
            </>
          )}

          <p className="font-mono text-[11px] text-[#A0A8B8] sm:hidden">
            {isPlaying ? `Playing ${activeOpId ?? ""}` : "Idle"} · {ops.length} ops ·{" "}
            {blocks.length} blocks · {strokes.length} strokes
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
