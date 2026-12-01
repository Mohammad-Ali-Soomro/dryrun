import { generateExamQuestionSet } from "@/lib/gemini/exam-service";
import { handleGeminiApiPost } from "@/lib/gemini/route-handler";
import { examGenerateRequestSchema } from "@/lib/exam/schemas";

export async function POST(request: Request) {
  return handleGeminiApiPost(
    request,
    "/api/exam/generate",
    examGenerateRequestSchema,
    (input, requestId) => generateExamQuestionSet(input, requestId),
  );
}
