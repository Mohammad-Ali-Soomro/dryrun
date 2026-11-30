import { handleGeminiApiPost } from "@/lib/gemini/route-handler";
import { verifyRequestSchema } from "@/lib/gemini/schemas";
import { verifyStudentWork } from "@/lib/gemini/service";

export async function POST(request: Request) {
  return handleGeminiApiPost(request, "/api/verify", verifyRequestSchema, (input, requestId) =>
    verifyStudentWork(input, requestId),
  );
}
