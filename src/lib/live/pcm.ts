export const INPUT_SAMPLE_RATE = 16_000;
export const OUTPUT_SAMPLE_RATE = 24_000;
/** 512 samples at 16 kHz = 32 ms per chunk (within 20–40 ms target window). */
export const TARGET_CHUNK_SAMPLES = 512;

export function downsampleFloat32(
  input: Float32Array,
  fromRate: number,
  toRate = INPUT_SAMPLE_RATE,
): Float32Array {
  if (input.length === 0 || fromRate <= 0 || toRate <= 0) {
    return new Float32Array(0);
  }
  if (fromRate === toRate) {
    return new Float32Array(input);
  }
  if (fromRate < toRate) {
    const ratio = fromRate / toRate;
    const outputLength = Math.max(1, Math.round(input.length / ratio));
    const output = new Float32Array(outputLength);
    for (let i = 0; i < outputLength; i += 1) {
      const srcIdx = Math.min(input.length - 1, i * ratio);
      const low = Math.floor(srcIdx);
      const high = Math.min(input.length - 1, low + 1);
      const frac = srcIdx - low;
      output[i] = input[low]! * (1 - frac) + input[high]! * frac;
    }
    return output;
  }

  const ratio = fromRate / toRate;
  const outputLength = Math.floor(input.length / ratio);
  if (outputLength === 0) {
    return new Float32Array(0);
  }

  const output = new Float32Array(outputLength);
  let offsetResult = 0;
  let offsetBuffer = 0;

  while (offsetResult < outputLength) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
      accum += input[i]!;
      count += 1;
    }
    output[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }

  return output;
}

export function float32ToInt16(samples: Float32Array): Int16Array {
  const output = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    output[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
  }
  return output;
}

export function int16ToFloat32(samples: Int16Array): Float32Array {
  const output = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i]!;
    output[i] = s < 0 ? s / 32768 : s / 32767;
  }
  return output;
}

/**
 * Computes a normalized RMS meter level in [0, 1] scaled for speech visualization.
 */
export function computeRmsLevel(samples: Float32Array | Int16Array): number {
  if (samples.length === 0) return 0;
  const isInt16 = samples instanceof Int16Array;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const norm = isInt16 ? samples[i]! / 32768 : samples[i]!;
    sumSq += norm * norm;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  // Boost speech dynamics (~0.02..0.25 RMS) into a responsive 0..1 meter.
  return Math.min(1, Math.max(0, rms * 4));
}

export function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined" && typeof window === "undefined") {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToUint8(base64: string): Uint8Array {
  if (!base64) return new Uint8Array(0);
  if (typeof Buffer !== "undefined" && typeof window === "undefined") {
    const buf = Buffer.from(base64, "base64");
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function int16ToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  return uint8ToBase64(bytes);
}

export function base64ToInt16(base64: string): Int16Array {
  const bytes = base64ToUint8(base64);
  const evenLength = bytes.byteLength - (bytes.byteLength % 2);
  if (evenLength <= 0) return new Int16Array(0);
  const aligned = new Uint8Array(evenLength);
  aligned.set(bytes.subarray(0, evenLength));
  return new Int16Array(aligned.buffer);
}

/**
 * Fixed-size PCM16 frame accumulator emitting consistent 20–40ms chunks.
 */
export class Pcm16Chunker {
  private readonly chunkSize: number;
  private buffer: number[] = [];

  constructor(chunkSize = TARGET_CHUNK_SAMPLES) {
    this.chunkSize = Math.max(160, chunkSize);
  }

  public push(samples: Int16Array): Int16Array[] {
    for (let i = 0; i < samples.length; i += 1) {
      this.buffer.push(samples[i]!);
    }
    const chunks: Int16Array[] = [];
    while (this.buffer.length >= this.chunkSize) {
      const slice = this.buffer.splice(0, this.chunkSize);
      chunks.push(Int16Array.from(slice));
    }
    return chunks;
  }

  public flush(): Int16Array | null {
    if (this.buffer.length === 0) return null;
    const out = Int16Array.from(this.buffer);
    this.buffer = [];
    return out;
  }

  public clear(): void {
    this.buffer = [];
  }
}
