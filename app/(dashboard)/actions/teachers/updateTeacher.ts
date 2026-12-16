"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface UpdateTeacherInput {
  id: string;
  full_name?: string;
  phone?: string;
  status?: "ACTIVE" | "INACTIVE";
}

export async function updateTeacher(
  input: UpdateTeacherInput
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.full_name !== undefined) updateData.full_name = input.full_name;
  if (input.phone !== undefined) updateData.phone = input.phone;
  if (input.status !== undefined) updateData.status = input.status;

  const { error } = await supabase
    .from("profiles")
    .update(updateData)
    .eq("id", input.id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/teachers");
  revalidatePath(`/teachers/${input.id}`);
  return { success: true };
}

export async function toggleTeacherStatus(
  id: string,
  status: "ACTIVE" | "INACTIVE"
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/teachers");
  return { success: true };
}
