import { NextResponse } from "next/server";
import { ZodError, type z } from "zod";
import {
  GeminiConfigError,
  GeminiInvalidPlanError,
  GeminiModelUnavailableError,
  GeminiTimeoutError,
} from "./client";
import { apiRateLimiter, getClientIp } from "./rate-limit";

export async function handleGeminiApiPost<TInput, TOutput>(
  request: Request,
  routeName: string,
  inputSchema: z.ZodType<TInput>,
  handler: (input: TInput, requestId: string) => Promise<TOutput>,
): Promise<NextResponse> {
  const requestId = crypto.randomUUID();
  const headers = { "x-request-id": requestId };

  const ip = getClientIp(request);
  const rate = apiRateLimiter.check(ip);
  if (!rate.allowed) {
    console.warn(JSON.stringify({ level: "warn", requestId, route: routeName, ip, status: 429 }));
    return NextResponse.json(
      { error: "Rate limit exceeded. Please try again shortly.", requestId },
      {
        status: 429,
        headers: { ...headers, "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON.", requestId },
      { status: 400, headers },
    );
  }

  let parsedInput: TInput;
  try {
    parsedInput = inputSchema.parse(body);
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: "Invalid request payload.", issues: err.issues, requestId },
        { status: 400, headers },
      );
    }
    throw err;
  }

  try {
    const result = await handler(parsedInput, requestId);
    return NextResponse.json(result, { status: 200, headers });
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        requestId,
        route: routeName,
        error: err instanceof Error ? err.message : String(err),
      }),
    );

    if (err instanceof GeminiConfigError || err instanceof GeminiModelUnavailableError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err instanceof GeminiModelUnavailableError ? "MODEL_UNAVAILABLE" : "CONFIG_ERROR",
          requestId,
        },
        { status: 503, headers },
      );
    }
    if (err instanceof GeminiInvalidPlanError) {
      return NextResponse.json(
        {
          error: err.message,
          code: "INVALID_PLAN_JSON",
          requestId,
        },
        { status: 422, headers },
      );
    }
    if (err instanceof GeminiTimeoutError) {
      return NextResponse.json(
        { error: err.message, code: "TIMEOUT", requestId },
        { status: 504, headers },
      );
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to process Gemini request.",
        requestId,
      },
      { status: 502, headers },
    );
  }
}
