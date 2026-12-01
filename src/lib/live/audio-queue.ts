import { base64ToInt16, computeRmsLevel, int16ToFloat32, OUTPUT_SAMPLE_RATE } from "./pcm";

export interface AudioPlaybackQueueOptions {
  sampleRate?: number;
  onLevel?: (level: number) => void;
  onPlaybackChange?: (isPlaying: boolean) => void;
}

/**
 * Schedules 24 kHz PCM16 audio chunks seamlessly on an AudioContext
 * and supports instantaneous barge-in cancellation via flush().
 */
export class AudioPlaybackQueue {
  private readonly sampleRate: number;
  private readonly onLevel?: (level: number) => void;
  private readonly onPlaybackChange?: (isPlaying: boolean) => void;
  private ctx: AudioContext | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private playing = false;

  constructor(options: AudioPlaybackQueueOptions = {}) {
    this.sampleRate = options.sampleRate ?? OUTPUT_SAMPLE_RATE;
    this.onLevel = options.onLevel;
    this.onPlaybackChange = options.onPlaybackChange;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ sampleRate: this.sampleRate });
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public async warmUp(): Promise<void> {
    if (typeof window === "undefined") return;
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
  }

  public enqueueBase64Pcm(base64: string): number {
    if (typeof window === "undefined" || !base64) return 0;
    const pcm = base64ToInt16(base64);
    if (pcm.length === 0) return 0;

    const float32 = int16ToFloat32(pcm);
    const level = computeRmsLevel(float32);
    const ctx = this.ensureContext();

    const audioBuffer = ctx.createBuffer(1, float32.length, this.sampleRate);
    audioBuffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    if (this.nextStartTime < now) {
      this.nextStartTime = now + 0.015;
    }

    const startAt = this.nextStartTime;
    this.nextStartTime = startAt + audioBuffer.duration;

    this.activeSources.add(source);
    if (!this.playing) {
      this.playing = true;
      this.onPlaybackChange?.(true);
    }
    this.onLevel?.(level);

    source.onended = () => {
      this.activeSources.delete(source);
      source.disconnect();
      if (this.activeSources.size === 0) {
        this.playing = false;
        this.nextStartTime = 0;
        this.onLevel?.(0);
        this.onPlaybackChange?.(false);
      }
    };

    source.start(startAt);
    return level;
  }

  /**
   * Immediately cancel all scheduled and playing audio (barge-in on `interrupted`).
   */
  public flush(): void {
    for (const source of this.activeSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already-stopped source nodes.
      }
    }
    this.activeSources.clear();
    this.nextStartTime = 0;
    if (this.playing) {
      this.playing = false;
      this.onPlaybackChange?.(false);
    }
    this.onLevel?.(0);
  }

  public get isPlaying(): boolean {
    return this.playing;
  }

  public async close(): Promise<void> {
    this.flush();
    if (this.ctx) {
      const toClose = this.ctx;
      this.ctx = null;
      await toClose.close();
    }
  }
}
