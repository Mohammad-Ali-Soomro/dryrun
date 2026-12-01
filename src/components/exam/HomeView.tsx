"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  GraduationCap,
  ImagePlus,
  Search,
  Sparkles,
} from "lucide-react";
import { CourseCard } from "@/components/exam/CourseCard";
import { DemoVideoSlot } from "@/components/exam/DemoVideoSlot";
import { TopicCard } from "@/components/exam/TopicCard";
import { AuthStatusPill } from "@/components/session/AuthStatusPill";
import { DryRunLogo } from "@/components/ui/DryRunLogo";
import {
  CURRICULUM_COURSES,
  CURRICULUM_TOPICS,
  getCourseById,
  getTopicsByCourse,
  searchCurriculum,
} from "@/lib/curriculum";
import { RECENT_SESSIONS } from "@/lib/curriculum/mock-data";
import { usePersistenceStore } from "@/store/persistence-store";

const FEATURED_HIGH_YIELD_IDS = [
  "dijkstra-shortest-path",
  "quicksort-lomuto-hoare",
  "page-replacement-algorithms",
  "bplus-tree-indexing",
  "nfa-to-dfa-subset",
  "astar-admissible-consistent",
];

export function HomeView() {
  const router = useRouter();
  const user = usePersistenceStore((s) => s.user);
  const [searchQuery, setSearchQuery] = useState("");
  const [problemPrompt, setProblemPrompt] = useState("");

  const { topics: searchedTopics, courses } = useMemo(
    () => searchCurriculum(searchQuery),
    [searchQuery],
  );

  const isSearching = searchQuery.trim().length > 0;

  const displayedTopics = useMemo(() => {
    if (isSearching) {
      return searchedTopics.slice(0, 12);
    }
    const featured = FEATURED_HIGH_YIELD_IDS.map((id) =>
      searchedTopics.find((t) => t.id === id),
    ).filter((t): t is NonNullable<typeof t> => Boolean(t));
    if (featured.length >= 6) return featured;
    return searchedTopics.slice(0, 6);
  }, [isSearching, searchedTopics]);

  function handleStartPrompt(e: React.FormEvent) {
    e.preventDefault();
    const clean = problemPrompt.trim();
    if (!clean) {
      router.push("/session/dijkstra-shortest-path?problem=0");
      return;
    }
    // Check fuzzy match to open directly if user typed a topic name
    const hit = searchCurriculum(clean).topics[0];
    if (hit) {
      router.push(`/topic/${hit.id}`);
      return;
    }
    router.push(`/session/custom?q=${encodeURIComponent(clean)}`);
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--chrome)] text-[var(--text)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-[var(--accent-lime)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[var(--chrome)]"
      >
        Skip to main content
      </a>
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--chrome-border)] bg-[var(--chrome)]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2.5 px-4 sm:gap-3 sm:px-6">
          <DryRunLogo />

          <div className="flex flex-1 items-center justify-end gap-2 sm:max-w-lg sm:gap-2.5">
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
                placeholder={`Search ${CURRICULUM_TOPICS.length} topics, Dijkstra, K-Map...`}
                className="h-10 w-full rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] pr-4 pl-10 text-sm text-[var(--text)] placeholder:text-[var(--muted-ink)] focus-visible:border-[var(--accent-lime)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
              />
            </div>

            <Link
              href="/progress"
              aria-label="Progress dashboard"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)] sm:px-3.5"
            >
              <BarChart3 className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
              <span className="hidden sm:inline">Progress</span>
            </Link>

            <Link
              href="/exam"
              aria-label="Exam mode"
              className="hidden h-10 shrink-0 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)] sm:inline-flex"
            >
              <GraduationCap className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
              Exam mode
            </Link>

            <div className="hidden md:block">
              <AuthStatusPill redirectPath="/progress" />
            </div>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-6xl space-y-10 px-4 py-8 focus:outline-none sm:px-6 sm:py-10"
      >
        {/* Dedicated Landing + 20s Demo Slot for logged-out visitors */}
        {!user && !isSearching && (
          <section
            aria-labelledby="landing-heading"
            data-testid="logged-out-landing"
            className="grid gap-6 lg:grid-cols-12 lg:items-center"
          >
            <div className="space-y-4 text-left lg:col-span-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 py-1 text-xs font-medium text-[var(--muted-ink)]">
                <Sparkles className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
                Pakistani Urdu AI Tutor · {CURRICULUM_TOPICS.length} CS &amp; AI Topics
              </div>
              <h1
                id="landing-heading"
                className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl"
              >
                Dry run every exam step on paper before test day.
              </h1>
              <p className="text-sm leading-relaxed text-[var(--muted-ink)] sm:text-base">
                Ustad explains algorithms in natural Pakistani Urdu while tracing on a shared paper
                whiteboard, then checks your handwritten or typed step.
              </p>

              <ul className="space-y-1.5 text-xs text-[#CBD5E1]">
                <li className="flex items-center gap-2">
                  <CheckCircle2
                    className="size-3.5 shrink-0 text-[var(--accent-lime)]"
                    aria-hidden="true"
                  />
                  56 deterministic trace engines — numbers come from code, not guesses
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2
                    className="size-3.5 shrink-0 text-[var(--accent-lime)]"
                    aria-hidden="true"
                  />
                  Phone, Apple Pencil tablet &amp; offline-ready Text + Board fallback
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2
                    className="size-3.5 shrink-0 text-[var(--accent-lime)]"
                    aria-hidden="true"
                  />
                  Timed mock exams, oral Viva drills, and past-paper rubric grading
                </li>
              </ul>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Link
                  href="/session/dijkstra-shortest-path?problem=0"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-lime)] px-5 text-xs font-semibold text-[var(--chrome)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
                >
                  Start solving now
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <a
                  href="#problem-studio"
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-lime)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
                >
                  Paste exam question
                </a>
                <div className="md:hidden">
                  <AuthStatusPill redirectPath="/progress" />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <DemoVideoSlot />
            </div>
          </section>
        )}

        {/* Problem Studio (always reachable at top when signed in, or right below hero when logged out) */}
        {!isSearching && (
          <section
            id="problem-studio"
            aria-labelledby="hero-heading"
            className="mx-auto max-w-3xl text-center"
          >
            {user ? (
              <>
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 py-1 text-xs font-medium text-[var(--muted-ink)]">
                  <Sparkles className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
                  Urdu + English CS &amp; AI Exam Whiteboard · {CURRICULUM_TOPICS.length} Topics
                </div>
                <h1
                  id="hero-heading"
                  className="text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl"
                >
                  Dry run every step on paper before the exam.
                </h1>
              </>
            ) : (
              <h2 id="hero-heading" className="text-lg font-semibold text-[var(--text)] sm:text-xl">
                Jump straight in with your own question
              </h2>
            )}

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
                placeholder="Paste a problem or ask anything (e.g. Run Dijkstra from A, LL(1) table, Bayes theorem...)"
                className="w-full resize-none bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--muted-ink)] focus:outline-none sm:text-base"
              />

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--chrome-border)] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/exam?tab=intake"
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
                  >
                    <ImagePlus className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
                    Upload photo
                  </Link>

                  <Link
                    href="/exam"
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
                  >
                    <GraduationCap
                      className="size-4 text-[var(--accent-lime)]"
                      aria-hidden="true"
                    />
                    Exam mode
                  </Link>

                  <Link
                    href="/progress"
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
                  >
                    <BarChart3 className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
                    Progress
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
        )}

        {/* High-yield for exams OR Search results */}
        <section aria-labelledby="high-yield-heading">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 id="high-yield-heading" className="text-lg font-semibold text-[var(--text)]">
              {isSearching ? `Search results for "${searchQuery}"` : "High-yield for exams"}
            </h2>
            <span className="font-mono text-xs text-[var(--muted-ink)]">
              {isSearching
                ? `${searchedTopics.length} matching topics`
                : `${displayedTopics.length} featured (${searchedTopics.length} high-yield)`}
            </span>
          </div>

          {displayedTopics.length === 0 ? (
            <p className="rounded-[14px] border border-dashed border-[var(--chrome-border)] bg-[var(--chrome-2)] p-6 text-center text-sm text-[var(--muted-ink)]">
              No matching syllabus topics found. Try keywords like &ldquo;dijkstra&rdquo;,
              &ldquo;avl&rdquo;, &ldquo;k-map&rdquo;, or &ldquo;backprop&rdquo;.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {displayedTopics.map((topic) => (
                <TopicCard
                  key={topic.id}
                  topic={topic}
                  courseLabel={getCourseById(topic.courseId)?.code ?? topic.courseId}
                />
              ))}
            </div>
          )}
        </section>

        {/* Courses Grid (16 Courses -> 1 tap to /course/[id] -> 2nd tap to any topic) */}
        <section aria-labelledby="courses-heading">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 id="courses-heading" className="text-lg font-semibold text-[var(--text)]">
              Courses
            </h2>
            <span className="font-mono text-xs text-[var(--muted-ink)]">
              {courses.length} of {CURRICULUM_COURSES.length} subjects
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4">
            {courses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                topicCount={getTopicsByCourse(course.id).length}
              />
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
