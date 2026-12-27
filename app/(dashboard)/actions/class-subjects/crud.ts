"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getAdminId } from "@/lib/auth/check-admin";

export interface ClassSubjectRow {
  id: string;
  class_id: string;
  subject_id: string;
  academic_session_id: string | null;
  section_id: string | null;
  created_at: string;
  class_name?: string | null;
  subject_name?: string | null;
  section_name?: string | null;
  session_name?: string | null;
}

export async function listClassSubjects(): Promise<{
  assignments: ClassSubjectRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return {
      assignments: [],
      error: "Supabase is not configured.",
    };
  }

  let { data, error } = await supabase
    .from("class_subjects")
    .select(`
      id, class_id, subject_id, academic_session_id, section_id, created_at,
      classes!class_subjects_class_id_fkey (name),
      subjects!class_subjects_subject_id_fkey (name),
      sections!class_subjects_section_id_fkey (name),
      academic_sessions!class_subjects_academic_session_id_fkey (name)
    `)
    .order("created_at", { ascending: false });

  if (error) {
    // Fallback for databases where migration 043 hasn't been applied yet.
    const fallback = await supabase
      .from("class_subjects")
      .select(`
        id, class_id, subject_id, academic_session_id, created_at,
        classes!class_subjects_class_id_fkey (name),
        subjects!class_subjects_subject_id_fkey (name),
        academic_sessions!class_subjects_academic_session_id_fkey (name)
      `)
      .order("created_at", { ascending: false });
    data = fallback.data as any;
    error = fallback.error;
  }

  if (error) {
    return { assignments: [], error: error.message };
  }

interface ClassSubjectRowWithRelations {
  id: string;
  class_id: string;
  subject_id: string;
  academic_session_id: string | null;
  section_id?: string | null;
  created_at: string;
  classes?: { name: string | null } | null;
  subjects?: { name: string | null } | null;
  sections?: { name: string | null } | null;
  academic_sessions?: { name: string | null } | null;
}

  const assignments = (
    (data as unknown as ClassSubjectRowWithRelations[] | null) || []
  ).map((row: ClassSubjectRowWithRelations) => ({
    id: row.id,
    class_id: row.class_id,
    subject_id: row.subject_id,
    academic_session_id: row.academic_session_id,
    section_id: row.section_id ?? null,
    created_at: row.created_at,
    class_name: row.classes?.name || null,
    subject_name: row.subjects?.name || null,
    section_name: row.sections?.name || null,
    session_name: row.academic_sessions?.name || null,
  }));

  return { assignments, error: null };
}

export interface CreateClassSubjectInput {
  class_id: string;
  subject_id: string;
  academic_session_id: string;
  section_id?: string | null;
}

export async function createClassSubject(
  input: CreateClassSubjectInput
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can create class subject assignments." };
  }

  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Duplicate check (same class, subject and session combination).
  const { data: existing, error: dupErr } = await supabase
    .from("class_subjects")
    .select("id")
    .eq("class_id", input.class_id)
    .eq("subject_id", input.subject_id)
    .eq("academic_session_id", input.academic_session_id)
    .is("section_id", input.section_id ?? null)
    .maybeSingle();
  if (!dupErr && existing) {
    return {
      success: false,
      error: "This subject is already assigned to the selected class/section for this academic session.",
    };
  }

  const { data: inserted, error } = await supabase
    .from("class_subjects")
    .insert({
      class_id: input.class_id,
      subject_id: input.subject_id,
      academic_session_id: input.academic_session_id,
      section_id: input.section_id ?? null,
    })
    .select("id");

  if (error && /section_id/i.test(error.message)) {
    const { data: inserted2, error: error2 } = await supabase
      .from("class_subjects")
      .insert({
        class_id: input.class_id,
        subject_id: input.subject_id,
        academic_session_id: input.academic_session_id,
      })
      .select("id");
    if (error2) {
      if (error2.code === "23505") {
        return { success: false, error: "This subject is already assigned to the selected class for this academic session." };
      }
      return { success: false, error: error2.message };
    }
    if (!inserted2 || inserted2.length === 0) {
      return { success: false, error: "Failed to create class subject assignment." };
    }
    revalidatePath("/class-subjects");
    return { success: true };
  }

  if (error) {
    if (error.code === "23505") {
      return { success: false, error: "This subject is already assigned to the selected class for this academic session." };
    }
    return { success: false, error: error.message };
  }
  if (!inserted || inserted.length === 0) {
    return { success: false, error: "Failed to create class subject assignment." };
  }

  revalidatePath("/class-subjects");
  return { success: true };
}

export async function deleteClassSubject(
  id: string
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can delete class subject assignments." };
  }

  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { error } = await supabase.from("class_subjects").delete().eq("id", id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/class-subjects");
  return { success: true };
}
