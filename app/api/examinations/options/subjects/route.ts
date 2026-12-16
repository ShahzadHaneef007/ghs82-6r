import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface SubjectOption {
  value: string;
  label: string;
}

interface SubjectRow {
  id: string;
  name: string;
}

export async function GET() {
  try {
    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ subjects: [] as SubjectOption[] });
    }

    const { data, error } = await supabase
      .from("subjects")
      .select("id, name")
      .eq("archived", false)
      .order("name");

    if (error) {
      return NextResponse.json({ subjects: [] as SubjectOption[] });
    }

    const subjects: SubjectOption[] = ((data || []) as SubjectRow[]).map(
      (s) => ({ value: s.id, label: s.name }),
    );

    return NextResponse.json({ subjects });
  } catch {
    return NextResponse.json({ subjects: [] as SubjectOption[] });
  }
}
