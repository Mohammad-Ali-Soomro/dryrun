"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  Cpu,
  GraduationCap,
  Loader2,
  Play,
  Sparkles,
} from "lucide-react";
import { DryRunLogo } from "@/components/ui/DryRunLogo";
import type { CurriculumCourse, CurriculumTopic, TopicPrimer } from "@/lib/curriculum/schema";
import { cn } from "@/lib/utils";

interface TopicViewProps {
  topic: CurriculumTopic;
  course?: CurriculumCourse;
  prerequisites: CurriculumTopic[];
  fallbackPrimer: TopicPrimer;
}

const FREQ_BADGE: Record<CurriculumTopic["examFrequency"], string> = {
  high: "bg-[var(--accent-lime)]/15 text-[var(--accent-lime)] border-[var(--accent-lime)]/40",
  medium: "bg-[#FBBF24]/15 text-[#FDE68A] border-[#FBBF24]/40",
  low: "bg-[var(--chrome)] text-[var(--muted-ink)] border-[var(--chrome-border)]",
};

const PRIMER_STORAGE_PREFIX = "dryrun-topic-primer:v1:";

export function TopicView({ topic, course, prerequisites, fallbackPrimer }: TopicViewProps) {
  const [primer, setPrimer] = useState<TopicPrimer>(fallbackPrimer);
  const [primerSource, setPrimerSource] = useState<"loading" | "cached" | "generated" | "local">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    const storageKey = `${PRIMER_STORAGE_PREFIX}${topic.id}`;

    try {
      const cachedRaw = window.localStorage.getItem(storageKey);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as TopicPrimer;
        if (parsed && parsed.topicId === topic.id) {
          setPrimer(parsed);
          setPrimerSource("cached");
          return;
        }
      }
    } catch {
      // Ignore storage read error
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    fetch("/api/curriculum/primer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topicId: topic.id }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as { primer: TopicPrimer; cached?: boolean };
      })
      .then((data) => {
        if (cancelled) return;
        setPrimer(data.primer);
        setPrimerSource(data.cached ? "cached" : "generated");
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(data.primer));
        } catch {
          // Ignore quota error
        }
      })
      .catch(() => {
        if (cancelled) return;
        setPrimer(fallbackPrimer);
        setPrimerSource("local");
      })
      .finally(() => clearTimeout(timeoutId));

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [topic.id, fallbackPrimer]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--chrome)] text-[var(--text)]">
      <header className="border-b border-[var(--chrome-border)] bg-[var(--chrome)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <DryRunLogo />
          <div className="flex items-center gap-2">
            {course && (
              <Link
                href={`/course/${course.id}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-lime)]/60"
              >
                <ArrowLeft className="size-3.5" />
                {course.code}
              </Link>
            )}
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-lime)]/60"
            >
              Home
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-6">
        {/* Hero Header */}
        <section className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            {course && (
              <Link
                href={`/course/${course.id}`}
                className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-lime)]/60"
              >
                {course.code}
              </Link>
            )}
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold capitalize",
                FREQ_BADGE[topic.examFrequency],
              )}
            >
              {topic.examFrequency} exam yield
            </span>
            {topic.traceEngine && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2.5 py-0.5 font-mono text-xs text-[var(--accent-lime)]">
                <Cpu className="size-3" aria-hidden="true" />
                {topic.traceEngine}
              </span>
            )}
          </div>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{topic.title}</h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--muted-ink)]">
            {topic.summary}
          </p>

          {/* Prerequisite Chips */}
          {prerequisites.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--chrome-border)] pt-4">
              <span className="text-xs font-medium text-[var(--muted-ink)]">Prerequisites:</span>
              {prerequisites.map((pre) => (
                <Link
                  key={pre.id}
                  href={`/topic/${pre.id}`}
                  className="inline-flex items-center rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 py-1 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--accent-lime)] hover:text-[var(--accent-lime)]"
                >
                  {pre.title}
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Generated Primer (cached after first generation) */}
        <section
          aria-labelledby="primer-heading"
          className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
              <h2 id="primer-heading" className="text-base font-semibold">
                Quick Exam Primer
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--muted-ink)]">
              {primerSource === "loading" && <Loader2 className="size-3 animate-spin" />}
              {primerSource === "cached"
                ? "Cached primer"
                : primerSource === "generated"
                  ? "Generated & cached"
                  : primerSource === "loading"
                    ? "Loading primer..."
                    : "Quick syllabus primer"}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-[var(--text)]">{primer.overviewUrdu}</p>
              <p className="text-xs leading-relaxed text-[var(--muted-ink)]">
                {primer.overviewEnglish}
              </p>
              <div className="rounded-[10px] border border-[var(--accent-lime)]/30 bg-[var(--accent-lime)]/5 p-3">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
                  Key Rule / Formula
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text)]">
                  {primer.keyFormulaOrRule}
                </p>
              </div>
            </div>

            <div className="space-y-3 rounded-[10px] border border-[var(--chrome-border)] bg-[var(--chrome)] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-ink)]">
                What Examiners Check
              </h3>
              <ul className="space-y-1.5">
                {primer.examChecklist.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-[var(--text)]">
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[var(--correct)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-[var(--chrome-border)] pt-2.5 text-xs text-[var(--muted-ink)]">
                <span className="font-semibold text-[var(--text)]">Mini example: </span>
                {primer.quickExample}
              </div>
            </div>
          </div>
        </section>

        {/* Seeded Sample Problems with Practice & Exam launchers */}
        <section aria-labelledby="problems-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 id="problems-heading" className="text-base font-semibold">
              Seeded Past-Paper Problems
            </h2>
            <span className="font-mono text-xs text-[var(--muted-ink)]">
              {topic.sampleProblems.length} problems
            </span>
          </div>

          <div className="space-y-3">
            {topic.sampleProblems.map((problem, index) => (
              <div
                key={index}
                className="flex flex-col justify-between gap-4 rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <span className="inline-flex rounded-full bg-[var(--accent-lime)]/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-lime)]">
                    {problem.marks} marks
                  </span>
                  <p className="text-sm leading-relaxed text-[var(--text)]">{problem.text}</p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/session/${topic.id}?problem=${index}`}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-4 text-xs font-semibold text-[var(--chrome)] transition-opacity hover:opacity-90"
                  >
                    <Play className="size-3.5 fill-current" aria-hidden="true" />
                    Practice
                  </Link>
                  <Link
                    href={`/exam?topic=${topic.id}&problem=${index}`}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70"
                  >
                    <GraduationCap
                      className="size-3.5 text-[var(--accent-lime)]"
                      aria-hidden="true"
                    />
                    Exam
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2">
            <Link
              href={`/session/${topic.id}`}
              className="inline-flex items-center gap-2 text-xs font-medium text-[var(--accent-lime)] hover:underline"
            >
              <BookOpenCheck className="size-4" aria-hidden="true" />
              Open free whiteboard session for {topic.title}
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
