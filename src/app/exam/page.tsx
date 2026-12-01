import { ExamWorkspace } from "@/components/exam/ExamWorkspace";
import { getTopicById } from "@/lib/curriculum";
import { buildCurriculumExamQuestion } from "@/lib/curriculum/session-adapter";

interface ExamPageProps {
  searchParams: Promise<{ topic?: string; problem?: string; tab?: string }>;
}

export default async function ExamPage({ searchParams }: ExamPageProps) {
  const query = await searchParams;
  const topic = query.topic ? getTopicById(query.topic) : undefined;
  const problemIndex = query.problem ? Math.max(0, Number.parseInt(query.problem, 10) || 0) : 0;
  const initialQuestion = topic ? buildCurriculumExamQuestion(topic, problemIndex) : undefined;
  const initialTab = query.tab === "intake" ? "intake" : "generate";

  return <ExamWorkspace initialQuestion={initialQuestion} initialTab={initialTab} />;
}
