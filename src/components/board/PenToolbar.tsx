"use client";

import { useState } from "react";
import { Eraser, Palette, Pen, PencilLine, Redo2, Type, Undo2, X } from "lucide-react";
import { STUDENT_INK_COLORS, useStrokeStore } from "@/store/stroke-store";
import { cn } from "@/lib/utils";

export function PenToolbar() {
  const activeTool = useStrokeStore((s) => s.activeTool);
  const activeColor = useStrokeStore((s) => s.activeColor);
  const freeDraw = useStrokeStore((s) => s.freeDraw);
  const pastCount = useStrokeStore((s) => s.past.length);
  const futureCount = useStrokeStore((s) => s.future.length);
  const setTool = useStrokeStore((s) => s.setTool);
  const setColor = useStrokeStore((s) => s.setColor);
  const toggleFreeDraw = useStrokeStore((s) => s.toggleFreeDraw);
  const undo = useStrokeStore((s) => s.undo);
  const redo = useStrokeStore((s) => s.redo);

  const [showColors, setShowColors] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toolButtons = (
    <>
      <button
        type="button"
        onClick={() => setTool("pen")}
        aria-label="Pen tool"
        aria-pressed={activeTool === "pen"}
        className={cn(
          "flex size-10 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
          activeTool === "pen"
            ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
            : "text-[var(--text)] hover:bg-[var(--accent)]",
        )}
      >
        <Pen className="size-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => setTool("eraser")}
        aria-label="Eraser tool"
        aria-pressed={activeTool === "eraser"}
        className={cn(
          "flex size-10 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
          activeTool === "eraser"
            ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
            : "text-[var(--text)] hover:bg-[var(--accent)]",
        )}
      >
        <Eraser className="size-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => setTool("text")}
        aria-label="Typed answer tool"
        aria-pressed={activeTool === "text"}
        className={cn(
          "flex size-10 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
          activeTool === "text"
            ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
            : "text-[var(--text)] hover:bg-[var(--accent)]",
        )}
      >
        <Type className="size-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={toggleFreeDraw}
        aria-label="Toggle free-draw mode"
        aria-pressed={freeDraw}
        title={freeDraw ? "Free-draw enabled" : "Enable free-draw anywhere"}
        className={cn(
          "flex size-10 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
          freeDraw
            ? "bg-[var(--accent-lime)]/25 text-[var(--accent-lime)] ring-1 ring-[var(--accent-lime)]"
            : "text-[var(--text)] hover:bg-[var(--accent)]",
        )}
      >
        <PencilLine className="size-4" aria-hidden="true" />
      </button>

      <div className="my-0.5 h-px w-6 bg-[var(--chrome-border)]" aria-hidden="true" />

      <button
        type="button"
        onClick={undo}
        disabled={pastCount === 0}
        aria-label="Undo last stroke"
        className="flex size-10 items-center justify-center rounded-full text-[var(--text)] transition-colors hover:bg-[var(--accent)] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
      >
        <Undo2 className="size-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={redo}
        disabled={futureCount === 0}
        aria-label="Redo stroke"
        className="flex size-10 items-center justify-center rounded-full text-[var(--text)] transition-colors hover:bg-[var(--accent)] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
      >
        <Redo2 className="size-4" aria-hidden="true" />
      </button>

      <div className="my-0.5 h-px w-6 bg-[var(--chrome-border)]" aria-hidden="true" />

      <div className="relative">
        <button
          type="button"
          onClick={() => setShowColors((prev) => !prev)}
          aria-label="Ink color"
          aria-expanded={showColors}
          className="flex size-10 items-center justify-center rounded-full text-[var(--text)] transition-colors hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
        >
          <span
            className="flex size-5 items-center justify-center rounded-full border-2 border-[var(--text)]"
            style={{ backgroundColor: activeColor }}
          >
            <Palette className="sr-only" aria-hidden="true" />
          </span>
        </button>

        {showColors && (
          <div
            role="group"
            aria-label="Select ink color"
            className="absolute top-0 left-13 z-30 flex items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 py-2"
          >
            {STUDENT_INK_COLORS.map((color) => (
              <button
                key={color.id}
                type="button"
                onClick={() => {
                  setColor(color.hex);
                  setShowColors(false);
                }}
                aria-label={color.label}
                aria-pressed={activeColor === color.hex}
                className={cn(
                  "size-6 rounded-full border transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
                  activeColor === color.hex
                    ? "border-[var(--accent-lime)] ring-2 ring-[var(--accent-lime)]"
                    : "border-[var(--chrome-border)]",
                )}
                style={{ backgroundColor: color.hex }}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );

  return (
    <>
      {/* Tablet & Desktop floating vertical toolbar */}
      <div
        role="toolbar"
        aria-label="Whiteboard pen tools"
        className="fixed top-1/2 left-4 z-20 hidden -translate-y-1/2 flex-col items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)]/95 p-1.5 backdrop-blur md:flex"
      >
        {toolButtons}
      </div>

      {/* Mobile collapsible FAB placed top-left below header, clear of bottom dock & subtitles */}
      <div className="fixed top-24 left-3 z-20 flex flex-col items-start gap-2 md:hidden">
        <button
          type="button"
          onClick={() => {
            setMobileOpen((prev) => !prev);
            setShowColors(false);
          }}
          aria-label={mobileOpen ? "Close pen tools" : "Open pen tools"}
          aria-expanded={mobileOpen}
          className="flex size-11 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)]/95 text-[var(--accent-lime)] backdrop-blur focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
        >
          {mobileOpen ? (
            <X className="size-5" aria-hidden="true" />
          ) : (
            <Pen className="size-5" aria-hidden="true" />
          )}
        </button>

        {mobileOpen && (
          <div
            role="toolbar"
            aria-label="Whiteboard pen tools"
            className="flex flex-col items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)]/95 p-1.5 backdrop-blur"
          >
            {toolButtons}
          </div>
        )}
      </div>
    </>
  );
}
