import { z } from "zod";
import type { Frame, TraceEngine } from "../types";

const numArrayInputSchema = z.object({
  values: z.array(z.number()).min(1).max(16),
});

export const binarySearchInputSchema = z.object({
  values: z.array(z.number()).min(1).max(16),
  target: z.number(),
});

// 1. Bubble Sort
export const bubbleSortEngine: TraceEngine<z.infer<typeof numArrayInputSchema>> = {
  name: "bubbleSort",
  label: "Bubble Sort",
  batch: "A",
  category: "Sorting",
  inputSchema: numArrayInputSchema,
  defaultInput: { values: [5, 1, 4, 2, 8] },
  run(rawInput) {
    const input = numArrayInputSchema.parse(rawInput);
    const arr = [...input.values];
    const n = arr.length;
    const frames: Frame[] = [];
    let swaps = 0;
    let comparisons = 0;

    for (let i = 0; i < n - 1; i++) {
      let swapped = false;
      for (let j = 0; j < n - 1 - i; j++) {
        comparisons++;
        const a = arr[j]!;
        const b = arr[j + 1]!;
        if (a > b) {
          [arr[j], arr[j + 1]] = [b, a];
          swaps++;
          swapped = true;
          frames.push({
            id: `bubble-${frames.length + 1}`,
            explanation: `Compare A[${j}]=${a} > A[${j + 1}]=${b}; swap them so ${a} bubbles right.`,
            pseudocodeLine: 4,
            state: { array: [...arr], i, j, swapped: true, comparisons, swaps },
            boardChanges: [
              { action: "setPointer", name: "j", index: j, color: "ink" },
              { action: "swap", i: j, j: j + 1 },
              { action: "highlight", index: j + 1, color: "highlight" },
            ],
          });
        } else {
          frames.push({
            id: `bubble-${frames.length + 1}`,
            explanation: `Compare A[${j}]=${a} <= A[${j + 1}]=${b}; order is valid, no swap needed.`,
            pseudocodeLine: 3,
            state: { array: [...arr], i, j, swapped: false, comparisons, swaps },
            boardChanges: [
              { action: "setPointer", name: "j", index: j, color: "ink" },
              { action: "highlight", index: j, color: "green" },
            ],
          });
        }
      }
      frames.push({
        id: `bubble-pass-${i}`,
        explanation: `Pass ${i + 1} complete; element ${arr[n - 1 - i]} is locked in its sorted position at index ${n - 1 - i}.`,
        pseudocodeLine: 6,
        state: { array: [...arr], sortedFrom: n - 1 - i },
        boardChanges: [{ action: "shadeRange", start: n - 1 - i, end: n - 1 }],
      });
      if (!swapped) break;
    }

    frames.push({
      id: "bubble-done",
      explanation: `Bubble Sort finished in ${comparisons} comparisons and ${swaps} swaps.`,
      pseudocodeLine: 7,
      state: { array: [...arr], comparisons, swaps },
      boardChanges: [{ action: "shadeRange", start: 0, end: n - 1 }],
    });

    return {
      algorithm: "bubbleSort",
      title: `Bubble Sort on [${input.values.join(", ")}]`,
      input,
      initialDiagram: {
        id: "bubble-arr",
        type: "array",
        spec: { values: [...input.values], showIndices: true },
      },
      code: {
        language: "ts",
        code: [
          "for (let i = 0; i < n - 1; i++) {",
          "  let swapped = false;",
          "  for (let j = 0; j < n - 1 - i; j++) {",
          "    if (A[j] > A[j + 1]) { swap(A, j, j + 1); swapped = true; }",
          "  }",
          "  if (!swapped) break;",
          "}",
        ].join("\n"),
      },
      frames,
      result: { sorted: arr, comparisons, swaps },
    };
  },
};

