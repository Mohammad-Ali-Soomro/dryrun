export type DryRunErrorCode =
  | "mic_denied"
  | "offline"
  | "rate_limited"
  | "quota_exceeded"
  | "session_max_reached"
  | "idle_timeout"
  | "model_unavailable"
  | "invalid_plan_json"
  | "unknown";

export interface ClassifiedDryRunError {
  code: DryRunErrorCode;
  title: string;
  message: string;
  urduHint: string;
  suggestTextFallback: boolean;
  retryAfterSeconds?: number;
}

export function classifyLiveOrApiError(
  err: unknown,
  opts: {
    isOffline?: boolean;
    statusCode?: number;
    code?: string;
    retryAfterSeconds?: number;
  } = {},
): ClassifiedDryRunError {
  const rawMessage = err instanceof Error ? err.message : String(err ?? "");
  const lower = rawMessage.toLowerCase();
  const code = (opts.code ?? "").toLowerCase();

  if (
    opts.isOffline ||
    (typeof navigator !== "undefined" && navigator.onLine === false) ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed") ||
    code === "offline"
  ) {
    return {
      code: "offline",
      title: "You appear to be offline",
      message:
        "Live AI voice is paused until internet returns. Local traces and whiteboard still work.",
      urduHint: "انٹرنیٹ بند ہے — local trace اور whiteboard اب بھی کام کر رہے ہیں۔",
      suggestTextFallback: true,
    };
  }

  if (
    code === "quota_exceeded" ||
    lower.includes("quota exceeded") ||
    lower.includes("daily live") ||
    lower.includes("daily quota")
  ) {
    return {
      code: "quota_exceeded",
      title: "Daily live voice limit reached",
      message:
        "You have used today's live voice minutes. Switched to Text + Browser Voice mode (unlimited trace & board).",
      urduHint: "آج کے live voice minutes مکمل ہو گئے — اب Text + Board mode میں جاری رکھیں۔",
      suggestTextFallback: true,
    };
  }

  if (
    opts.statusCode === 429 ||
    code === "rate_limited" ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("429")
  ) {
    const waitText = opts.retryAfterSeconds
      ? ` Wait ~${opts.retryAfterSeconds}s or continue in text mode.`
      : "";
    return {
      code: "rate_limited",
      title: "Too many requests right now",
      message: `Please slow down slightly before minting a new voice turn.${waitText}`,
      urduHint: "تھوڑی دیر انتظار کریں یا Text + Board mode استعمال کریں۔",
      suggestTextFallback: true,
      retryAfterSeconds: opts.retryAfterSeconds,
    };
  }

  const domName = err && typeof err === "object" && "name" in err ? String(err.name) : "";
  if (
    domName === "NotAllowedError" ||
    domName === "PermissionDeniedError" ||
    domName === "NotFoundError" ||
    lower.includes("permission denied") ||
    lower.includes("notallowederror") ||
    lower.includes("microphone") ||
    lower.includes("getusermedia") ||
    code === "mic_denied"
  ) {
    return {
      code: "mic_denied",
      title: "Microphone access blocked",
      message:
        "Allow microphone access in your browser bar to talk to Ustad, or type your question below with browser voice.",
      urduHint: "مائیک کی اجازت نہیں ملی — آپ ٹائپ کر کے بھی استاد سے سوال پوچھ سکتے ہیں۔",
      suggestTextFallback: true,
    };
  }

  if (
    code === "invalid_plan_json" ||
    opts.statusCode === 422 ||
    lower.includes("invalid_plan_json") ||
    lower.includes("schema validation") ||
    lower.includes("did not match schema")
  ) {
    return {
      code: "invalid_plan_json",
      title: "Could not format lesson plan cleanly",
      message:
        "The AI returned an incomplete step structure even after retrying. Retry or load the deterministic dry-run trace.",
      urduHint: "Lesson plan صحیح format میں نہیں آیا — دوبارہ کوشش کریں یا trace چلائیں۔",
      suggestTextFallback: true,
    };
  }

  if (
    code === "model_unavailable" ||
    lower.includes("model_unavailable") ||
    lower.includes("model not found") ||
    lower.includes("not supported") ||
    lower.includes("503")
  ) {
    return {
      code: "model_unavailable",
      title: "Voice model temporarily busy",
      message:
        "Live voice model is unavailable right now. Use Text + Browser Voice fallback while models recover.",
      urduHint: "Voice model ابھی دستیاب نہیں — Text + Board fallback استعمال کریں۔",
      suggestTextFallback: true,
    };
  }

  return {
    code: "unknown",
    title: "Voice connection interrupted",
    message:
      rawMessage || "Could not keep the live audio link open. Switched to Text + Board fallback.",
    urduHint: "Live connection منقطع ہو گیا — آپ ٹائپ کر کے جاری رکھ سکتے ہیں۔",
    suggestTextFallback: true,
  };
}
