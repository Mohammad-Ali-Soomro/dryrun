import {
  FunctionResponseScheduling,
  GoogleGenAI,
  type FunctionCall,
  type FunctionResponse,
  type LiveCallbacks,
  type LiveConnectConfig,
  type LiveServerMessage,
  type Session,
} from "@google/genai";
import type { CapturedStudentWork } from "@/lib/board/capture";
import type { VerifyRequest, VerifyResponse } from "@/lib/gemini/schemas";
import { recordTelemetryMetric } from "@/lib/telemetry/instrumentation";
import { buildLiveConnectConfig, DEFAULT_LIVE_VOICE, type LiveVoiceName } from "./config";
import { AudioPlaybackQueue } from "./audio-queue";
import { classifyLiveOrApiError } from "./errors";
import { getSharedPacedBoard, type PacedBoardController } from "./paced-board";
import {
  computeRmsLevel,
  downsampleFloat32,
  float32ToInt16,
  INPUT_SAMPLE_RATE,
  int16ToBase64,
  Pcm16Chunker,
} from "./pcm";
import { buildSessionContextText, type SessionContextPayload } from "./prompt";
import { IDLE_DISCONNECT_SECONDS, MAX_LIVE_SESSION_SECONDS } from "./quota-constants";
import { SubtitleTransliterator } from "./subtitles";
import { executeLiveToolCall } from "./tools";
import { useLiveStore } from "@/store/live-store";
import { usePersistenceStore } from "@/store/persistence-store";
import { useSessionStore } from "@/store/session-store";

export interface LiveTokenResponse {
  token: string;
  model: string;
  voiceName: string;
  expireTime: string;
  newSessionExpireTime: string;
  liveBaseUrl?: string;
  fallbackFromModel?: string;
  quota?: {
    usedSeconds: number;
    limitSeconds: number;
    remainingSeconds: number;
    exceeded: boolean;
  };
}

export class LiveHttpError extends Error {
  public readonly statusCode: number;
  public readonly code?: string;
  public readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    statusCode: number,
    opts: { code?: string; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = "LiveHttpError";
    this.statusCode = statusCode;
    this.code = opts.code;
    this.retryAfterSeconds = opts.retryAfterSeconds;
  }
}

export type ToolCallHandler = (
  call: FunctionCall,
) => Promise<Record<string, unknown>> | Record<string, unknown>;

export interface LiveSessionOptions {
  voiceName?: LiveVoiceName;
  systemInstruction?: string;
  silenceDurationMs?: number;
  maxSessionSeconds?: number;
  idleDisconnectSeconds?: number;
  boardController?: PacedBoardController;
  subtitleTransliterator?: SubtitleTransliterator;
  verifyStudentStep?: (req: VerifyRequest) => Promise<VerifyResponse>;
  captureWork?: () => CapturedStudentWork;
  onToolCall?: ToolCallHandler;
  fetchToken?: (opts: {
    voiceName: LiveVoiceName;
    resumptionHandle?: string | null;
    userId?: string | null;
  }) => Promise<LiveTokenResponse>;
  reportQuotaDelta?: (deltaSeconds: number, userId?: string | null) => Promise<void>;
  connectSdk?: (params: {
    apiKey: string;
    model: string;
    liveBaseUrl?: string;
    config: LiveConnectConfig;
    callbacks: LiveCallbacks;
  }) => Promise<Session>;
  now?: () => number;
}

const SPEECH_ACTIVITY_THRESHOLD = 0.1;

function getOrCreateQuotaUserId(): string | null {
  try {
    const authUser = usePersistenceStore.getState().user;
    if (authUser?.id) return `user:${authUser.id}`;
  } catch {
    // Ignore store access outside browser context
  }
  if (typeof window === "undefined") return null;
  try {
    const key = "dryrun-guest-id";
    let guestId = window.localStorage.getItem(key);
    if (!guestId) {
      guestId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID().slice(0, 12)
          : `${Date.now().toString(36)}`;
      window.localStorage.setItem(key, guestId);
    }
    return `guest:${guestId}`;
  } catch {
    return null;
  }
}

