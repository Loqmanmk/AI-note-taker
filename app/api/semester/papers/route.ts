import { PAPER_MAX_BYTES, PAPER_TYPES } from "@/lib/semester";
import { errorResponse } from "@/lib/server/http";
import { serverMessages } from "@/lib/server/messages";
import { semesterRoute } from "@/lib/server/semester/route";

export const maxDuration = 120;

/** Reads the questions of a past exam paper (a PDF or a photo) and saves them. The file is not kept. */
export async function POST(req: Request) {
  return semesterRoute(req, "papers", async ({ user, service, language }) => {
    const m = serverMessages(language);
    if (
      Number(req.headers.get("content-length") ?? 0) >
      PAPER_MAX_BYTES + 64 * 1024
    )
      return errorResponse(413, m.paperTooBig);
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return errorResponse(400, m.paperType);
    }
    const file = form.get("file");
    const subject = String(form.get("subject") ?? "")
      .trim()
      .slice(0, 200);
    const title = String(form.get("title") ?? "")
      .trim()
      .slice(0, 200);
    if (!(file instanceof File)) return errorResponse(400, m.paperType);
    if (!subject)
      return errorResponse(400, "Choose the subject of this paper.");
    if (!(PAPER_TYPES as readonly string[]).includes(file.type))
      return errorResponse(415, m.paperType);
    if (file.size > PAPER_MAX_BYTES) return errorResponse(413, m.paperTooBig);
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const paper = await service.readPaper(
      user,
      { base64, mimeType: file.type },
      subject,
      title || file.name.slice(0, 200),
    );
    return Response.json(
      { paper },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  });
}
