"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Keyboard, MicOff, RefreshCw, Volume2, WifiOff, X } from "lucide-react";
import { classifyLiveOrApiError } from "@/lib/live/errors";
import { getSharedLiveSession } from "@/lib/live/LiveSession";
import { useLiveStore } from "@/store/live-store";

interface ErrorRecoveryBannerProps {
  onRetryPlan?: () => void;
}

export function ErrorRecoveryBanner({ onRetryPlan }: ErrorRecoveryBannerProps) {
  const [isOffline, setIsOffline] = useState(false);

  const error = useLiveStore((s) => s.error);
  const errorDetails = useLiveStore((s) => s.errorDetails);
  const idleDisconnected = useLiveStore((s) => s.idleDisconnected);
  const textFallbackMode = useLiveStore((s) => s.textFallbackMode);
  const modelFallbackUsed = useLiveStore((s) => s.modelFallbackUsed);
  const setError = useLiveStore((s) => s.setError);
  const setIdleDisconnected = useLiveStore((s) => s.setIdleDisconnected);
  const setTextFallbackMode = useLiveStore((s) => s.setTextFallbackMode);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncOnline = () => {
      const offline = navigator.onLine === false;
      setIsOffline(offline);
      if (offline) {
        const classified = classifyLiveOrApiError(new Error("offline"), { isOffline: true });
        setError(classified.message, classified);
      }
    };
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, [setError]);

  if (idleDisconnected && !error) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="idle-continue-banner"
        className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-2.5 rounded-[14px] border border-[var(--accent-lime)]/50 bg-[var(--chrome-2)]/95 px-3.5 py-2.5 text-xs text-[var(--text)] shadow-lg backdrop-blur"
      >
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[var(--accent-lime)]">
            Paused after 90s idle to save minutes
          </p>
          <p className="text-[11px] text-[#B8C0D0]">
            90s khamoshi ke baad voice pause ki gayi — wahin se dubara shuru karein.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIdleDisconnected(false);
              void getSharedLiveSession().start();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-3.5 text-xs font-semibold text-[var(--chrome)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Tap to continue
          </button>
          <button
            type="button"
            onClick={() => {
              setIdleDisconnected(false);
              setTextFallbackMode(true);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--chrome-border)] px-3 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent-lime)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
          >
            <Keyboard className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
            Text mode
          </button>
        </div>
      </div>
    );
  }

  if (!error && !isOffline && !modelFallbackUsed) {
    return null;
  }

  if (modelFallbackUsed && !error && !isOffline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mx-auto flex w-full max-w-2xl items-center justify-between gap-2 rounded-[12px] border border-[var(--chrome-border)] bg-[var(--chrome-2)]/95 px-3 py-1.5 text-[11px] text-[#B8C0D0]"
      >
        <span className="inline-flex items-center gap-1.5">
          <Volume2 className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
          Primary Live model busy — automatically using fallback{" "}
          <code className="font-mono text-[var(--accent-lime)]">{modelFallbackUsed}</code>
        </span>
      </div>
    );
  }

  const activeDetails =
    errorDetails ?? classifyLiveOrApiError(new Error(error ?? "Connection issue"), { isOffline });

  const Icon =
    activeDetails.code === "offline"
      ? WifiOff
      : activeDetails.code === "mic_denied"
        ? MicOff
        : AlertTriangle;

  return (
    <div
      role="alert"
      data-error-code={activeDetails.code}
      className="mx-auto flex w-full max-w-2xl flex-col gap-2 rounded-[14px] border border-[var(--wrong)]/60 bg-[var(--chrome-2)]/95 px-3.5 py-2.5 text-xs text-[var(--text)] shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon className="mt-0.5 size-4 shrink-0 text-[#FCA5A5]" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-semibold text-[#FCA5A5]">{activeDetails.title}</p>
          <p className="text-[11px] leading-relaxed text-[#CBD5E1]">{activeDetails.message}</p>
          <p dir="rtl" lang="ur" className="urdu-subtitle mt-0.5 text-right text-xs text-[#E2E8F0]">
            {activeDetails.urduHint}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
        {activeDetails.code === "invalid_plan_json" && onRetryPlan && (
          <button
            type="button"
            onClick={onRetryPlan}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-lime)] px-3 text-[11px] font-semibold text-[var(--chrome)]"
          >
            <RefreshCw className="size-3" aria-hidden="true" />
            Retry plan
          </button>
        )}
        {!textFallbackMode && (
          <button
            type="button"
            onClick={() => setTextFallbackMode(true)}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--accent-lime)]/60 bg-[var(--chrome)] px-3 text-[11px] font-semibold text-[var(--accent-lime)]"
          >
            <Keyboard className="size-3.5" aria-hidden="true" />
            Use text mode
          </button>
        )}
        <button
          type="button"
          aria-label="Dismiss alert"
          onClick={() => setError(null)}
          className="flex size-7 items-center justify-center rounded-full border border-[var(--chrome-border)] text-[#B8C0D0] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
