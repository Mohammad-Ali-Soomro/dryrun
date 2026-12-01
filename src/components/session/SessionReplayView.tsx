"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, Pause, Play, RotateCcw } from "lucide-react";
import { Board } from "@/components/board/Board";
import { SubtitleBar } from "@/components/session/SubtitleBar";
import type { SubtitleLanguage } from "@/lib/curriculum/mock-data";
import { fetchRemoteSessionById } from "@/lib/supabase/client";
import {
  computeReplayDurationMs,
  createSampleReplaySession,
  formatReplayClock,
  getActiveSubtitleAtTime,
  getOpsUpToTime,
  REPLAY_SPEEDS,
  type ReplaySpeed,
} from "@/lib/supabase/replay";
import type { SavedSessionRecord } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";
import { useBoardStore } from "@/store/board-store";
import { usePersistenceStore } from "@/store/persistence-store";

interface SessionReplayViewProps {
  sessionId: string;
}

export function SessionReplayView({ sessionId }: SessionReplayViewProps) {
  const getLocalSession = usePersistenceStore((s) => s.getSessionById);

  const [record, setRecord] = useState<SavedSessionRecord>(() => {
    const local = getLocalSession(sessionId);
    return local && local.boardOps.length > 0 ? local : createSampleReplaySession(sessionId);
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  const [currentMs, setCurrentMs] = useState(0);
  const [subtitleLang, setSubtitleLang] = useState<SubtitleLanguage>("english");

  const lastTickRef = useRef<number | null>(null);

  // Load saved local or Supabase session if present
  useEffect(() => {
    let cancelled = false;
    const local = getLocalSession(sessionId);
    if (local && local.boardOps.length > 0) {
      setRecord(local);
      return;
    }
    void fetchRemoteSessionById(sessionId).then((remote) => {
      if (!cancelled && remote && remote.boardOps.length > 0) {
        setRecord(remote);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [sessionId, getLocalSession]);

  const durationMs = useMemo(
    () => computeReplayDurationMs(record.boardOps, record.transcript),
    [record.boardOps, record.transcript],
  );

  const visibleOps = useMemo(
    () => getOpsUpToTime(record.boardOps, currentMs),
    [record.boardOps, currentMs],
  );
  const lastAppliedSigRef = useRef<string>("");

  // Apply board ops instantly only when visible op count or session changes
  useEffect(() => {
    const sig = `${record.id}:${visibleOps.length}`;
    if (sig === lastAppliedSigRef.current) return;
    lastAppliedSigRef.current = sig;
    useBoardStore.getState().setReducedMotion(true);
    useBoardStore.getState().applyInstant(visibleOps);
  }, [record.id, visibleOps]);

  // Scrubber playback RAF loop at 1x, 1.5x, 2x speed
  useEffect(() => {
    if (!isPlaying) {
      lastTickRef.current = null;
      return;
    }

    let rafId = 0;
    const step = (now: number) => {
      if (lastTickRef.current === null) {
        lastTickRef.current = now;
      }
      const deltaMs = (now - lastTickRef.current) * speed;
      lastTickRef.current = now;

      setCurrentMs((prev) => {
        const next = prev + deltaMs;
        if (next >= durationMs) {
          setIsPlaying(false);
          return durationMs;
        }
        return next;
      });

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, speed, durationMs]);

  const activeSubtitle = useMemo(
    () => getActiveSubtitleAtTime(record.transcript, currentMs),
    [record.transcript, currentMs],
  );

  const subtitleDisplay = useMemo(
    () => ({
      urdu:
        activeSubtitle?.urdu ||
        "Replay چلانے کے لیے Play دبائیں یا نیچے scrubber کو آگے پیچھے کریں۔",
      roman:
        activeSubtitle?.roman ||
        activeSubtitle?.urdu ||
        "Replay chalane ke liye Play dabayein ya timeline scrubber move karein.",
      english:
        activeSubtitle?.english ||
        activeSubtitle?.roman ||
        "Press Play or scrub the timeline to replay board steps with synced subtitles.",
    }),
    [activeSubtitle],
  );

  function handleScrub(nextMs: number) {
    setCurrentMs(Math.max(0, Math.min(durationMs, nextMs)));
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--chrome)] text-[var(--text)]">
      {/* Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--chrome-border)] px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href={`/session/${sessionId}`}
            aria-label="Back to session"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)] hover:border-[var(--accent-lime)]/60"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <span className="rounded-full bg-[var(--accent-lime)]/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-lime)]">
            Replay · {record.course}
          </span>
          <h1 className="truncate text-sm font-semibold sm:text-base">{record.title}</h1>
        </div>

        <Link
          href="/progress"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-lime)]/60"
        >
          <BarChart3 className="size-3.5 text-[var(--accent-lime)]" />
          Progress
        </Link>
      </header>

      {/* Main Board & Controls */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <main className="flex-1 overflow-y-auto px-2 pt-3 pb-52 sm:px-6 sm:pt-6">
          <Board connectStore enableDrawing={false} reducedMotion />
        </main>

        {/* Bottom Synced Subtitles + Timeline Scrubber Dock */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2.5 px-3 sm:bottom-5">
          <div className="pointer-events-auto w-full max-w-2xl">
            <SubtitleBar
              subtitles={subtitleDisplay}
              language={subtitleLang}
              onLanguageChange={setSubtitleLang}
            />
          </div>

          <section
            aria-label="Session replay timeline controls"
            className="pointer-events-auto w-full max-w-2xl rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)]/95 p-3 backdrop-blur"
          >
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (currentMs >= durationMs) setCurrentMs(0);
                  setIsPlaying((p) => !p);
                }}
                aria-label={isPlaying ? "Pause replay" : "Play replay"}
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-lime)] text-[var(--chrome)]"
              >
                {isPlaying ? (
                  <Pause className="size-4" />
                ) : (
                  <Play className="size-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentMs(0);
                }}
                aria-label="Restart replay"
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] text-[var(--text)]"
              >
                <RotateCcw className="size-3.5" />
              </button>

              <div className="min-w-0 flex-1">
                <input
                  type="range"
                  aria-label="Replay timeline scrubber"
                  min={0}
                  max={durationMs}
                  step={100}
                  value={Math.round(currentMs)}
                  onChange={(e) => handleScrub(Number(e.target.value))}
                  className="w-full accent-[var(--accent-lime)]"
                />
                <div className="mt-0.5 flex justify-between font-mono text-[11px] text-[var(--muted-ink)]">
                  <span data-testid="replay-clock">
                    {formatReplayClock(currentMs)} / {formatReplayClock(durationMs)}
                  </span>
                  <span>
                    {getOpsUpToTime(record.boardOps, currentMs).length} / {record.boardOps.length}{" "}
                    ops
                  </span>
                </div>
              </div>

              <div
                role="group"
                aria-label="Replay playback speed"
                className="inline-flex shrink-0 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] p-0.5"
              >
                {REPLAY_SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpeed(s)}
                    aria-pressed={speed === s}
                    className={cn(
                      "rounded-full px-2.5 py-1 font-mono text-xs font-semibold transition-colors",
                      speed === s
                        ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                        : "text-[var(--muted-ink)] hover:text-[var(--text)]",
                    )}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
