"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface SectionRow {
  id: string;
  class_id: string;
  name: string;
  sort_order: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
  class_name?: string | null;
}

export async function listSections(): Promise<{
  sections: SectionRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return {
      sections: [],
      error: "Supabase is not configured.",
    };
  }

  const { data, error } = await supabase
    .from("sections")
    .select(`
      id, class_id, name, sort_order, archived, created_at, updated_at,
      classes!sections_class_id_fkey (name)
    `)
    .order("sort_order", { ascending: true });

  if (error) {
    return { sections: [], error: error.message };
  }

interface SectionRowWithRelations {
  id: string;
  class_id: string;
  name: string;
  sort_order: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
  classes?: { name: string | null } | null;
}

  const sections = ((data as unknown as SectionRowWithRelations[] | null) || []).map(
    (row: SectionRowWithRelations) => ({
      id: row.id,
      class_id: row.class_id,
      name: row.name,
      sort_order: row.sort_order,
      archived: row.archived,
      created_at: row.created_at,
      updated_at: row.updated_at,
      class_name: row.classes?.name || null,
    })
  );

  return { sections, error: null };
}

export interface CreateSectionInput {
  class_id: string;
  name: string;
  sort_order?: number;
}

export async function createSection(
  input: CreateSectionInput
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { error } = await supabase.from("sections").insert({
    class_id: input.class_id,
    name: input.name,
    sort_order: input.sort_order || 0,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/sections");
  return { success: true };
}

export interface UpdateSectionInput {
  id: string;
  class_id?: string;
  name?: string;
  sort_order?: number;
}

export async function updateSection(
  input: UpdateSectionInput
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.class_id !== undefined) updateData.class_id = input.class_id;
  if (input.name !== undefined) updateData.name = input.name;
  if (input.sort_order !== undefined) updateData.sort_order = input.sort_order;

  const { error } = await supabase.from("sections").update(updateData).eq("id", input.id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/sections");
  return { success: true };
}

export async function archiveSection(
  id: string,
  archived: boolean
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { error } = await supabase
    .from("sections")
    .update({ archived, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/sections");
  return { success: true };
}
