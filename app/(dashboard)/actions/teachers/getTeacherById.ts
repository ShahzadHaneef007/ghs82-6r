"use server";

import { createClient } from "@/lib/supabase/server";

export async function getTeacherById(id: string): Promise<{
  teacher: {
    id: string;
    email: string;
    full_name: string | null;
    role: "ADMIN" | "TEACHER";
    status: "ACTIVE" | "INACTIVE";
    phone: string | null;
    created_at: string;
    updated_at: string;
  } | null;
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return {
      teacher: null,
      error: "Supabase is not configured.",
    };
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, status, phone, created_at, updated_at")
    .eq("id", id)
    .single();

  if (error) {
    return { teacher: null, error: error.message };
  }

  return { teacher: data, error: null };
}
