import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { compareRollNumbers } from "@/lib/students/sort";

interface ClassSummaryEntry {
  student_id: string;
  roll_number: string | null;
  student_name: string;
  father_name: string | null;
  section_id: string | null;
  total: number;
  present: number;
  absent: number;
  leave: number;
}

interface ClassWiseReportData {
  class_id: string;
  section_id: string | null;
  start_date: string;
  end_date: string;
  total_students: number;
  summary: ClassSummaryEntry[];
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("session_id");
    const classId = searchParams.get("class_id");
    const sectionId = searchParams.get("section_id");
    const startDate = searchParams.get("start_date");
    const endDate = searchParams.get("end_date");

    if (!sessionId || !classId || !startDate || !endDate) {
      return NextResponse.json({ error: "Missing required parameters" }, { status: 400 });
    }

    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
    }

    let query = supabase
      .from("attendance")
      .select(
        `
        *,
        students!inner (
          id,
          roll_number,
          first_name,
          last_name,
          father_name,
          section_id
        )
      `,
      )
      .eq("academic_session_id", sessionId)
      .eq("students.class_id", classId)
      .eq("students.status", "ACTIVE")
      .gte("attendance_date", startDate)
      .lte("attendance_date", endDate);

    if (sectionId) {
      query = query.eq("students.section_id", sectionId);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const studentMap = new Map<string, ClassSummaryEntry>();

    ((data || []) as unknown[]).forEach((row) => {
      const r = row as Record<string, unknown>;
      const students = (r.students as Record<string, unknown> | null) || {};
      const sid = String(students.id || "");
      if (!studentMap.has(sid)) {
        studentMap.set(sid, {
          student_id: sid,
          roll_number: (students.roll_number as string | null) || null,
          student_name: `${String(students.first_name || "")} ${String(students.last_name || "")}`,
          father_name: (students.father_name as string | null) || null,
          section_id: (students.section_id as string | null) || null,
          total: 0,
          present: 0,
          absent: 0,
          leave: 0,
        });
      }
      const s = studentMap.get(sid)!;
      s.total++;
      if (String(r.status) === "PRESENT") s.present++;
      else if (String(r.status) === "ABSENT") s.absent++;
      else if (String(r.status) === "LEAVE") s.leave++;
    });

    const summary: ClassSummaryEntry[] = Array.from(studentMap.values()).map((s) => ({
      ...s,
      percentage: s.total > 0 ? Math.round((s.present / s.total) * 100) : 0,
    }));
    summary.sort((a, b) => compareRollNumbers(a.roll_number, b.roll_number));

    const result: ClassWiseReportData = {
      class_id: classId,
      section_id: sectionId || null,
      start_date: startDate,
      end_date: endDate,
      total_students: summary.length,
      summary,
    };

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate class-wise report" },
      { status: 500 }
    );
  }
}

