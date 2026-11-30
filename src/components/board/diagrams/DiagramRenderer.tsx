"use client";

import type { BoardDiagramBlock } from "@/lib/board/derive";
import { ArrayDiagram } from "./ArrayDiagram";
import { AutomatonDiagram } from "./AutomatonDiagram";
import { CallStackDiagram } from "./CallStackDiagram";
import { GraphDiagram } from "./GraphDiagram";
import { LinkedListDiagram } from "./LinkedListDiagram";
import { NeuralNetDiagram } from "./NeuralNetDiagram";
import { SearchTreeDiagram } from "./SearchTreeDiagram";
import { StackQueueDiagram } from "./StackQueueDiagram";
import { TableDiagram } from "./TableDiagram";
import { TreeDiagram } from "./TreeDiagram";

export function DiagramRenderer({
  block,
  reducedMotion,
}: {
  block: BoardDiagramBlock;
  reducedMotion: boolean;
}) {
  switch (block.type) {
    case "array":
      return <ArrayDiagram rawSpec={block.spec} reducedMotion={reducedMotion} />;
    case "linkedList":
      return <LinkedListDiagram rawSpec={block.spec} reducedMotion={reducedMotion} />;
    case "tree":
      return <TreeDiagram rawSpec={block.spec} reducedMotion={reducedMotion} />;
    case "graph":
      return <GraphDiagram rawSpec={block.spec} reducedMotion={reducedMotion} />;
    case "stackQueue":
      return <StackQueueDiagram rawSpec={block.spec} reducedMotion={reducedMotion} />;
    case "table":
      return <TableDiagram rawSpec={block.spec} reducedMotion={reducedMotion} />;
    case "automaton":
      return <AutomatonDiagram rawSpec={block.spec} reducedMotion={reducedMotion} />;
    case "callStack":
      return <CallStackDiagram rawSpec={block.spec} reducedMotion={reducedMotion} />;
    case "searchTree":
      return <SearchTreeDiagram rawSpec={block.spec} reducedMotion={reducedMotion} />;
    case "neuralNet":
      return <NeuralNetDiagram rawSpec={block.spec} reducedMotion={reducedMotion} />;
    default:
      return (
        <div className="rounded-[12px] border border-[#DFDACB] bg-[#F7F4EC] p-3 font-mono text-xs text-[#475569]">
          Unsupported diagram type: {block.type}
        </div>
      );
  }
}