async function defaultFetchToken(opts: {
  voiceName: LiveVoiceName;
  resumptionHandle?: string | null;
  userId?: string | null;
}): Promise<LiveTokenResponse> {
  const params = new URLSearchParams();
  params.set("voice", opts.voiceName);
  if (opts.resumptionHandle) {
    params.set("resumptionHandle", opts.resumptionHandle);
  }
  if (opts.userId) {
    params.set("userId", opts.userId);
  }
  const res = await fetch(`/api/live-token?${params.toString()}`, {
    method: "GET",
    cache: "no-store",
  });
  const payload = (await res.json()) as LiveTokenResponse & {
    error?: string;
    code?: string;
    retryAfterSeconds?: number;
    quota?: LiveTokenResponse["quota"];
  };
  if (payload.quota) {
    useLiveStore.getState().setQuotaUsage(payload.quota.usedSeconds, payload.quota.limitSeconds);
  }
  if (!res.ok) {
    const retryHeader = res.headers.get("retry-after");
    const retryAfter =
      payload.retryAfterSeconds ?? (retryHeader ? Number(retryHeader) || undefined : undefined);
    throw new LiveHttpError(
      payload.error || `Failed to mint live token (${res.status}).`,
      res.status,
      { code: payload.code, retryAfterSeconds: retryAfter },
    );
  }
  return payload;
}

async function defaultReportQuotaDelta(
  deltaSeconds: number,
  userId?: string | null,
): Promise<void> {
  if (deltaSeconds <= 0 || typeof fetch === "undefined") return;
  try {
    const res = await fetch("/api/live-quota", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deltaSeconds: Math.round(deltaSeconds),
        ...(userId ? { userId } : {}),
      }),
      keepalive: true,
    });
    if (res.ok) {
      const payload = (await res.json()) as {
        quota?: { usedSeconds: number; limitSeconds: number };
      };
      if (payload.quota) {
        useLiveStore
          .getState()
          .setQuotaUsage(payload.quota.usedSeconds, payload.quota.limitSeconds);
      }
    }
  } catch {
    // Best-effort quota telemetry
  }
}

async function defaultConnectSdk(params: {
  apiKey: string;
  model: string;
  liveBaseUrl?: string;
  config: LiveConnectConfig;
  callbacks: LiveCallbacks;
}): Promise<Session> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: {
      apiVersion: "v1alpha",
      ...(params.liveBaseUrl ? { baseUrl: params.liveBaseUrl } : {}),
    },
  });
  return ai.live.connect({
    model: params.model,
    config: params.config,
    callbacks: params.callbacks,
  });
}

