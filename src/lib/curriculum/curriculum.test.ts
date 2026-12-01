import { beforeEach, describe, expect, it } from "vitest";
import { MockGeminiClient } from "@/lib/gemini/mock-client";
import { clearPrimerCache, generateTopicPrimer } from "@/lib/gemini/primer-service";
import { getTraceEngine } from "@/lib/trace/registry";
import {
  CURRICULUM_COURSES,
  CURRICULUM_TOPICS,
  getCourseById,
  getTopicById,
  getTopicsByCourse,
  HIGH_YIELD_CURRICULUM_TOPICS,
  searchCurriculum,
} from "./index";
import { buildCurriculumExamQuestion, buildTopicSessionBundle } from "./session-adapter";

describe("Typed curriculum catalog (16 courses & 80+ topics)", () => {
  it("contains all 16 CS/AI/Math courses and at least 80 validated topics", () => {
    expect(CURRICULUM_COURSES).toHaveLength(16);
    expect(CURRICULUM_TOPICS.length).toBeGreaterThanOrEqual(80);

    const expectedIds = [
      "dsa",
      "algorithms",
      "os",
      "dbms",
      "networks",
      "toc",
      "compiler",
      "coa",
      "digital-logic",
      "discrete-math",
      "probability",
      "linear-algebra",
      "calculus",
      "ai",
      "ml",
      "deep-learning",
    ];
    for (const id of expectedIds) {
      expect(getCourseById(id)).toBeDefined();
      expect(getTopicsByCourse(id).length).toBeGreaterThanOrEqual(4);
    }
  });

  it("ensures every prerequisite references a real topic and every traceEngine is registered", () => {
    for (const topic of CURRICULUM_TOPICS) {
      expect(getCourseById(topic.courseId)).toBeDefined();
      for (const prereqId of topic.prerequisites) {
        expect(getTopicById(prereqId)).toBeDefined();
      }
      if (topic.traceEngine) {
        expect(getTraceEngine(topic.traceEngine)).toBeDefined();
      }
      expect(topic.sampleProblems.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("supports client-side fuzzy search and high-yield exam filtering", () => {
    const empty = searchCurriculum("");
    expect(empty.topics.length).toBe(HIGH_YIELD_CURRICULUM_TOPICS.length);
    expect(empty.topics.every((t) => t.examFrequency === "high")).toBe(true);

    // Fuzzy & substring lookups
    expect(searchCurriculum("dijkstra").topics[0]?.id).toBe("dijkstra-shortest-path");
    expect(searchCurriculum("djkstra").topics.some((t) => t.id === "dijkstra-shortest-path")).toBe(
      true,
    );
    expect(searchCurriculum("k-map").topics.some((t) => t.id === "karnaugh-maps")).toBe(true);
    expect(searchCurriculum("backprop").topics.some((t) => t.id === "mlp-backpropagation")).toBe(
      true,
    );
  });

  it("builds practice session bundles and rubric-weighted exam questions from seeded sample problems", () => {
    const topic = getTopicById("dijkstra-shortest-path")!;
    const bundle = buildTopicSessionBundle(topic, 0);

    expect(bundle.session.title).toBe(topic.title);
    expect(bundle.initialBoardOps.some((o) => o.op === "diagram")).toBe(true);
    expect(bundle.sessionContext.trace?.algorithm).toBe("dijkstra");

    const examQ = buildCurriculumExamQuestion(topic, 0);
    expect(examQ.marks).toBe(topic.sampleProblems[0]!.marks);
    expect(examQ.rubric.reduce((acc, r) => acc + r.marks, 0)).toBe(examQ.marks);
  });
});

describe("Topic primer generator and server cache", () => {
  beforeEach(() => {
    clearPrimerCache();
  });

  it("generates a primer on first request and serves cached copy on subsequent calls", async () => {
    const client = new MockGeminiClient();
    const first = await generateTopicPrimer("dijkstra-shortest-path", "req-p1", client);
    expect(first.cached).toBe(false);
    expect(first.primer.topicId).toBe("dijkstra-shortest-path");
    expect(client.attemptCount).toBe(1);

    const second = await generateTopicPrimer("dijkstra-shortest-path", "req-p2", client);
    expect(second.cached).toBe(true);
    expect(second.primer).toEqual(first.primer);
    expect(client.attemptCount).toBe(1);
  });
});
