"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Clock,
  GraduationCap,
  ImagePlus,
  Search,
  Sparkles,
} from "lucide-react";
import { CourseCard } from "@/components/exam/CourseCard";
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
                placeholder={`Search ${CURRICULUM_TOPICS.length} topics, Dijkstra, K-Map, B+ tree...`}
                className="h-10 w-full rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] pr-4 pl-10 text-sm text-[var(--text)] placeholder:text-[var(--muted-ink)] focus-visible:border-[var(--accent-lime)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
              />
            </div>

            <Link
              href="/progress"
              className="hidden h-10 shrink-0 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)] sm:inline-flex"
            >
              <BarChart3 className="size-4 text-[var(--accent-lime)]" aria-hidden="true" />
              Progress
            </Link>

            <Link
              href="/exam"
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

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
        {/* Hero Input (hidden/compact only when actively searching? keep visible for immediate access) */}
        {!isSearching && (
          <section aria-labelledby="hero-heading" className="mx-auto max-w-3xl text-center">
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
