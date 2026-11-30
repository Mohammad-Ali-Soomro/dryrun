import Link from "next/link";
import { PenTool } from "lucide-react";

interface DryRunLogoProps {
  compact?: boolean;
}

export function DryRunLogo({ compact = false }: DryRunLogoProps) {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
      aria-label="DryRun home"
    >
      <span className="flex size-8 items-center justify-center rounded-full bg-[var(--accent-lime)] text-[var(--chrome)]">
        <PenTool className="size-4" aria-hidden="true" />
      </span>
      {!compact && (
        <span className="flex items-baseline gap-1.5">
          <span className="text-base font-semibold tracking-tight text-[var(--text)]">DryRun</span>
          <span className="hidden rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--muted-ink)] sm:inline-block">
            BETA
          </span>
        </span>
      )}
    </Link>
  );
}
