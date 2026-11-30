# DryRun

## Project Brief

"DryRun" is an AI tutor web app for CS and AI undergraduates that speaks Urdu (with English technical terms) while writing step by step on a shared whiteboard, then asks the student to try the next step and checks their handwritten work. Heavily exam focused.

## Engineering Rules

1. **Code is ground truth, the LLM narrates.** Algorithm results come from deterministic TypeScript trace engines, never from the model's own arithmetic.
2. **`GEMINI_API_KEY` never reaches the browser.** The browser uses short-lived ephemeral tokens for the Live API.
3. **All board content is typed JSON ops (`zod` validated)** so any session can be replayed.
4. **Tutor speaks natural Pakistani Urdu mixed with English technical terms** (`stack`, `pointer`, `recursion`, `O(n log n)` are never translated).
5. **Must work on phone, tablet with Apple Pencil, and desktop.**
6. **Every pure-logic module gets Vitest tests.**
7. **Small commits, conventional commit messages.** Never build features outside the current prompt.

## Stack & Layout

- **Framework:** Next.js 15 App Router, TypeScript (`strict: true`), Tailwind CSS v4, shadcn/ui, `pnpm`
- **Tooling:** ESLint, Prettier, Vitest
- **Folders:**
  - `src/app` — App Router pages, layouts, and API route handlers
  - `src/components/{board,session,exam,ui}` — UI components
  - `src/lib/{board,trace,gemini,live,exam,curriculum}` — Domain logic, trace engines, typed board ops, Gemini/Live helpers
  - `src/store` — Zustand stores
  - `docs/` — Architecture and session notes
  - `design/refs/` — Visual design references
