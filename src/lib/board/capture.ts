import {
  buildFreehandPath,
  computeCropTransform,
  computeStrokesBoundingBox,
  filterStrokesSincePrompt,
  type StudentStroke,
} from "@/lib/board/strokes";
import { useStrokeStore } from "@/store/stroke-store";

export interface CaptureStudentWorkOptions {
  strokes?: readonly StudentStroke[];
  lastPromptAt?: number;
  typedText?: string;
  padding?: number;
  maxLongSide?: number;
}

export interface CapturedStudentWork {
  /** Base64-encoded PNG (without data URL prefix), or empty string if no strokes exist. */
  pngBase64: string;
  typedText: string;
}

/**
 * Renders student strokes since the last tutor prompt onto an offscreen canvas
 * with a white background, cropped to their bounding box + padding and capped
 * at 1024px on the long side.
 */
export function captureStudentWork(options: CaptureStudentWorkOptions = {}): CapturedStudentWork {
  const storeState = useStrokeStore.getState();
  const strokes = options.strokes ?? storeState.strokes;
  const lastPromptAt = options.lastPromptAt ?? storeState.lastPromptAt;
  const typedText = options.typedText ?? storeState.typedAnswer;
  const padding = options.padding ?? 24;
  const maxLongSide = options.maxLongSide ?? 1024;

  const recentStrokes = filterStrokesSincePrompt(strokes, lastPromptAt);
  const bbox = computeStrokesBoundingBox(recentStrokes);

  if (!bbox || typeof document === "undefined") {
    return { pngBase64: "", typedText };
  }

  const transform = computeCropTransform(bbox, padding, maxLongSide);
  const canvas = document.createElement("canvas");
  canvas.width = transform.outputWidth;
  canvas.height = transform.outputHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { pngBase64: "", typedText };
  }

  // White background for clean OCR/vision legibility
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.scale(transform.scale, transform.scale);
  ctx.translate(-transform.cropX, -transform.cropY);

  for (const stroke of recentStrokes) {
    const pathData = buildFreehandPath(stroke.points, stroke.width, false);
    if (!pathData) continue;
    const path2d = new Path2D(pathData);
    ctx.fillStyle = stroke.color;
    ctx.fill(path2d);
  }

  ctx.restore();

  const dataUrl = canvas.toDataURL("image/png");
  const pngBase64 = dataUrl.replace(/^data:image\/png;base64,/, "");
  return { pngBase64, typedText };
}
