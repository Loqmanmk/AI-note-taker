import "server-only";
import type { AuthUser } from "../auth";
import {
  admitRequest,
  aiFailureResponse,
  errorResponse,
  maintenanceResponse,
} from "../http";
import {
  requestLanguage,
  serverMessages,
  type ServerLanguage,
} from "../messages";
import { RateLimiter } from "../rateLimiter";
import { getSemesterService } from "./index";
import { AiLimitError, NotAnExamError, type SemesterService } from "./service";

/** Questions come in quicker than recordings; the plan's daily limit is the real cap. */
const limiter = new RateLimiter(30, 10 * 60 * 1000);

export const AI_LIMIT_CODE = "ai_limit";

type Handler = (ctx: {
  user: AuthUser;
  service: SemesterService;
  language: ServerLanguage;
}) => Promise<Response>;

/** Signs the student in, checks limits and maintenance, runs the handler and turns failures into safe messages. */
export async function semesterRoute(
  req: Request,
  label: string,
  handler: Handler,
): Promise<Response> {
  const language = requestLanguage(req);
  const admitted = await admitRequest(req, limiter);
  if (admitted instanceof Response) return admitted;
  const service = getSemesterService();
  if (!admitted.user || !service)
    return errorResponse(503, serverMessages(language).misconfigured);
  const paused = await maintenanceResponse(language);
  if (paused) return paused;
  try {
    return await handler({ user: admitted.user, service, language });
  } catch (err) {
    if (err instanceof AiLimitError) {
      return Response.json(
        {
          error: serverMessages(language).aiDailyLimit(err.limit),
          code: AI_LIMIT_CODE,
        },
        { status: 429 },
      );
    }
    if (err instanceof NotAnExamError)
      return errorResponse(422, serverMessages(language).paperNotExam);
    return aiFailureResponse(err, language, label);
  }
}

/** Reads a small JSON body; returns a response to send instead when it is not valid. */
export async function readJson(
  req: Request,
  maxChars = 4000,
): Promise<unknown | Response> {
  if (!req.headers.get("content-type")?.includes("application/json"))
    return errorResponse(415, "Send JSON.");
  const raw = await req.text();
  if (raw.length > maxChars)
    return errorResponse(413, "The request is too long.");
  try {
    return JSON.parse(raw);
  } catch {
    return errorResponse(400, "The request was not valid JSON.");
  }
}
