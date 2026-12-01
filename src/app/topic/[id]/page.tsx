import { notFound } from "next/navigation";
import { TopicView } from "@/components/curriculum/TopicView";
import { getCourseById, getPrerequisiteTopics, getTopicById } from "@/lib/curriculum";
import { buildDeterministicPrimer } from "@/lib/gemini/primer-service";

interface TopicPageProps {
  params: Promise<{ id: string }>;
}

export default async function TopicPage({ params }: TopicPageProps) {
  const { id } = await params;
  const topic = getTopicById(id);
  if (!topic) {
    notFound();
  }

  const course = getCourseById(topic.courseId);
  const prerequisites = getPrerequisiteTopics(topic);
  const fallbackPrimer = buildDeterministicPrimer(topic);

  return (
    <TopicView
      topic={topic}
      course={course}
      prerequisites={prerequisites}
      fallbackPrimer={fallbackPrimer}
    />
  );
}
