"use server";

import { createClient } from "@/lib/supabase/server";

export interface TeacherAssignmentRow {
  id: string;
  teacher_id: string;
  class_id: string | null;
  section_id: string | null;
  subject_id: string | null;
  academic_session_id: string | null;
  created_at: string;
  created_by: string | null;
  status: "ACTIVE" | "ENDED";
  effective_start_date: string;
  effective_end_date: string | null;
  change_reason: string | null;
  changed_by: string | null;
  change_date: string | null;
  teacher_name?: string | null;
  class_name?: string | null;
  section_name?: string | null;
  subject_name?: string | null;
  academic_session_name?: string | null;
}

interface AssignmentRow {
  id: string;
  teacher_id: string;
  class_id: string | null;
  section_id: string | null;
  subject_id: string | null;
  academic_session_id: string | null;
  created_at: string;
  created_by: string | null;
  status: "ACTIVE" | "ENDED";
  effective_start_date: string;
  effective_end_date: string | null;
  change_reason: string | null;
  changed_by: string | null;
  change_date: string | null;
  profiles?: { full_name: string | null } | null;
  classes?: { name: string | null } | null;
  sections?: { name: string | null } | null;
  subjects?: { name: string | null; code?: string | null } | null;
  academic_sessions?: { name: string | null } | null;
}

export async function listTeacherAssignments(): Promise<{
  assignments: TeacherAssignmentRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return {
      assignments: [],
      error: "Supabase is not configured.",
    };
  }

  const { data, error } = await supabase
    .from("teacher_assignments")
    .select(
      `
      id, teacher_id, class_id, section_id, subject_id, academic_session_id, created_at, created_by,
      status, effective_start_date, effective_end_date, change_reason, changed_by, change_date,
      profiles!teacher_assignments_teacher_id_fkey (full_name, email),
      classes!teacher_assignments_class_id_fkey (name),
      sections!teacher_assignments_section_id_fkey (name),
      subjects!teacher_assignments_subject_id_fkey (name, code),
      academic_sessions!teacher_assignments_academic_session_id_fkey (name)
    `
    )
    .eq("status", "ACTIVE")
    .order("created_at", { ascending: false });

  if (error) {
    return { assignments: [], error: error.message };
  }

  const assignments = ((data as unknown as AssignmentRow[] | null) || []).map(
    (row: AssignmentRow) => ({
      id: row.id,
      teacher_id: row.teacher_id,
      class_id: row.class_id,
      section_id: row.section_id,
      subject_id: row.subject_id,
      academic_session_id: row.academic_session_id,
      created_at: row.created_at,
      created_by: row.created_by,
      status: row.status,
      effective_start_date: row.effective_start_date,
      effective_end_date: row.effective_end_date,
      change_reason: row.change_reason,
      changed_by: row.changed_by,
      change_date: row.change_date,
      teacher_name: row.profiles?.full_name || null,
      class_name: row.classes?.name || null,
      section_name: row.sections?.name || null,
      subject_name: row.subjects?.name || null,
      academic_session_name: row.academic_sessions?.name || null,
    })
  );

  return { assignments, error: null };
}

export async function listTeacherAssignmentHistory(): Promise<{
  assignments: TeacherAssignmentRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return {
      assignments: [],
      error: "Supabase is not configured.",
    };
  }

  const { data, error } = await supabase
    .from("teacher_assignments")
    .select(
      `
      id, teacher_id, class_id, section_id, subject_id, academic_session_id, created_at, created_by,
      status, effective_start_date, effective_end_date, change_reason, changed_by, change_date,
      profiles!teacher_assignments_teacher_id_fkey (full_name, email),
      classes!teacher_assignments_class_id_fkey (name),
      sections!teacher_assignments_section_id_fkey (name),
      subjects!teacher_assignments_subject_id_fkey (name, code),
      academic_sessions!teacher_assignments_academic_session_id_fkey (name)
    `
    )
    .order("created_at", { ascending: false });

  if (error) {
    return { assignments: [], error: error.message };
  }

  const assignments = ((data as unknown as AssignmentRow[] | null) || []).map(
    (row: AssignmentRow) => ({
      id: row.id,
      teacher_id: row.teacher_id,
      class_id: row.class_id,
      section_id: row.section_id,
      subject_id: row.subject_id,
      academic_session_id: row.academic_session_id,
      created_at: row.created_at,
      created_by: row.created_by,
      status: row.status,
      effective_start_date: row.effective_start_date,
      effective_end_date: row.effective_end_date,
      change_reason: row.change_reason,
      changed_by: row.changed_by,
      change_date: row.change_date,
      teacher_name: row.profiles?.full_name || null,
      class_name: row.classes?.name || null,
      section_name: row.sections?.name || null,
      subject_name: row.subjects?.name || null,
      academic_session_name: row.academic_sessions?.name || null,
    })
  );

  return { assignments, error: null };
}
