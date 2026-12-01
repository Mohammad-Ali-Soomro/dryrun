import { applyDiagramChange, isDiagramType, parseDiagramSpec } from "./diagrams";
import type { AnnotationKind, BoardOp, InkColor, TextStyle } from "./ops";

export interface BoardAnnotation {
  id: string;
  targetId: string;
  kind: AnnotationKind;
  note?: string;
  color?: InkColor;
}

export interface BoardTextBlock {
  kind: "text";
  id: string;
  stepIndex: number | null;
  text: string;
  style: TextStyle;
  color: InkColor;
}

export interface BoardMathBlock {
  kind: "math";
  id: string;
  stepIndex: number | null;
  latex: string;
}

export interface BoardCodeBlock {
  kind: "code";
  id: string;
  stepIndex: number | null;
  language: string;
  code: string;
  highlightLines: number[];
}

export interface BoardDiagramBlock {
  kind: "diagram";
  id: string;
  stepIndex: number | null;
  type: string;
  spec: Record<string, unknown>;
}

export interface BoardStepBlock {
  kind: "step";
  id: string;
  stepIndex: number;
  label: string;
}

export interface BoardTryStepBlock {
  kind: "tryStep";
  id: string;
  stepIndex: number | null;
  prompt: string;
}

export interface BoardPageBreakBlock {
  kind: "pageBreak";
  id: string;
  stepIndex: number | null;
}

export type BoardBlock =
  | BoardTextBlock
  | BoardMathBlock
  | BoardCodeBlock
  | BoardDiagramBlock
  | BoardStepBlock
  | BoardTryStepBlock
  | BoardPageBreakBlock;

export interface DerivedBoardState {
  blocks: BoardBlock[];
  annotations: BoardAnnotation[];
}

/**
 * Purely derives the renderable vertical block flow and annotations from a
 * chronological sequence of validated BoardOps.
 */
export function deriveBoardState(ops: readonly BoardOp[]): DerivedBoardState {
  const blocks: BoardBlock[] = [];
  const annotations: BoardAnnotation[] = [];
  let currentStepIndex: number | null = null;

  for (const op of ops) {
    switch (op.op) {
      case "step": {
        currentStepIndex = op.index;
        blocks.push({
          kind: "step",
          id: op.id,
          stepIndex: op.index,
          label: op.label,
        });
        break;
      }
      case "text": {
        blocks.push({
          kind: "text",
          id: op.id,
          stepIndex: currentStepIndex,
          text: op.text,
          style: op.style,
          color: op.color ?? "ink",
        });
        break;
      }
      case "math": {
        blocks.push({
          kind: "math",
          id: op.id,
          stepIndex: currentStepIndex,
          latex: op.latex,
        });
        break;
      }
      case "code": {
        blocks.push({
          kind: "code",
          id: op.id,
          stepIndex: currentStepIndex,
          language: op.language,
          code: op.code,
          highlightLines: op.highlightLines ?? [],
        });
        break;
      }
      case "diagram": {
        const normalizedSpec = isDiagramType(op.type)
          ? parseDiagramSpec(op.type, op.spec)
          : { ...op.spec };
        blocks.push({
          kind: "diagram",
          id: op.id,
          stepIndex: currentStepIndex,
          type: op.type,
          spec: normalizedSpec,
        });
        break;
      }
      case "diagramUpdate": {
        const targetIndex = blocks.findIndex(
          (block) => block.kind === "diagram" && block.id === op.targetId,
        );
        if (targetIndex !== -1) {
          const target = blocks[targetIndex] as BoardDiagramBlock;
          const nextSpec =
            isDiagramType(target.type) && "action" in op.changes
              ? applyDiagramChange(target.type, target.spec, op.changes)
              : { ...target.spec, ...op.changes };
          blocks[targetIndex] = {
            ...target,
            spec: nextSpec,
          };
        }
        break;
      }
      case "annotate": {
        annotations.push({
          id: op.id,
          targetId: op.targetId,
          kind: op.kind,
          note: op.note,
          color: op.color,
        });
        break;
      }
      case "tryStep": {
        blocks.push({
          kind: "tryStep",
          id: op.id,
          stepIndex: currentStepIndex,
          prompt: op.prompt,
        });
        break;
      }
      case "pageBreak": {
        blocks.push({
          kind: "pageBreak",
          id: op.id,
          stepIndex: currentStepIndex,
        });
        break;
      }
    }
  }

  return { blocks, annotations };
}
