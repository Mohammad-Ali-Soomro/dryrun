import { handleGeminiApiPost } from "@/lib/gemini/route-handler";
import { intakeRequestSchema } from "@/lib/gemini/schemas";
import { intakeProblem } from "@/lib/gemini/service";

export async function POST(request: Request) {
  return handleGeminiApiPost(request, "/api/intake", intakeRequestSchema, (input, requestId) =>
    intakeProblem(input, requestId),
  );
}
