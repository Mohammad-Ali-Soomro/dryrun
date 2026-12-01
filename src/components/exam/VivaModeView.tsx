"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Loader2, Mic, RotateCcw, Send } from "lucide-react";
import { VoiceDock } from "@/components/session/VoiceDock";
import type { ExamQuestion, VivaEvaluateResponse, VivaPrompt } from "@/lib/exam/schemas";
import { getSharedLiveSession } from "@/lib/live/LiveSession";
import { cn } from "@/lib/utils";
import { useExamStore, type VivaAttemptItem } from "@/store/exam-store";
import { useLiveStore } from "@/store/live-store";

interface VivaModeViewProps {
  question: ExamQuestion;
  onExit: () => void;
}

const FALLBACK_VIVA_PROMPTS: VivaPrompt[] = [
  {
    id: "v-def",
    kind: "definition",
    questionUrdu:
      "Is algorithm ya concept ki core definition Roman Urdu aur English terms mein batayein.",
    questionEnglish: "State the core definition and goal of this topic.",
    expectedKeyPoints: ["core invariant", "problem goal"],
  },
  {
    id: "v-why",
    kind: "why",
    questionUrdu: "Yeh approach brute-force ke muqablay mein behtar kyun hai?",
    questionEnglish: "Why does this technique work better than brute force?",
    expectedKeyPoints: ["substructure", "pruning or greedy property"],
  },
  {
    id: "v-cmp",
    kind: "compare",
    questionUrdu: "Iska main alternative kaunsa hai aur kab usko prefer karte hain?",
    questionEnglish: "Compare it with its main alternative and when to use each.",
    expectedKeyPoints: ["tradeoff", "constraint"],
  },
  {
    id: "v-cx",
    kind: "complexity",
    questionUrdu: "Iski worst-case time aur space complexity kya hai?",
    questionEnglish: "What are its worst-case time and space complexities?",
    expectedKeyPoints: ["Big-O time", "Big-O space"],
  },
];