// 2. Selection Sort
export const selectionSortEngine: TraceEngine<z.infer<typeof numArrayInputSchema>> = {
  name: "selectionSort",
  label: "Selection Sort",
  batch: "A",
  category: "Sorting",
  inputSchema: numArrayInputSchema,
  defaultInput: { values: [64, 25, 12, 22, 11] },
  run(rawInput) {
    const input = numArrayInputSchema.parse(rawInput);
    const arr = [...input.values];
    const n = arr.length;
    const frames: Frame[] = [];
    let swaps = 0;

    for (let i = 0; i < n - 1; i++) {
      let minIdx = i;
      for (let j = i + 1; j < n; j++) {
        if (arr[j]! < arr[minIdx]!) {
          minIdx = j;
        }
      }
      frames.push({
        id: `sel-find-${i}`,
        explanation: `Scan A[${i}..${n - 1}]: minimum value is ${arr[minIdx]} at index ${minIdx}.`,
        pseudocodeLine: 3,
        state: { array: [...arr], i, minIdx },
        boardChanges: [
          { action: "setPointer", name: "i", index: i, color: "ink" },
          { action: "setPointer", name: "min", index: minIdx, color: "red" },
          { action: "highlight", index: minIdx, color: "highlight" },
        ],
      });

      if (minIdx !== i) {
        [arr[i], arr[minIdx]] = [arr[minIdx]!, arr[i]!];
        swaps++;
        frames.push({
          id: `sel-swap-${i}`,
          explanation: `Swap A[${i}] and A[${minIdx}] to place ${arr[i]} at index ${i}.`,
          pseudocodeLine: 5,
          state: { array: [...arr], i, minIdx, swaps },
          boardChanges: [
            { action: "swap", i, j: minIdx },
            { action: "shadeRange", start: 0, end: i },
          ],
        });
      } else {
        frames.push({
          id: `sel-lock-${i}`,
          explanation: `${arr[i]} is already the minimum at index ${i}; extend sorted prefix.`,
          pseudocodeLine: 5,
          state: { array: [...arr], i, minIdx, swaps },
          boardChanges: [{ action: "shadeRange", start: 0, end: i }],
        });
      }
    }

    frames.push({
      id: "sel-done",
      explanation: `Selection Sort complete with ${swaps} swap(s).`,
      pseudocodeLine: 6,
      state: { array: [...arr], swaps },
      boardChanges: [{ action: "shadeRange", start: 0, end: n - 1 }],
    });

    return {
      algorithm: "selectionSort",
      title: `Selection Sort on [${input.values.join(", ")}]`,
      input,
      initialDiagram: {
        id: "sel-arr",
        type: "array",
        spec: { values: [...input.values], showIndices: true },
      },
      code: {
        language: "ts",
        code: [
          "for (let i = 0; i < n - 1; i++) {",
          "  let minIdx = i;",
          "  for (let j = i + 1; j < n; j++) {",
          "    if (A[j] < A[minIdx]) minIdx = j;",
          "  }",
          "  if (minIdx !== i) swap(A, i, minIdx);",
          "}",
        ].join("\n"),
      },
      frames,
      result: { sorted: arr, swaps },
    };
  },
};

// 3. Insertion Sort
export const insertionSortEngine: TraceEngine<z.infer<typeof numArrayInputSchema>> = {
  name: "insertionSort",
  label: "Insertion Sort",
  batch: "A",
  category: "Sorting",
  inputSchema: numArrayInputSchema,
  defaultInput: { values: [12, 11, 13, 5, 6] },
  run(rawInput) {
    const input = numArrayInputSchema.parse(rawInput);
    const arr = [...input.values];
    const n = arr.length;
    const frames: Frame[] = [];
    let shifts = 0;

    for (let i = 1; i < n; i++) {
      const key = arr[i]!;
      let j = i - 1;
      frames.push({
        id: `ins-pick-${i}`,
        explanation: `Pick key = A[${i}] = ${key} to insert into sorted prefix A[0..${i - 1}].`,
        pseudocodeLine: 2,
        state: { array: [...arr], key, i, j },
        boardChanges: [
          { action: "setPointer", name: "key", index: i, color: "red" },
          { action: "highlight", index: i, color: "highlight" },
        ],
      });

      while (j >= 0 && arr[j]! > key) {
        arr[j + 1] = arr[j]!;
        shifts++;
        frames.push({
          id: `ins-shift-${i}-${j}`,
          explanation: `A[${j}]=${arr[j]} > key (${key}), shift ${arr[j]} right to index ${j + 1}.`,
          pseudocodeLine: 4,
          state: { array: [...arr], key, j, shifts },
          boardChanges: [
            { action: "setValue", index: j + 1, value: arr[j]! },
            { action: "setPointer", name: "j", index: j, color: "ink" },
          ],
        });
        j--;
      }

      arr[j + 1] = key;
      frames.push({
        id: `ins-place-${i}`,
        explanation: `Insert key = ${key} at index ${j + 1}; prefix A[0..${i}] is now sorted.`,
        pseudocodeLine: 6,
        state: { array: [...arr], key, insertedAt: j + 1 },
        boardChanges: [
          { action: "setValue", index: j + 1, value: key },
          { action: "highlight", index: j + 1, color: "green" },
          { action: "shadeRange", start: 0, end: i },
        ],
      });
    }

    return {
      algorithm: "insertionSort",
      title: `Insertion Sort on [${input.values.join(", ")}]`,
      input,
      initialDiagram: {
        id: "ins-arr",
        type: "array",
        spec: { values: [...input.values], showIndices: true, sortedRange: { start: 0, end: 0 } },
      },
      code: {
        language: "ts",
        code: [
          "for (let i = 1; i < n; i++) {",
          "  const key = A[i];",
          "  let j = i - 1;",
          "  while (j >= 0 && A[j] > key) {",
          "    A[j + 1] = A[j]; j--;",
          "  }",
          "  A[j + 1] = key;",
          "}",
        ].join("\n"),
      },
      frames,
      result: { sorted: arr, shifts },
    };
  },
};

