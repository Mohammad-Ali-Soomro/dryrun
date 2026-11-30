import { describe, expect, it } from "vitest";
import { COURSES, HIGH_YIELD_TOPICS, filterTopicsAndCourses, getMockSession } from "./mock-data";

describe("curriculum mock data helpers", () => {
  it("contains all 15 required CS/AI courses", () => {
    expect(COURSES).toHaveLength(15);
    expect(COURSES.map((c) => c.code)).toContain("DSA");
    expect(COURSES.map((c) => c.code)).toContain("ML");
  });

  it("filters topics and courses case-insensitively", () => {
    const emptyQuery = filterTopicsAndCourses("   ");
    expect(emptyQuery.topics).toHaveLength(HIGH_YIELD_TOPICS.length);
    expect(emptyQuery.courses).toHaveLength(COURSES.length);

    const dsaResult = filterTopicsAndCourses("quicksort");
    expect(dsaResult.topics).toHaveLength(1);
    expect(dsaResult.topics[0]?.id).toBe("quicksort-partition");

    const osResult = filterTopicsAndCourses("operating");
    expect(osResult.courses.some((c) => c.code === "OS")).toBe(true);
  });

  it("returns mock session details for known and fallback ids", () => {
    const known = getMockSession("dijkstra-dry-run");
    expect(known.title).toBe("Dijkstra Shortest Path Dry Run");
    expect(known.totalSteps).toBe(7);

    const fallback = getMockSession("custom-session");
    expect(fallback.id).toBe("custom-session");
    expect(fallback.subtitles.urdu).toContain("stack");
  });
});
