import "server-only";
import { readSupabaseConfig } from "../../supabaseConfig";
import { getJsonModel } from "../jsonModel";
import { SemesterService } from "./service";
import { SupabaseSemesterStore } from "./store";

export { AiLimitError, NotAnExamError, SemesterService } from "./service";

let service: SemesterService | null | undefined;

/** Null when accounts are not set up: these features need a signed-in student's saved classes. */
export function getSemesterService(): SemesterService | null {
  if (service !== undefined) return service;
  const config = readSupabaseConfig(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  service = config
    ? new SemesterService(new SupabaseSemesterStore(config), getJsonModel())
    : null;
  return service;
}