// 4. Merge Sort
export const mergeSortEngine: TraceEngine<z.infer<typeof numArrayInputSchema>> = {
  name: "mergeSort",
  label: "Merge Sort",
  batch: "A",
  category: "Sorting",
  inputSchema: numArrayInputSchema,
  defaultInput: { values: [38, 27, 43, 3, 9, 82, 10] },
  run(rawInput) {
    const input = numArrayInputSchema.parse(rawInput);
    const arr = [...input.values];
    const frames: Frame[] = [];

    function mergeSort(l: number, r: number) {
      if (l >= r) return;
      const mid = Math.floor((l + r) / 2);
      mergeSort(l, mid);
      mergeSort(mid + 1, r);

      const left = arr.slice(l, mid + 1);
      const right = arr.slice(mid + 1, r + 1);
      let i = 0;
      let j = 0;
      let k = l;
      const changes: Frame["boardChanges"] = [
        { action: "setPointer", name: "L", index: l, color: "ink" },
        { action: "setPointer", name: "R", index: r, color: "red" },
      ];

      while (i < left.length && j < right.length) {
        if (left[i]! <= right[j]!) {
          arr[k] = left[i++]!;
        } else {
          arr[k] = right[j++]!;
        }
        changes.push({ action: "setValue", index: k, value: arr[k]! });
        k++;
      }
      while (i < left.length) {
        arr[k] = left[i++]!;
        changes.push({ action: "setValue", index: k, value: arr[k]! });
        k++;
      }
      while (j < right.length) {
        arr[k] = right[j++]!;
        changes.push({ action: "setValue", index: k, value: arr[k]! });
        k++;
      }
      changes.push({ action: "shadeRange", start: l, end: r });

      frames.push({
        id: `merge-${l}-${r}`,
        explanation: `Merge sorted halves [${left.join(", ")}] and [${right.join(", ")}] into A[${l}..${r}] = [${arr.slice(l, r + 1).join(", ")}].`,
        pseudocodeLine: 5,
        state: { array: [...arr], range: [l, r], mid },
        boardChanges: changes,
      });
    }

    mergeSort(0, arr.length - 1);

    return {
      algorithm: "mergeSort",
      title: `Merge Sort on [${input.values.join(", ")}]`,
      input,
      initialDiagram: {
        id: "merge-arr",
        type: "array",
        spec: { values: [...input.values], showIndices: true },
      },
      code: {
        language: "ts",
        code: [
          "function mergeSort(A, l, r) {",
          "  if (l >= r) return;",
          "  const mid = (l + r) >> 1;",
          "  mergeSort(A, l, mid);",
          "  mergeSort(A, mid + 1, r);",
          "  merge(A, l, mid, r);",
          "}",
        ].join("\n"),
      },
      frames,
      result: { sorted: arr },
    };
  },
};

