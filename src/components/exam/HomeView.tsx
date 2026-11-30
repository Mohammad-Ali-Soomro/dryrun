"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock, GraduationCap, ImagePlus, Search, Sparkles } from "lucide-react";
import { DryRunLogo } from "@/components/ui/DryRunLogo";
import { TopicCard } from "@/components/exam/TopicCard";
import { CourseCard } from "@/components/exam/CourseCard";
import { RECENT_SESSIONS, filterTopicsAndCourses } from "@/lib/curriculum/mock-data";

export function HomeView() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [problemPrompt, setProblemPrompt] = useState("");

  const { topics, courses } = useMemo(() => filterTopicsAndCourses(searchQuery), [searchQuery]);

  function handleStartPrompt(e: React.FormEvent) {
    e.preventDefault();
    router.push("/session/dijkstra-dry-run");
  }

  return (
    <div className="min-h-screen bg-[var(--chrome)] text-[var(--text)]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--chrome-border)] bg-[var(--chrome)]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <DryRunLogo />

          <div className="flex flex-1 items-center justify-end gap-2.5 sm:max-w-md">
            <label htmlFor="home-search" className="sr-only">
              Search topics and courses
            </label>
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--muted-ink)]"
                aria-hidden="true"
              />
              <input
                id="home-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search algorithms, OS, TOC..."
                className="h-10 w-full rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] pr-4 pl-10 text-sm text-[var(--text)] placeholder:text-[var(--muted-ink)] focus-visible:border-[var(--accent-lime)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
              />
            </div>

            <Link
              href="/exam"
              className="hidden h-10 shrink-0 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)] sm:inline-flex"
            >
              <GraduationCap className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
              Exam mode
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
        {/* Hero Input */}
        <section aria-labelledby="hero-heading" className="mx-auto max-w-3xl text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 py-1 text-xs font-medium text-[var(--muted-ink)]">
            <Sparkles className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
            Urdu + English CS &amp; AI Exam Whiteboard
          </div>
          <h1
            id="hero-heading"
            className="text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl"
          >
            Dry run every step on paper before the exam.
          </h1>
          <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-[var(--muted-ink)] sm:text-base">
            Ustad explains in natural Pakistani Urdu while tracing on a shared whiteboard, then
            watches you solve the next step.
          </p>

          <form
            onSubmit={handleStartPrompt}
            className="mt-6 rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-3 text-left sm:p-4"
          >
            <label htmlFor="hero-problem-input" className="sr-only">
              Paste a problem or ask anything
            </label>
            <textarea
              id="hero-problem-input"
              rows={3}
              value={problemPrompt}
              onChange={(e) => setProblemPrompt(e.target.value)}
              placeholder="Paste a problem or ask anything"
              className="w-full resize-none bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--muted-ink)] focus:outline-none sm:text-base"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--chrome-border)] pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => router.push("/session/dijkstra-dry-run")}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
                >
                  <ImagePlus className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
                  Upload photo
                </button>

                <Link
                  href="/exam"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
                >
                  <GraduationCap className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
                  Exam mode
                </Link>
              </div>

              <button
                type="submit"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-lime)] px-5 text-xs font-semibold text-[var(--chrome)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
              >
                Start dry run
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>

        {/* High-yield for exams */}
        <section aria-labelledby="high-yield-heading">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 id="high-yield-heading" className="text-lg font-semibold text-[var(--text)]">
              High-yield for exams
            </h2>
            <span className="font-mono text-xs text-[var(--muted-ink)]">
              {topics.length} topics
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {topics.map((topic) => (
              <TopicCard key={topic.id} topic={topic} />
            ))}
          </div>
        </section>

        {/* Courses Grid */}
        <section aria-labelledby="courses-heading">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 id="courses-heading" className="text-lg font-semibold text-[var(--text)]">
              Courses
            </h2>
            <span className="font-mono text-xs text-[var(--muted-ink)]">
              {courses.length} subjects
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {courses.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        </section>

        {/* Recent sessions */}
        <section aria-labelledby="recent-heading">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 id="recent-heading" className="text-lg font-semibold text-[var(--text)]">
              Recent sessions
            </h2>
            <Link
              href="/exam"
              className="text-xs font-medium text-[var(--accent-lime)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
            >
              New exam drill
            </Link>
          </div>

          <div className="divide-y divide-[var(--chrome-border)] rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)]">
            {RECENT_SESSIONS.map((session) => (
              <Link
                key={session.id}
                href={`/session/${session.id}`}
                className="flex flex-col justify-between gap-2 px-4 py-3.5 transition-colors hover:bg-[var(--chrome)]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)] sm:flex-row sm:items-center"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2.5 py-0.5 font-mono text-xs font-medium text-[var(--accent-lime)]">
                    {session.course}
                  </span>
                  <span className="text-sm font-medium text-[var(--text)]">{session.title}</span>
                </div>

                <div className="flex items-center gap-3 text-xs text-[var(--muted-ink)]">
                  <span className="font-mono">
                    {session.currentStep}/{session.totalSteps} steps
                  </span>
                  <span className="rounded-full border border-[var(--chrome-border)] px-2 py-0.5 capitalize">
                    {session.mode}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden="true" />
                    {session.updatedLabel}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
