import { handleGeminiApiPost } from "@/lib/gemini/route-handler";
import { transliterateRequestSchema } from "@/lib/gemini/schemas";
import { transliterateBatch } from "@/lib/gemini/service";

export async function POST(request: Request) {
  return handleGeminiApiPost(
    request,
    "/api/transliterate",
    transliterateRequestSchema,
    (input, requestId) => transliterateBatch(input, requestId),
  );
}