// 5. QuickSort (Lomuto)
export const quickSortLomutoEngine: TraceEngine<z.infer<typeof numArrayInputSchema>> = {
  name: "quickSortLomuto",
  label: "QuickSort (Lomuto)",
  batch: "A",
  category: "Sorting",
  inputSchema: numArrayInputSchema,
  defaultInput: { values: [8, 3, 7, 1, 5] },
  run(rawInput) {
    const input = numArrayInputSchema.parse(rawInput);
    const arr = [...input.values];
    const frames: Frame[] = [];

    function sort(low: number, high: number) {
      if (low >= high) return;
      const pivot = arr[high]!;
      let i = low - 1;

      frames.push({
        id: `ql-init-${low}-${high}`,
        explanation: `Partition A[${low}..${high}] with Lomuto pivot = A[${high}] = ${pivot}.`,
        pseudocodeLine: 2,
        state: { array: [...arr], low, high, pivot, i },
        boardChanges: [
          { action: "setPointer", name: "pivot", index: high, color: "red" },
          { action: "highlight", index: high, color: "highlight" },
        ],
      });

      for (let j = low; j < high; j++) {
        if (arr[j]! <= pivot) {
          i++;
          if (i !== j) {
            [arr[i], arr[j]] = [arr[j]!, arr[i]!];
            frames.push({
              id: `ql-swap-${low}-${high}-${j}`,
              explanation: `A[${j}]=${arr[i]} <= ${pivot}: increment i to ${i} and swap A[${i}] with A[${j}].`,
              pseudocodeLine: 5,
              state: { array: [...arr], i, j, pivot },
              boardChanges: [
                { action: "setPointer", name: "i", index: i, color: "ink" },
                { action: "setPointer", name: "j", index: j, color: "green" },
                { action: "swap", i, j },
              ],
            });
          } else {
            frames.push({
              id: `ql-adv-${low}-${high}-${j}`,
              explanation: `A[${j}]=${arr[j]} <= ${pivot}: increment i to ${i} (self-swap).`,
              pseudocodeLine: 5,
              state: { array: [...arr], i, j, pivot },
              boardChanges: [
                { action: "setPointer", name: "i", index: i, color: "ink" },
                { action: "setPointer", name: "j", index: j, color: "green" },
              ],
            });
          }
        }
      }

      const pivotPos = i + 1;
      if (pivotPos !== high) {
        [arr[pivotPos], arr[high]] = [arr[high]!, arr[pivotPos]!];
      }
      frames.push({
        id: `ql-pivot-${low}-${high}`,
        explanation: `Place pivot ${pivot} at its final index ${pivotPos}.`,
        pseudocodeLine: 7,
        state: { array: [...arr], pivotPos, pivot },
        boardChanges: [
          ...(pivotPos !== high ? [{ action: "swap", i: pivotPos, j: high }] : []),
          { action: "highlight", index: pivotPos, color: "green" },
          { action: "setPointer", name: "pivot", index: pivotPos, color: "green" },
        ],
      });

      sort(low, pivotPos - 1);
      sort(pivotPos + 1, high);
    }

    sort(0, arr.length - 1);
    frames.push({
      id: "ql-done",
      explanation: `QuickSort (Lomuto) complete: [${arr.join(", ")}].`,
      pseudocodeLine: 8,
      state: { array: [...arr] },
      boardChanges: [{ action: "shadeRange", start: 0, end: arr.length - 1 }],
    });

    return {
      algorithm: "quickSortLomuto",
      title: `QuickSort (Lomuto) on [${input.values.join(", ")}]`,
      input,
      initialDiagram: {
        id: "ql-arr",
        type: "array",
        spec: { values: [...input.values], showIndices: true },
      },
      code: {
        language: "ts",
        code: [
          "function partition(A, low, high) {",
          "  const pivot = A[high];",
          "  let i = low - 1;",
          "  for (let j = low; j < high; j++) {",
          "    if (A[j] <= pivot) { i++; swap(A, i, j); }",
          "  }",
          "  swap(A, i + 1, high);",
          "  return i + 1;",
          "}",
        ].join("\n"),
      },
      frames,
      result: { sorted: arr },
    };
  },
};

