"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Mic,
  Pause,
  Play,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

const LESSON_STEPS = [
  {
    title: "Start with the knowns",
    message:
      "Let’s find the shortest path from A. We’ll keep the current best distance beside each node.",
    line: "dist[A] = 0 · all others = ∞",
    values: ["0", "∞", "∞", "∞"],
    active: 0,
    detail: "First, set our starting point.",
  },
  {
    title: "Follow the cheaper route",
    message:
      "From A, we can reach B in 2 and C in 5. B is the closest unvisited node, so we’ll explore it next.",
    line: "dist[B] = min(∞, 0 + 2) = 2",
    values: ["0", "2", "5", "∞"],
    active: 1,
    detail: "A → B costs 2. Now check B’s edges.",
  },
  {
    title: "Your turn: relax the edge",
    message: "From B to C, the edge costs 1. Is that route shorter than the current distance of 5?",
    line: "dist[C] = min(5, 2 + 1) = ?",
    values: ["0", "2", "5?", "6"],
    active: 2,
    detail: "Try the calculation before we reveal it.",
  },
  {
    title: "Check your reasoning",
    message:
      "Exactly. The route through B costs 3, which improves on 5. We’ve updated C’s distance.",
    line: "dist[C] = min(5, 2 + 1) = 3 ✓",
    values: ["0", "2", "3", "5"],
    active: 3,
    detail: "Nice work. The shorter route is A → B → C.",
  },
];

