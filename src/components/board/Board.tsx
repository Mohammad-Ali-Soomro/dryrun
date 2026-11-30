import { cn } from "@/lib/utils";

interface BoardProps {
  className?: string;
}

export function Board({ className }: BoardProps) {
  return (
    <section
      aria-label="Shared whiteboard paper"
      className={cn(
        "paper-surface relative mx-auto w-full max-w-[880px] rounded-[14px] border border-[#E6E2D6] text-[var(--student-ink)]",
        "min-h-[680px] sm:min-h-[820px] lg:min-h-[960px]",
        className,
      )}
    />
  );
}
