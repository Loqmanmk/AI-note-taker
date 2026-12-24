import { InsightsRequestSchema } from "@/lib/semester";
import { errorResponse } from "@/lib/server/http";
import { readJson, semesterRoute } from "@/lib/server/semester/route";

export const maxDuration = 120;

const noStore = { "Cache-Control": "no-store" };

/** The saved insights of a subject (?subject=key), and whether new classes or papers came since. No AI. */
export async function GET(req: Request) {
  return semesterRoute(req, "insights", async ({ user, service }) => {
    const parsed = InsightsRequestSchema.safeParse({
      subjectKey: new URL(req.url).searchParams.get("subject") ?? "",
    });
    if (!parsed.success) return errorResponse(400, "Choose a subject.");
    return Response.json(
      { result: await service.cachedInsights(user, parsed.data.subjectKey) },
      { headers: noStore },
    );
  });
}

/** Writes (or reuses) what the teacher stresses and likely exam questions for a subject. */
export async function POST(req: Request) {
  return semesterRoute(req, "insights", async ({ user, service }) => {
    const body = await readJson(req);
    if (body instanceof Response) return body;
    const parsed = InsightsRequestSchema.safeParse(body);
    if (!parsed.success) return errorResponse(400, "Choose a subject.");
    const result = await service.insights(user, parsed.data.subjectKey);
    if (!result) return errorResponse(404, "This subject has no classes yet.");
    return Response.json(
      { result: { ...result, stale: false } },
      { headers: noStore },
    );
  });
}
