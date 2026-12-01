import { markMockExamSubmission } from "@/lib/gemini/exam-service";
import { handleGeminiApiPost } from "@/lib/gemini/route-handler";
import { markRequestSchema } from "@/lib/exam/schemas";

export async function POST(request: Request) {
  return handleGeminiApiPost(request, "/api/mark", markRequestSchema, (input, requestId) =>
    markMockExamSubmission(input, requestId),
  );
}
