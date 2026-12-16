"use server";

import { createClient } from "@/lib/supabase/server";

interface ClassOption {
  value: string;
  label: string;
}

export async function getClassesForSelect(): Promise<{
  classes: ClassOption[];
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
    .select("id, name")
    .eq("archived", false)
    .order("name");

  if (error) {
    return { classes: [], error: error.message };
  }

interface ClassRow {
  id: string;
  name: string | null;
}

  const classes = ((data as ClassRow[] | null) || []).map((row) => ({
    value: row.id,
    label: row.name || "Unknown",
  }));

  return { classes, error: null };
}
