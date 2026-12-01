"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Cpu,
  Mic,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Terminal,
  Volume2,
} from "lucide-react";
import { Board } from "@/components/board/Board";
import { SubtitleBar } from "@/components/session/SubtitleBar";
import { VoiceDock } from "@/components/session/VoiceDock";
import type { LessonPlan, ProblemSpec } from "@/lib/gemini/schemas";
import {
  AVAILABLE_CALM_MALE_VOICES,
  DEFAULT_SILENCE_DURATION_MS,
  type LiveVoiceName,
} from "@/lib/live/config";
import { getSharedLiveSession } from "@/lib/live/LiveSession";
import { getSharedPacedBoard } from "@/lib/live/paced-board";
import type { TryFrequencySetting } from "@/lib/live/prompt";
import { openPracticeTryStep } from "@/lib/live/practice-actions";
import { LIVE_TOOL_DECLARATIONS } from "@/lib/live/tools";
import { frameToBoardOps, traceInitToBoardOps } from "@/lib/trace/board-bridge";
import { getTraceEngine, runTrace } from "@/lib/trace/registry";
import { cn } from "@/lib/utils";
import { useLiveStore } from "@/store/live-store";
import { useSessionStore } from "@/store/session-store";

export function LiveDevPanel() {
  const [textInput, setTextInput] = useState("Dijkstra samjhao");
  const [examMode, setExamMode] = useState(true);
  const [tryFrequency, setTryFrequency] = useState<TryFrequencySetting>("key_steps");

  const status = useLiveStore((s) => s.status);
  const voiceName = useLiveStore((s) => s.voiceName);
  const model = useLiveStore((s) => s.model);
  const micLevel = useLiveStore((s) => s.micLevel);
  const outputLevel = useLiveStore((s) => s.outputLevel);
  const userTranscript = useLiveStore((s) => s.userTranscript);
  const modelTranscript = useLiveStore((s) => s.modelTranscript);
  const transcriptHistory = useLiveStore((s) => s.transcriptHistory);
  const toolLogs = useLiveStore((s) => s.toolLogs);
  const ttfaMs = useLiveStore((s) => s.ttfaMs);
  const resumptionHandle = useLiveStore((s) => s.resumptionHandle);
  const reconnectCount = useLiveStore((s) => s.reconnectCount);
  const subtitleLanguage = useLiveStore((s) => s.subtitleLanguage);
  const lessonPlan = useLiveStore((s) => s.lessonPlan);
  const error = useLiveStore((s) => s.error);
  const setVoiceName = useLiveStore((s) => s.setVoiceName);
  const resetSessionState = useLiveStore((s) => s.resetSessionState);

  const practicePhase = useSessionStore((s) => s.phase);
  const practiceHintLevel = useSessionStore((s) => s.hintLevel);
  const overallScore = useSessionStore((s) => s.overallScore);
  const setSessionTryFrequency = useSessionStore((s) => s.setTryFrequency);
  const resetSessionStore = useSessionStore((s) => s.reset);

  const isActive = status !== "idle" && status !== "error";

  useEffect(() => {
    return () => {
      void getSharedLiveSession().stop();
    };
  }, []);

  function injectDijkstraContext() {
    const eng = getTraceEngine("dijkstra");
    if (!eng) return;
    const trace = runTrace("dijkstra", eng.defaultInput);

    const problemSpec: ProblemSpec = {
      subject: "Algorithms",
      topic: "Dijkstra's Shortest Path",
      question: "Run Dijkstra's algorithm from source node A and find shortest distances.",
      marks: 10,
      givens: ["Weighted directed/undirected graph from trace engine", "Source vertex A"],
      kind: "trace",
      suggestedTrace: {
        name: "dijkstra",
        input: eng.defaultInput as Record<string, unknown>,
      },
    };

    const initOps = traceInitToBoardOps(trace);
    const plan: LessonPlan = {
      title: trace.title,
      steps: trace.frames.map((frame, idx) => ({
        id: frame.id,
        goal: frame.explanation,
        boardOps:
          idx === 0
            ? [...initOps, ...frameToBoardOps(trace, frame, idx)]
            : frameToBoardOps(trace, frame, idx),
        spokenOutlineEnglish: frame.explanation,
        expectedStudentStep: idx === 2 ? "Relax neighbors of the settled vertex" : null,
        commonMistakes: ["Forgetting to skip already finalized vertices"],
        marks: 2,
      })),
      finalAnswer: JSON.stringify(trace.result),
      examTips: ["Show the priority queue or distance array update clearly for full marks."],
    };

    getSharedLiveSession().injectSessionContext({
      problemSpec,
      lessonPlan: plan,
      trace,
      settings: {
        examMode,
        tryFrequency,
        subtitleLanguage,
      },
    });
  }

  async function handleStartStop() {
    const live = getSharedLiveSession();
    if (isActive) {
      await live.stop();
      return;
    }
    if (!lessonPlan) {
      injectDijkstraContext();
    }
    try {
      await live.start(voiceName);
    } catch {
      // Error surfaced cleanly via useLiveStore.error
    }
  }

  function handleSendText(e: React.FormEvent) {
    e.preventDefault();
    if (!textInput.trim()) return;
    getSharedLiveSession().sendTextTurn(textInput);
    setTextInput("");
  }

  function handleClear() {
    getSharedPacedBoard().reset();
    resetSessionState();
    resetSessionStore();
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--chrome)] text-[var(--text)]">
      {/* Header */}
      <header className="border-b border-[var(--chrome-border)] bg-[var(--chrome)] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex size-9 items-center justify-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] text-[var(--text)] hover:border-[var(--accent-lime)]/60"
              aria-label="Back to home"
            >
              <ArrowLeft className="size-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold sm:text-lg">Gemini Live Voice Lab</h1>
                <span className="rounded-full bg-[var(--accent-lime)]/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-lime)]">
                  /dev/live
                </span>
              </div>
              <p className="text-xs text-[var(--muted-ink)]">
                Voice-to-Board sync · Non-blocking board tools · Urdu RTL + Roman subtitles
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={injectDijkstraContext}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-lime)]/50 bg-[var(--accent-lime)]/10 px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-lime)] hover:bg-[var(--accent-lime)]/20"
            >
              <Sparkles className="size-3.5" />
              {lessonPlan ? "Dijkstra Context Loaded" : "Load Dijkstra Context"}
            </button>
            <Link
              href="/session/dijkstra-dry-run"
              className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent-lime)]/60"
            >
              Open Session Shell
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-5 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Controls, Telemetry & Subtitles */}
        <section className="min-w-0 space-y-4 lg:col-span-5">
          <div className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Voice Session Controls</h2>
                <p className="text-xs text-[var(--muted-ink)]">
                  Model:{" "}
                  <span className="font-mono text-[var(--text)]">{model ?? "gemini-3.8-live"}</span>
                </p>
              </div>
              <span
                className={cn(
                  "rounded-full border px-2.5 py-1 font-mono text-xs font-medium",
                  status === "listening" || status === "speaking"
                    ? "border-[var(--accent-lime)]/60 bg-[var(--accent-lime)]/10 text-[var(--accent-lime)]"
                    : status === "error"
                      ? "border-[var(--wrong)]/60 bg-[var(--wrong)]/10 text-[#FCA5A5]"
                      : "border-[var(--chrome-border)] bg-[var(--chrome)] text-[var(--muted-ink)]",
                )}
              >
                {status}
              </span>
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-medium text-[var(--muted-ink)]">
                    Tutor Voice (Prebuilt)
                  </span>
                  <select
                    value={voiceName}
                    disabled={isActive}
                    onChange={(e) => setVoiceName(e.target.value as LiveVoiceName)}
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent-lime)] focus:outline-none disabled:opacity-60"
                  >
                    {AVAILABLE_CALM_MALE_VOICES.map((voice) => (
                      <option key={voice.id} value={voice.id}>
                        {voice.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--muted-ink)]">Try Prompts</span>
                  <select
                    value={tryFrequency}
                    disabled={isActive}
                    onChange={(e) => {
                      const val = e.target.value as TryFrequencySetting;
                      setTryFrequency(val);
                      setSessionTryFrequency(val);
                    }}
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent-lime)] focus:outline-none disabled:opacity-60"
                  >
                    <option value="key_steps">Only key steps</option>
                    <option value="every_step">Every step</option>
                    <option value="every_2_steps">Every 2 steps</option>
                    <option value="watch_only">Watch-only (no try steps)</option>
                  </select>
                </label>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--muted-ink)]">
                <input
                  type="checkbox"
                  checked={examMode}
                  disabled={isActive}
                  onChange={(e) => setExamMode(e.target.checked)}
                  className="accent-[var(--accent-lime)]"
                />
                Exam mode (mention marks & examiner expectations)
              </label>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleStartStop()}
                  className={cn(
                    "inline-flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition-colors",
                    isActive
                      ? "border border-[var(--wrong)]/60 bg-[var(--wrong)]/15 text-[#FCA5A5] hover:bg-[var(--wrong)]/25"
                      : "bg-[var(--accent-lime)] text-[var(--chrome)] hover:brightness-95",
                  )}
                >
                  {isActive ? (
                    <>
                      <Square className="size-4 fill-current" />
                      Stop Live Session
                    </>
                  ) : (
                    <>
                      <Mic className="size-4" />
                      Start Live Session
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  disabled={isActive}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3.5 py-2.5 text-xs font-medium text-[var(--muted-ink)] hover:text-[var(--text)] disabled:opacity-40"
                >
                  <RefreshCw className="size-3.5" />
                  Clear Logs
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-3 rounded-[10px] border border-[var(--wrong)]/50 bg-[var(--wrong)]/10 px-3 py-2 text-xs text-[#FCA5A5]"
              >
                {error}
              </div>
            )}

            <div className="mt-5 flex justify-center">
              <VoiceDock showLatency />
            </div>

            {/* Audio Meters & Latency Readout */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3">
                <div className="flex items-center justify-between text-xs text-[var(--muted-ink)]">
                  <span className="inline-flex items-center gap-1">
                    <Mic className="size-3.5 text-[var(--accent-lime)]" />
                    Mic 16kHz
                  </span>
                  <span className="font-mono text-[var(--text)]">
                    {Math.round(micLevel * 100)}%
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--chrome-2)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-lime)] transition-all duration-75"
                    style={{ width: `${Math.round(micLevel * 100)}%` }}
                  />
                </div>
              </div>

              <div className="rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3">
                <div className="flex items-center justify-between text-xs text-[var(--muted-ink)]">
                  <span className="inline-flex items-center gap-1">
                    <Volume2 className="size-3.5 text-[var(--text)]" />
                    Out 24kHz
                  </span>
                  <span className="font-mono text-[var(--text)]">
                    {Math.round(outputLevel * 100)}%
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--chrome-2)]">
                  <div
                    className="h-full rounded-full bg-[var(--text)] transition-all duration-75"
                    style={{ width: `${Math.round(outputLevel * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-2.5">
                <dt className="flex items-center gap-1 text-[var(--muted-ink)]">
                  <Activity className="size-3 text-[var(--accent-lime)]" />
                  TTFA
                </dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-[var(--text)]">
                  {ttfaMs !== null ? `${ttfaMs} ms` : "—"}
                </dd>
              </div>
              <div className="rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-2.5">
                <dt className="text-[var(--muted-ink)]">VAD Silence</dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-[var(--text)]">
                  {DEFAULT_SILENCE_DURATION_MS} ms
                </dd>
              </div>
              <div className="rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-2.5">
                <dt className="text-[var(--muted-ink)]">Resumptions</dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-[var(--text)]">
                  {reconnectCount}
                </dd>
              </div>
            </dl>

            {resumptionHandle && (
              <p className="mt-2 truncate font-mono text-[11px] text-[var(--muted-ink)]">
                Handle: {resumptionHandle}
              </p>
            )}
          </div>

          <SubtitleBar />

          {/* Optional Text Turn Sender */}
          <form
            onSubmit={handleSendText}
            className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4"
          >
            <label htmlFor="live-text-turn" className="block text-xs font-semibold">
              Send Text Turn (optional while session is open)
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="live-text-turn"
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                disabled={!isActive}
                placeholder="e.g. Dijkstra samjhao"
                className="min-w-0 flex-1 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3.5 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted-ink)] focus:border-[var(--accent-lime)] focus:outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!isActive || !textInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 py-2 text-xs font-semibold text-[var(--chrome)] disabled:opacity-40"
              >
                <Send className="size-3.5" />
                Send
              </button>
            </div>
          </form>
        </section>

        {/* Live Board Preview, Transcripts & Tool Logs */}
        <section className="min-w-0 space-y-4 lg:col-span-7">
          <div className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-3 sm:p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">Shared Whiteboard (Voice-Synced Queue)</h2>
                <span className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2 py-0.5 font-mono text-[10px] text-[var(--accent-lime)]">
                  {practicePhase}
                  {practiceHintLevel > 0 ? ` L${practiceHintLevel}` : ""} · {overallScore}%
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openPracticeTryStep({
                      stepId: "step-dev-try",
                      prompt: "Relax A → B: write updated dist[B] = ?",
                      expectedStep: "dist[B] = 2",
                    })
                  }
                  className="rounded-full border border-[var(--accent-lime)]/50 bg-[var(--accent-lime)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-lime)] hover:bg-[var(--accent-lime)]/20"
                >
                  Open Try Zone
                </button>
                <span className="font-mono text-xs text-[var(--muted-ink)]">max 2 pending</span>
              </div>
            </div>
            <div className="max-h-[380px] overflow-y-auto rounded-[10px]">
              <Board connectStore className="min-h-[300px]" />
            </div>
          </div>

          {/* Transcripts */}
          <div className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Live Transcripts (Input + Output)</h2>
              <span className="font-mono text-xs text-[var(--muted-ink)]">
                {transcriptHistory.length} turns
              </span>
            </div>

            <div className="mt-3 max-h-56 space-y-2.5 overflow-y-auto pr-1">
              {transcriptHistory.length === 0 && !userTranscript && !modelTranscript ? (
                <p className="rounded-[10px] border border-dashed border-[var(--chrome-border)] bg-[var(--chrome)]/50 px-3 py-5 text-center text-xs text-[var(--muted-ink)]">
                  Start a live voice session and ask &ldquo;Dijkstra samjhao&rdquo;. Ustad will
                  write the graph and animate relaxations in sync with Urdu narration.
                </p>
              ) : (
                <>
                  {transcriptHistory.map((item) => (
                    <div
                      key={item.id}
                      className={cn(
                        "rounded-[10px] border px-3 py-2 text-sm",
                        item.role === "user"
                          ? "border-[var(--chrome-border)] bg-[var(--chrome)]"
                          : "border-[var(--accent-lime)]/30 bg-[var(--accent-lime)]/5",
                      )}
                    >
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted-ink)]">
                        {item.role === "user" ? "Student" : "Ustad"}
                      </span>
                      <p dir="auto" className="mt-0.5 leading-relaxed text-[var(--text)]">
                        {item.text}
                      </p>
                    </div>
                  ))}
                  {userTranscript && (
                    <div className="rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)]/70 px-3 py-2 text-sm">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-lime)]">
                        Student (streaming...)
                      </span>
                      <p dir="auto" className="mt-0.5 text-[var(--text)]">
                        {userTranscript}
                      </p>
                    </div>
                  )}
                  {modelTranscript && (
                    <div className="rounded-[10px] border border-[var(--accent-lime)]/40 bg-[var(--accent-lime)]/10 px-3 py-2 text-sm">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-lime)]">
                        Ustad (streaming...)
                      </span>
                      <p dir="auto" className="mt-0.5 text-[var(--text)]">
                        {modelTranscript}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Tool Calls & Function Declarations */}
          <div className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="size-4 text-[var(--accent-lime)]" />
                <h2 className="text-sm font-semibold">Board Tool Calls & Responses</h2>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--muted-ink)]">
                <Cpu className="size-3.5" />
                {LIVE_TOOL_DECLARATIONS.length} declared (NON_BLOCKING)
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {LIVE_TOOL_DECLARATIONS.map((tool) => (
                <span
                  key={tool.name}
                  className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--muted-ink)]"
                >
                  {tool.name}
                </span>
              ))}
            </div>

            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
              {toolLogs.length === 0 ? (
                <p className="rounded-[10px] border border-dashed border-[var(--chrome-border)] bg-[var(--chrome)]/50 px-3 py-5 text-center text-xs text-[var(--muted-ink)]">
                  Tool calls from Gemini Live will appear here along with their immediate{" "}
                  <code>{"{ok: true, blockId}"}</code> responses.
                </p>
              ) : (
                toolLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3 font-mono text-xs"
                  >
                    <div className="flex items-center justify-between text-[var(--accent-lime)]">
                      <span>{entry.name}</span>
                      <span className="text-[10px] text-[var(--muted-ink)]">{entry.callId}</span>
                    </div>
                    <pre className="mt-1.5 overflow-x-auto text-[11px] text-[var(--text)]">
                      args: {JSON.stringify(entry.args, null, 2)}
                    </pre>
                    <pre className="mt-1 overflow-x-auto text-[11px] text-[#86EFAC]">
                      resp: {JSON.stringify(entry.response, null, 2)}
                    </pre>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
