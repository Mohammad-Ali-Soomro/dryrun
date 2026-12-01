import { SessionShell } from "@/components/session/SessionShell";
import { resolveSessionBundleFromParams } from "@/lib/curriculum/session-adapter";

interface SessionPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ problem?: string; q?: string }>;
}

export default async function SessionPage({ params, searchParams }: SessionPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const bundle = resolveSessionBundleFromParams({
    id,
    problemParam: query.problem,
    queryText: query.q,
  });

  return (
    <SessionShell
      session={bundle.session}
      initialBoardOps={bundle.initialBoardOps}
      initialSessionContext={bundle.sessionContext}
    />
  );
}
