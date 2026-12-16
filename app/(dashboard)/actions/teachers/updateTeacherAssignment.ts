"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminId } from "@/lib/auth/check-admin";
import { revalidatePath } from "next/cache";

export interface UpdateTeacherAssignmentInput {
  id: string;
  teacher_id: string;
  class_id: string;
  section_id: string | null;
  subject_id: string;
  academic_session_id: string;
  reason?: string;
}

export async function updateTeacherAssignment(
  input: UpdateTeacherAssignmentInput
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Admin access required." };
  }

  if (
    !input.id ||
    !input.teacher_id ||
    !input.class_id ||
    !input.subject_id ||
    !input.academic_session_id
  ) {
    return { success: false, error: "All required fields must be selected." };
  }

  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { data: current, error: currentError } = await supabase
    .from("teacher_assignments")
    .select("id, teacher_id, class_id, section_id, subject_id, academic_session_id")
    .eq("id", input.id)
    .maybeSingle();

  if (currentError) {
    return { success: false, error: currentError.message };
  }

  if (!current) {
    return { success: false, error: "Assignment not found." };
  }

  const unchanged =
    current.teacher_id === input.teacher_id &&
    current.class_id === input.class_id &&
    (current.section_id || null) === (input.section_id || null) &&
    current.subject_id === input.subject_id &&
    current.academic_session_id === input.academic_session_id;

  if (unchanged) {
    return { success: true };
  }

  if (input.section_id) {
    const { data: dup, error: dupError } = await supabase
      .from("teacher_assignments")
      .select("id")
      .eq("teacher_id", input.teacher_id)
      .eq("class_id", input.class_id)
      .eq("section_id", input.section_id)
      .eq("subject_id", input.subject_id)
      .eq("academic_session_id", input.academic_session_id)
      .neq("id", input.id)
      .maybeSingle();

    if (dupError) {
      return { success: false, error: dupError.message };
    }

    if (dup) {
      return {
        success: false,
        error: "An assignment with these values already exists.",
      };
    }
  }

  // End the current assignment first (so the partial unique index on
  // class_id + section_id + academic_session_id for ACTIVE rows
  // does not reject the new assignment).
  const nowIso = new Date().toISOString();

  const { error: endError } = await supabase
    .from("teacher_assignments")
    .update({
      status: "ENDED",
      effective_end_date: nowIso,
      change_reason: input.reason?.trim() || "Edited",
      changed_by: adminId,
      change_date: nowIso,
    })
    .eq("id", input.id);

  if (endError) {
    return { success: false, error: endError.message };
  }

  const { data: inserted, error: insertError } = await supabase
    .from("teacher_assignments")
    .insert({
      teacher_id: input.teacher_id,
      class_id: input.class_id,
      section_id: input.section_id || null,
      subject_id: input.subject_id,
      academic_session_id: input.academic_session_id,
      created_by: adminId,
    })
    .select();

  if (insertError) {
    return { success: false, error: insertError.message };
  }

  if (!inserted || inserted.length === 0) {
    return { success: false, error: "Failed to create the updated assignment." };
  }

  revalidatePath("/teacher-assignments");
  return { success: true };
}
