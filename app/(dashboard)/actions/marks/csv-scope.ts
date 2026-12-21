"use server";

import { createClient } from "@/lib/supabase/server";
import {
  resolveMarksCsvSubjectScope,
  type MarksCsvSubjectScope,
} from "@/lib/marks/marksCsvContext";

export type { MarksCsvSubjectScope };

export interface MarksCsvSubjectScopeResult {
  scope: MarksCsvSubjectScope | null;
  error: string | null;
}

export async function getMarksCsvSubjectScope(
  examinationSubjectId: string,
): Promise<MarksCsvSubjectScopeResult> {
  const supabase = createClient();
  if (!supabase) {
    return { scope: null, error: "Supabase is not configured." };
  }

  const resolved = await resolveMarksCsvSubjectScope({
    supabase,
    examinationSubjectId,
  });

  if (!resolved.ok) {
    return { scope: null, error: resolved.error };
  }

  return { scope: resolved.scope, error: null };
}
