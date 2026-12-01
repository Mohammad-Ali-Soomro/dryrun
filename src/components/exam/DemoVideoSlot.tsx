"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Pause, Play, RotateCcw, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface DemoScene {
  atSec: number;
  label: string;
  boardLine: string;
  distB: string;
  distC: string;
  distD: string;
  settled: string[];
  showStudentTry: boolean;
  showRedCheck: boolean;
  urdu: string;
  roman: string;
}

const DEMO_DURATION_SEC = 20;

const DEMO_SCENES: DemoScene[] = [
  {
    atSec: 0,
    label: "1. Initialize graph & distances",
    boardLine: "Start at A: dist[A] = 0, dist[B,C,D] = ∞",
    distB: "∞",
    distC: "∞",
    distD: "∞",
    settled: ["A"],
    showStudentTry: false,
    showRedCheck: false,
    urdu: "آئیے A سے Dijkstra شروع کرتے ہیں — dist[A] = 0 رکھیں۔",
    roman: "Aaiye A se Dijkstra shuru karte hain — dist[A] = 0 rakhein.",
  },
  {
    atSec: 5,
    label: "2. Relax edges from A",
    boardLine: "A → B (w=2), A → C (w=5) ⇒ dist[B] = 2, dist[C] = 5",
    distB: "2",
    distC: "5",
    distD: "∞",
    settled: ["A"],
    showStudentTry: false,
    showRedCheck: false,
    urdu: "A کے neighbors relax کریں: B تک 2 اور C تک 5 ملتا ہے۔",
    roman: "A ke neighbors relax karein: B tak 2 aur C tak 5 milta hai.",
  },
  {
    atSec: 10,
    label: "3. Student tries relaxing B → C",
    boardLine: "Your turn: What is new dist[C] through B (w=1)?",
    distB: "2",
    distC: "5 → ?",
    distD: "6",
    settled: ["A", "B"],
    showStudentTry: true,
    showRedCheck: true,
    urdu: "اب آپ بتائیں: B کے راستے C کا نیا distance کیا ہو گا؟",
    roman: "Ab aap batayein: B ke raaste C ka naya distance kya ho ga?",
  },
  {
    atSec: 15,
    label: "4. Verified & Finalized (3 marks)",
    boardLine: "dist[C] = min(5, 2 + 1) = 3  ✓ Exact trace match!",
    distB: "2",
    distC: "3",
    distD: "5",
    settled: ["A", "B", "C", "D"],
    showStudentTry: false,
    showRedCheck: false,
    urdu: "بالکل درست! dist[C] = 3 اور final path ready ہے۔",
    roman: "Bilkul durust! dist[C] = 3 aur final path ready hai.",
  },
];

