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
import { buildLiveConnectConfig, DEFAULT_LIVE_VOICE, type LiveVoiceName } from "./config";
import { AudioPlaybackQueue } from "./audio-queue";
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
import { SubtitleTransliterator } from "./subtitles";
import { executeLiveToolCall } from "./tools";
import { useLiveStore } from "@/store/live-store";
import { useSessionStore } from "@/store/session-store";

export interface LiveTokenResponse {
  token: string;
  model: string;
  voiceName: string;
  expireTime: string;
  newSessionExpireTime: string;
}

export type ToolCallHandler = (
  call: FunctionCall,
) => Promise<Record<string, unknown>> | Record<string, unknown>;

export interface LiveSessionOptions {
  voiceName?: LiveVoiceName;
  systemInstruction?: string;
  silenceDurationMs?: number;
  boardController?: PacedBoardController;
  subtitleTransliterator?: SubtitleTransliterator;
  verifyStudentStep?: (req: VerifyRequest) => Promise<VerifyResponse>;
  captureWork?: () => CapturedStudentWork;
  onToolCall?: ToolCallHandler;
  fetchToken?: (opts: {
    voiceName: LiveVoiceName;
    resumptionHandle?: string | null;
  }) => Promise<LiveTokenResponse>;
  connectSdk?: (params: {
    apiKey: string;
    model: string;
    config: LiveConnectConfig;
    callbacks: LiveCallbacks;
  }) => Promise<Session>;
  now?: () => number;
}

const SPEECH_ACTIVITY_THRESHOLD = 0.1;

async function defaultFetchToken(opts: {
  voiceName: LiveVoiceName;
  resumptionHandle?: string | null;
}): Promise<LiveTokenResponse> {
  const params = new URLSearchParams();
  params.set("voice", opts.voiceName);
  if (opts.resumptionHandle) {
    params.set("resumptionHandle", opts.resumptionHandle);
  }
  const res = await fetch(`/api/live-token?${params.toString()}`, {
    method: "GET",
    cache: "no-store",
  });
  const payload = (await res.json()) as LiveTokenResponse & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || `Failed to mint live token (${res.status}).`);
  }
  return payload;
}

async function defaultConnectSdk(params: {
  apiKey: string;
  model: string;
  config: LiveConnectConfig;
  callbacks: LiveCallbacks;
}): Promise<Session> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: { apiVersion: "v1alpha" },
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
    store.setVoiceName(voiceName);
    store.setStatus("connecting");

    try {
      await this.playbackQueue.warmUp();
      await this.connectWithToken(voiceName, store.resumptionHandle);
      await this.startMicCapture();
      if (!this.manuallyStopped) {
        useLiveStore.getState().setStatus("listening");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to start Live voice session.";
      await this.cleanupConnectionOnly();
      await this.stopMicCapture();
      useLiveStore.getState().setError(msg);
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
    store.setVoiceName(voiceName);
    store.setStatus("connecting");
    await this.connectWithToken(voiceName, store.resumptionHandle);
    useLiveStore.getState().setStatus("listening");
  }

  private async connectWithToken(
    voiceName: LiveVoiceName,
    resumptionHandle: string | null,
  ): Promise<void> {
    const fetchToken = this.options.fetchToken ?? defaultFetchToken;
    const connectSdk = this.options.connectSdk ?? defaultConnectSdk;

    const minted = await fetchToken({ voiceName, resumptionHandle });
    useLiveStore.getState().setModel(minted.model);

    const config = buildLiveConnectConfig({
      voiceName: (minted.voiceName || voiceName) as LiveVoiceName,
      systemInstruction: this.options.systemInstruction,
      resumptionHandle,
      silenceDurationMs: this.options.silenceDurationMs,
    });

    const callbacks: LiveCallbacks = {
      onopen: () => {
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
        const reason = event.message || "Gemini Live WebSocket error.";
        useLiveStore.getState().setError(reason);
      },
      onclose: () => {
        this.session = null;
        if (!this.manuallyStopped && !this.reconnecting) {
          useLiveStore.getState().setStatus("idle");
        }
      },
    };

    this.session = await connectSdk({
      apiKey: minted.token,
      model: minted.model,
      config,
      callbacks,
    });

    if (!resumptionHandle) {
      this.contextInjectedForSession = false;
      this.flushPendingSessionContext();
    }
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
      this.turnStartTime = this.now();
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
    this.turnStartTime = this.now();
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
      this.playbackQueue.flush();
      this.boardController.interrupt();
      await this.subtitleTransliterator.flushPending();
      store.setOutputLevel(0);
      this.firstAudioRecordedForTurn = false;
      this.turnStartTime = null;
      store.setStatus("listening");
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
      this.subtitleTransliterator.pushFragment(content.outputTranscription.text, finished);
    }

    if (content.modelTurn?.parts) {
      for (const part of content.modelTurn.parts) {
        const inline = part.inlineData;
        if (inline?.data && inline.mimeType?.startsWith("audio/")) {
          if (this.turnStartTime !== null && !this.firstAudioRecordedForTurn) {
            const ttfa = Math.max(1, Math.round(this.now() - this.turnStartTime));
            store.setTtfaMs(ttfa);
            this.firstAudioRecordedForTurn = true;
          }
          const level = this.playbackQueue.enqueueBase64Pcm(inline.data);
          store.setOutputLevel(level);
          store.setStatus("speaking");
        }
      }
    }

    if (content.turnComplete) {
      store.commitCurrentTranscripts();
      await this.subtitleTransliterator.flushPending();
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
