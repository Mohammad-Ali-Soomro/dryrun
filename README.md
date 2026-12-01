# DryRun — Urdu AI CS & AI Exam Tutor

DryRun is an exam-focused AI tutor built with Next.js App Router for CS and AI undergraduates. Ustad (the tutor) speaks natural Pakistani Urdu mixed with English technical terminology (`stack`, `pointer`, `recursion`, `O(n log n)`, `DFA`) while writing step-by-step on a shared dotted notebook whiteboard, prompting students to solve the next step via Apple Pencil handwriting or typed input, and grading past-paper answers deterministically.

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["Browser / PWA (Phone, iPad + Apple Pencil, Desktop)"]
    UI["Whiteboard + InkLayer + Exam Workspace"]
    Worklet["16kHz PCM AudioWorklet & 24kHz Barge-in Queue"]
    Fallback["Text + Browser TTS & Local Trace Fallback"]
    Store["Zustand Stores + Guest localStorage Sync"]
  end

  subgraph Server["Next.js App Router API (Key Never Leaves Server)"]
    Intake["POST /api/intake & POST /api/plan"]
    Verify["POST /api/verify (+ mathjs override)"]
    ExamApi["POST /api/exam/{generate,viva} & /api/mark"]
    TokenQuota["GET /api/live-token + /api/live-quota (20m cap, 90s idle, 30m/day)"]
    Telemetry["POST /api/telemetry (TTFA, pixel, interrupt, verify)"]
    Engines["56 Deterministic TS Trace Engines"]
  end

  subgraph Cloud["External Services"]
    GeminiLive["Gemini Live API (Ephemeral Token WebSocket)"]
    GeminiFlash["Gemini Flash Structured Output (Auto Model Fallback)"]
    Supabase["Supabase (Google OAuth, RLS Postgres, Ink Bucket, Telemetry)"]
  end

  UI <--> Worklet
  UI --> Fallback
  UI <--> Store
  Worklet <-- Ephemeral Token --> TokenQuota
  Worklet <== BiDi Audio + Tool Calls ==> GeminiLive
  UI --> Intake
  UI --> Verify
  UI --> ExamApi
  UI --> Telemetry
  Intake --> Engines
  Intake --> GeminiFlash
  Verify --> GeminiFlash
  ExamApi --> GeminiFlash
  TokenQuota --> GeminiLive
  TokenQuota --> Supabase
  Telemetry --> Supabase
  Store <--> Supabase
```

### Reliability & Cost Controls

- **Zero Client Key Exposure**: `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` stay strictly on the server; Live API uses single-use 30-minute ephemeral tokens (`GET /api/live-token`).
- **Session & Daily Quotas**: Hard `20:00` session cap, `90s` idle auto-disconnect with a friendly `"Tap to continue"` prompt, `30m/day` per-user quota enforced server-side (`HTTP 429 QUOTA_EXCEEDED`), and a visible usage meter in the VoiceDock.
- **Graceful Fallbacks**: Auto-switches to Text + Animated Whiteboard + Browser TTS mode if mic permission is denied, the student goes offline, requests hit rate limits, or quota expires. Both Text and Live token calls automatically fall back across configured Gemini model IDs if the primary model is unavailable.
- **Ground-Truth Math & Algorithms**: 56 deterministic TypeScript trace engines (`src/lib/trace`) compute every algorithm step and `mathjs` overrides numeric/algebraic verification verdicts.

---

## Setup Steps

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Environment Variables

Copy `.env.example` (or create `.env.local`) with:

| Variable                        | Scope                    | Description                                                         |
| ------------------------------- | ------------------------ | ------------------------------------------------------------------- |
| `GEMINI_API_KEY`                | Server secret            | Google Gemini API key                                               |
| `GEMINI_TEXT_MODEL`             | Server config            | Primary Flash model (e.g. `gemini-2.5-flash` or `gemini-3.8-flash`) |
| `GEMINI_LIVE_MODEL`             | Server config            | Primary Live native-audio model                                     |
| `GEMINI_TEXT_FALLBACK_MODELS`   | Server config (optional) | Comma-separated fallback models                                     |
| `GEMINI_LIVE_FALLBACK_MODELS`   | Server config (optional) | Comma-separated fallback live models                                |
| `DAILY_LIVE_QUOTA_MINUTES`      | Server config (optional) | Per-user daily voice cap (default `30`)                             |
| `NEXT_PUBLIC_SUPABASE_URL`      | Public config            | Supabase project URL                                                |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public config            | Supabase anonymous key                                              |
| `SUPABASE_SERVICE_ROLE_KEY`     | Server secret            | Used server-side for quota & telemetry writes                       |

### 3. Apply Supabase Migrations (Optional for Cloud Sync)

Run both SQL migrations in your Supabase SQL editor (without them, DryRun runs cleanly in `localStorage` guest mode):

1. `supabase/migrations/20261201000001_initial_schema.sql` (`profiles`, `sessions`, `attempts`, `progress`, RLS, `ink-snapshots` bucket)
2. `supabase/migrations/20261201000002_telemetry_and_quota.sql` (`live_usage_daily`, `telemetry_metrics`)

### 4. Run Locally & Verify

```bash
pnpm dev          # Start Next.js dev server at http://localhost:3000
pnpm test         # Run full Vitest suite (unit tests + 30-problem deterministic evals)
pnpm evals        # Run the 30-problem Intake -> Plan -> Trace accuracy suite
pnpm test:e2e     # Run Playwright smoke tests with fake Gemini Live WebSocket server
pnpm typecheck    # Run tsc --noEmit
pnpm lint         # Run ESLint
pnpm build        # Build production bundle
```

---

## 2-Minute Demo Script

1. **Landing & Value Prop (`0:00 – 0:25`)**:
   - Open `/` logged out on phone (`390px`) or desktop. Show the **20-second Dijkstra walkthrough demo**, press **Play**, scrub once, and point out Urdu + Roman + English captions. Click **"Start solving now"**.
2. **Interactive Whiteboard + Urdu Voice (`0:25 – 1:05`)**:
   - On `/session/dijkstra-shortest-path?problem=0`, click the **VoiceDock mic** (or **Text fallback toggle** if demoing without mic).
   - Ustad narrates Dijkstra initialization in natural Pakistani Urdu while the SVG graph highlights node `A (0)` and relaxes neighbors `B (2)` and `C (5)` via `PacedBoardController`.
   - Open **Open Practice Try Zone** -> draw or type an intentionally wrong relaxation (`dist[C] = 9`) -> point out Ustad's **red pencil circle + Level 1 Urdu nudge**, then submit `dist[C] = 3` and see green verification.
3. **Past-Paper Exam Mode (`1:05 – 1:35`)**:
   - Navigate to `/exam`, select **Mock Exam (10 marks)**, show the countdown timer + marking rubric, submit an answer, and inspect the **ScoreCard breakdown** showing exact lost marks and examiner feedback.
4. **Progress Dashboard & Session Replay (`1:35 – 2:00`)**:
   - Open `/progress` to show study streak, weakest-topic **Mastery** meter, and the `"Revise this"` CTA.
   - Click **Replay** to open `/session/dijkstra-dry-run/replay`, hit **Play at `2x`**, and scrub timestamps while board state and Urdu/Roman/English subtitles stay synchronized.
