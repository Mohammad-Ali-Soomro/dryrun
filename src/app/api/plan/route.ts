import { handleGeminiApiPost } from "@/lib/gemini/route-handler";
import { problemSpecSchema } from "@/lib/gemini/schemas";
import { planLesson } from "@/lib/gemini/service";

export async function POST(request: Request) {
  return handleGeminiApiPost(request, "/api/plan", problemSpecSchema, (problem, requestId) =>
    planLesson(problem, requestId),
  );
}
