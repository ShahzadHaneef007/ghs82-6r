"use server";

import { createClient } from "@/lib/supabase/server";

export interface TeacherRow {
  id: string;
  email: string;
  full_name: string | null;
  role: "ADMIN" | "TEACHER";
  status: "ACTIVE" | "INACTIVE";
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export async function listTeachers(): Promise<{
  teachers: TeacherRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return {
      teachers: [],
      error: "Supabase is not configured.",
    };
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, status, phone, created_at, updated_at")
    .eq("role", "TEACHER")
    .order("created_at", { ascending: false });

  if (error) {
    return { teachers: [], error: error.message };
  }

  return { teachers: (data as TeacherRow[]) || [], error: null };
}
