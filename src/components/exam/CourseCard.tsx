import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { CurriculumCourse } from "@/lib/curriculum/schema";

interface CourseCardProps {
  course: CurriculumCourse;
  topicCount: number;
}

export function CourseCard({ course, topicCount }: CourseCardProps) {
  return (
    <Link
      href={`/course/${course.id}`}
      className="group flex flex-col justify-between rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-lime)]">
          {course.code}
        </span>
        <ChevronRight
          className="size-4 text-[var(--muted-ink)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-lime)]"
          aria-hidden="true"
        />
      </div>

      <div className="mt-3">
        <h3 className="text-sm font-semibold text-[var(--text)]">{course.name}</h3>
        <p className="mt-1 text-xs text-[var(--muted-ink)]">{course.highYieldTag}</p>
      </div>

      <div className="mt-3 font-mono text-[11px] text-[var(--muted-ink)]">
        {topicCount} exam topics
      </div>
    </Link>
  );
}
