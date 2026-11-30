"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpenCheck, Clock, FileCheck2, Mic } from "lucide-react";
import { DryRunLogo } from "@/components/ui/DryRunLogo";
import { COURSES, type ExamModeType } from "@/lib/curriculum/mock-data";
import { cn } from "@/lib/utils";

const MODES: {
  id: ExamModeType;
  title: string;
  subtitle: string;
  description: string;
  icon: typeof BookOpenCheck;
}[] = [
  {
    id: "teach",
    title: "Teach me",
    subtitle: "Guided Urdu dry run",
    description: "Ustad explains step by step on paper, then asks you to fill in the next step.",
    icon: BookOpenCheck,
  },
  {
    id: "mock",
    title: "Mock exam",
    subtitle: "Timed written paper",
    description: "Solve full past-paper traces under exam timer with final step-by-step grading.",
    icon: FileCheck2,
  },
  {
    id: "viva",
    title: "Viva",
    subtitle: "Oral defense drill",
    description: "Rapid-fire Urdu/English conceptual questioning on complexity and edge cases.",
    icon: Mic,
  },
];

const MARKS_OPTIONS = [5, 10, 15, 25, 50];
const TIME_OPTIONS = [10, 20, 30, 45, 60];

export function ExamModePicker() {
  const router = useRouter();
  const [selectedMode, setSelectedMode] = useState<ExamModeType>("mock");
  const [selectedMarks, setSelectedMarks] = useState<number>(15);
  const [selectedMinutes, setSelectedMinutes] = useState<number>(20);
  const [selectedCourse, setSelectedCourse] = useState<string>("algorithms");

  function handleStartExam() {
    router.push(`/session/${selectedCourse}-dry-run`);
  }

  return (
    <div className="min-h-screen bg-[var(--chrome)] text-[var(--text)]">
      <header className="border-b border-[var(--chrome-border)] bg-[var(--chrome)]">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <DryRunLogo />
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-3xl">
            Configure exam session
          </h1>
          <p className="mt-1.5 text-sm text-[var(--muted-ink)]">
            Pick your tutor mode, paper weightage, and time limit.
          </p>
        </div>

        {/* Mode picker */}
        <section aria-labelledby="mode-heading">
          <h2 id="mode-heading" className="mb-3 text-sm font-semibold text-[var(--text)]">
            1. Mode
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {MODES.map((mode) => {
              const Icon = mode.icon;
              const active = selectedMode === mode.id;

              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSelectedMode(mode.id)}
                  aria-pressed={active}
                  className={cn(
                    "flex flex-col items-start rounded-[14px] border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
                    active
                      ? "border-[var(--accent-lime)] bg-[var(--accent-lime)]/10"
                      : "border-[var(--chrome-border)] bg-[var(--chrome-2)] hover:border-[var(--accent-lime)]/60",
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={cn(
                        "flex size-9 items-center justify-center rounded-full",
                        active
                          ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                          : "border border-[var(--chrome-border)] bg-[var(--chrome)] text-[var(--text)]",
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-[11px] text-[var(--muted-ink)]">
                      {mode.subtitle}
                    </span>
                  </div>

                  <h3
                    id={`mode-${mode.id}-title`}
                    className="mt-3 text-base font-semibold text-[var(--text)]"
                  >
                    {mode.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--muted-ink)]">
                    {mode.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Marks & Time selectors */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <section
            aria-labelledby="marks-heading"
            className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4"
          >
            <h2 id="marks-heading" className="text-sm font-semibold text-[var(--text)]">
              2. Total marks
            </h2>
            <p className="mt-1 text-xs text-[var(--muted-ink)]">
              Matches university midterm and final rubric weights.
            </p>
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Select total marks">
              {MARKS_OPTIONS.map((marks) => {
                const active = selectedMarks === marks;
                return (
                  <button
                    key={marks}
                    type="button"
                    onClick={() => setSelectedMarks(marks)}
                    aria-pressed={active}
                    className={cn(
                      "rounded-full px-4 py-2 font-mono text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
                      active
                        ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                        : "border border-[var(--chrome-border)] bg-[var(--chrome)] text-[var(--text)] hover:border-[var(--accent-lime)]/60",
                    )}
                  >
                    {marks} marks
                  </button>
                );
              })}
            </div>
          </section>

          <section
            aria-labelledby="time-heading"
            className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4"
          >
            <h2 id="time-heading" className="text-sm font-semibold text-[var(--text)]">
              3. Time limit
            </h2>
            <p className="mt-1 text-xs text-[var(--muted-ink)]">
              Countdown displayed in the session top bar.
            </p>
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Select time limit">
              {TIME_OPTIONS.map((minutes) => {
                const active = selectedMinutes === minutes;
                return (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => setSelectedMinutes(minutes)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-mono text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
                      active
                        ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                        : "border border-[var(--chrome-border)] bg-[var(--chrome)] text-[var(--text)] hover:border-[var(--accent-lime)]/60",
                    )}
                  >
                    <Clock className="size-3.5" aria-hidden="true" />
                    {minutes} min
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Course selector + CTA */}
        <section
          aria-labelledby="course-select-heading"
          className="flex flex-col justify-between gap-4 rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 sm:flex-row sm:items-center"
        >
          <div className="flex-1">
            <label
              id="course-select-heading"
              htmlFor="exam-course-select"
              className="block text-sm font-semibold text-[var(--text)]"
            >
              4. Course
            </label>
            <select
              id="exam-course-select"
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              className="mt-2 h-10 w-full rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-4 text-sm text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)] sm:max-w-xs"
            >
              {COURSES.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} — {course.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleStartExam}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--accent-lime)] px-6 text-sm font-semibold text-[var(--chrome)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
          >
            Start {selectedMode === "teach" ? "guided" : selectedMode} session
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </section>
      </main>
    </div>
  );
}
