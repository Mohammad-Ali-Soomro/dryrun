"use client";

import type { SubtitleLanguage } from "@/lib/curriculum/mock-data";
import { useLiveStore } from "@/store/live-store";

interface SubtitleBarProps {
  subtitles?: Record<SubtitleLanguage, string>;
  language?: SubtitleLanguage;
  onLanguageChange?: (language: SubtitleLanguage) => void;
}

export function SubtitleBar({ subtitles: staticSubtitles }: SubtitleBarProps) {
  const liveStatus = useLiveStore((s) => s.status);
  const liveSubtitles = useLiveStore((s) => s.subtitles);
  const hasLiveContent = Boolean(
    liveSubtitles.urdu.trim() || liveSubtitles.roman.trim() || liveSubtitles.english.trim(),
  );
  const useLiveText = hasLiveContent || !staticSubtitles || liveStatus !== "idle";

  const activeSource = useLiveText ? liveSubtitles : staticSubtitles;
  const rawText = activeSource?.english?.trim() || liveSubtitles.urdu.trim() || "";

  let displayText = rawText;
  if (!displayText && useLiveText) {
    if (liveStatus === "listening") {
      displayText = "I’m listening. Ask me anything about this problem.";
    } else if (liveStatus === "thinking") {
      displayText = "Thinking through the next step…";
    } else {
      displayText = "Start a voice session for a spoken explanation.";
    }
  }

  return (
    <div
      role="region"
      aria-label="Live tutor captions"
      aria-live="polite"
      className="mx-auto w-full max-w-2xl rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)]/95 px-3.5 py-2.5 backdrop-blur sm:px-4"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <p
          dir="ltr"
          lang="en"
          data-testid="live-subtitle-text"
          className="flex-1 text-sm leading-relaxed text-[var(--text)] sm:text-[15px]"
        >
          {displayText}
        </p>

        <span className="shrink-0 self-end rounded-full bg-[#edf4e6] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#5d7b46] sm:self-center">
          English
        </span>
      </div>
    </div>
  );
}
