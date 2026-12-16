import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface ClassSectionSummaryEntry {
  class_id: string;
  class_name: string;
  section_id: string;
  section_name: string;
  total_students: number;
  present: number;
  absent: number;
  leave: number;
}

interface ClassSectionSummaryData {
  date: string;
  session_id: string;
  summary: ClassSectionSummaryEntry[];
  totals: {
    total_students: number;
    present: number;
    absent: number;
    leave: number;
  };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date");
    const sessionId = searchParams.get("session_id");

    if (!date || !sessionId) {
      return NextResponse.json({ error: "Missing date or session_id" }, { status: 400 });
    }

    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
    }

    const [{ data: sectionsData, error: sectionsError }, { data: studentsData, error: studentsError }, { data: attendanceData, error: attendanceError }] =
      await Promise.all([
        supabase
          .from("sections")
          .select(`id, name, class_id, classes!sections_class_id_fkey (name)`)
          .eq("archived", false),
        supabase
          .from("students")
          .select("id, class_id, section_id")
          .eq("academic_session_id", sessionId)
          .eq("status", "ACTIVE"),
        supabase
          .from("attendance")
          .select("student_id, status")
          .eq("academic_session_id", sessionId)
          .eq("attendance_date", date),
      ]);

    if (sectionsError) return NextResponse.json({ error: sectionsError.message }, { status: 500 });
    if (studentsError) return NextResponse.json({ error: studentsError.message }, { status: 500 });
    if (attendanceError) return NextResponse.json({ error: attendanceError.message }, { status: 500 });

    const keyOf = (classId: string, sectionId: string) => `${classId}:${sectionId}`;

    const totalByKey = new Map<string, number>();
    const studentKeyById = new Map<string, string>();
    for (const s of (studentsData || []) as Array<{ id: string; class_id: string | null; section_id: string | null }>) {
      if (!s.class_id || !s.section_id) continue;
      const key = keyOf(s.class_id, s.section_id);
      studentKeyById.set(s.id, key);
      totalByKey.set(key, (totalByKey.get(key) || 0) + 1);
    }

    const countsByKey = new Map<string, { present: number; absent: number; leave: number }>();
    for (const a of (attendanceData || []) as Array<{ student_id: string; status: string }>) {
      const key = studentKeyById.get(a.student_id);
      if (!key) continue;
      const entry = countsByKey.get(key) || { present: 0, absent: 0, leave: 0 };
      if (a.status === "PRESENT") entry.present += 1;
      if (a.status === "ABSENT") entry.absent += 1;
      if (a.status === "LEAVE") entry.leave += 1;
      countsByKey.set(key, entry);
    }

    const numericLead = (name: string) => {
      const m = name.match(/\d+/);
      return m ? parseInt(m[0], 10) : null;
    };

    const summary: ClassSectionSummaryEntry[] = (
      (sectionsData || []) as unknown as Array<{
        id: string;
        name: string;
        class_id: string;
        classes?: { name?: string } | null;
      }>
    )
      .map((sec) => {
        const key = keyOf(sec.class_id, sec.id);
        const counts = countsByKey.get(key) || { present: 0, absent: 0, leave: 0 };
        return {
          class_id: sec.class_id,
          class_name: sec.classes?.name || sec.class_id,
          section_id: sec.id,
          section_name: sec.name,
          total_students: totalByKey.get(key) || 0,
          present: counts.present,
          absent: counts.absent,
          leave: counts.leave,
        };
      })
      .sort((a, b) => {
        const na = numericLead(a.class_name);
        const nb = numericLead(b.class_name);
        if (na !== null && nb !== null && na !== nb) return na - nb;
        const cc = a.class_name.localeCompare(b.class_name, undefined, { numeric: true, sensitivity: "base" });
        if (cc !== 0) return cc;
        return a.section_name.localeCompare(b.section_name, undefined, { numeric: true, sensitivity: "base" });
      });

    const result: ClassSectionSummaryData = {
      date,
      session_id: sessionId,
      summary,
      totals: {
        total_students: summary.reduce((acc, r) => acc + r.total_students, 0),
        present: summary.reduce((acc, r) => acc + r.present, 0),
        absent: summary.reduce((acc, r) => acc + r.absent, 0),
        leave: summary.reduce((acc, r) => acc + r.leave, 0),
      },
    };

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate class-section summary" },
      { status: 500 },
    );
  }
}
