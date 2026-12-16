"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface SubjectRow {
  id: string;
  name: string;
  code: string;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export async function listSubjects(): Promise<{
  subjects: SubjectRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return {
      subjects: [],
      error: "Supabase is not configured.",
    };
  }

  const { data, error } = await supabase
    .from("subjects")
    .select("*")
    .order("name", { ascending: true });

  if (error) {
    return { subjects: [], error: error.message };
  }

  return { subjects: (data as SubjectRow[]) || [], error: null };
}

export interface CreateSubjectInput {
  name: string;
  code: string;
}

export async function createSubject(
  input: CreateSubjectInput
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { error } = await supabase.from("subjects").insert({
    name: input.name,
    code: input.code,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/subjects");
  return { success: true };
}

export interface UpdateSubjectInput {
  id: string;
  name?: string;
  code?: string;
}

export async function updateSubject(
  input: UpdateSubjectInput
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.name !== undefined) updateData.name = input.name;
  if (input.code !== undefined) updateData.code = input.code;

  const { error } = await supabase.from("subjects").update(updateData).eq("id", input.id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/subjects");
  return { success: true };
}

export async function archiveSubject(
  id: string,
  archived: boolean
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { error } = await supabase
    .from("subjects")
    .update({ archived, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/subjects");
  return { success: true };
}