export function VivaModeView({ question, onExit }: VivaModeViewProps) {
  const prompts =
    question.vivaQuestions.length > 0 ? question.vivaQuestions : FALLBACK_VIVA_PROMPTS;
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answerText, setAnswerText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<VivaAttemptItem[]>([]);
  const [startedAt] = useState(() => Date.now());
  const [finished, setFinished] = useState(false);

  const liveUserTranscript = useLiveStore((s) => s.userTranscript);
  const recordVivaAttempt = useExamStore((s) => s.recordVivaAttempt);

  const activePrompt = prompts[currentIdx]!;

  // Sync live voice transcription directly into the viva answer box if student speaks
  useEffect(() => {
    if (liveUserTranscript.trim()) {
      setAnswerText(liveUserTranscript);
    }
  }, [liveUserTranscript]);

  async function handleSubmitVivaAnswer(e: React.FormEvent) {
    e.preventDefault();
    if (!answerText.trim() || busy) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/exam/viva", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          course: question.course,
          topic: question.topic,
          prompt: activePrompt,
          studentAnswer: answerText.trim(),
        }),
      });
      const payload = (await res.json()) as VivaEvaluateResponse & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || `Viva check failed (${res.status}).`);
      }

      const nextResults = [
        ...results,
        {
          questionId: activePrompt.id,
          questionText: activePrompt.questionUrdu,
          studentAnswer: answerText.trim(),
          evaluation: payload,
        },
      ];
      setResults(nextResults);
      setAnswerText("");

      if (currentIdx + 1 >= prompts.length) {
        setFinished(true);
        recordVivaAttempt({
          course: question.course,
          topic: question.topic,
          questionTitle: `${question.topic} Oral Viva`,
          timeTakenSeconds: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
          items: nextResults,
        });
        void getSharedLiveSession().stop();
      } else {
        setCurrentIdx((i) => i + 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to score viva response.");
    } finally {
      setBusy(false);
    }
  }

  const totalScore = results.reduce((acc, item) => acc + item.evaluation.score, 0);
  const maxScore = prompts.length * 2;

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4">
        <div>
          <span className="rounded-full bg-[var(--accent-lime)]/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-lime)]">
            Viva Voce · {question.topic}
          </span>
          <h2 className="mt-1.5 text-lg font-semibold text-[var(--text)]">
            Oral Exam Defense ({results.length}/{prompts.length} answered)
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 py-1 font-mono text-xs font-semibold text-[var(--text)]">
            Score: {totalScore} / {maxScore}
          </span>
          <button
            type="button"
            onClick={onExit}
            className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-lime)]/60"
          >
            Exit Viva
          </button>
        </div>
      </div>

      {!finished ? (
        <div className="space-y-4 rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-5">
          <div className="flex items-center justify-between">
            <span className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2.5 py-0.5 font-mono text-[11px] uppercase text-[var(--accent-lime)]">
              Q{currentIdx + 1} · {activePrompt.kind}
            </span>
            <span className="font-mono text-xs text-[var(--muted-ink)]">0 – 2 marks</span>
          </div>

          <div className="rounded-[12px] border border-[#E6E2D6] bg-[var(--paper)] p-4 text-[var(--student-ink)]">
            <p className="font-hand text-xl font-semibold text-[var(--ai-ink)]">
              {activePrompt.questionUrdu}
            </p>
            <p className="mt-1 text-xs text-[#475569]">{activePrompt.questionEnglish}</p>
          </div>

          <div className="flex justify-center">
            <VoiceDock />
          </div>

          <form onSubmit={handleSubmitVivaAnswer} className="space-y-3">
            <label
              htmlFor="viva-answer-input"
              className="block text-xs font-medium text-[var(--muted-ink)]"
            >
              Speak into mic or type your short answer below:
            </label>
            <textarea
              id="viva-answer-input"
              rows={3}
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder="Explain in Urdu + English technical terms..."
              className="w-full rounded-[12px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3 text-sm text-[var(--text)] placeholder:text-[var(--muted-ink)] focus:border-[var(--accent-lime)] focus:outline-none"
            />
            {error && (
              <p role="alert" className="text-xs text-[#FCA5A5]">
                {error}
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy || !answerText.trim()}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-lime)] px-5 text-xs font-semibold text-[var(--chrome)] disabled:opacity-50"
              >
                {busy ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Scoring...
                  </>
                ) : (
                  <>
                    <Send className="size-3.5" />
                    Submit Answer
                    <ArrowRight className="size-3.5" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-4 rounded-[14px] border border-[var(--correct)]/50 bg-[var(--chrome-2)] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#86EFAC]">
              <CheckCircle2 className="size-5" />
              <h3 className="text-base font-semibold">
                Viva Completed — {totalScore}/{maxScore}
              </h3>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 py-2 text-xs font-semibold text-[var(--chrome)]"
            >
              <RotateCcw className="size-3.5" />
              Back to Exam Hub
            </button>
          </div>
        </div>
      )}

      {results.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-ink)]">
            Scored Answers
          </h3>
          {results.map((item, idx) => (
            <div
              key={`${item.questionId}-${idx}`}
              className="rounded-[12px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-3.5 text-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium text-[var(--text)]">
                  <Mic className="mr-1.5 inline size-3.5 text-[var(--accent-lime)]" />
                  {item.questionText}
                </p>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold",
                    item.evaluation.score === 2
                      ? "bg-[var(--correct)]/20 text-[#86EFAC]"
                      : item.evaluation.score === 1
                        ? "bg-[#FBBF24]/20 text-[#FDE68A]"
                        : "bg-[var(--wrong)]/20 text-[#FCA5A5]",
                  )}
                >
                  {item.evaluation.score} / 2
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--muted-ink)]">
                Your answer: {item.studentAnswer}
              </p>
              <p className="mt-1 text-xs text-[var(--accent-lime)]">{item.evaluation.reason}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
