"use server";

import { createServiceClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface CreateTeacherAssignmentInput {
  teacher_id: string;
  class_id: string | null;
  section_id: string | null;
  subject_id: string | null;
  academic_session_id: string | null;
}

export async function createTeacherAssignment(
  input: CreateTeacherAssignmentInput
): Promise<{ success: boolean; error?: string }> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: "Supabase is not configured." };
  }

  if (
    !input.teacher_id ||
    !input.class_id ||
    !input.section_id ||
    !input.academic_session_id
  ) {
    return { success: false, error: "Teacher, class, section, and session are required." };
  }

  // For attendance assignments (subject_id is null), check if a teacher is already
  // assigned to this class-section-session
  if (!input.subject_id) {
    const { data: existing, error: existingError } = await supabase
      .from("teacher_assignments")
      .select("id, teacher_id")
      .eq("class_id", input.class_id)
      .eq("section_id", input.section_id)
      .eq("academic_session_id", input.academic_session_id)
      .is("subject_id", null)
      .eq("status", "ACTIVE")
      .maybeSingle();

    if (existingError) {
      return { success: false, error: existingError.message };
    }

    if (existing) {
      if (existing.teacher_id !== input.teacher_id) {
        return {
          success: false,
          error: "Another teacher is already responsible for attendance for this class-section and session.",
        };
      }
      return {
        success: false,
        error: "This teacher is already assigned for attendance for this class-section and session.",
      };
    }
  } else {
    // For subject teaching assignments, check for duplicate subject
    const { data: existing, error: existingError } = await supabase
      .from("teacher_assignments")
      .select("id, teacher_id")
      .eq("class_id", input.class_id)
      .eq("section_id", input.section_id)
      .eq("subject_id", input.subject_id)
      .eq("academic_session_id", input.academic_session_id)
      .eq("status", "ACTIVE")
      .maybeSingle();

    if (existingError) {
      return { success: false, error: existingError.message };
    }

    if (existing) {
      if (existing.teacher_id !== input.teacher_id) {
        return {
          success: false,
          error: "Another teacher is already assigned to this subject for this class-section and session.",
        };
      }
      return {
        success: false,
        error: "This teacher is already assigned to this subject for this class-section and session.",
      };
    }
  }

  const { error } = await supabase.from("teacher_assignments").insert({
    teacher_id: input.teacher_id,
    class_id: input.class_id,
    section_id: input.section_id,
    subject_id: input.subject_id,
    academic_session_id: input.academic_session_id,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/teacher-assignments");
  revalidatePath("/attendance/teacher-assignments");
  return { success: true };
}