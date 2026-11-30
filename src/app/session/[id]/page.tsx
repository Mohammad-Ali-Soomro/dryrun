import { SessionShell } from "@/components/session/SessionShell";
import { getMockSession } from "@/lib/curriculum/mock-data";

interface SessionPageProps {
  params: Promise<{ id: string }>;
}

export default async function SessionPage({ params }: SessionPageProps) {
  const { id } = await params;
  const session = getMockSession(id);
  return <SessionShell session={session} />;
}
