import type { BoardOp } from "@/lib/board/ops";
import { QUICKSORT_LOMUTO_SAMPLE } from "@/lib/board/sample-lesson";
import { frameToBoardOps, traceInitToBoardOps } from "@/lib/trace/board-bridge";
import { getTraceEngine, runTrace } from "@/lib/trace/registry";
import type { SavedSessionRecord, TimelineBoardOp, TimelineTranscriptItem } from "./types";

export const REPLAY_SPEEDS = [1, 1.5, 2] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

export function computeReplayDurationMs(
  boardOps: readonly TimelineBoardOp[],
  transcript: readonly TimelineTranscriptItem[],
): number {
  const lastOpMs = boardOps.reduce((max, item) => Math.max(max, item.tMs), 0);
  const lastSubMs = transcript.reduce((max, item) => Math.max(max, item.tMs), 0);
  return Math.max(1000, lastOpMs + 1200, lastSubMs + 1200);
}

export function getOpsUpToTime(boardOps: readonly TimelineBoardOp[], currentMs: number): BoardOp[] {
  return boardOps.filter((item) => item.tMs <= currentMs).map((item) => item.op);
}

export function getActiveSubtitleAtTime(
  transcript: readonly TimelineTranscriptItem[],
  currentMs: number,
): TimelineTranscriptItem | null {
  let latest: TimelineTranscriptItem | null = null;
  for (const item of transcript) {
    if (item.tMs <= currentMs) {
      if (!latest || item.tMs >= latest.tMs) {
        latest = item;
      }
    }
  }
  return latest;
}

export function formatReplayClock(ms: number): string {
  const secs = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function createSampleReplaySession(id: string): SavedSessionRecord {
  const nowIso = new Date().toISOString();

  if (id === "dijkstra-dry-run") {
    const dijkstraEng = getTraceEngine("dijkstra");
    if (dijkstraEng) {
      const trace = runTrace("dijkstra", dijkstraEng.defaultInput);
      const rawOps = [
        ...traceInitToBoardOps(trace),
        ...trace.frames.flatMap((frame, idx) => frameToBoardOps(trace, frame, idx)),
      ].slice(0, 8);
      const boardOps: TimelineBoardOp[] = rawOps.map((op, idx) => ({
        tMs: idx * 2000,
        op,
      }));
      const transcript: TimelineTranscriptItem[] = [
        {
          id: "dj-1",
          tMs: 0,
          role: "model",
          urdu: "آئیے Dijkstra algorithm step by step graph پر dry run کرتے ہیں۔",
          roman: "Aaiye Dijkstra algorithm step by step graph par dry run karte hain.",
          english: "Let's dry run Dijkstra's algorithm step by step on the graph.",
        },
        {
          id: "dj-2",
          tMs: 4000,
          role: "model",
          urdu: "Source vertex A کا distance 0 رکھتے ہیں اور باقی تمام vertices کو infinity۔",
          roman: "Source vertex A ka distance 0 rakhte hain aur baqi vertices ko infinity.",
          english: "Set source vertex A distance to 0 and all others to infinity.",
        },
        {
          id: "dj-3",
          tMs: 8000,
          role: "model",
          urdu: "سب سے کم distance والا vertex B منتخب کر کے اس کے neighbors relax کرتے ہیں۔",
          roman:
            "Sab se kam distance wala vertex B select kar ke us ke neighbors relax karte hain.",
          english: "Pick the minimum distance vertex B and relax its outgoing edges.",
        },
        {
          id: "dj-4",
          tMs: 12000,
          role: "model",
          urdu: "اب vertex C اور D تک shortest paths finalize ہو گئے ہیں۔",
          roman: "Ab vertex C aur D tak shortest paths finalize ho gaye hain.",
          english: "Now shortest paths to vertices C and D are finalized.",
        },
      ];
      return {
        id,
        topicId: "dijkstra-shortest-path",
        title: "Dijkstra Shortest Path Dry Run (Replay)",
        course: "Algorithms",
        problem: {},
        lessonPlan: {},
        boardOps,
        transcript,
        mode: "teach",
        score: 92,
        durationSeconds: 16,
        createdAt: nowIso,
        updatedAt: nowIso,
        syncedToCloud: false,
      };
    }
  }

  const boardOps: TimelineBoardOp[] = QUICKSORT_LOMUTO_SAMPLE.slice(0, 7).map((op, idx) => ({
    tMs: idx * 2200,
    op,
  }));

  const transcript: TimelineTranscriptItem[] = [
    {
      id: "tr-1",
      tMs: 0,
      role: "model",
      urdu: "آئیے QuickSort Lomuto Partition step by step dry run کرتے ہیں۔",
      roman: "Aaiye QuickSort Lomuto Partition step by step dry run karte hain.",
      english: "Let's dry run QuickSort Lomuto Partition step by step.",
    },
    {
      id: "tr-2",
      tMs: 2200,
      role: "model",
      urdu: "آخری element pivot = 5 رکھتے ہیں اور pointer i کو low - 1 پر سیٹ کرتے ہیں۔",
      roman: "Aakhri element pivot = 5 rakhte hain aur pointer i ko low - 1 par set karte hain.",
      english: "We pick the last element pivot = 5 and set pointer i = low - 1.",
    },
    {
      id: "tr-3",
      tMs: 6600,
      role: "model",
      urdu: "j = 0 پر A[0] = 8 ہے جو 5 سے بڑا ہے، اس لیے کوئی swap نہیں ہوگا۔",
      roman: "j = 0 par A[0] = 8 hai jo 5 se bara hai, is liye koi swap nahi hoga.",
      english: "At j = 0, A[0] = 8 > 5, so no swap happens.",
    },
    {
      id: "tr-4",
      tMs: 11000,
      role: "model",
      urdu: "j = 1 پر A[1] = 3 <= 5 ہے، تو i آگے بڑھے گا اور swap ہوگا۔",
      roman: "j = 1 par A[1] = 3 <= 5 hai, to i aage barhega aur swap hoga.",
      english: "At j = 1, A[1] = 3 <= 5, so increment i and swap.",
    },
  ];

  return {
    id,
    topicId: "quicksort-lomuto-hoare",
    title: "QuickSort Lomuto Partition (Replay)",
    course: "Algorithms",
    problem: {},
    lessonPlan: {},
    boardOps,
    transcript,
    mode: "teach",
    score: 88,
    durationSeconds: 15,
    createdAt: nowIso,
    updatedAt: nowIso,
    syncedToCloud: false,
  };
}
