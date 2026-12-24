"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { type TeacherAssignmentCsvRow } from "@/lib/teacher-assignments/teacherAssignmentsCsv";

export interface CsvIssue {
  row: number;
  message: string;
}

export async function importTeacherAssignmentsFromCsv(
  rows: TeacherAssignmentCsvRow[],
  autoCreate: boolean,
  sync: boolean = false,
): Promise<{
  success: boolean;
  error?: string;
  errors?: CsvIssue[];
  inserted?: number;
  updated?: number;
  deleted?: number;
  total?: number;
  created?: Record<string, number>;
}> {
  let supabase;
  try {
    supabase = createClient();
  } catch {
    return { success: false, error: "Supabase is not configured." };
  }

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const payload = rows.map((row) => ({
    row: row.row ?? 0,
    teacher: row.teacher,
    class: row.class,
    section: row.section,
    subject: row.subject,
    academic_session: row.academic_session,
  }));

    const { data, error: rpcError } = await supabase.rpc(
      "import_teacher_assignments_csv",
      {
        p_rows: payload,
        p_auto_create: autoCreate,
        p_sync: sync,
      },
    );

  if (rpcError) {
    return { success: false, error: rpcError.message };
  }

  const result = data as
    | { success: boolean; error?: string; errors?: CsvIssue[]; inserted?: number; updated?: number; total?: number; created?: Record<string, number> }
    | null;

  if (!result?.success) {
    return {
      success: false,
      error: result?.error || "The CSV contains errors that must be fixed before importing.",
      errors: result?.errors || [],
    };
  }

  revalidatePath("/teacher-assignments");
  revalidatePath("/attendance/teacher-assignments");

  return {
    success: true,
    inserted: result.inserted ?? 0,
    updated: result.updated ?? 0,
    total: result.total ?? 0,
    created: result.created,
  };
}