export function DemoVideoSlot() {
  const [playing, setPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(5);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setElapsedSec((prev) => {
        if (prev >= DEMO_DURATION_SEC) {
          setPlaying(false);
          return DEMO_DURATION_SEC;
        }
        return Number((prev + 0.5).toFixed(1));
      });
    }, 500);
    return () => clearInterval(timer);
  }, [playing]);

  let activeScene = DEMO_SCENES[0]!;
  for (const scene of DEMO_SCENES) {
    if (elapsedSec >= scene.atSec) {
      activeScene = scene;
    }
  }

  return (
    <section
      aria-label="20 second product walkthrough demo"
      data-testid="demo-video-slot"
      className="overflow-hidden rounded-[16px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] shadow-2xl"
    >
      {/* Video / Interactive Walkthrough Stage */}
      <div className="relative bg-[var(--paper)] p-4 text-[var(--student-ink)] sm:p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage: "radial-gradient(#E6E2D6 1.25px, transparent 1.25px)",
            backgroundSize: "20px 20px",
          }}
        />

        <div className="relative z-10 flex items-center justify-between gap-2 border-b border-[#E6E2D6] pb-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1F3A8A]/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#1F3A8A]">
            <Sparkles className="size-3" aria-hidden="true" />
            20s Demo Walkthrough · Dijkstra (10 marks)
          </span>
          <span className="font-mono text-[11px] font-semibold text-[#475569]">
            {activeScene.label}
          </span>
        </div>

        {/* Mini whiteboard diagram */}
        <div className="relative z-10 mt-3 grid gap-3 sm:grid-cols-5 sm:items-center">
          <div className="sm:col-span-3">
            <svg
              viewBox="0 0 320 130"
              role="img"
              aria-label="Animated Dijkstra shortest path graph preview"
              className="h-auto w-full rounded-[10px] border border-[#E6E2D6] bg-white/80 p-1"
            >
              <line x1="48" y1="65" x2="145" y2="28" stroke="#64748B" strokeWidth="2" />
              <line x1="48" y1="65" x2="145" y2="102" stroke="#64748B" strokeWidth="2" />
              <line x1="145" y1="28" x2="145" y2="102" stroke="#1F3A8A" strokeWidth="2.2" />
              <line x1="145" y1="28" x2="262" y2="65" stroke="#64748B" strokeWidth="2" />
              <line x1="145" y1="102" x2="262" y2="65" stroke="#16A34A" strokeWidth="2.2" />

              <text x="88" y="38" fontSize="11" fill="#1E293B" fontWeight="600">
                2
              </text>
              <text x="88" y="96" fontSize="11" fill="#1E293B" fontWeight="600">
                5
              </text>
              <text x="154" y="69" fontSize="11" fill="#1F3A8A" fontWeight="700">
                1
              </text>
              <text x="205" y="39" fontSize="11" fill="#1E293B" fontWeight="600">
                4
              </text>
              <text x="205" y="96" fontSize="11" fill="#16A34A" fontWeight="700">
                2
              </text>

              {/* Nodes */}
              <circle
                cx="48"
                cy="65"
                r="17"
                fill={activeScene.settled.includes("A") ? "#DCFCE7" : "#FFFFFF"}
                stroke="#1F3A8A"
                strokeWidth="2.5"
              />
              <text x="48" y="69" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0F172A">
                A:0
              </text>

              <circle
                cx="145"
                cy="28"
                r="17"
                fill={activeScene.settled.includes("B") ? "#DCFCE7" : "#FEF3C7"}
                stroke="#1F3A8A"
                strokeWidth="2.5"
              />
              <text
                x="145"
                y="32"
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#0F172A"
              >
                B:{activeScene.distB}
              </text>

              <circle
                cx="145"
                cy="102"
                r="17"
                fill={activeScene.settled.includes("C") ? "#DCFCE7" : "#FFFFFF"}
                stroke={activeScene.showRedCheck ? "#DC2626" : "#1F3A8A"}
                strokeWidth="2.5"
              />
              <text
                x="145"
                y="106"
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="#0F172A"
              >
                C:{activeScene.distC}
              </text>

              <circle
                cx="262"
                cy="65"
                r="17"
                fill={activeScene.settled.includes("D") ? "#DCFCE7" : "#FFFFFF"}
                stroke="#1F3A8A"
                strokeWidth="2.5"
              />
              <text
                x="262"
                y="69"
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#0F172A"
              >
                D:{activeScene.distD}
              </text>
            </svg>
          </div>

          <div className="space-y-2 text-left sm:col-span-2">
            <p className="rounded-[10px] border border-[#E6E2D6] bg-white px-3 py-2 font-mono text-[11px] font-semibold text-[#1F3A8A]">
              {activeScene.boardLine}
            </p>
            {activeScene.showStudentTry && (
              <div className="rounded-[10px] border border-dashed border-[#DC2626] bg-[#FEF2F2] px-3 py-1.5 font-mono text-[11px] text-[#991B1B]">
                Student pencil input: &ldquo;2 + 1 = 3&rdquo;
              </div>
            )}
            <Link
              href="/session/dijkstra-dry-run"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0F1115] px-3.5 py-1.5 text-xs font-semibold text-[#C6F432] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              Try this interactively →
            </Link>
          </div>
        </div>
      </div>

      {/* Synced Captions + 20s Scrubber Controls */}
      <div className="space-y-2 border-t border-[var(--chrome-border)] bg-[var(--chrome)]/95 px-4 py-3">
        <div className="flex flex-col gap-0.5 text-left sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p className="text-xs text-[#CBD5E1]">{activeScene.roman}</p>
          <p dir="rtl" lang="ur" className="urdu-subtitle text-right text-sm text-[var(--text)]">
            {activeScene.urdu}
          </p>
        </div>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              if (elapsedSec >= DEMO_DURATION_SEC) setElapsedSec(0);
              setPlaying((p) => !p);
            }}
            aria-label={playing ? "Pause 20 second demo" : "Play 20 second demo"}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-3 text-xs font-semibold text-[var(--chrome)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
          >
            {playing ? (
              <>
                <Pause className="size-3.5" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="size-3.5" aria-hidden="true" />
                Play 20s Demo
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setElapsedSec(0);
            }}
            aria-label="Restart 20 second demo"
            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)] hover:border-[var(--accent-lime)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </button>

          <input
            type="range"
            min={0}
            max={DEMO_DURATION_SEC}
            step={0.5}
            value={elapsedSec}
            aria-label="20 second demo timeline scrubber"
            onChange={(e) => {
              setPlaying(false);
              setElapsedSec(Number(e.target.value));
            }}
            className={cn("h-1.5 flex-1 cursor-pointer accent-[var(--accent-lime)]")}
          />

          <span className="shrink-0 font-mono text-[11px] text-[var(--muted-ink)]">
            00:{String(Math.floor(elapsedSec)).padStart(2, "0")} / 00:20
          </span>
        </div>
      </div>
    </section>
  );
}
