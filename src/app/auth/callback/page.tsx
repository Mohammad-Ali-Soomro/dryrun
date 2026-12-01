"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { usePersistenceStore } from "@/store/persistence-store";

function CallbackRunner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState("Completing Google sign-in...");
  const refreshAuthAndCloud = usePersistenceStore((s) => s.refreshAuthAndCloud);

  useEffect(() => {
    const code = searchParams.get("code");
    const nextPath = searchParams.get("next") || "/progress";
    const client = getSupabaseBrowserClient();

    async function run() {
      if (client && code) {
        const { error } = await client.auth.exchangeCodeForSession(code);
        if (error) {
          setStatus(`Sign-in failed: ${error.message}`);
          return;
        }
      }
      await refreshAuthAndCloud();
      router.replace(nextPath);
    }

    void run();
  }, [searchParams, router, refreshAuthAndCloud]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--chrome)] px-4 text-[var(--text)]">
      <Loader2 className="size-7 animate-spin text-[var(--accent-lime)]" aria-hidden="true" />
      <p className="text-sm font-medium">{status}</p>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--chrome)] text-sm text-[var(--text)]">
          Authenticating...
        </div>
      }
    >
      <CallbackRunner />
    </Suspense>
  );
}
