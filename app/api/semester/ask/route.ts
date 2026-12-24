import { AskRequestSchema } from "@/lib/semester";
import { errorResponse } from "@/lib/server/http";
import { readJson, semesterRoute } from "@/lib/server/semester/route";

export const maxDuration = 60;

/** Answers a question from the student's own classes. */
export async function POST(req: Request) {
  return semesterRoute(req, "ask", async ({ user, service }) => {
    const body = await readJson(req);
    if (body instanceof Response) return body;
    const parsed = AskRequestSchema.safeParse(body);
    if (!parsed.success)
      return errorResponse(
        400,
        parsed.error.issues[0]?.message ?? "Invalid request.",
      );
    const answer = await service.ask(user, parsed.data);
    return Response.json(answer, { headers: { "Cache-Control": "no-store" } });
  });
}
