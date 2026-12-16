"use server";

import { createServiceClient } from "@/lib/supabase/server";
import { getAdminId } from "@/lib/auth/check-admin";
import { revalidatePath } from "next/cache";

export interface DeleteTeacherAssignmentInput {
  id: string;
}

export async function deleteTeacherAssignment(
  input: DeleteTeacherAssignmentInput
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Admin access required." };
  }

  if (!input.id) {
    return { success: false, error: "Assignment id is required." };
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: "Supabase is not configured." };
  }

  const { data: current, error: currentError } = await supabase
    .from("teacher_assignments")
    .select("id")
    .eq("id", input.id)
    .maybeSingle();

  if (currentError) {
    return { success: false, error: currentError.message };
  }

  if (!current) {
    return { success: false, error: "Assignment not found." };
  }

  const { data, error } = await supabase
    .from("teacher_assignments")
    .delete()
    .eq("id", input.id)
    .select("id");

  if (error) {
    return { success: false, error: error.message };
  }

  if (!data || data.length === 0) {
    return { success: false, error: "Assignment not found or delete failed." };
  }

  revalidatePath("/teacher-assignments");
  revalidatePath("/attendance/teacher-assignments");
  return { success: true };
}
