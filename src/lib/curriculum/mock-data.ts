export type SubtitleLanguage = "urdu" | "roman" | "english";

export type VoiceStatus = "Listening" | "Ustad is speaking" | "Your turn";

export type ExamModeType = "teach" | "mock" | "viva";

export interface TopicItem {
  id: string;
  sessionId: string;
  title: string;
  course: string;
  examFrequency: string;
  totalSteps: number;
  estimatedMinutes: number;
  summary: string;
}

export interface CourseItem {
  id: string;
  code: string;
  name: string;
  topicCount: number;
  highYieldTag: string;
}

export interface RecentSessionItem {
  id: string;
  title: string;
  course: string;
  currentStep: number;
  totalSteps: number;
  mode: ExamModeType;
  updatedLabel: string;
}

export interface SessionStepItem {
  number: number;
  label: string;
  status: "done" | "active" | "pending";
}

export interface SessionMockData {
  id: string;
  title: string;
  course: string;
  mode: ExamModeType;
  currentStep: number;
  totalSteps: number;
  examTimerLabel: string;
  steps: SessionStepItem[];
  subtitles: Record<SubtitleLanguage, string>;
  feedbackPreview: {
    correct: {
      title: string;
      message: string;
      urduNote: string;
    };
    wrong: {
      title: string;
      message: string;
      urduNote: string;
    };
  };
}

export const HIGH_YIELD_TOPICS: TopicItem[] = [
  {
    id: "dijkstra-dry-run",
    sessionId: "dijkstra-dry-run",
    title: "Dijkstra Shortest Path Dry Run",
    course: "Algorithms",
    examFrequency: "92% Past Papers",
    totalSteps: 7,
    estimatedMinutes: 14,
    summary: "Priority queue table trace with distance relaxation step by step.",
  },
  {
    id: "quicksort-partition",
    sessionId: "quicksort-partition",
    title: "QuickSort Lomuto Partition",
    course: "DSA",
    examFrequency: "88% Past Papers",
    totalSteps: 6,
    estimatedMinutes: 10,
    summary: "Pointer i and j swaps with pivot placement and O(n log n) split.",
  },
  {
    id: "lru-page-replacement",
    sessionId: "lru-page-replacement",
    title: "LRU Page Replacement Frames",
    course: "OS",
    examFrequency: "85% Midterms",
    totalSteps: 7,
    estimatedMinutes: 12,
    summary: "Page fault counting across 3 frames using reference string trace.",
  },
  {
    id: "bplus-tree-split",
    sessionId: "bplus-tree-split",
    title: "B+ Tree Order-3 Insertion",
    course: "DBMS",
    examFrequency: "81% Finals",
    totalSteps: 6,
    estimatedMinutes: 15,
    summary: "Leaf split, median key promotion, and sibling pointer updates.",
  },
  {
    id: "dfa-minimization",
    sessionId: "dfa-minimization",
    title: "DFA State Minimization Table",
    course: "TOC",
    examFrequency: "79% Finals",
    totalSteps: 5,
    estimatedMinutes: 11,
    summary: "Equivalence partitioning (0-equiv, 1-equiv) to merge states.",
  },
];

export const COURSES: CourseItem[] = [
  {
    id: "dsa",
    code: "DSA",
    name: "Data Structures",
    topicCount: 18,
    highYieldTag: "Trees & Stacks",
  },
  {
    id: "algorithms",
    code: "Algorithms",
    name: "Design & Analysis",
    topicCount: 16,
    highYieldTag: "DP & Graphs",
  },
  { id: "os", code: "OS", name: "Operating Systems", topicCount: 14, highYieldTag: "CPU & Paging" },
  {
    id: "dbms",
    code: "DBMS",
    name: "Database Systems",
    topicCount: 12,
    highYieldTag: "B+ Trees & 3NF",
  },
  {
    id: "networks",
    code: "Networks",
    name: "Computer Networks",
    topicCount: 11,
    highYieldTag: "Subnetting & TCP",
  },
  {
    id: "toc",
    code: "TOC",
    name: "Theory of Computation",
    topicCount: 13,
    highYieldTag: "DFA & Turing",
  },
  {
    id: "compiler",
    code: "Compiler",
    name: "Compiler Construction",
    topicCount: 10,
    highYieldTag: "LL(1) & LR(0)",
  },
  {
    id: "coa",
    code: "COA",
    name: "Computer Architecture",
    topicCount: 12,
    highYieldTag: "Pipeline & Cache",
  },
  {
    id: "digital-logic",
    code: "Digital Logic",
    name: "Digital Logic Design",
    topicCount: 11,
    highYieldTag: "K-Map & FSM",
  },
  {
    id: "discrete-math",
    code: "Discrete Math",
    name: "Discrete Mathematics",
    topicCount: 15,
    highYieldTag: "Induction & Graphs",
  },
  {
    id: "probability",
    code: "Probability",
    name: "Probability & Stats",
    topicCount: 10,
    highYieldTag: "Bayes & Markov",
  },
  {
    id: "linear-algebra",
    code: "Linear Algebra",
    name: "Linear Algebra",
    topicCount: 11,
    highYieldTag: "SVD & Eigen",
  },
  {
    id: "calculus",
    code: "Calculus",
    name: "Multivariable Calculus",
    topicCount: 9,
    highYieldTag: "Gradients",
  },
  {
    id: "ai",
    code: "AI",
    name: "Artificial Intelligence",
    topicCount: 13,
    highYieldTag: "A* & Alpha-Beta",
  },
  {
    id: "ml",
    code: "ML",
    name: "Machine Learning",
    topicCount: 14,
    highYieldTag: "Backprop & SVM",
  },
];

