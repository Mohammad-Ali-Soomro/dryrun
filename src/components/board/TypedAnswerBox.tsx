"use client";

import { useRef } from "react";
import { Keyboard, X } from "lucide-react";
import { useSessionStore } from "@/store/session-store";
import { useStrokeStore } from "@/store/stroke-store";

const MATH_SYMBOLS: { label: string; insert: string; cursorOffset?: number }[] = [
  { label: "O()", insert: "O()", cursorOffset: 2 },
  { label: "Θ()", insert: "Θ()", cursorOffset: 2 },
  { label: "Ω()", insert: "Ω()", cursorOffset: 2 },
  { label: "∑", insert: "∑" },
  { label: "π", insert: "π" },
  { label: "→", insert: "→" },
  { label: "↔", insert: "↔" },
  { label: "≤", insert: "≤" },
  { label: "≥", insert: "≥" },
  { label: "≠", insert: "≠" },
  { label: "∞", insert: "∞" },
  { label: "ᵢ", insert: "ᵢ" },
  { label: "ⱼ", insert: "ⱼ" },
  { label: "ₙ", insert: "ₙ" },
  { label: "²", insert: "²" },
];

export function TypedAnswerBox({ className }: { className?: string }) {
  const typedAnswer = useStrokeStore((s) => s.typedAnswer);
  const setTypedAnswer = useStrokeStore((s) => s.setTypedAnswer);
  const setTypedFallbackOpen = useStrokeStore((s) => s.setTypedFallbackOpen);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  function insertSymbol(insert: string, cursorOffset?: number) {
    const el = textareaRef.current;
    if (!el) {
      setTypedAnswer(typedAnswer + insert);
      return;
    }

    const start = el.selectionStart ?? typedAnswer.length;
    const end = el.selectionEnd ?? typedAnswer.length;
    const nextValue = typedAnswer.slice(0, start) + insert + typedAnswer.slice(end);
    setTypedAnswer(nextValue);

    const nextCursor = start + (cursorOffset ?? insert.length);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCursor, nextCursor);
    });
  }

  return (
    <section
      aria-label="Typed answer fallback"
      className={
        className ??
        "rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-3 text-[var(--text)]"
      }
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Keyboard className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
          <label htmlFor="typed-answer-textarea" className="text-xs font-semibold">
            Typed answer fallback
          </label>
        </div>
        <button
          type="button"
          onClick={() => setTypedFallbackOpen(false)}
          aria-label="Close typed answer panel"
          className="flex size-7 items-center justify-center rounded-full border border-[var(--chrome-border)] text-[#A0A8B8] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Symbol toolbar */}
      <div
        role="toolbar"
        aria-label="Insert CS and math symbols"
        className="mb-2 flex flex-wrap gap-1"
      >
        {MATH_SYMBOLS.map((sym) => (
          <button
            key={sym.label}
            type="button"
            onClick={() => insertSymbol(sym.insert, sym.cursorOffset)}
            className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
          >
            {sym.label}
          </button>
        ))}
      </div>

      <textarea
        ref={textareaRef}
        id="typed-answer-textarea"
        rows={3}
        value={typedAnswer}
        onChange={(e) => {
          setTypedAnswer(e.target.value);
          useSessionStore.getState().notifyStudentWriting();
        }}
        placeholder="Type your step or complexity here (e.g. O(n log n), i → j)..."
        className="w-full resize-y rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 py-2 font-mono text-xs text-[var(--text)] placeholder:text-[var(--muted-ink)] focus-visible:border-[var(--accent-lime)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)] sm:text-sm"
      />
    </section>
  );
}
