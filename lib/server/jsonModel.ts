import "server-only";
import {
  FinishReason,
  GoogleGenAI,
  createPartFromBase64,
  type Part,
} from "@google/genai";
import { z } from "zod";
import { modelsFromEnv, withTimeout } from "./geminiGenerator";
import {
  GenerationError,
  type GenerationErrorCode,
} from "./studyPackGenerator";

/** Something to read: text, or a file (a PDF or a photo of an exam paper). */
export type Input =
  { text: string } | { file: { base64: string; mimeType: string } };

export type JsonRequest<T> = {
  schema: z.ZodType<T>;
  system: string;
  input: Input[];
  timeoutMs?: number;
};

/** Asks an AI model for an answer in a given JSON shape. Throws GenerationError with a safe code. */
export interface JsonModel {
  generate<T>(request: JsonRequest<T>): Promise<T>;
}

const NEVER_RETRY: GenerationErrorCode[] = ["misconfigured", "declined"];

/** Gemini, trying the configured models in order until one answers (free models are often busy). */
export class GeminiJsonModel implements JsonModel {
  private preferred: string | undefined;

  constructor(
    private readonly client: GoogleGenAI = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
    }),
    private readonly models: string[] = modelsFromEnv(),
    private readonly totalMs = 120_000,
  ) {}

  async generate<T>({
    schema,
    system,
    input,
    timeoutMs = 60_000,
  }: JsonRequest<T>): Promise<T> {
    const responseJsonSchema: Record<string, unknown> = {
      ...z.toJSONSchema(schema),
    };
    delete responseJsonSchema.$schema;
    const parts: Part[] = input.map((i) =>
      "text" in i
        ? { text: i.text }
        : createPartFromBase64(i.file.base64, i.file.mimeType),
    );
    const deadline = Date.now() + this.totalMs;
    const order = this.preferred
      ? [this.preferred, ...this.models.filter((m) => m !== this.preferred)]
      : this.models;
    let lastError: GenerationError | undefined;

    for (const model of order) {
      const remaining = deadline - Date.now();
      if (remaining < 10_000) break;
      try {
        const response = await withTimeout(
          Math.min(timeoutMs, remaining),
          (abortSignal) =>
            this.client.models.generateContent({
              model,
              contents: [{ role: "user", parts }],
              config: {
                systemInstruction: system,
                responseMimeType: "application/json",
                responseJsonSchema,
                abortSignal,
              },
            }),
        );
        const finish = response.candidates?.[0]?.finishReason;
        if (
          response.promptFeedback?.blockReason ||
          finish === FinishReason.SAFETY
        )
          throw new GenerationError("declined");
        if (finish === FinishReason.MAX_TOKENS)
          throw new GenerationError("too_long");
        const parsed = schema.safeParse(safeJson(response.text));
        if (!parsed.success)
          throw new GenerationError("unavailable", { cause: parsed.error });
        this.preferred = model;
        return parsed.data;
      } catch (err) {
        if (!(err instanceof GenerationError) || NEVER_RETRY.includes(err.code))
          throw err;
        console.info(
          `[ai] ${model} did not answer (${err.code}), trying the next model`,
        );
        lastError = err;
      }
    }
    throw lastError ?? new GenerationError("timeout");
  }
}

function safeJson(text: string | undefined): unknown {
  try {
    return JSON.parse(text ?? "");
  } catch {
    return undefined;
  }
}

let shared: JsonModel | undefined;

/** The model used by Ask my semester, subject insights and past papers. Tests replace it. */
export function getJsonModel(): JsonModel {
  return (shared ??= new GeminiJsonModel());
}

export function setJsonModelForTests(model: JsonModel | undefined) {
  shared = model;
}