// 6. QuickSort (Hoare)
export const quickSortHoareEngine: TraceEngine<z.infer<typeof numArrayInputSchema>> = {
  name: "quickSortHoare",
  label: "QuickSort (Hoare)",
  batch: "A",
  category: "Sorting",
  inputSchema: numArrayInputSchema,
  defaultInput: { values: [5, 3, 8, 4, 2, 7, 1, 6] },
  run(rawInput) {
    const input = numArrayInputSchema.parse(rawInput);
    const arr = [...input.values];
    const frames: Frame[] = [];

    function sort(low: number, high: number) {
      if (low >= high) return;
      const pivot = arr[low]!;
      let i = low - 1;
      let j = high + 1;

      frames.push({
        id: `qh-init-${low}-${high}`,
        explanation: `Hoare partition on A[${low}..${high}] with pivot = A[${low}] = ${pivot}.`,
        pseudocodeLine: 2,
        state: { array: [...arr], low, high, pivot },
        boardChanges: [{ action: "highlight", index: low, color: "highlight" }],
      });

      while (true) {
        do {
          i++;
        } while (arr[i]! < pivot);
        do {
          j--;
        } while (arr[j]! > pivot);

        if (i >= j) {
          frames.push({
            id: `qh-split-${low}-${high}-${j}`,
            explanation: `Pointers crossed (i=${i} >= j=${j}); split at index ${j}.`,
            pseudocodeLine: 6,
            state: { array: [...arr], i, j, pivot },
            boardChanges: [{ action: "setPointer", name: "split", index: j, color: "green" }],
          });
          break;
        }

        [arr[i], arr[j]] = [arr[j]!, arr[i]!];
        frames.push({
          id: `qh-swap-${low}-${high}-${i}-${j}`,
          explanation: `Swap inverted pair A[${i}]=${arr[j]} and A[${j}]=${arr[i]} around pivot ${pivot}.`,
          pseudocodeLine: 7,
          state: { array: [...arr], i, j, pivot },
          boardChanges: [
            { action: "setPointer", name: "i", index: i, color: "ink" },
            { action: "setPointer", name: "j", index: j, color: "red" },
            { action: "swap", i, j },
          ],
        });
      }

      sort(low, j);
      sort(j + 1, high);
    }

    sort(0, arr.length - 1);
    frames.push({
      id: "qh-done",
      explanation: `QuickSort (Hoare) finished: [${arr.join(", ")}].`,
      pseudocodeLine: 8,
      state: { array: [...arr] },
      boardChanges: [{ action: "shadeRange", start: 0, end: arr.length - 1 }],
    });

    return {
      algorithm: "quickSortHoare",
      title: `QuickSort (Hoare) on [${input.values.join(", ")}]`,
      input,
      initialDiagram: {
        id: "qh-arr",
        type: "array",
        spec: { values: [...input.values], showIndices: true },
      },
      code: {
        language: "ts",
        code: [
          "function hoare(A, low, high) {",
          "  const pivot = A[low];",
          "  let i = low - 1, j = high + 1;",
          "  while (true) {",
          "    do { i++; } while (A[i] < pivot);",
          "    do { j--; } while (A[j] > pivot);",
          "    if (i >= j) return j;",
          "    swap(A, i, j);",
          "  }",
          "}",
        ].join("\n"),
      },
      frames,
      result: { sorted: arr },
    };
  },
};

// 7. Heap Sort
export const heapSortEngine: TraceEngine<z.infer<typeof numArrayInputSchema>> = {
  name: "heapSort",
  label: "Heap Sort",
  batch: "A",
  category: "Sorting",
  inputSchema: numArrayInputSchema,
  defaultInput: { values: [4, 10, 3, 5, 1] },
  run(rawInput) {
    const input = numArrayInputSchema.parse(rawInput);
    const arr = [...input.values];
    const n = arr.length;
    const frames: Frame[] = [];

    function siftDown(size: number, root: number, phase: string) {
      let largest = root;
      const left = 2 * root + 1;
      const right = 2 * root + 2;
      if (left < size && arr[left]! > arr[largest]!) largest = left;
      if (right < size && arr[right]! > arr[largest]!) largest = right;
      if (largest !== root) {
        [arr[root], arr[largest]] = [arr[largest]!, arr[root]!];
        frames.push({
          id: `hs-${phase}-${size}-${root}-${largest}`,
          explanation: `Heapify (${phase}): swap A[${root}] and A[${largest}] so max child rises.`,
          pseudocodeLine: 4,
          state: { array: [...arr], size, root, largest },
          boardChanges: [{ action: "swap", i: root, j: largest }],
        });
        siftDown(size, largest, phase);
      }
    }

    for (let i = Math.floor(n / 2) - 1; i >= 0; i--) {
      siftDown(n, i, "build");
    }

    for (let end = n - 1; end > 0; end--) {
      [arr[0], arr[end]] = [arr[end]!, arr[0]!];
      frames.push({
        id: `hs-extract-${end}`,
        explanation: `Swap max root A[0]=${arr[end]} to sorted end index ${end}.`,
        pseudocodeLine: 7,
        state: { array: [...arr], sortedFrom: end },
        boardChanges: [
          { action: "swap", i: 0, j: end },
          { action: "shadeRange", start: end, end: n - 1 },
        ],
      });
      siftDown(end, 0, "extract");
    }

    frames.push({
      id: "hs-done",
      explanation: `Heap Sort complete: [${arr.join(", ")}].`,
      pseudocodeLine: 9,
      state: { array: [...arr] },
      boardChanges: [{ action: "shadeRange", start: 0, end: n - 1 }],
    });

    return {
      algorithm: "heapSort",
      title: `Heap Sort on [${input.values.join(", ")}]`,
      input,
      initialDiagram: {
        id: "hs-arr",
        type: "array",
        spec: { values: [...input.values], showIndices: true },
      },
      code: {
        language: "ts",
        code: [
          "for (let i = Math.floor(n / 2) - 1; i >= 0; i--) siftDown(A, n, i);",
          "for (let end = n - 1; end > 0; end--) {",
          "  swap(A, 0, end);",
          "  siftDown(A, end, 0);",
          "}",
        ].join("\n"),
      },
      frames,
      result: { sorted: arr },
    };
  },
};

