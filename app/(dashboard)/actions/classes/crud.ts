"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface SchoolClassRow {
  id: string;
  name: string;
  sort_order: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export async function listClasses(): Promise<{
  classes: SchoolClassRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return {
      classes: [],
      error: "Supabase is not configured.",
    };
  }

  const { data, error } = await supabase
    .from("classes")
    .select("*")
    .order("sort_order", { ascending: true });

  if (error) {
    return { classes: [], error: error.message };
  }

  return { classes: (data as SchoolClassRow[]) || [], error: null };
}

export interface CreateClassInput {
  name: string;
  sort_order?: number;
}

export async function createClass(
  input: CreateClassInput
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { error } = await supabase.from("classes").insert({
    name: input.name,
    sort_order: input.sort_order || 0,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/classes");
  return { success: true };
}

export interface UpdateClassInput {
  id: string;
  name?: string;
  sort_order?: number;
}

export async function updateClass(
  input: UpdateClassInput
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.name !== undefined) updateData.name = input.name;
  if (input.sort_order !== undefined) updateData.sort_order = input.sort_order;

  const { error } = await supabase.from("classes").update(updateData).eq("id", input.id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/classes");
  return { success: true };
}

export async function archiveClass(
  id: string,
  archived: boolean
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // When archiving, check if students are registered in this class
  if (archived) {
    const { count: studentCount, error: countError } = await supabase
      .from("students")
      .select("*", { count: "exact", head: true })
      .eq("class_id", id)
      .eq("status", "ACTIVE");

    if (countError) {
      return { success: false, error: countError.message };
    }

    if ((studentCount || 0) > 0) {
      return {
        success: false,
        error: "Cannot archive this class because students are registered in it.",
      };
    }
  }

  const { error } = await supabase
    .from("classes")
    .update({ archived, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/classes");
  return { success: true };
}
