import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { base64ToUint8 } from "@/lib/live/pcm";
import type {
  AuthUserSummary,
  SavedAttemptRecord,
  SavedSessionRecord,
  TopicProgressRecord,
} from "./types";

export const INK_SNAPSHOTS_BUCKET = "ink-snapshots";

let browserClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && anonKey);
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (typeof window === "undefined" || !isSupabaseConfigured()) {
    return null;
  }
  if (!browserClient) {
    browserClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(),
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim(),
      {
        auth: {
          flowType: "pkce",
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      },
    );
  }
  return browserClient;
}

export async function getCurrentSupabaseUser(): Promise<AuthUserSummary | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;
  const { data } = await client.auth.getUser();
  if (!data.user) return null;
  const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
  return {
    id: data.user.id,
    email: data.user.email ?? null,
    displayName:
      (typeof meta.full_name === "string" && meta.full_name) ||
      (typeof meta.name === "string" && meta.name) ||
      data.user.email ||
      null,
    avatarUrl: typeof meta.avatar_url === "string" ? meta.avatar_url : null,
  };
}

export async function signInWithGoogleOAuth(redirectPath = "/progress"): Promise<void> {
  const client = getSupabaseBrowserClient();
  if (!client) {
    throw new Error(
      "Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL / ANON_KEY) are not configured.",
    );
  }
  const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectPath)}`;
  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });
  if (error) {
    throw error;
  }
}

export async function signOutSupabase(): Promise<void> {
  const client = getSupabaseBrowserClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function uploadInkSnapshot(params: {
  userId: string;
  sessionId: string;
  stepId: string;
  pngBase64: string;
}): Promise<string | null> {
  const client = getSupabaseBrowserClient();
  if (!client || !params.pngBase64) return null;

  const bytes = base64ToUint8(params.pngBase64);
  if (bytes.byteLength === 0) return null;

  const safeStep = params.stepId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const path = `${params.userId}/${params.sessionId}/${safeStep}-${Date.now()}.png`;
  const { error } = await client.storage
    .from(INK_SNAPSHOTS_BUCKET)
    .upload(path, bytes, { contentType: "image/png", upsert: false });

  if (error) {
    return null;
  }
  return path;
}

export async function upsertRemoteSession(
  userId: string,
  session: SavedSessionRecord,
): Promise<boolean> {
  const client = getSupabaseBrowserClient();
  if (!client) return false;

  const { error } = await client.from("sessions").upsert(
    {
      id: session.id,
      user_id: userId,
      topic_id: session.topicId,
      title: session.title,
      course: session.course,
      problem: session.problem,
      lesson_plan: session.lessonPlan,
      board_ops: session.boardOps,
      transcript: session.transcript,
      mode: session.mode,
      score: session.score,
      duration_seconds: session.durationSeconds,
      created_at: session.createdAt,
      updated_at: session.updatedAt,
    },
    { onConflict: "id" },
  );

  return !error;
}

export async function upsertRemoteAttempt(
  userId: string,
  attempt: SavedAttemptRecord,
): Promise<boolean> {
  const client = getSupabaseBrowserClient();
  if (!client) return false;

  const { error } = await client.from("attempts").upsert(
    {
      id: attempt.id,
      session_id: attempt.sessionId,
      user_id: userId,
      step_id: attempt.stepId,
      verdict: attempt.verdict,
      hints_used: attempt.hintsUsed,
      attempts: attempt.attempts,
      ink_path: attempt.inkPath ?? null,
      created_at: attempt.createdAt,
    },
    { onConflict: "id" },
  );

  return !error;
}

export async function upsertRemoteProgress(
  userId: string,
  progress: TopicProgressRecord,
): Promise<boolean> {
  const client = getSupabaseBrowserClient();
  if (!client) return false;

  const { error } = await client.from("progress").upsert(
    {
      user_id: userId,
      topic_id: progress.topicId,
      mastery: progress.mastery,
      attempts_count: progress.attemptsCount,
      hints_total: progress.hintsTotal,
      study_seconds: progress.studySeconds,
      last_seen: progress.lastSeen,
    },
    { onConflict: "user_id,topic_id" },
  );

  return !error;
}

export async function fetchRemoteSessionById(
  sessionId: string,
): Promise<SavedSessionRecord | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;

  const { data, error } = await client
    .from("sessions")
    .select("*")
    .eq("id", sessionId)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as Record<string, unknown>;
  return {
    id: String(row.id),
    topicId: (row.topic_id as string | null) ?? null,
    title: String(row.title ?? "Saved Session"),
    course: String(row.course ?? "Algorithms"),
    problem: (row.problem as Record<string, unknown>) ?? {},
    lessonPlan: (row.lesson_plan as Record<string, unknown>) ?? {},
    boardOps: Array.isArray(row.board_ops) ? row.board_ops : [],
    transcript: Array.isArray(row.transcript) ? row.transcript : [],
    mode: (row.mode as SavedSessionRecord["mode"]) ?? "teach",
    score: typeof row.score === "number" ? row.score : null,
    durationSeconds: Number(row.duration_seconds ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
    syncedToCloud: true,
  };
}

export async function fetchRemoteDashboardData(): Promise<{
  sessions: SavedSessionRecord[];
  progress: TopicProgressRecord[];
} | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;

  const [sessRes, progRes] = await Promise.all([
    client.from("sessions").select("*").order("updated_at", { ascending: false }).limit(30),
    client.from("progress").select("*").order("mastery", { ascending: true }),
  ]);

  if (sessRes.error || progRes.error) return null;

  const sessions: SavedSessionRecord[] = (sessRes.data ?? []).map((row) => ({
    id: String(row.id),
    topicId: (row.topic_id as string | null) ?? null,
    title: String(row.title ?? "Saved Session"),
    course: String(row.course ?? "Algorithms"),
    problem: (row.problem as Record<string, unknown>) ?? {},
    lessonPlan: (row.lesson_plan as Record<string, unknown>) ?? {},
    boardOps: Array.isArray(row.board_ops) ? row.board_ops : [],
    transcript: Array.isArray(row.transcript) ? row.transcript : [],
    mode: (row.mode as SavedSessionRecord["mode"]) ?? "teach",
    score: typeof row.score === "number" ? row.score : null,
    durationSeconds: Number(row.duration_seconds ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
    syncedToCloud: true,
  }));

  const progress: TopicProgressRecord[] = (progRes.data ?? []).map((row) => ({
    topicId: String(row.topic_id),
    mastery: Number(row.mastery ?? 0),
    attemptsCount: Number(row.attempts_count ?? 0),
    hintsTotal: Number(row.hints_total ?? 0),
    studySeconds: Number(row.study_seconds ?? 0),
    lastSeen: String(row.last_seen ?? new Date().toISOString()),
  }));

  return { sessions, progress };
}
