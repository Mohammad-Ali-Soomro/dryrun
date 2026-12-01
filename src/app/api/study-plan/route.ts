import { handleGeminiApiPost } from "@/lib/gemini/route-handler";
import { intakeRequestSchema } from "@/lib/gemini/schemas";
import { buildStudyPlan } from "@/lib/gemini/service";

export async function POST(request: Request) {
  return handleGeminiApiPost(request, "/api/study-plan", intakeRequestSchema, (input, requestId) =>
    buildStudyPlan(input, requestId),
  );
}
