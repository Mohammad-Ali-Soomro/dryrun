import { SessionReplayView } from "@/components/session/SessionReplayView";

interface ReplayPageProps {
  params: Promise<{ id: string }>;
}

export default async function SessionReplayPage({ params }: ReplayPageProps) {
  const { id } = await params;
  return <SessionReplayView sessionId={id} />;
}