export class LiveSession {
  private readonly options: LiveSessionOptions;
  private readonly now: () => number;
  private readonly boardController: PacedBoardController;
  private readonly subtitleTransliterator: SubtitleTransliterator;
  private session: Session | null = null;
  private playbackQueue: AudioPlaybackQueue;
  private mediaStream: MediaStream | null = null;
  private micContext: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scriptProcessor: ScriptProcessorNode | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private reconnecting = false;
  private manuallyStopped = false;
  private turnStartTime: number | null = null;
  private firstAudioRecordedForTurn = false;
  private pendingSessionContext: SessionContextPayload | null = null;
  private contextInjectedForSession = false;
  private sessionStartedMs: number | null = null;
  private lastActivityMs: number | null = null;
  private lastReportedQuotaSeconds = 0;
  private watchdogTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: LiveSessionOptions = {}) {
    this.options = options;
    this.now =
      options.now ?? (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
    this.boardController = options.boardController ?? getSharedPacedBoard();
    this.subtitleTransliterator = options.subtitleTransliterator ?? new SubtitleTransliterator();
    this.playbackQueue = new AudioPlaybackQueue({
      onLevel: (level) => useLiveStore.getState().setOutputLevel(level),
      onPlaybackChange: (isPlaying) => {
        const store = useLiveStore.getState();
        if (!this.manuallyStopped && store.status !== "idle" && store.status !== "error") {
          store.setStatus(isPlaying ? "speaking" : "listening");
        }
      },
    });
  }

  public get isConnected(): boolean {
    return this.session !== null;
  }

  /**
   * Store and inject ProblemSpec, LessonPlan, optional deterministic trace, and
   * settings into the Live session using sendClientContent.
   */
  public injectSessionContext(payload: SessionContextPayload): void {
    this.pendingSessionContext = payload;
    this.contextInjectedForSession = false;
    useLiveStore.getState().setSessionContext({
      problemSpec: payload.problemSpec,
      lessonPlan: payload.lessonPlan,
      trace: payload.trace ?? null,
      settings: payload.settings,
    });
    useSessionStore.getState().dispatch({
      type: "SET_SETTINGS",
      tryFrequency: payload.settings.tryFrequency,
      watchOnly: payload.settings.watchOnly ?? payload.settings.tryFrequency === "watch_only",
    });

    if (this.session) {
      this.flushPendingSessionContext();
    }
  }

  public sendPracticeReaction(eventPayload: string): void {
    if (!this.session) return;
    this.session.sendClientContent({
      turns: [{ role: "user", parts: [{ text: `[PRACTICE_EVENT] ${eventPayload}` }] }],
      turnComplete: true,
    });
  }

  private flushPendingSessionContext(): void {
    if (!this.session || !this.pendingSessionContext || this.contextInjectedForSession) {
      return;
    }
    const text = buildSessionContextText(this.pendingSessionContext);
    this.session.sendClientContent({
      turns: [{ role: "user", parts: [{ text }] }],
      turnComplete: false,
    });
    this.contextInjectedForSession = true;
  }

  public async start(overrideVoice?: LiveVoiceName): Promise<void> {
    const store = useLiveStore.getState();
    const voiceName =
      overrideVoice ?? this.options.voiceName ?? store.voiceName ?? DEFAULT_LIVE_VOICE;

    this.manuallyStopped = false;
    this.subtitleTransliterator.reset();
    store.setError(null);
    store.setIdleDisconnected(false);
    store.setTextFallbackMode(false);
    store.setModelFallbackUsed(null);
    store.setSessionElapsedSeconds(0);
    store.setVoiceName(voiceName);
    store.setStatus("connecting");

    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        throw new LiveHttpError("You appear to be offline.", 0, { code: "offline" });
      }
      await this.playbackQueue.warmUp();
      await this.connectWithToken(voiceName, store.resumptionHandle);
      await this.startMicCapture();
      if (!this.manuallyStopped) {
        this.beginWatchdogs();
        useLiveStore.getState().setStatus("listening");
      }
    } catch (err) {
      const classified = classifyLiveOrApiError(err, {
        statusCode: err instanceof LiveHttpError ? err.statusCode : undefined,
        code: err instanceof LiveHttpError ? err.code : undefined,
        retryAfterSeconds: err instanceof LiveHttpError ? err.retryAfterSeconds : undefined,
      });
      await this.cleanupConnectionOnly();
      await this.stopMicCapture();
      this.clearWatchdogs();
      useLiveStore.getState().setError(classified.message, classified);
      throw err;
    }
  }

  /**
   * Connect directly using existing token/connect hooks (useful for testing or text-only sessions).
   */
  public async connectWithoutMic(overrideVoice?: LiveVoiceName): Promise<void> {
    const store = useLiveStore.getState();
    const voiceName =
      overrideVoice ?? this.options.voiceName ?? store.voiceName ?? DEFAULT_LIVE_VOICE;
    this.manuallyStopped = false;
    this.subtitleTransliterator.reset();
    store.setError(null);
    store.setIdleDisconnected(false);
    store.setSessionElapsedSeconds(0);
    store.setVoiceName(voiceName);
    store.setStatus("connecting");
    try {
      await this.connectWithToken(voiceName, store.resumptionHandle);
      this.beginWatchdogs();
      useLiveStore.getState().setStatus("listening");
    } catch (err) {
      const classified = classifyLiveOrApiError(err, {
        statusCode: err instanceof LiveHttpError ? err.statusCode : undefined,
        code: err instanceof LiveHttpError ? err.code : undefined,
        retryAfterSeconds: err instanceof LiveHttpError ? err.retryAfterSeconds : undefined,
      });
      useLiveStore.getState().setError(classified.message, classified);
      throw err;
    }
  }

  private async connectWithToken(
    voiceName: LiveVoiceName,
    resumptionHandle: string | null,
  ): Promise<void> {
    const fetchToken = this.options.fetchToken ?? defaultFetchToken;
    const connectSdk = this.options.connectSdk ?? defaultConnectSdk;
    const userId = getOrCreateQuotaUserId();

    const minted = await fetchToken({ voiceName, resumptionHandle, userId });
    const store = useLiveStore.getState();
    store.setModel(minted.model);
    if (minted.fallbackFromModel) {
      store.setModelFallbackUsed(minted.model);
    }
    if (minted.quota) {
      store.setQuotaUsage(minted.quota.usedSeconds, minted.quota.limitSeconds);
    }

    const config = buildLiveConnectConfig({
      voiceName: (minted.voiceName || voiceName) as LiveVoiceName,
      systemInstruction: this.options.systemInstruction,
      resumptionHandle,
      silenceDurationMs: this.options.silenceDurationMs,
    });

    const callbacks: LiveCallbacks = {
      onopen: () => {
        this.markActivity();
        if (!this.manuallyStopped) {
          const current = useLiveStore.getState().status;
          if (current === "connecting") {
            useLiveStore.getState().setStatus("listening");
          }
        }
      },
      onmessage: (message) => {
        void this.handleServerMessage(message);
      },
      onerror: (event) => {
        const classified = classifyLiveOrApiError(new Error(event.message || "WebSocket error"));
        useLiveStore.getState().setError(classified.message, classified);
      },
      onclose: () => {
        this.session = null;
        this.clearWatchdogs();
        if (!this.manuallyStopped && !this.reconnecting) {
          useLiveStore.getState().setStatus("idle");
        }
      },
    };

    this.session = await connectSdk({
      apiKey: minted.token,
      model: minted.model,
      liveBaseUrl: minted.liveBaseUrl,
      config,
      callbacks,
    });

    if (!resumptionHandle) {
      this.contextInjectedForSession = false;
      this.flushPendingSessionContext();
    }
  }

  public markActivity(atMs = this.now()): void {
    this.lastActivityMs = atMs;
  }

  private beginWatchdogs(atMs = this.now()): void {
    this.clearWatchdogs();
    this.sessionStartedMs = atMs;
    this.lastActivityMs = atMs;
    this.lastReportedQuotaSeconds = 0;

    if (typeof setInterval !== "undefined") {
      this.watchdogTimer = setInterval(() => {
        void this.evaluateWatchdog();
      }, 1000);
    }
  }

  private clearWatchdogs(): void {
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  /**
   * Evaluates session max-duration (20m), idle timeout (90s), and 15s quota heartbeat.
   * Exposed publicly so unit tests can advance `now()` deterministically.
   */
  public async evaluateWatchdog(
    currentNowMs = this.now(),
  ): Promise<"ok" | "idle_timeout" | "max_duration"> {
    if (!this.session || this.manuallyStopped || this.sessionStartedMs === null) {
      return "ok";
    }

    const store = useLiveStore.getState();
    const elapsedSeconds = Math.max(0, Math.floor((currentNowMs - this.sessionStartedMs) / 1000));
    store.setSessionElapsedSeconds(elapsedSeconds);

    const reportFn = this.options.reportQuotaDelta ?? defaultReportQuotaDelta;
    if (elapsedSeconds - this.lastReportedQuotaSeconds >= 15) {
      const delta = elapsedSeconds - this.lastReportedQuotaSeconds;
      this.lastReportedQuotaSeconds = elapsedSeconds;
      void reportFn(delta, getOrCreateQuotaUserId());
    }

    const maxSec = this.options.maxSessionSeconds ?? MAX_LIVE_SESSION_SECONDS;
    if (elapsedSeconds >= maxSec) {
      const remainingDelta = Math.max(0, elapsedSeconds - this.lastReportedQuotaSeconds);
      this.lastReportedQuotaSeconds = elapsedSeconds;
      if (remainingDelta > 0) {
        await reportFn(remainingDelta, getOrCreateQuotaUserId());
      }
      await this.stop();
      useLiveStore
        .getState()
        .setError(
          "20-minute live session cap reached to control costs. Continue seamlessly in Text + Board mode.",
          {
            code: "session_max_reached",
            title: "20-minute session limit reached",
            message:
              "This session hit the 20-minute cost-guard cap. Continue typing questions in Text + Browser Voice mode.",
            urduHint: "20 منٹ کا live session مکمل ہو گیا — اب Text + Board mode میں جاری رکھیں۔",
            suggestTextFallback: true,
          },
        );
      return "max_duration";
    }

    const idleSecLimit = this.options.idleDisconnectSeconds ?? IDLE_DISCONNECT_SECONDS;
    const lastActive = this.lastActivityMs ?? this.sessionStartedMs;
    const idleSeconds = Math.max(0, Math.floor((currentNowMs - lastActive) / 1000));
    if (idleSeconds >= idleSecLimit) {
      await this.stop();
      const s = useLiveStore.getState();
      s.setIdleDisconnected(true);
      s.setStatus("idle");
      return "idle_timeout";
    }

    return "ok";
  }

  private async startMicCapture(): Promise<void> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw new Error("Microphone capture is not supported in this browser.");
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    this.mediaStream = stream;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    this.micContext = ctx;
    if (ctx.state === "suspended") {
      await ctx.resume();
    }

    const source = ctx.createMediaStreamSource(stream);
    this.micSource = source;

    try {
      await ctx.audioWorklet.addModule("/worklets/pcm16-processor.js");
      const worklet = new AudioWorkletNode(ctx, "pcm16-capture-processor");
      worklet.port.onmessage = (event: MessageEvent<{ pcm16: ArrayBuffer; level: number }>) => {
        const samples = new Int16Array(event.data.pcm16);
        this.handleMicChunk(samples, event.data.level);
      };
      source.connect(worklet);
      const muteGain = ctx.createGain();
      muteGain.gain.value = 0;
      worklet.connect(muteGain);
      muteGain.connect(ctx.destination);
      this.workletNode = worklet;
    } catch {
      const processor = ctx.createScriptProcessor(2048, 1, 1);
      const chunker = new Pcm16Chunker();
      processor.onaudioprocess = (audioEvent) => {
        const channel = audioEvent.inputBuffer.getChannelData(0);
        const downsampled = downsampleFloat32(channel, ctx.sampleRate, INPUT_SAMPLE_RATE);
        const int16 = float32ToInt16(downsampled);
        const level = computeRmsLevel(downsampled);
        const chunks = chunker.push(int16);
        for (const chunk of chunks) {
          this.handleMicChunk(chunk, level);
        }
      };
      const muteGain = ctx.createGain();
      muteGain.gain.value = 0;
      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(ctx.destination);
      this.scriptProcessor = processor;
    }
  }

  private handleMicChunk(samples: Int16Array, level: number): void {
    const store = useLiveStore.getState();
    store.setMicLevel(level);

    if (level >= SPEECH_ACTIVITY_THRESHOLD) {
      const now = this.now();
      this.turnStartTime = now;
      this.markActivity(now);
      this.firstAudioRecordedForTurn = false;
    }

    if (!this.session || this.reconnecting) return;

    const base64 = int16ToBase64(samples);
    this.session.sendRealtimeInput({
      audio: {
        data: base64,
        mimeType: `audio/pcm;rate=${INPUT_SAMPLE_RATE}`,
      },
    });
  }

  public sendTextTurn(text: string): void {
    const clean = text.trim();
    if (!clean || !this.session) return;

    const store = useLiveStore.getState();
    store.appendUserTranscript(clean, true);
    store.setStatus("thinking");
    this.subtitleTransliterator.reset();
    const now = this.now();
    this.markActivity(now);
    this.turnStartTime = now;
    this.firstAudioRecordedForTurn = false;

    this.session.sendClientContent({
      turns: [{ role: "user", parts: [{ text: clean }] }],
      turnComplete: true,
    });
  }

  /**
   * Public handler for LiveServerMessage — also directly unit-testable.
   */
  public async handleServerMessage(message: LiveServerMessage): Promise<void> {
    const store = useLiveStore.getState();

    if (message.sessionResumptionUpdate?.newHandle) {
      store.setResumptionHandle(message.sessionResumptionUpdate.newHandle);
    }

    if (message.goAway) {
      void this.handleGoAway();
    }

    if (message.toolCall?.functionCalls && message.toolCall.functionCalls.length > 0) {
      await this.handleToolCalls(message.toolCall.functionCalls);
    }

    const content = message.serverContent;
    if (!content) return;

    if (content.interrupted) {
      const interruptStart = this.now();
      this.markActivity(interruptStart);
      this.playbackQueue.flush();
      this.boardController.interrupt();
      await this.subtitleTransliterator.flushPending();
      store.setOutputLevel(0);
      this.firstAudioRecordedForTurn = false;
      this.turnStartTime = null;
      store.setStatus("listening");
      const interruptLatency = Math.max(1, Math.round(this.now() - interruptStart));
      store.setInterruptLatencyMs(interruptLatency);
      recordTelemetryMetric("interruption_latency", interruptLatency, {
        sessionId: store.problemSpec?.topic ?? null,
        userKey: getOrCreateQuotaUserId(),
      });
      return;
    }

    if (content.inputTranscription?.text) {
      store.appendUserTranscript(
        content.inputTranscription.text,
        Boolean(content.inputTranscription.finished),
      );
      if (!this.playbackQueue.isPlaying) {
        store.setStatus("thinking");
      }
      if (this.turnStartTime === null) {
        this.turnStartTime = this.now();
        this.firstAudioRecordedForTurn = false;
      }
    }

    if (content.outputTranscription?.text) {
      const finished = Boolean(content.outputTranscription.finished);
      store.appendModelTranscript(content.outputTranscription.text, finished);
      const transcriptState = useLiveStore.getState();
      store.setEnglishSubtitle(
        transcriptState.modelTranscript ||
          transcriptState.transcriptHistory.at(-1)?.text ||
          content.outputTranscription.text,
      );
      if (transcriptState.subtitleLanguage !== "english") {
        this.subtitleTransliterator.pushFragment(content.outputTranscription.text, finished);
      }
    }

    if (content.modelTurn?.parts) {
      for (const part of content.modelTurn.parts) {
        const inline = part.inlineData;
        if (inline?.data && inline.mimeType?.startsWith("audio/")) {
          this.markActivity();
          if (this.turnStartTime !== null && !this.firstAudioRecordedForTurn) {
            const ttfa = Math.max(1, Math.round(this.now() - this.turnStartTime));
            store.setTtfaMs(ttfa);
            this.firstAudioRecordedForTurn = true;
            recordTelemetryMetric("time_to_first_audio", ttfa, {
              sessionId: store.problemSpec?.topic ?? null,
              userKey: getOrCreateQuotaUserId(),
            });
          }
          const level = this.playbackQueue.enqueueBase64Pcm(inline.data);
          store.setOutputLevel(level);
          store.setStatus("speaking");
        }
      }
    }

    if (content.turnComplete) {
      store.commitCurrentTranscripts();
      if (useLiveStore.getState().subtitleLanguage !== "english") {
        await this.subtitleTransliterator.flushPending();
      }
      this.subtitleTransliterator.reset();
      this.turnStartTime = null;
      this.firstAudioRecordedForTurn = false;
      if (!this.playbackQueue.isPlaying) {
        store.setOutputLevel(0);
        store.setStatus("listening");
      }
    }
  }

  private async handleToolCalls(calls: FunctionCall[]): Promise<void> {
    const store = useLiveStore.getState();
    const responses: FunctionResponse[] = [];

    for (const call of calls) {
      const name = call.name || "unknown_tool";
      const args = (call.args ?? {}) as Record<string, unknown>;
      const callId = call.id || `${name}_${Date.now()}`;

      let result: Record<string, unknown>;
      let scheduling: FunctionResponseScheduling = FunctionResponseScheduling.SILENT;

      if (this.options.onToolCall) {
        try {
          result = await this.options.onToolCall(call);
          scheduling = FunctionResponseScheduling.WHEN_IDLE;
        } catch (err) {
          result = {
            ok: false,
            error: err instanceof Error ? err.message : "Tool execution failed.",
          };
          scheduling = FunctionResponseScheduling.WHEN_IDLE;
        }
      } else {
        try {
          const executed = await executeLiveToolCall(call, {
            board: this.boardController,
            verifyStudentStep: this.options.verifyStudentStep,
            captureWork: this.options.captureWork,
            onImmediateAck: (ack) => {
              if (this.session) {
                this.session.sendToolResponse({
                  functionResponses: [
                    {
                      id: ack.callId,
                      name: ack.name,
                      response: ack.response,
                      scheduling: ack.scheduling,
                      willContinue: ack.willContinue,
                    },
                  ],
                });
              }
            },
          });
          result = executed.response;
          scheduling = executed.scheduling;
        } catch (err) {
          result = {
            ok: false,
            error: err instanceof Error ? err.message : "Tool execution failed.",
          };
          scheduling = FunctionResponseScheduling.WHEN_IDLE;
        }
      }

      store.addToolLog({
        callId,
        name,
        args,
        response: result,
      });

      responses.push({
        id: call.id,
        name,
        response: result,
        scheduling,
        ...(name === "check_student_step" && !this.options.onToolCall
          ? { willContinue: false }
          : {}),
      });
    }

    if (this.session && responses.length > 0) {
      this.session.sendToolResponse({ functionResponses: responses });
    }
  }

  private async handleGoAway(): Promise<void> {
    if (this.reconnecting || this.manuallyStopped) return;
    this.reconnecting = true;
    const store = useLiveStore.getState();

    try {
      await this.cleanupConnectionOnly();
      store.incrementReconnectCount();
      store.setStatus("connecting");
      await this.connectWithToken(store.voiceName, store.resumptionHandle);
      if (!this.manuallyStopped) {
        store.setStatus("listening");
      }
    } catch (err) {
      store.setError(
        err instanceof Error ? err.message : "Failed to reconnect after server goAway.",
      );
    } finally {
      this.reconnecting = false;
    }
  }

  private async cleanupConnectionOnly(): Promise<void> {
    if (this.session) {
      try {
        this.session.close();
      } catch {
        // Ignore already-closed WebSocket.
      }
      this.session = null;
    }
  }

  private async stopMicCapture(): Promise<void> {
    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    if (this.scriptProcessor) {
      this.scriptProcessor.onaudioprocess = null;
      this.scriptProcessor.disconnect();
      this.scriptProcessor = null;
    }
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
    if (this.micContext) {
      const ctx = this.micContext;
      this.micContext = null;
      await ctx.close();
    }
    useLiveStore.getState().setMicLevel(0);
  }

  public async stop(): Promise<void> {
    this.manuallyStopped = true;
    this.clearWatchdogs();
    if (this.sessionStartedMs !== null) {
      const elapsed = Math.max(0, Math.floor((this.now() - this.sessionStartedMs) / 1000));
      const remaining = Math.max(0, elapsed - this.lastReportedQuotaSeconds);
      this.lastReportedQuotaSeconds = elapsed;
      if (remaining > 0) {
        const reportFn = this.options.reportQuotaDelta ?? defaultReportQuotaDelta;
        void reportFn(remaining, getOrCreateQuotaUserId());
      }
    }
    this.sessionStartedMs = null;
    this.turnStartTime = null;
    this.firstAudioRecordedForTurn = false;
    this.playbackQueue.flush();
    await this.cleanupConnectionOnly();
    await this.stopMicCapture();
    const store = useLiveStore.getState();
    store.setOutputLevel(0);
    store.setStatus("idle");
  }

  public async dispose(): Promise<void> {
    await this.stop();
    await this.playbackQueue.close();
  }
}

let sharedSession: LiveSession | null = null;

export function getSharedLiveSession(): LiveSession {
  if (!sharedSession) {
    sharedSession = new LiveSession();
  }
  return sharedSession;
}
