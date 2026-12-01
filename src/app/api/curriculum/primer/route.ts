import { z } from "zod";
import { generateTopicPrimer } from "@/lib/gemini/primer-service";
import { handleGeminiApiPost } from "@/lib/gemini/route-handler";

const primerRequestSchema = z.object({
  topicId: z.string().trim().min(1),
});

export async function POST(request: Request) {
  return handleGeminiApiPost(
    request,
    "/api/curriculum/primer",
    primerRequestSchema,
    (input, requestId) => generateTopicPrimer(input.topicId, requestId),
  );
}
