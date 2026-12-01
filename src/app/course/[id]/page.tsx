import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Cpu, FileText } from "lucide-react";
import { DryRunLogo } from "@/components/ui/DryRunLogo";
import { getCourseById, getTopicsByCourse } from "@/lib/curriculum";
import { cn } from "@/lib/utils";

interface CoursePageProps {
  params: Promise<{ id: string }>;
}

const FREQ_ORDER = { high: 0, medium: 1, low: 2 } as const;

export default async function CoursePage({ params }: CoursePageProps) {
  const { id } = await params;
  const course = getCourseById(id);
  if (!course) {
    notFound();
  }

  const topics = [...getTopicsByCourse(course.id)].sort(
    (a, b) => FREQ_ORDER[a.examFrequency] - FREQ_ORDER[b.examFrequency],
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--chrome)] text-[var(--text)]">
      <header className="border-b border-[var(--chrome-border)] bg-[var(--chrome)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <DryRunLogo />
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-lime)]/70"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            All courses
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[var(--accent-lime)]/15 px-3 py-0.5 font-mono text-xs font-semibold text-[var(--accent-lime)]">
              {course.code}
            </span>
            <span className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 py-0.5 font-mono text-xs text-[var(--muted-ink)]">
              {topics.length} syllabus topics
            </span>
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{course.name}</h1>
          <p className="mt-1.5 text-sm text-[var(--muted-ink)]">{course.description}</p>
        </section>

        <section aria-label="Course topics" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {topics.map((topic) => (
            <Link
              key={topic.id}
              href={`/topic/${topic.id}`}
              className="group flex flex-col justify-between rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 transition-colors hover:border-[var(--accent-lime)]/70"
            >
              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold capitalize",
                      topic.examFrequency === "high"
                        ? "bg-[var(--accent-lime)]/15 text-[var(--accent-lime)]"
                        : topic.examFrequency === "medium"
                          ? "bg-[#FBBF24]/15 text-[#FDE68A]"
                          : "border border-[var(--chrome-border)] text-[var(--muted-ink)]",
                    )}
                  >
                    {topic.examFrequency} yield
                  </span>
                  {topic.traceEngine && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--muted-ink)]">
                      <Cpu className="size-3 text-[var(--accent-lime)]" aria-hidden="true" />
                      {topic.traceEngine}
                    </span>
                  )}
                </div>
                <h2 className="text-base font-semibold text-[var(--text)] group-hover:text-[var(--accent-lime)]">
                  {topic.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted-ink)]">
                  {topic.summary}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--chrome-border)] pt-3 text-xs text-[var(--muted-ink)]">
                <span className="inline-flex items-center gap-1 font-mono">
                  <FileText className="size-3.5" aria-hidden="true" />
                  {topic.sampleProblems.length} sample problems
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-[var(--text)] group-hover:text-[var(--accent-lime)]">
                  Open topic
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </span>
              </div>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
