"use server";

import { createClient } from "@/lib/supabase/server";

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ success: boolean; error: string | null }> {
  const supabase = createClient();
  if (!supabase) return { success: false, error: "Supabase is not configured." };

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user?.email) {
    return { success: false, error: "You must be signed in to change your password." };
  }

  if (!currentPassword) {
    return { success: false, error: "Current password is required." };
  }
  if (!newPassword || newPassword.length < 8) {
    return { success: false, error: "New password must be at least 8 characters." };
  }
  if (newPassword.length > 128) {
    return { success: false, error: "New password is too long." };
  }
  if (newPassword === currentPassword) {
    return { success: false, error: "New password must be different from the current password." };
  }

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });
  if (verifyError) {
    return { success: false, error: "Current password is incorrect." };
  }

  const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
  if (updateError) {
    return { success: false, error: updateError.message || "Failed to change password." };
  }

  return { success: true, error: null };
}
