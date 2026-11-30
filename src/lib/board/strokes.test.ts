import { beforeEach, describe, expect, it } from "vitest";
import {
  buildFreehandPath,
  computeCropTransform,
  computeStrokesBoundingBox,
  filterStrokesSincePrompt,
  findHitStrokeId,
  type StudentStroke,
} from "./strokes";
import { useStrokeStore } from "@/store/stroke-store";

const makeStroke = (
  id: string,
  points: [number, number, number][],
  createdAt = 1000,
  width = 4,
): StudentStroke => ({
  id,
  points,
  color: "#111827",
  width,
  createdAt,
});

describe("stroke store & undo/redo", () => {
  beforeEach(() => {
    useStrokeStore.getState().reset();
  });

  it("supports addStroke, stroke-level eraseStroke, undo, and redo", () => {
    const s1 = makeStroke("s1", [
      [10, 10, 0.5],
      [40, 20, 0.7],
    ]);
    const s2 = makeStroke("s2", [
      [80, 80, 0.6],
      [120, 90, 0.8],
    ]);

    useStrokeStore.getState().addStroke(s1);
    useStrokeStore.getState().addStroke(s2);
    expect(useStrokeStore.getState().strokes.map((s) => s.id)).toEqual(["s1", "s2"]);

    // Undo second stroke
    useStrokeStore.getState().undo();
    expect(useStrokeStore.getState().strokes.map((s) => s.id)).toEqual(["s1"]);

    // Redo restores it
    useStrokeStore.getState().redo();
    expect(useStrokeStore.getState().strokes.map((s) => s.id)).toEqual(["s1", "s2"]);

    // Erase first stroke and undo erase
    useStrokeStore.getState().eraseStroke("s1");
    expect(useStrokeStore.getState().strokes.map((s) => s.id)).toEqual(["s2"]);

    useStrokeStore.getState().undo();
    expect(useStrokeStore.getState().strokes.map((s) => s.id)).toEqual(["s1", "s2"]);

    // Adding a new stroke clears redo future
    useStrokeStore.getState().undo();
    expect(useStrokeStore.getState().future).toHaveLength(2);
    useStrokeStore.getState().addStroke(makeStroke("s3", [[5, 5, 0.5]]));
    expect(useStrokeStore.getState().future).toHaveLength(0);
  });

  it("toggles freeDraw and typedAnswer fallback", () => {
    expect(useStrokeStore.getState().freeDraw).toBe(false);
    useStrokeStore.getState().toggleFreeDraw();
    expect(useStrokeStore.getState().freeDraw).toBe(true);

    useStrokeStore.getState().setTool("text");
    expect(useStrokeStore.getState().typedFallbackOpen).toBe(true);
    useStrokeStore.getState().setTypedAnswer("O(n log n)");
    expect(useStrokeStore.getState().typedAnswer).toBe("O(n log n)");
  });
});

describe("bounding box, crop transform, prompt filtering, and hit testing", () => {
  it("filters strokes created since lastPromptAt", () => {
    const oldStroke = makeStroke("old", [[10, 10, 0.5]], 500);
    const newStroke = makeStroke("new", [[50, 60, 0.5]], 1200);
    const filtered = filterStrokesSincePrompt([oldStroke, newStroke], 1000);
    expect(filtered.map((s) => s.id)).toEqual(["new"]);
  });

  it("computes bounding box and crops with padding capped at 1024px on the long side", () => {
    const strokes = [
      makeStroke(
        "a",
        [
          [100, 50, 0.5],
          [300, 150, 0.8],
        ],
        1000,
        4,
      ),
    ];

    const bbox = computeStrokesBoundingBox(strokes);
    expect(bbox).toEqual({
      minX: 98,
      minY: 48,
      maxX: 302,
      maxY: 152,
      width: 204,
      height: 104,
    });

    const smallCrop = computeCropTransform(bbox!, 24, 1024);
    expect(smallCrop).toEqual({
      cropX: 74,
      cropY: 24,
      cropW: 252,
      cropH: 152,
      outputWidth: 252,
      outputHeight: 152,
      scale: 1,
    });

    // Oversized bounding box scales down so long side <= 1024px
    const largeBbox = {
      minX: 0,
      minY: 0,
      maxX: 2000,
      maxY: 1000,
      width: 2000,
      height: 1000,
    };
    const largeCrop = computeCropTransform(largeBbox, 24, 1024);
    expect(largeCrop.outputWidth).toBe(1024);
    expect(largeCrop.outputHeight).toBeLessThanOrEqual(1024);
    expect(largeCrop.scale).toBeCloseTo(1024 / 2048, 4);
  });

  it("detects stroke hits for stroke-level eraser and generates SVG path", () => {
    const strokes = [
      makeStroke("s1", [
        [0, 0, 0.5],
        [100, 0, 0.5],
      ]),
      makeStroke("s2", [
        [20, 40, 0.5],
        [80, 40, 0.5],
      ]),
    ];

    expect(findHitStrokeId(strokes, 50, 42, 10)).toBe("s2");
    expect(findHitStrokeId(strokes, 50, 4, 10)).toBe("s1");
    expect(findHitStrokeId(strokes, 200, 200, 10)).toBeNull();

    const path = buildFreehandPath(strokes[0]!.points, 3.5, false);
    expect(path.startsWith("M ")).toBe(true);
  });
});
