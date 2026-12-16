"use server";

import { createServiceClient } from "@/lib/supabase/server";
import { getAdminId } from "@/lib/auth/check-admin";
import { revalidatePath } from "next/cache";

export interface CreateTeacherInput {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
}

export interface CreateTeacherResult {
  success: boolean;
  error?: string;
  teacherId?: string;
}

export async function createTeacher(
  input: CreateTeacherInput
): Promise<CreateTeacherResult> {
  // Only administrators may create teacher accounts.
  const adminId = await getAdminId();
  if (!adminId) {
    return {
      success: false,
      error: "Permission denied: only administrators can create teachers.",
    };
  }

  if (!input.email || !input.email.trim()) {
    return { success: false, error: "Email is required." };
  }
  if (!input.password || input.password.length < 6) {
    return { success: false, error: "Password must be at least 6 characters." };
  }
  if (!input.full_name || !input.full_name.trim()) {
    return { success: false, error: "Full name is required." };
  }

  const supabase = createServiceClient();

  // Duplicate email check (a profile row may already exist).
  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", input.email.trim())
    .maybeSingle();
  if (existingProfile) {
    return { success: false, error: "Email already registered." };
  }

  // Create the auth user via the service role (trusted server-side only).
  // The browser can never set roles; role is always TEACHER here.
  const { data: authData, error: authError } =
    await supabase.auth.admin.createUser({
      email: input.email.trim(),
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.full_name,
      },
    });

  if (authError || !authData.user) {
    if (authError?.message && /already/i.test(authError.message)) {
      return { success: false, error: "Email already registered." };
    }
    return {
      success: false,
      error: authError?.message || "Failed to create teacher account",
    };
  }

  // Create the profile row linked to the auth user. Role is hardcoded to TEACHER.
  const { error: profileError } = await supabase.from("profiles").insert({
    id: authData.user.id,
    email: input.email.trim(),
    full_name: input.full_name,
    role: "TEACHER",
    status: "ACTIVE",
    phone: input.phone || null,
  });

  if (profileError) {
    // Rollback: the auth user was created by this operation, so it is safe
    // to remove it. Report the technical error for debugging.
    await supabase.auth.admin.deleteUser(authData.user.id);
    return {
      success: false,
      error: `Failed to create teacher profile: ${profileError.message}`,
    };
  }

  revalidatePath("/teachers");
  return { success: true, teacherId: authData.user.id };
}
