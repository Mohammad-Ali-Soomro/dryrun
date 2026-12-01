import { z } from "zod";
import rawCourses from "./courses.json";
import rawTopics from "./topics.json";
import {
  curriculumCourseSchema,
  curriculumTopicSchema,
  type CurriculumCourse,
  type CurriculumTopic,
} from "./schema";

export const CURRICULUM_COURSES: CurriculumCourse[] = z
  .array(curriculumCourseSchema)
  .parse(rawCourses);

export const CURRICULUM_TOPICS: CurriculumTopic[] = z.array(curriculumTopicSchema).parse(rawTopics);

const COURSE_MAP = new Map<string, CurriculumCourse>(
  CURRICULUM_COURSES.map((course) => [course.id, course]),
);

const TOPIC_MAP = new Map<string, CurriculumTopic>(
  CURRICULUM_TOPICS.map((topic) => [topic.id, topic]),
);

export const HIGH_YIELD_CURRICULUM_TOPICS: CurriculumTopic[] = CURRICULUM_TOPICS.filter(
  (topic) => topic.examFrequency === "high",
);

export function getCourseById(courseId: string): CurriculumCourse | undefined {
  return COURSE_MAP.get(courseId);
}

export function getTopicById(topicId: string): CurriculumTopic | undefined {
  return TOPIC_MAP.get(topicId);
}

export function getTopicsByCourse(courseId: string): CurriculumTopic[] {
  return CURRICULUM_TOPICS.filter((topic) => topic.courseId === courseId);
}

export function getPrerequisiteTopics(topic: CurriculumTopic): CurriculumTopic[] {
  return topic.prerequisites
    .map((id) => TOPIC_MAP.get(id))
    .filter((item): item is CurriculumTopic => item !== undefined);
}

/**
 * Lightweight client-side fuzzy scorer combining exact substring bonuses,
 * multi-token coverage, and ordered character-subsequence matching.
 */
export function fuzzyScoreText(text: string, query: string): number {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return 1;

  const haystack = text.toLowerCase();
  if (haystack === cleanQuery) return 120;
  if (haystack.startsWith(cleanQuery)) return 100;
  if (haystack.includes(cleanQuery)) return 85;

  const tokens = cleanQuery.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    let matchedTokens = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) {
        matchedTokens += 1;
      }
    }
    if (matchedTokens === tokens.length) {
      return 75;
    }
    if (matchedTokens > 0) {
      return 30 + Math.round((matchedTokens / tokens.length) * 30);
    }
  }

  // Ordered subsequence match (e.g. "dijk" -> "Dijkstra", "bpt" -> "B+ Tree")
  const compactQuery = cleanQuery.replace(/[^a-z0-9]/g, "");
  const compactText = haystack.replace(/[^a-z0-9]/g, "");
  if (!compactQuery) return 0;

  let qi = 0;
  let consecutive = 0;
  let bestConsecutive = 0;

  for (let ti = 0; ti < compactText.length && qi < compactQuery.length; ti += 1) {
    if (compactText[ti] === compactQuery[qi]) {
      qi += 1;
      consecutive += 1;
      if (consecutive > bestConsecutive) bestConsecutive = consecutive;
    } else {
      consecutive = 0;
    }
  }

  if (qi < compactQuery.length) {
    return 0;
  }

  // Require reasonable character density so noisy long strings don't false-match short queries
  if (compactQuery.length >= 3 && bestConsecutive < 2) {
    return 0;
  }

  return 20 + bestConsecutive * 8;
}

export interface CurriculumSearchResult {
  topics: CurriculumTopic[];
  courses: CurriculumCourse[];
}

export function searchCurriculum(query: string): CurriculumSearchResult {
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      topics: HIGH_YIELD_CURRICULUM_TOPICS,
      courses: CURRICULUM_COURSES,
    };
  }

  const scoredTopics = CURRICULUM_TOPICS.map((topic) => {
    const course = COURSE_MAP.get(topic.courseId);
    const titleScore = fuzzyScoreText(topic.title, trimmed) * 1.4;
    const idScore = fuzzyScoreText(topic.id.replace(/-/g, " "), trimmed) * 1.2;
    const courseScore = course
      ? Math.max(fuzzyScoreText(course.code, trimmed), fuzzyScoreText(course.name, trimmed))
      : 0;
    const summaryScore = fuzzyScoreText(topic.summary, trimmed) * 0.7;
    const traceScore = topic.traceEngine ? fuzzyScoreText(topic.traceEngine, trimmed) : 0;

    const best = Math.max(titleScore, idScore, courseScore, summaryScore, traceScore);
    return { topic, score: best };
  })
    .filter((entry) => entry.score > 18)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.topic);

  const matchedCourseIds = new Set(scoredTopics.map((t) => t.courseId));

  const courses = CURRICULUM_COURSES.filter((course) => {
    const directScore = Math.max(
      fuzzyScoreText(course.code, trimmed),
      fuzzyScoreText(course.name, trimmed),
      fuzzyScoreText(course.highYieldTag, trimmed),
    );
    return directScore > 20 || matchedCourseIds.has(course.id);
  });

  return {
    topics: scoredTopics,
    courses,
  };
}
