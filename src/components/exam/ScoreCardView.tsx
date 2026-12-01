"use client";

import { AlertTriangle, Award, CheckCircle2, Clock, RotateCcw, Sparkles } from "lucide-react";
import type { ExamQuestion, MarkResult } from "@/lib/exam/schemas";
import { formatTimerClock } from "@/lib/exam/timer";
import { cn } from "@/lib/utils";

interface ScoreCardViewProps {
  question: ExamQuestion;
  result: MarkResult;
  timeTakenSeconds: number;
  onWalkThroughLostMarks: () => void;
  onRetake: () => void;
}

export function ScoreCardView({
  question,
  result,
  timeTakenSeconds,
  onWalkThroughLostMarks,
  onRetake,
}: ScoreCardViewProps) {
  const hasLostMarks = result.lostMarks.length > 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
      {/* Top Hero ScoreCard */}
      <section className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="rounded-full bg-[var(--accent-lime)]/15 px-3 py-1 font-mono text-xs font-semibold text-[var(--accent-lime)]">
              Mock Exam ScoreCard
            </span>
            <h2 className="mt-2 text-xl font-semibold text-[var(--text)] sm:text-2xl">
              {question.title}
            </h2>
            <p className="mt-1 flex items-center gap-2 text-xs text-[var(--muted-ink)]">
              <Clock className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
              Time taken: <span className="font-mono">{formatTimerClock(timeTakenSeconds)}</span>
              <span>·</span>
              <span>Grade:</span>
              <span className="font-mono font-semibold text-[var(--text)]">
                {result.gradeLabel}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-4 self-start rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-5 py-3 sm:self-center">
            <Award
              className={cn(
                "size-8",
                result.percentage >= 70 ? "text-[var(--accent-lime)]" : "text-[#FBBF24]",
              )}
              aria-hidden="true"
            />
            <div>
              <div
                data-testid="mock-score-total"
                className="font-mono text-2xl font-bold text-[var(--text)]"
              >
                {result.awardedMarks} / {result.totalMarks}
              </div>
              <div className="font-mono text-xs text-[var(--muted-ink)]">
                {result.percentage}% scored
              </div>
            </div>
          </div>
        </div>

        <p className="mt-4 rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-3.5 text-sm leading-relaxed text-[var(--text)]">
          <span className="font-semibold text-[var(--accent-lime)]">Examiner comments: </span>
          {result.examinerComments}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {hasLostMarks && (
            <button
              type="button"
              onClick={onWalkThroughLostMarks}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-lime)] px-5 text-sm font-semibold text-[var(--chrome)] transition-opacity hover:opacity-90"
            >
              <Sparkles className="size-4" aria-hidden="true" />
              Walk through lost marks with Ustad
            </button>
          )}
          <button
            type="button"
            onClick={onRetake}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-5 text-sm font-semibold text-[var(--text)] hover:border-[var(--accent-lime)]/60"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Back to Exam Hub
          </button>
        </div>
      </section>

      {/* Lost Marks Highlight */}
      {hasLostMarks && (
        <section
          aria-label="Lost marks breakdown"
          className="rounded-[14px] border border-[var(--wrong)]/40 bg-[var(--wrong)]/5 p-5"
        >
          <div className="flex items-center gap-2 text-[#FCA5A5]">
            <AlertTriangle className="size-4" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Where marks were deducted</h3>
          </div>
          <ul className="mt-3 space-y-2.5">
            {result.lostMarks.map((item) => (
              <li
                key={item.criterionId}
                className="flex flex-col justify-between gap-1 rounded-[10px] border border-[var(--wrong)]/30 bg-[var(--chrome-2)] px-3.5 py-2.5 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-medium text-[var(--text)]">{item.criterion}</p>
                  <p className="mt-0.5 text-xs text-[var(--muted-ink)]">{item.reason}</p>
                </div>
                <span className="shrink-0 self-start rounded-full bg-[var(--wrong)]/20 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#FCA5A5] sm:self-center">
                  -{item.lostMarks} marks
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Full Rubric Breakdown */}
      <section className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-5">
        <h3 className="text-sm font-semibold text-[var(--text)]">Rubric Breakdown</h3>
        <div className="mt-3 space-y-2.5">
          {result.breakdown.map((row) => {
            const full = row.awardedMarks >= row.maxMarks;
            return (
              <div
                key={row.criterionId}
                className="flex flex-col justify-between gap-2 rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] px-3.5 py-3 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      full ? "text-[var(--correct)]" : "text-[#FBBF24]",
                    )}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-medium text-[var(--text)]">{row.criterion}</p>
                    <p className="mt-0.5 text-xs text-[var(--muted-ink)]">{row.reason}</p>
                  </div>
                </div>
                <span
                  className={cn(
                    "shrink-0 self-end rounded-full border px-3 py-1 font-mono text-xs font-semibold sm:self-center",
                    full
                      ? "border-[var(--correct)]/60 bg-[var(--correct)]/10 text-[#86EFAC]"
                      : "border-[#FBBF24]/50 bg-[#FBBF24]/10 text-[#FDE68A]",
                  )}
                >
                  {row.awardedMarks} / {row.maxMarks}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-4 rounded-[10px] border border-[#16A34A]/40 bg-[#16A34A]/10 p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#86EFAC]">
            Model Answer Key Summary
          </p>
          <p className="mt-1 text-sm text-[var(--text)]">{result.modelAnswerSummary}</p>
          {result.transcribedWork && (
            <p className="mt-2 font-mono text-xs text-[var(--muted-ink)]">
              Transcribed submission: {result.transcribedWork}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
