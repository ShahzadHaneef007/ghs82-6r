import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface ClassOption {
  value: string;
  label: string;
}

export async function GET() {
  try {
    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ classes: [] as ClassOption[] });
    }

    const { data, error } = await supabase
      .from("classes")
      .select("id, name")
      .eq("archived", false)
      .order("name");

    if (error) {
      return NextResponse.json({ classes: [] as ClassOption[] });
    }

    const classes: ClassOption[] = ((data || []) as { id: string; name: string }[]).map(
      (c) => ({ value: c.id, label: c.name }),
    );

    return NextResponse.json({ classes });
  } catch {
    return NextResponse.json({ classes: [] as ClassOption[] });
  }
}
