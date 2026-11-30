"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Brain, CheckCircle2, ImagePlus, Play, Send, Sparkles } from "lucide-react";
import { Board } from "@/components/board/Board";
import { DryRunLogo } from "@/components/ui/DryRunLogo";
import type {
  LessonPlan,
  ProblemSpec,
  TransliterateResponse,
  VerifyResponse,
} from "@/lib/gemini/schemas";
import { createStoreBoardQueue } from "@/store/board-store";

export function BrainDevPanel() {
  const [intakeText, setIntakeText] = useState("Run Dijkstra from A");
  const [intakeImageB64, setIntakeImageB64] = useState<string>("");
  const [intakeMime, setIntakeMime] = useState<"image/png" | "image/jpeg" | "image/webp">(
    "image/png",
  );
  const [problemSpec, setProblemSpec] = useState<ProblemSpec | null>(null);
  const [lessonPlan, setLessonPlan] = useState<LessonPlan | null>(null);

  const [expectedStep, setExpectedStep] = useState("dist[D] = 5");
  const [typedWork, setTypedWork] = useState("2 + 3");
  const [verifyImageB64, setVerifyImageB64] = useState("");
  const [verifyResult, setVerifyResult] = useState<VerifyResponse | null>(null);

  const [urduInput, setUrduInput] = useState(
    "اب ذرا stack کا pointer چیک کریں\nاگلا step خود حل کریں",
  );
  const [translitResult, setTranslitResult] = useState<TransliterateResponse | null>(null);

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);

  const queueRef = useRef<ReturnType<typeof createStoreBoardQueue> | null>(null);
  if (!queueRef.current) {
    queueRef.current = createStoreBoardQueue();
  }

  function handleFileUpload(
    file: File | undefined,
    onDone: (base64: string, mime: "image/png" | "image/jpeg" | "image/webp") => void,
  ) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      const base64 = dataUrl.split(",")[1] ?? "";
      const mime =
        file.type === "image/jpeg"
          ? "image/jpeg"
          : file.type === "image/webp"
            ? "image/webp"
            : "image/png";
      onDone(base64, mime);
    };
    reader.readAsDataURL(file);
  }

  async function postJson<T>(url: string, body: unknown, tag: string): Promise<T | null> {
    setBusy(tag);
    setError(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setRequestId(res.headers.get("x-request-id"));
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? `Request failed (${res.status})`);
        return null;
      }
      return json as T;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function runIntake() {
    const spec = await postJson<ProblemSpec>(
      "/api/intake",
      {
        text: intakeText || undefined,
        imageBase64: intakeImageB64 || undefined,
        imageMimeType: intakeMime,
      },
      "intake",
    );
    if (spec) setProblemSpec(spec);
  }

  async function runPlan() {
    if (!problemSpec) return;
    const plan = await postJson<LessonPlan>("/api/plan", problemSpec, "plan");
    if (plan) {
      setLessonPlan(plan);
    }
  }

  function playPlanOnBoard() {
    if (!lessonPlan || !queueRef.current) return;
    const allOps = lessonPlan.steps.flatMap((s) => s.boardOps);
    queueRef.current.applyInstant(allOps);
  }

  async function runVerify() {
    const res = await postJson<VerifyResponse>(
      "/api/verify",
      {
        lessonPlanStepId: lessonPlan?.steps[0]?.id ?? "step-1",
        expectedStep,
        typedText: typedWork || undefined,
        pngBase64: verifyImageB64 || undefined,
        context: problemSpec?.question ?? "Guided dry run",
      },
      "verify",
    );
    if (res) setVerifyResult(res);
  }

  async function runTransliterate() {
    const sentences = urduInput
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await postJson<TransliterateResponse>(
      "/api/transliterate",
      { sentences },
      "transliterate",
    );
    if (res) setTranslitResult(res);
  }

  return (
    <div className="min-h-screen bg-[var(--chrome)] text-[var(--text)]">
      <header className="sticky top-0 z-30 border-b border-[var(--chrome-border)] bg-[var(--chrome)]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <DryRunLogo compact />
            <div className="flex items-center gap-2">
              <Brain className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
              <h1 className="text-sm font-semibold sm:text-base">Gemini Brain Sandbox</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {requestId && (
              <span className="hidden rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 py-1 font-mono text-[11px] text-[#A0A8B8] sm:inline-flex">
                req: {requestId.slice(0, 8)}
              </span>
            )}
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3.5 text-xs font-semibold hover:border-[var(--accent-lime)]/70"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Home
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-6 lg:grid-cols-[460px_minmax(0,1fr)]">
        <div className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-[12px] border border-[var(--wrong)] bg-[#281215] px-3.5 py-2.5 font-mono text-xs text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          {/* 1. Intake */}
          <section className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4">
            <h2 className="text-sm font-semibold">1. POST /api/intake</h2>
            <label htmlFor="brain-intake-text" className="sr-only">
              Problem text
            </label>
            <textarea
              id="brain-intake-text"
              rows={2}
              value={intakeText}
              onChange={(e) => setIntakeText(e.target.value)}
              className="mt-2 w-full rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-2.5 text-xs text-[var(--text)]"
              placeholder="Paste exam problem..."
            />
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 text-xs font-medium hover:border-[var(--accent-lime)]/70">
                <ImagePlus className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
                {intakeImageB64 ? "Photo attached" : "Upload photo"}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) =>
                    handleFileUpload(e.target.files?.[0], (b64, mime) => {
                      setIntakeImageB64(b64);
                      setIntakeMime(mime);
                    })
                  }
                />
              </label>

              <button
                type="button"
                onClick={runIntake}
                disabled={busy === "intake"}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 text-xs font-semibold text-[var(--chrome)] disabled:opacity-50"
              >
                <Send className="size-3.5" aria-hidden="true" />
                {busy === "intake" ? "Parsing..." : "Run Intake"}
              </button>
            </div>

            {problemSpec && (
              <pre className="mt-3 max-h-44 overflow-auto rounded-[10px] bg-[var(--chrome)] p-2.5 font-mono text-[11px] text-[#A0A8B8]">
                {JSON.stringify(problemSpec, null, 2)}
              </pre>
            )}
          </section>

          {/* 2. Plan */}
          <section className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">2. POST /api/plan</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={runPlan}
                  disabled={!problemSpec || busy === "plan"}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 text-xs font-semibold text-[var(--chrome)] disabled:opacity-45"
                >
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  {busy === "plan" ? "Planning..." : "Generate Plan"}
                </button>
                {lessonPlan && (
                  <button
                    type="button"
                    onClick={playPlanOnBoard}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 text-xs font-semibold text-[var(--accent-lime)]"
                  >
                    <Play className="size-3.5" aria-hidden="true" />
                    Render Board
                  </button>
                )}
              </div>
            </div>

            {lessonPlan && (
              <pre className="mt-3 max-h-48 overflow-auto rounded-[10px] bg-[var(--chrome)] p-2.5 font-mono text-[11px] text-[#A0A8B8]">
                {JSON.stringify(lessonPlan, null, 2)}
              </pre>
            )}
          </section>

          {/* 3. Verify */}
          <section className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4">
            <h2 className="text-sm font-semibold">3. POST /api/verify</h2>
            <div className="mt-2 space-y-2">
              <input
                type="text"
                aria-label="Expected step"
                value={expectedStep}
                onChange={(e) => setExpectedStep(e.target.value)}
                placeholder="Expected step"
                className="h-9 w-full rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 font-mono text-xs text-[var(--text)]"
              />
              <input
                type="text"
                aria-label="Typed student work"
                value={typedWork}
                onChange={(e) => setTypedWork(e.target.value)}
                placeholder="Typed student answer"
                className="h-9 w-full rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 font-mono text-xs text-[var(--text)]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 text-xs font-medium">
                  <ImagePlus className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
                  {verifyImageB64 ? "PNG attached" : "Upload handwritten PNG"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) =>
                      handleFileUpload(e.target.files?.[0], (b64) => setVerifyImageB64(b64))
                    }
                  />
                </label>

                <button
                  type="button"
                  onClick={runVerify}
                  disabled={busy === "verify"}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 text-xs font-semibold text-[var(--chrome)] disabled:opacity-50"
                >
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  {busy === "verify" ? "Checking..." : "Verify Work"}
                </button>
              </div>
            </div>

            {verifyResult && (
              <pre className="mt-3 max-h-44 overflow-auto rounded-[10px] bg-[var(--chrome)] p-2.5 font-mono text-[11px] text-[#A0A8B8]">
                {JSON.stringify(verifyResult, null, 2)}
              </pre>
            )}
          </section>

          {/* 4. Transliterate */}
          <section className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4">
            <h2 className="text-sm font-semibold">4. POST /api/transliterate</h2>
            <textarea
              aria-label="Urdu sentences"
              rows={2}
              value={urduInput}
              onChange={(e) => setUrduInput(e.target.value)}
              className="mt-2 w-full rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-2.5 text-xs text-[var(--text)]"
            />
            <button
              type="button"
              onClick={runTransliterate}
              disabled={busy === "transliterate"}
              className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 text-xs font-semibold text-[var(--chrome)] disabled:opacity-50"
            >
              {busy === "transliterate" ? "Transliterating..." : "To Roman Urdu"}
            </button>
            {translitResult && (
              <pre className="mt-3 max-h-32 overflow-auto rounded-[10px] bg-[var(--chrome)] p-2.5 font-mono text-[11px] text-[#A0A8B8]">
                {JSON.stringify(translitResult, null, 2)}
              </pre>
            )}
          </section>
        </div>

        {/* Live Board Preview */}
        <div className="min-w-0">
          <Board connectStore enableDrawing={false} />
        </div>
      </main>
    </div>
  );
}
