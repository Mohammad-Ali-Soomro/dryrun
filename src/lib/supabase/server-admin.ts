import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let adminClient: SupabaseClient | null | undefined;

/**
 * Server-only Supabase client using SUPABASE_SERVICE_ROLE_KEY for quota & telemetry.
 * Returns null if Supabase credentials are missing or if called outside the server.
 */
export function getSupabaseServerAdmin(): SupabaseClient | null {
  if (typeof window !== "undefined") {
    return null;
  }
  if (adminClient !== undefined) {
    return adminClient;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    adminClient = null;
    return null;
  }
  adminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return adminClient;
}
