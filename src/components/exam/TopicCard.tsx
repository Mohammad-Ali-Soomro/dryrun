import Link from "next/link";
import { ArrowUpRight, Cpu, FileText } from "lucide-react";
import type { CurriculumTopic } from "@/lib/curriculum/schema";

interface TopicCardProps {
  topic: CurriculumTopic;
  courseLabel: string;
}

export function TopicCard({ topic, courseLabel }: TopicCardProps) {
  return (
    <Link
      href={`/topic/${topic.id}`}
      className="group flex flex-col justify-between rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)] p-4 transition-colors hover:border-[var(--accent-lime)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
    >
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-2.5 py-0.5 font-mono text-xs font-medium text-[var(--text)]">
            {courseLabel}
          </span>
          <span className="rounded-full bg-[var(--accent-lime)]/15 px-2.5 py-0.5 text-xs font-medium capitalize text-[var(--accent-lime)]">
            {topic.examFrequency} yield
          </span>
        </div>
        <h3 className="text-base font-semibold leading-snug text-[var(--text)] group-hover:text-[var(--accent-lime)]">
          {topic.title}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted-ink)]">{topic.summary}</p>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-[var(--chrome-border)] pt-3 text-xs text-[var(--muted-ink)]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <FileText className="size-3.5" aria-hidden="true" />
            {topic.sampleProblems.length} problems
          </span>
          {topic.traceEngine && (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--accent-lime)]">
              <Cpu className="size-3" aria-hidden="true" />
              {topic.traceEngine}
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 font-medium text-[var(--text)] group-hover:text-[var(--accent-lime)]">
          Open
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
