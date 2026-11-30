import type { TraceEngine } from "../types";
import { bigOCountingEngine, knapsackDPEngine, lcsDPEngine } from "./dp-complexity";
import {
  bellmanFordEngine,
  bfsEngine,
  dfsEngine,
  dijkstraEngine,
  kruskalEngine,
  primEngine,
  topologicalSortEngine,
} from "./graphs";
import {
  binarySearchEngine,
  bubbleSortEngine,
  heapSortEngine,
  insertionSortEngine,
  mergeSortEngine,
  quickSortHoareEngine,
  quickSortLomutoEngine,
  selectionSortEngine,
} from "./sorting";
import { avlEngine, bstEngine, hashTableEngine, heapOpsEngine } from "./trees-hashing";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const BATCH_A_ENGINES: TraceEngine<any>[] = [
  bubbleSortEngine,
  selectionSortEngine,
  insertionSortEngine,
  mergeSortEngine,
  quickSortLomutoEngine,
  quickSortHoareEngine,
  heapSortEngine,
  binarySearchEngine,
  bfsEngine,
  dfsEngine,
  dijkstraEngine,
  primEngine,
  kruskalEngine,
  bellmanFordEngine,
  topologicalSortEngine,
  bstEngine,
  avlEngine,
  heapOpsEngine,
  hashTableEngine,
  knapsackDPEngine,
  lcsDPEngine,
  bigOCountingEngine,
];

export {
  bubbleSortEngine,
  selectionSortEngine,
  insertionSortEngine,
  mergeSortEngine,
  quickSortLomutoEngine,
  quickSortHoareEngine,
  heapSortEngine,
  binarySearchEngine,
  bfsEngine,
  dfsEngine,
  dijkstraEngine,
  primEngine,
  kruskalEngine,
  bellmanFordEngine,
  topologicalSortEngine,
  bstEngine,
  avlEngine,
  heapOpsEngine,
  hashTableEngine,
  knapsackDPEngine,
  lcsDPEngine,
  bigOCountingEngine,
};