// 8. Binary Search
export const binarySearchEngine: TraceEngine<z.infer<typeof binarySearchInputSchema>> = {
  name: "binarySearch",
  label: "Binary Search",
  batch: "A",
  category: "Searching",
  inputSchema: binarySearchInputSchema,
  defaultInput: { values: [2, 5, 8, 12, 16, 23, 38, 56], target: 23 },
  run(rawInput) {
    const input = binarySearchInputSchema.parse(rawInput);
    const arr = [...input.values].sort((a, b) => a - b);
    const frames: Frame[] = [];
    let low = 0;
    let high = arr.length - 1;
    let foundIndex = -1;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const val = arr[mid]!;
      if (val === input.target) {
        foundIndex = mid;
        frames.push({
          id: `bs-found-${mid}`,
          explanation: `Check mid=${mid}: A[${mid}]=${val} equals target ${input.target}. Found!`,
          pseudocodeLine: 5,
          state: { low, mid, high, foundIndex },
          boardChanges: [
            { action: "setPointer", name: "low", index: low, color: "ink" },
            { action: "setPointer", name: "mid", index: mid, color: "green" },
            { action: "setPointer", name: "high", index: high, color: "ink" },
            { action: "highlight", index: mid, color: "green" },
          ],
        });
        break;
      } else if (val < input.target) {
        frames.push({
          id: `bs-right-${mid}`,
          explanation: `A[${mid}]=${val} < ${input.target}: discard left half, move low to ${mid + 1}.`,
          pseudocodeLine: 6,
          state: { low, mid, high },
          boardChanges: [
            { action: "setPointer", name: "low", index: low, color: "ink" },
            { action: "setPointer", name: "mid", index: mid, color: "red" },
            { action: "setPointer", name: "high", index: high, color: "ink" },
            { action: "highlight", index: mid, color: "red" },
          ],
        });
        low = mid + 1;
      } else {
        frames.push({
          id: `bs-left-${mid}`,
          explanation: `A[${mid}]=${val} > ${input.target}: discard right half, move high to ${mid - 1}.`,
          pseudocodeLine: 7,
          state: { low, mid, high },
          boardChanges: [
            { action: "setPointer", name: "low", index: low, color: "ink" },
            { action: "setPointer", name: "mid", index: mid, color: "red" },
            { action: "setPointer", name: "high", index: high, color: "ink" },
            { action: "highlight", index: mid, color: "red" },
          ],
        });
        high = mid - 1;
      }
    }

    if (foundIndex === -1) {
      frames.push({
        id: "bs-not-found",
        explanation: `low=${low} > high=${high}: target ${input.target} is not in the array.`,
        pseudocodeLine: 9,
        state: { low, high, foundIndex: -1 },
        boardChanges: [],
      });
    }

    return {
      algorithm: "binarySearch",
      title: `Binary Search for ${input.target}`,
      input,
      initialDiagram: {
        id: "bs-arr",
        type: "array",
        spec: { values: arr, showIndices: true },
      },
      code: {
        language: "ts",
        code: [
          "let low = 0, high = A.length - 1;",
          "while (low <= high) {",
          "  const mid = Math.floor((low + high) / 2);",
          "  if (A[mid] === target) return mid;",
          "  if (A[mid] < target) low = mid + 1;",
          "  else high = mid - 1;",
          "}",
          "return -1;",
        ].join("\n"),
      },
      frames,
      result: { index: foundIndex },
    };
  },
};
