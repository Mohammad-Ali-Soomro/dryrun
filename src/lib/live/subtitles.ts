import { useLiveStore } from "@/store/live-store";

export type TransliterateBatchFn = (sentences: string[]) => Promise<string[]>;

const URDU_CHAR_REGEX = /[\u0600-\u06FF]/;
const SENTENCE_END_REGEX = /([۔.!?؟\n]+)/;

async function defaultTransliterateBatch(sentences: string[]): Promise<string[]> {
  const res = await fetch("/api/transliterate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sentences }),
  });
  if (!res.ok) {
    throw new Error(`Transliteration failed (${res.status}).`);
  }
  const data = (await res.json()) as { romanized?: string[] };
  return Array.isArray(data.romanized) ? data.romanized : sentences;
}

function mergeTranscriptText(prev: string, incoming: string): string {
  if (!incoming) return prev;
  if (!prev) return incoming;
  if (incoming.startsWith(prev)) return incoming;
  const needsSpace =
    !prev.endsWith(" ") && !incoming.startsWith(" ") && !/^[.,!?;:۔؟)\]]/.test(incoming);
  return needsSpace ? `${prev} ${incoming}` : `${prev}${incoming}`;
}

export interface SubtitleTransliteratorOptions {
  transliterateBatch?: TransliterateBatchFn;
  onUrduChange?: (urdu: string) => void;
  onRomanChange?: (roman: string) => void;
}

/**
 * Streams outputTranscription fragments into the live Urdu Nastaliq subtitle bar
 * immediately and batches completed Urdu sentences to POST /api/transliterate
 * for the Roman Urdu toggle.
 */
export class SubtitleTransliterator {
  private readonly transliterateBatch: TransliterateBatchFn;
  private readonly onUrduChange: (urdu: string) => void;
  private readonly onRomanChange: (roman: string) => void;
  private readonly cache = new Map<string, string>();

  private currentUrdu = "";
  private dispatchedLength = 0;
  private romanSegments: string[] = [];
  private inFlightPromise: Promise<void> | null = null;

  constructor(options: SubtitleTransliteratorOptions = {}) {
    this.transliterateBatch = options.transliterateBatch ?? defaultTransliterateBatch;
    this.onUrduChange =
      options.onUrduChange ?? ((urdu) => useLiveStore.getState().setUrduSubtitle(urdu));
    this.onRomanChange =
      options.onRomanChange ?? ((roman) => useLiveStore.getState().setRomanSubtitle(roman));
  }

  public pushFragment(fragment: string, finished = false): void {
    const clean = fragment.trim();
    if (!clean) {
      if (finished) {
        void this.flushPending();
      }
      return;
    }

    this.currentUrdu = mergeTranscriptText(this.currentUrdu, clean);
    this.onUrduChange(this.currentUrdu);

    this.dispatchReadySentences(finished);
  }

  public async flushPending(): Promise<void> {
    this.dispatchReadySentences(true);
    if (this.inFlightPromise) {
      await this.inFlightPromise;
    }
  }

  public reset(): void {
    this.currentUrdu = "";
    this.dispatchedLength = 0;
    this.romanSegments = [];
    this.inFlightPromise = null;
  }

  private dispatchReadySentences(includeIncompleteTail: boolean): void {
    const remaining = this.currentUrdu.slice(this.dispatchedLength);
    if (!remaining.trim()) return;

    const readySentences: string[] = [];
    const parts = remaining.split(SENTENCE_END_REGEX);

    let consumed = 0;
    for (let i = 0; i < parts.length - 1; i += 2) {
      const body = parts[i] ?? "";
      const punct = parts[i + 1] ?? "";
      const sentence = `${body}${punct}`.trim();
      consumed += body.length + punct.length;
      if (sentence) {
        readySentences.push(sentence);
      }
    }

    if (includeIncompleteTail) {
      const tail = (parts.length % 2 === 1 ? parts[parts.length - 1] : "") ?? "";
      const trimmedTail = tail.trim();
      if (trimmedTail) {
        readySentences.push(trimmedTail);
      }
      consumed += tail.length;
    }

    if (readySentences.length === 0) return;

    this.dispatchedLength += consumed;

    // Reserve slots so concurrent completions stay in strict sentence order.
    const startIdx = this.romanSegments.length;
    for (const s of readySentences) {
      this.romanSegments.push(s);
    }

    const toFetch: { index: number; text: string }[] = [];
    for (let i = 0; i < readySentences.length; i += 1) {
      const sentence = readySentences[i]!;
      const cached = this.cache.get(sentence);
      if (cached !== undefined) {
        this.romanSegments[startIdx + i] = cached;
      } else if (!URDU_CHAR_REGEX.test(sentence)) {
        this.cache.set(sentence, sentence);
        this.romanSegments[startIdx + i] = sentence;
      } else {
        toFetch.push({ index: startIdx + i, text: sentence });
      }
    }

    if (toFetch.length === 0) {
      this.onRomanChange(this.romanSegments.join(" "));
      return;
    }

    const previous = this.inFlightPromise ?? Promise.resolve();
    const run = previous
      .catch(() => undefined)
      .then(async () => {
        try {
          const translated = await this.transliterateBatch(toFetch.map((item) => item.text));
          toFetch.forEach((item, idx) => {
            const roman = translated[idx]?.trim() || item.text;
            this.cache.set(item.text, roman);
            if (item.index < this.romanSegments.length) {
              this.romanSegments[item.index] = roman;
            }
          });
          this.onRomanChange(this.romanSegments.join(" "));
        } catch {
          // Graceful fallback keeps original string if transliteration request fails.
          this.onRomanChange(this.romanSegments.join(" "));
        }
      });

    this.inFlightPromise = run;
  }
}
