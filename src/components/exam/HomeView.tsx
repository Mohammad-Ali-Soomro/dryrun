"use client";

import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Check,
  FileUp,
  Mic2,
  PencilLine,
  Play,
  Sparkles,
} from "lucide-react";
import { AuthStatusPill } from "@/components/session/AuthStatusPill";
import { DryRunLogo } from "@/components/ui/DryRunLogo";
import { LearningDemo } from "@/components/exam/LearningDemo";

const FLOW = [
  {
    icon: FileUp,
    number: "01",
    title: "Bring the problem",
    description:
      "Paste a question or add a photo of your paper. Start with a sample if you want to look around first.",
  },
  {
    icon: PencilLine,
    number: "02",
    title: "Learn it together",
    description:
      "Your tutor explains the idea while the solution takes shape on a shared whiteboard.",
  },
  {
    icon: BookOpen,
    number: "03",
    title: "Try the next step",
    description:
      "Work it out yourself. Get a hint when you need one, and keep going when it clicks.",
  },
];

export function HomeView() {
  return (
    <div className="min-h-screen overflow-hidden bg-[var(--chrome)] text-[var(--text)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[var(--accent-lime)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--chrome)]"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-[var(--chrome-border)]/80 bg-[var(--chrome)]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-5 sm:px-8">
          <DryRunLogo />
          <nav aria-label="Main navigation" className="flex items-center gap-3 sm:gap-6">
            <a
              href="#how-it-works"
              className="hidden text-sm text-[var(--muted-ink)] transition hover:text-[var(--text)] sm:inline"
            >
              How it works
            </a>
            <a
              href="#the-board"
              className="hidden text-sm text-[var(--muted-ink)] transition hover:text-[var(--text)] sm:inline"
            >
              See the board
            </a>
            <AuthStatusPill redirectPath="/exam?tab=intake" />
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <section className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 pb-20 pt-12 sm:px-8 sm:pb-24 sm:pt-16 lg:min-h-[680px] lg:grid-cols-[0.84fr_1.16fr] lg:gap-12 lg:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-48 top-10 size-[480px] rounded-full bg-[#c9ed70]/25 blur-[100px]"
          />
          <div className="relative z-10 max-w-xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#dce5cf] bg-white/75 px-3.5 py-2 text-xs font-medium text-[#4b6541] shadow-sm">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#76ad3d] opacity-40" />
                <span className="relative inline-flex size-2 rounded-full bg-[#76ad3d]" />
              </span>
              A calmer way to prepare for exams
            </div>

            <h1 className="max-w-[620px] text-[2.8rem] font-semibold leading-[1.04] tracking-[-0.055em] text-[#17211b] sm:text-6xl lg:text-[4.25rem]">
              Don’t just read it.
              <span className="mt-1 block text-[#557f37]">Work it out.</span>
            </h1>
            <p className="mt-6 max-w-[480px] text-base leading-7 text-[#637066] sm:text-lg sm:leading-8">
              Learn tough CS and AI topics with a tutor who talks you through each idea, writes it
              out with you, and gives you the next step to solve.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/exam?tab=intake"
                className="group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#a9d937] px-6 text-sm font-semibold text-[#172313] shadow-[0_8px_24px_rgba(126,170,50,0.22)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#b5e34c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#507b32] focus-visible:ring-offset-2"
              >
                Start with a question
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <a
                href="#the-board"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium text-[#536157] transition hover:bg-white/80 hover:text-[#202b23]"
              >
                <Play className="size-3.5 fill-current" />
                See a lesson
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#758077]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-[#5d8d38]" /> Speak or type
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-[#5d8d38]" /> Follow on the board
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-[#5d8d38]" /> Practice as you go
              </span>
            </div>
          </div>

          <div id="the-board" className="relative z-10 min-w-0 scroll-mt-24">
            <LearningDemo />
            <div className="mt-3 flex items-center justify-center gap-2 text-[11px] text-[#7b877c]">
              <Sparkles className="size-3.5 text-[#749b43]" />A sample lesson, shown step by step
            </div>
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-20 border-y border-[#e5e9e0] bg-white/75">
          <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="mb-9 flex flex-col gap-3 sm:mb-12 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6b8d49]">
                  A simple study loop
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-[#1c2720] sm:text-4xl">
                  Understand it by doing it.
                </h2>
              </div>
              <p className="max-w-sm text-sm leading-6 text-[#718076]">
                No setup maze. Start with the material you have and let the session guide you.
              </p>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              {FLOW.map(({ icon: Icon, number, title, description }, index) => (
                <article
                  key={number}
                  className="group relative overflow-hidden rounded-2xl border border-[#e5e9e0] bg-[#f9faf6] p-6 transition duration-200 hover:-translate-y-1 hover:border-[#d2dfc1] hover:bg-white hover:shadow-[0_16px_40px_rgba(34,55,37,0.07)] sm:p-7"
                >
                  {index < FLOW.length - 1 && (
                    <ArrowDown className="absolute right-5 top-7 hidden size-4 -rotate-90 text-[#b2c3a6] md:block" />
                  )}
                  <div className="flex items-center justify-between">
                    <span className="flex size-11 items-center justify-center rounded-2xl bg-[#edf4e4] text-[#5d803d] transition group-hover:bg-[#e3efce]">
                      <Icon className="size-5" />
                    </span>
                    <span className="font-mono text-xs text-[#9aa59b]">{number}</span>
                  </div>
                  <h3 className="mt-8 text-lg font-semibold tracking-tight text-[#243027]">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#718076]">{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-5 py-12 sm:flex-row sm:items-center sm:px-8 sm:py-16">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-[#557c3d]">
              <Mic2 className="size-4" /> A tutor that keeps you involved
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6d7a70]">
              Ask out loud, type a question, or write on the board. Your tutor explains in clear
              English and checks your next step.
            </p>
          </div>
          <Link
            href="/exam?tab=intake"
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-[#d6dfd1] bg-white px-5 text-sm font-semibold text-[#344432] transition hover:border-[#a9d937] hover:bg-[#f8fbed]"
          >
            Bring your first question <ArrowRight className="size-4" />
          </Link>
        </section>
      </main>

      <footer className="border-t border-[#e5e9e0] px-5 py-5 text-center text-xs text-[#89948a] sm:px-8">
        DryRun · Learn it, then solve it yourself.
      </footer>
    </div>
  );
}
