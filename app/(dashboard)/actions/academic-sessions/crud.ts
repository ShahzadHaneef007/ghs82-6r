"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface AcademicSessionRow {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export async function listAcademicSessions(): Promise<{
  sessions: AcademicSessionRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return {
      sessions: [],
      error: "Supabase is not configured.",
    };
  }

  const { data, error } = await supabase
    .from("academic_sessions")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return { sessions: [], error: error.message };
  }

  return { sessions: (data as AcademicSessionRow[]) || [], error: null };
}

export interface CreateAcademicSessionInput {
  name: string;
  start_date: string;
  end_date: string;
  is_active?: boolean;
}

export async function createAcademicSession(
  input: CreateAcademicSessionInput
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { error } = await supabase.from("academic_sessions").insert({
    name: input.name,
    start_date: input.start_date,
    end_date: input.end_date,
    is_active: input.is_active || false,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/academic-sessions");
  return { success: true };
}

export interface UpdateAcademicSessionInput {
  id: string;
  name?: string;
  start_date?: string;
  end_date?: string;
  is_active?: boolean;
}

export async function updateAcademicSession(
  input: UpdateAcademicSessionInput
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.name !== undefined) updateData.name = input.name;
  if (input.start_date !== undefined) updateData.start_date = input.start_date;
  if (input.end_date !== undefined) updateData.end_date = input.end_date;
  if (input.is_active !== undefined) updateData.is_active = input.is_active;

  const { error } = await supabase
    .from("academic_sessions")
    .update(updateData)
    .eq("id", input.id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/academic-sessions");
  return { success: true };
}

export async function archiveAcademicSession(
  id: string,
  archived: boolean
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { error } = await supabase
    .from("academic_sessions")
    .update({ archived, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/academic-sessions");
  return { success: true };
}

export async function setActiveAcademicSession(
  id: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Deactivate all sessions first, then activate the selected one
  await supabase.from("academic_sessions").update({ is_active: false });

  const { error } = await supabase
    .from("academic_sessions")
    .update({ is_active: true, archived: false, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/academic-sessions");
  return { success: true };
}
