import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import {
  buildMarksImportPlan,
  parseMarksCsv,
  type MarksCsvPlan,
  type ResolvedMarksContext,
} from "@/lib/marks/marksCsvImport";
import { resolveMarksCsvContext, resolveMarksCsvSubjectScope } from "@/lib/marks/marksCsvContext";

type SupabaseClient = NonNullable<ReturnType<typeof createClient>>;

export interface PreparedMarksCsv {
  plan: MarksCsvPlan;
  context: ResolvedMarksContext;
  user: { id: string; role: "ADMIN" | "TEACHER"; full_name: string | null };
  supabase: SupabaseClient;
}

export type PrepareMarksCsvResult =
  | { ok: true; data: PreparedMarksCsv }
  | { ok: false; status: number; body: Record<string, unknown> };

const MAX_FILE_SIZE = 2 * 1024 * 1024;

export async function prepareMarksCsv(
  formData: FormData,
  examinationSubjectId?: string,
): Promise<PrepareMarksCsvResult> {
  const file = formData.get("file") as File | null;
  if (!file) {
    return { ok: false, status: 400, body: { success: false, error: "No file provided." } };
  }
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return {
      ok: false,
      status: 400,
      body: { success: false, error: "Please upload a .csv file." },
    };
  }
  if (file.size > MAX_FILE_SIZE) {
    return {
      ok: false,
      status: 400,
      body: { success: false, error: "File is too large. Maximum size is 2 MB." },
    };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const parsed = parseMarksCsv(buffer);
  if (!parsed.parsed) {
    return { ok: false, status: 400, body: { success: false, error: parsed.error } };
  }

  const supabase = createClient();
  if (!supabase) {
    return {
      ok: false,
      status: 500,
      body: { success: false, error: "Supabase is not configured." },
    };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, status: 401, body: { success: false, error: "Authentication required." } };
  }
  if (user.role !== "ADMIN" && user.role !== "TEACHER") {
    return {
      ok: false,
      status: 403,
      body: { success: false, error: "You do not have permission to import marks." },
    };
  }

  const resolved = await resolveMarksCsvContext({
    supabase,
    user,
    metadata: parsed.parsed.metadata,
  });
  if (!resolved.ok) {
    return {
      ok: false,
      status: resolved.status,
      body: { success: false, error: resolved.error, candidates: resolved.candidates },
    };
  }

  if (examinationSubjectId) {
    const scope = await resolveMarksCsvSubjectScope({
      supabase,
      examinationSubjectId,
    });
    if (!scope.ok) {
      return { ok: false, status: scope.status, body: { success: false, error: scope.error } };
    }
    if (
      scope.scope.examination.id !== resolved.context.examination.id ||
      scope.scope.class.id !== resolved.context.class.id ||
      scope.scope.section.id !== resolved.context.section.id
    ) {
      return {
        ok: false,
        status: 400,
        body: {
          success: false,
          error: `This CSV is for a different examination/class/section than the one selected. Selected: ${scope.scope.examination.title} / ${scope.scope.class.name} / ${scope.scope.section.name}. CSV: ${resolved.context.examination.title} / ${resolved.context.class.name} / ${resolved.context.section.name}.`,
          selected: scope.scope,
          csv: resolved.context,
        },
      };
    }
  }

  const plan = buildMarksImportPlan(parsed.parsed, resolved.context);
  if (!plan.ok) {
    return { ok: false, status: 400, body: { success: false, error: plan.error } };
  }

  return {
    ok: true,
    data: {
      plan,
      context: resolved.context,
      user: { id: user.id, role: user.role, full_name: user.full_name },
      supabase,
    },
  };
}