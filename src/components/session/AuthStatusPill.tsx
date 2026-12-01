"use client";

import { useEffect, useState } from "react";
import { CloudUpload, LogIn, LogOut, User } from "lucide-react";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
  signInWithGoogleOAuth,
  signOutSupabase,
} from "@/lib/supabase/client";
import { usePersistenceStore } from "@/store/persistence-store";

export function AuthStatusPill({ redirectPath = "/progress" }: { redirectPath?: string }) {
  const user = usePersistenceStore((s) => s.user);
  const refreshAuthAndCloud = usePersistenceStore((s) => s.refreshAuthAndCloud);
  const setUser = usePersistenceStore((s) => s.setUser);
  const getPendingGuestCount = usePersistenceStore((s) => s.getPendingGuestCount);
  const importGuestDataToAccount = usePersistenceStore((s) => s.importGuestDataToAccount);
  const importInProgress = usePersistenceStore((s) => s.importInProgress);

  const [authError, setAuthError] = useState<string | null>(null);
  const configured = isSupabaseConfigured();
  const pendingGuestCount = getPendingGuestCount();

  useEffect(() => {
    void refreshAuthAndCloud();
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const { data } = client.auth.onAuthStateChange(() => {
      void refreshAuthAndCloud();
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, [refreshAuthAndCloud]);

  async function handleGoogleLogin() {
    setAuthError(null);
    try {
      await signInWithGoogleOAuth(redirectPath);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Configure Supabase keys in .env.local to sign in.",
      );
    }
  }

  async function handleSignOut() {
    await signOutSupabase();
    setUser(null);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {user ? (
        <>
          {pendingGuestCount > 0 && (
            <button
              type="button"
              disabled={importInProgress}
              onClick={() => void importGuestDataToAccount()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-lime)] px-3.5 text-xs font-semibold text-[var(--chrome)] disabled:opacity-50"
            >
              <CloudUpload className="size-3.5" aria-hidden="true" />
              Import {pendingGuestCount} guest items
            </button>
          )}
          <span className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3 text-xs font-medium text-[var(--text)]">
            <User className="size-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
            <span className="max-w-[120px] truncate">{user.displayName ?? user.email}</span>
          </span>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome)] px-3 text-xs text-[var(--muted-ink)] hover:text-[var(--text)]"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
            Sign out
          </button>
        </>
      ) : configured ? (
        <button
          type="button"
          onClick={() => void handleGoogleLogin()}
          title="Sign in to sync your learning across devices"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent-lime)]/70"
        >
          <LogIn className="size-3.5 text-[#66864a]" aria-hidden="true" />
          <span>Sign in</span>
        </button>
      ) : (
        <span className="inline-flex h-9 items-center gap-2 rounded-full bg-[#edf4e6] px-3.5 text-xs font-medium text-[#5c7648]">
          <span className="size-1.5 rounded-full bg-[#85ae5b]" />
          Guest access
        </span>
      )}
      {authError && (
        <span role="alert" className="text-[11px] text-[#FCA5A5]">
          {authError}
        </span>
      )}
    </div>
  );
}