export function LearningDemo() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const reduceMotion = useReducedMotion();
  const current = LESSON_STEPS[step]!;

  useEffect(() => {
    if (!playing || reduceMotion) return;
    const timer = window.setTimeout(() => {
      setStep((value) => {
        if (value >= LESSON_STEPS.length - 1) {
          setPlaying(false);
          return value;
        }
        return value + 1;
      });
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [playing, step, reduceMotion]);

  function togglePlay() {
    if (step === LESSON_STEPS.length - 1) setStep(0);
    setPlaying((value) => !value);
  }

  function moveTo(next: number) {
    setPlaying(false);
    setStep(Math.max(0, Math.min(LESSON_STEPS.length - 1, next)));
  }

  return (
    <div className="overflow-hidden rounded-[24px] border border-[#dfe5d9] bg-white shadow-[0_28px_80px_rgba(35,56,36,0.13)]">
      <div className="flex h-12 items-center justify-between border-b border-[#e8ece5] bg-[#fbfcf9] px-4 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-[#e8f1dc] text-[#5a7c3b]">
            <Sparkles className="size-3.5" />
          </div>
          <span className="text-xs font-semibold text-[#39483b]">DryRun learning room</span>
          <span className="hidden rounded-full bg-[#edf5e6] px-2 py-0.5 text-[10px] font-medium text-[#67854b] sm:inline">
            Sample lesson
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-[#8a968b]">
          <span className="size-1.5 rounded-full bg-[#88b65a]" /> Guided practice
        </div>
      </div>

      <div className="grid min-h-[380px] md:grid-cols-[minmax(0,1fr)_250px] lg:min-h-[420px] lg:grid-cols-[minmax(0,1fr)_290px]">
        <div className="relative flex min-h-[300px] flex-col overflow-hidden bg-[#fffefa] p-4 sm:p-6">
          <div
            className="pointer-events-none absolute inset-0 opacity-65"
            style={{
              backgroundImage: "radial-gradient(#e7e8dd 1px, transparent 1px)",
              backgroundSize: "22px 22px",
            }}
          />
          <div className="relative flex items-center justify-between">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a9588]">
                Algorithms · 4 steps
              </div>
              <div className="mt-1 text-sm font-semibold text-[#2c3d31]">
                Dijkstra’s shortest path
              </div>
            </div>
            <div className="flex gap-1.5" aria-label={`Step ${step + 1} of ${LESSON_STEPS.length}`}>
              {LESSON_STEPS.map((item, index) => (
                <span
                  key={item.title}
                  className={cn(
                    "h-1.5 w-5 rounded-full transition-colors",
                    index <= step ? "bg-[#84a95d]" : "bg-[#e4e8df]",
                  )}
                />
              ))}
            </div>
          </div>

          <div className="relative mt-4 flex flex-1 flex-col justify-center rounded-2xl border border-[#e9e9df] bg-white/90 px-3 py-2 sm:px-5">
            <svg
              viewBox="0 0 460 200"
              role="img"
              aria-label="A four-node weighted graph showing the shortest path from A"
              className="mx-auto h-auto w-full max-w-[440px] overflow-visible"
            >
              <defs>
                <marker
                  id="arrow-muted"
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0,0 L6,3 L0,6" fill="#aeb9ac" />
                </marker>
              </defs>
              <g fill="none" stroke="#b8c1b5" strokeWidth="2.5" strokeLinecap="round">
                <path d="M85 99 L195 44" markerEnd="url(#arrow-muted)" />
                <path d="M85 101 L195 156" markerEnd="url(#arrow-muted)" />
                <path d="M218 52 L218 148" markerEnd="url(#arrow-muted)" />
                <path d="M239 47 L352 98" markerEnd="url(#arrow-muted)" />
                <path d="M239 153 L352 102" markerEnd="url(#arrow-muted)" />
              </g>
              <g fontFamily="ui-monospace,monospace" fontSize="13" fontWeight="600" fill="#657267">
                <text x="132" y="58">
                  2
                </text>
                <text x="132" y="150">
                  5
                </text>
                <text x="230" y="104">
                  1
                </text>
                <text x="296" y="58">
                  4
                </text>
                <text x="296" y="151">
                  2
                </text>
              </g>
              <motion.path
                d={
                  step >= 2
                    ? "M75 99 L203 47 L218 56 L218 144"
                    : step >= 1
                      ? "M75 99 L203 47"
                      : "M75 99"
                }
                fill="none"
                stroke="#668e46"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={false}
                animate={{ pathLength: 1, opacity: step === 0 ? 0.3 : 0.95 }}
                transition={{ duration: reduceMotion ? 0 : 0.7, ease: "easeInOut" }}
              />
              {[
                { x: 64, y: 100, name: "A" },
                { x: 218, y: 40, name: "B" },
                { x: 218, y: 160, name: "C" },
                { x: 370, y: 100, name: "D" },
              ].map((node, index) => (
                <g key={node.name}>
                  <motion.circle
                    cx={node.x}
                    cy={node.y}
                    r="25"
                    initial={false}
                    animate={{
                      fill: index <= current.active ? "#edf5e6" : "#fffefa",
                      stroke: index === current.active ? "#668e46" : "#b8c4b6",
                      scale: index === current.active ? 1.06 : 1,
                    }}
                    transition={{ duration: reduceMotion ? 0 : 0.28 }}
                    strokeWidth="2.5"
                  />
                  <text
                    x={node.x}
                    y={node.y - 2}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#27342a"
                  >
                    {node.name}
                  </text>
                  <motion.text
                    x={node.x}
                    y={node.y + 12}
                    textAnchor="middle"
                    fontFamily="ui-monospace,monospace"
                    fontSize="9"
                    fontWeight="600"
                    fill="#617360"
                    key={`${node.name}-${current.values[index]}`}
                    initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    {current.values[index]}
                  </motion.text>
                </g>
              ))}
            </svg>

            <AnimatePresence mode="wait">
              <motion.div
                key={current.line}
                initial={reduceMotion ? false : { opacity: 0, y: 7 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -5 }}
                transition={{ duration: 0.24 }}
                className="mx-auto mt-1 rounded-xl bg-[#f1f5eb] px-4 py-2 font-mono text-[11px] font-semibold text-[#49633c] sm:text-sm"
              >
                {current.line}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="relative mt-3 flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-xs text-[#778377]">{current.title}</span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => moveTo(step - 1)}
                aria-label="Previous lesson step"
                className="flex size-8 items-center justify-center rounded-full border border-[#e0e7dd] text-[#687668] transition hover:bg-[#f3f6ef] disabled:opacity-40"
                disabled={step === 0}
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={playing ? "Pause sample lesson" : "Play sample lesson"}
                className="flex h-8 items-center gap-1.5 rounded-full bg-[#a9d937] px-3 text-[11px] font-semibold text-[#213019] transition hover:bg-[#b6e44b]"
              >
                {playing ? <Pause className="size-3" /> : <Play className="size-3 fill-current" />}
                {playing ? "Pause" : step === LESSON_STEPS.length - 1 ? "Replay" : "Play"}
              </button>
              <button
                type="button"
                onClick={() => moveTo(step + 1)}
                aria-label="Next lesson step"
                className="flex size-8 items-center justify-center rounded-full border border-[#e0e7dd] text-[#687668] transition hover:bg-[#f3f6ef] disabled:opacity-40"
                disabled={step === LESSON_STEPS.length - 1}
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        </div>

        <aside
          aria-label="Tutor conversation preview"
          className="flex flex-col border-t border-[#e8ece5] bg-[#fbfcf9] p-4 sm:p-5 md:border-l md:border-t-0"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-full bg-[#e8f1dc] text-[#567b39]">
              <Sparkles className="size-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[#354337]">Your tutor</div>
              <div className="text-[10px] text-[#8b968b]">Speaking in English</div>
            </div>
            <div className="ml-auto flex items-center gap-0.5" aria-hidden="true">
              {[7, 12, 5, 14, 8].map((height, i) => (
                <motion.span
                  key={i}
                  className="w-0.5 rounded-full bg-[#84a95d]"
                  animate={playing && !reduceMotion ? { height: [4, height, 4] } : { height: 4 }}
                  transition={{
                    duration: 0.55,
                    repeat: playing && !reduceMotion ? Infinity : 0,
                    delay: i * 0.08,
                  }}
                />
              ))}
            </div>
          </div>

          <div className="mt-5 flex-1 space-y-3">
            <div className="max-w-[95%] rounded-2xl rounded-tl-md border border-[#e8ece5] bg-white px-3.5 py-3 text-xs leading-[1.65] text-[#58675b] shadow-[0_2px_8px_rgba(31,47,32,0.03)]">
              <AnimatePresence mode="wait">
                <motion.span
                  key={current.message}
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={reduceMotion ? undefined : { opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  {current.message}
                </motion.span>
              </AnimatePresence>
            </div>
            {step === 2 ? (
              <div className="rounded-2xl border border-dashed border-[#9ab17e] bg-[#f4f8ee] px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#658146]">
                  <CircleHelp className="size-3.5" /> Your turn
                </div>
                <p className="mt-1.5 text-xs leading-5 text-[#465640]">
                  What should the new distance to C be?
                </p>
                <div className="mt-2 flex gap-1.5">
                  <span className="rounded-full bg-white px-2.5 py-1 font-mono text-[10px] text-[#738071]">
                    Try 3
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-1 font-mono text-[10px] text-[#738071]">
                    Ask for a hint
                  </span>
                </div>
              </div>
            ) : step === 3 ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#d9e8cd] bg-[#f4f8ee] px-3 py-2 text-[11px] font-medium text-[#57743f]">
                <Check className="size-3.5" /> {current.detail}
              </div>
            ) : (
              <div className="ml-8 rounded-2xl rounded-tr-md bg-[#eef2e9] px-3.5 py-2.5 text-xs text-[#60705f]">
                {current.detail}
              </div>
            )}
          </div>

          <div className="mt-4 rounded-xl border border-[#e5e9e1] bg-white p-2.5">
            <div className="flex items-center gap-2 rounded-lg bg-[#f7f8f4] px-3 py-2 text-[10px] text-[#98a197]">
              <span>Ask a question…</span>
              <div className="ml-auto flex size-6 items-center justify-center rounded-full bg-[#a9d937] text-[#2c3b22]">
                <Mic className="size-3.5" />
              </div>
            </div>
            <div className="mt-2 text-center text-[9px] text-[#a0aaa0]">
              Ask out loud or type whenever you get stuck
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
