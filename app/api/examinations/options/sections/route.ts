import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface SectionOption {
  value: string;
  label: string;
  class_id: string;
}

interface SectionRow {
  id: string;
  name: string;
  class_id: string;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const classId = searchParams.get("class_id");

    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ sections: [] as SectionOption[] });
    }

    let query = supabase
      .from("sections")
      .select("id, name, class_id")
      .eq("archived", false)
      .order("name");

    if (classId) {
      query = query.eq("class_id", classId);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ sections: [] as SectionOption[] });
    }

    const sections: SectionOption[] = ((data || []) as SectionRow[]).map(
      (s) => ({ value: s.id, label: s.name, class_id: s.class_id }),
    );

    return NextResponse.json({ sections });
  } catch {
    return NextResponse.json({ sections: [] as SectionOption[] });
  }
}
