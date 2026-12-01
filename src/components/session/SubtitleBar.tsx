"use client";

import type { SubtitleLanguage } from "@/lib/curriculum/mock-data";
import { cn } from "@/lib/utils";
import { useLiveStore } from "@/store/live-store";

interface SubtitleBarProps {
  subtitles?: Record<SubtitleLanguage, string>;
  language?: SubtitleLanguage;
  onLanguageChange?: (language: SubtitleLanguage) => void;
}

const LANGUAGE_OPTIONS: { value: SubtitleLanguage; label: string }[] = [
  { value: "urdu", label: "Urdu" },
  { value: "roman", label: "Roman" },
  { value: "english", label: "English" },
];

export function SubtitleBar({
  subtitles: staticSubtitles,
  language: controlledLanguage,
  onLanguageChange,
}: SubtitleBarProps) {
  const liveStatus = useLiveStore((s) => s.status);
  const liveSubtitles = useLiveStore((s) => s.subtitles);
  const liveLanguage = useLiveStore((s) => s.subtitleLanguage);
  const setLiveLanguage = useLiveStore((s) => s.setSubtitleLanguage);

  const activeLanguage = controlledLanguage ?? liveLanguage;
  const hasLiveContent = Boolean(
    liveSubtitles.urdu.trim() || liveSubtitles.roman.trim() || liveSubtitles.english.trim(),
  );
  const useLiveText = hasLiveContent || !staticSubtitles || liveStatus !== "idle";

  const activeSource = useLiveText ? liveSubtitles : staticSubtitles;
  const rawText = activeSource?.[activeLanguage]?.trim() || "";

  let displayText = rawText;
  if (!displayText && useLiveText) {
    if (activeLanguage === "roman" && liveSubtitles.urdu.trim()) {
      displayText = liveSubtitles.urdu.trim();
    } else if (activeLanguage === "english" && liveSubtitles.urdu.trim()) {
      displayText = liveSubtitles.roman.trim() || liveSubtitles.urdu.trim();
    } else if (liveStatus === "listening") {
      displayText = "Sun raha hoon — poochhein...";
    } else if (liveStatus === "thinking") {
      displayText = "Soch raha hoon...";
    } else {
      displayText = "Tap mic to start live voice explanation.";
    }
  }

  const isUrdu =
    activeLanguage === "urdu" && Boolean(rawText || !useLiveText || liveSubtitles.urdu);

  function handleSelectLanguage(next: SubtitleLanguage) {
    setLiveLanguage(next);
    onLanguageChange?.(next);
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
          dir={isUrdu ? "rtl" : "ltr"}
          lang={isUrdu ? "ur" : "en"}
          data-testid="live-subtitle-text"
          className={cn(
            "flex-1 text-[var(--text)]",
            isUrdu
              ? "urdu-subtitle text-right text-base sm:text-lg"
              : "text-sm leading-relaxed sm:text-[15px]",
          )}
        >
          {displayText}
        </p>

        <div
          role="group"
          aria-label="Subtitle language"
          className="inline-flex shrink-0 self-end rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] p-0.5 sm:self-center"
        >
          {LANGUAGE_OPTIONS.map((option) => {
            const active = activeLanguage === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleSelectLanguage(option.value)}
                aria-pressed={active}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]",
                  active
                    ? "bg-[var(--accent-lime)] text-[var(--chrome)]"
                    : "text-[var(--muted-ink)] hover:text-[var(--text)]",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
