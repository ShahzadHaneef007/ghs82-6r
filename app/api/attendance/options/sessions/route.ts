import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface SessionOption {
  value: string;
  label: string;
}

export async function GET() {
  try {
    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ sessions: [] as SessionOption[] });
    }

    const { data, error } = await supabase
      .from("academic_sessions")
      .select("id, name")
      .eq("archived", false)
      .order("name");

    if (error) {
      return NextResponse.json({ sessions: [] as SessionOption[] });
    }

    const sessions: SessionOption[] = ((data || []) as { id: string; name: string }[]).map(
      (s) => ({ value: s.id, label: s.name }),
    );

    return NextResponse.json({ sessions });
  } catch {
    return NextResponse.json({ sessions: [] as SessionOption[] });
  }
}
