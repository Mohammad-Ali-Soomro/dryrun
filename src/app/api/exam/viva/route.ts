import { evaluateVivaAnswer } from "@/lib/gemini/exam-service";
import { handleGeminiApiPost } from "@/lib/gemini/route-handler";
import { vivaEvaluateRequestSchema } from "@/lib/exam/schemas";

export async function POST(request: Request) {
  return handleGeminiApiPost(
    request,
    "/api/exam/viva",
    vivaEvaluateRequestSchema,
    (input, requestId) => evaluateVivaAnswer(input, requestId),
  );
}
