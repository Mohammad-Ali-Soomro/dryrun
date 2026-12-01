import { z } from "zod";
import { boardOpSchema } from "@/lib/board/ops";
import { generateStructuredWithRetry, type GeminiClient } from "@/lib/gemini/client";
import { handleGeminiApiPost } from "@/lib/gemini/route-handler";
import { resolveClient } from "@/lib/gemini/service";

const tutorTurnInputSchema = z.object({
  question: z.string().trim().min(1).max(1200),
  topic: z.string().trim().max(160).optional(),
  currentStepId: z.string().trim().max(120).nullable().optional(),
  lessonPlanTitle: z.string().trim().max(200).nullable().optional(),
  nextStepGoal: z.string().trim().max(400).nullable().optional(),
});

const tutorTurnOutputSchema = z.object({
  urdu: z.string(),
  roman: z.string(),
  english: z.string(),
  boardOps: z.array(boardOpSchema).max(4),
});

export async function generateTutorTextTurn(
  input: z.infer<typeof tutorTurnInputSchema>,
  requestId: string,
  client?: GeminiClient,
) {
  if (process.env.GEMINI_MOCK === "true" || !process.env.GEMINI_API_KEY?.trim()) {
    const id = `txt-${Date.now().toString(36)}`;
    const goal = input.nextStepGoal || `${input.topic ?? "DryRun"} walkthrough`;
    return {
      urdu: `جی، "${input.question}" کا سادہ جواب یہ ہے: ${goal} کو step by step چیک کریں۔`,
      roman: `Jee, "${input.question}" ka sada jawab yeh hai: ${goal} ko step by step check karein.`,
      english: `Here is the explanation for "${input.question}": verify ${goal} step by step.`,
      boardOps: [
        {
          op: "text" as const,
          id,
          text: `${input.topic ?? "Note"}: ${input.question} -> ${goal}`,
          style: "note" as const,
          color: "ink" as const,
        },
      ],
    };
  }

  const ai = resolveClient(client);
  return generateStructuredWithRetry(ai, {
    schema: tutorTurnOutputSchema,
    contents: JSON.stringify(input),
    systemInstruction: [
      "You are Ustad, a concise CS/AI exam tutor for Pakistani students.",
      "Reply to the student's typed question with: (1) urdu (short 1-2 sentences in Pakistani Urdu keeping CS English technical terms intact), (2) roman (natural Roman Urdu), (3) english, and (4) 1-2 boardOps (text/math/note) to draw cleanly on the whiteboard.",
    ].join(" "),
    requestId,
    route: "/api/tutor/turn",
    taskLabel: "tutor-text-turn",
  });
}

export async function POST(request: Request) {
  return handleGeminiApiPost(request, "/api/tutor/turn", tutorTurnInputSchema, (input, reqId) =>
    generateTutorTextTurn(input, reqId),
  );
}
