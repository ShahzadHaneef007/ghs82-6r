import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { compareRollNumbers } from "@/lib/students/sort";

interface StudentOption {
  value: string;
  label: string;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("session_id");
    const classId = searchParams.get("class_id");
    const sectionId = searchParams.get("section_id");

    if (!sessionId) {
      return NextResponse.json({ students: [] as StudentOption[], error: "Missing session_id" }, { status: 400 });
    }

    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ students: [] as StudentOption[], error: "Supabase is not configured." }, { status: 500 });
    }

    let query = supabase
      .from("students")
      .select(
        `id, first_name, last_name, roll_number,
         classes!students_class_id_fkey (name),
         sections!students_section_id_fkey (name)`,
      )
      .eq("academic_session_id", sessionId)
      .eq("status", "ACTIVE");

    if (classId) {
      query = query.eq("class_id", classId);
    }
    if (sectionId) {
      query = query.eq("section_id", sectionId);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ students: [] as StudentOption[], error: error.message }, { status: 500 });
    }

    const rows = ((data || []) as unknown as Array<Record<string, unknown>>).sort((a, b) =>
      compareRollNumbers(
        (a.roll_number as string | null) || null,
        (b.roll_number as string | null) || null,
      ),
    );

    const students: StudentOption[] = rows.map((r) => {
      const cls = r.classes as { name?: string } | null;
      const sec = r.sections as { name?: string } | null;
      const where = [cls?.name ? `Class ${cls.name}` : null, sec?.name ? `Sec ${sec.name}` : null]
        .filter(Boolean)
        .join(" • ");
      const label =
        `${r.roll_number ? `${String(r.roll_number)} — ` : ""}${String(r.first_name || "")} ${String(r.last_name || "")}`.trim() +
        (where ? ` (${where})` : "");
      return { value: String(r.id), label };
    });

    return NextResponse.json({ students });
  } catch (err) {
    return NextResponse.json(
      { students: [] as StudentOption[], error: err instanceof Error ? err.message : "Failed to load students" },
      { status: 500 },
    );
  }
}
