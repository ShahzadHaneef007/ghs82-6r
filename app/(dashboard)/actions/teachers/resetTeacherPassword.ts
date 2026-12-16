"use server";

import { createServiceClient } from "@/lib/supabase/server";
import { getAdminId } from "@/lib/auth/check-admin";
import { revalidatePath } from "next/cache";

export async function resetTeacherPassword(
  teacherId: string,
  newPassword: string,
): Promise<{ success: boolean; error: string | null }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Permission denied: only administrators can reset teacher passwords." };
  }

  if (!teacherId || !teacherId.trim()) {
    return { success: false, error: "Teacher is required." };
  }
  if (!newPassword || newPassword.length < 8) {
    return { success: false, error: "Password must be at least 8 characters." };
  }
  if (newPassword.length > 128) {
    return { success: false, error: "Password is too long." };
  }

  const supabase = createServiceClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", teacherId.trim())
    .maybeSingle();

  if (profileError) {
    return { success: false, error: profileError.message };
  }
  if (!profile) {
    return { success: false, error: "Teacher account not found." };
  }
  if (profile.role !== "TEACHER") {
    return { success: false, error: "Password reset here is only for teacher accounts. Admins change their own password from My Profile." };
  }

  const { error: updateError } = await supabase.auth.admin.updateUserById(
    teacherId.trim(),
    { password: newPassword },
  );

  if (updateError) {
    return { success: false, error: updateError.message || "Failed to reset password." };
  }

  revalidatePath("/teachers");
  revalidatePath(`/teachers/${teacherId.trim()}`);
  return { success: true, error: null };
}
