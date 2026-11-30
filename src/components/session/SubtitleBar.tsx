"use client";

import type { SubtitleLanguage } from "@/lib/curriculum/mock-data";
import { cn } from "@/lib/utils";

interface SubtitleBarProps {
  subtitles: Record<SubtitleLanguage, string>;
  language: SubtitleLanguage;
  onLanguageChange: (language: SubtitleLanguage) => void;
}

const LANGUAGE_OPTIONS: { value: SubtitleLanguage; label: string }[] = [
  { value: "urdu", label: "Urdu" },
  { value: "roman", label: "Roman" },
  { value: "english", label: "English" },
];

export function SubtitleBar({ subtitles, language, onLanguageChange }: SubtitleBarProps) {
  const isUrdu = language === "urdu";

  return (
    <div className="mx-auto w-full max-w-2xl rounded-[14px] border border-[var(--chrome-border)] bg-[var(--chrome-2)]/95 px-3.5 py-2.5 backdrop-blur sm:px-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <p
          dir={isUrdu ? "rtl" : "ltr"}
          lang={isUrdu ? "ur" : "en"}
          className={cn(
            "flex-1 text-[var(--text)]",
            isUrdu
              ? "urdu-subtitle text-right text-base sm:text-lg"
              : "text-sm leading-relaxed sm:text-[15px]",
          )}
        >
          {subtitles[language]}
        </p>

        <div
          role="group"
          aria-label="Subtitle language"
          className="inline-flex shrink-0 self-end rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] p-0.5 sm:self-center"
        >
          {LANGUAGE_OPTIONS.map((option) => {
            const active = language === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onLanguageChange(option.value)}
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