export const RECENT_SESSIONS: RecentSessionItem[] = [
  {
    id: "dijkstra-dry-run",
    title: "Dijkstra Shortest Path Dry Run",
    course: "Algorithms",
    currentStep: 3,
    totalSteps: 7,
    mode: "teach",
    updatedLabel: "Today, 9:40 PM",
  },
  {
    id: "quicksort-partition",
    title: "QuickSort Lomuto Partition",
    course: "DSA",
    currentStep: 6,
    totalSteps: 6,
    mode: "mock",
    updatedLabel: "Yesterday",
  },
  {
    id: "lru-page-replacement",
    title: "LRU Page Replacement Frames",
    course: "OS",
    currentStep: 4,
    totalSteps: 7,
    mode: "viva",
    updatedLabel: "2 days ago",
  },
  {
    id: "dfa-minimization",
    title: "DFA State Minimization Table",
    course: "TOC",
    currentStep: 2,
    totalSteps: 5,
    mode: "teach",
    updatedLabel: "4 days ago",
  },
];

const DEFAULT_STEPS: SessionStepItem[] = [
  { number: 1, label: "Initialize dist[] = ∞ and source = 0", status: "done" },
  { number: 2, label: "Pop node A (dist 0), relax neighbors B and C", status: "done" },
  { number: 3, label: "Select min unvisited vertex B (dist 2)", status: "active" },
  { number: 4, label: "Update dist[D] via edge B → D", status: "pending" },
  { number: 5, label: "Pop vertex C and verify relaxation check", status: "pending" },
  { number: 6, label: "Finalize remaining vertex E in priority queue", status: "pending" },
  { number: 7, label: "Write final shortest path tree & O(E log V)", status: "pending" },
];

export function getMockSession(id: string): SessionMockData {
  const matchedTopic = HIGH_YIELD_TOPICS.find((item) => item.sessionId === id);

  return {
    id,
    title: matchedTopic ? matchedTopic.title : "Stack & Recursion Call Trace",
    course: matchedTopic ? matchedTopic.course : "DSA",
    mode: "teach",
    currentStep: 3,
    totalSteps: matchedTopic ? matchedTopic.totalSteps : 7,
    examTimerLabel: "14:20",
    steps: DEFAULT_STEPS.slice(0, matchedTopic ? matchedTopic.totalSteps : 7),
    subtitles: {
      urdu: "اب ذرا stack کے top pointer کو چیک کریں، اگلا element push کرنے سے پہلے relaxation verify کرنا ضروری ہے۔",
      roman:
        "Ab zara stack ke top pointer ko check karein, agla element push karne se pehle relaxation verify karna zaroori hai.",
      english:
        "Now check the top pointer on the stack; verify the edge relaxation condition before pushing the next element.",
    },
    feedbackPreview: {
      correct: {
        title: "Shabash! Bilkul sahi step",
        message: "You relaxed dist[D] = 2 + 4 = 6 and updated the priority queue correctly.",
        urduNote: "بالکل درست! آپ نے pointer اور relaxation دونوں صحیح اپ ڈیٹ کیے۔",
      },
      wrong: {
        title: "Chhota sa bug pakra gaya",
        message: "Check dist[D]: 2 + 4 is 6, which is smaller than the current ∞ value.",
        urduNote: "ذرا دوبارہ چیک کریں: پرانی value سے کم distance آئے تو update لازمی ہوتا ہے۔",
      },
    },
  };
}

export function filterTopicsAndCourses(query: string): {
  topics: TopicItem[];
  courses: CourseItem[];
} {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return { topics: HIGH_YIELD_TOPICS, courses: COURSES };
  }

  return {
    topics: HIGH_YIELD_TOPICS.filter(
      (topic) =>
        topic.title.toLowerCase().includes(normalized) ||
        topic.course.toLowerCase().includes(normalized) ||
        topic.summary.toLowerCase().includes(normalized),
    ),
    courses: COURSES.filter(
      (course) =>
        course.code.toLowerCase().includes(normalized) ||
        course.name.toLowerCase().includes(normalized) ||
        course.highYieldTag.toLowerCase().includes(normalized),
    ),
  };
}
