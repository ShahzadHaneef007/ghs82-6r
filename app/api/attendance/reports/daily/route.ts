import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { compareRollNumbers } from "@/lib/students/sort";

interface DailyRecord {
  id: string;
  student_id: string;
  roll_number: string | null;
  student_name: string;
  father_name: string | null;
  class_id: string;
  section_id: string | null;
  status: string;
  marked_by: string;
  created_at: string;
}

interface DailyReportData {
  date: string;
  session_id: string;
  total: number;
  present: number;
  absent: number;
  leave: number;
  percentage: number;
  records: DailyRecord[];
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date");
    const sessionId = searchParams.get("session_id");
    const classId = searchParams.get("class_id");
    const sectionId = searchParams.get("section_id");

    if (!date || !sessionId) {
      return NextResponse.json({ error: "Missing date or session_id" }, { status: 400 });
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
          class_id,
          section_id
        )
      `,
      )
      .eq("academic_session_id", sessionId)
      .eq("attendance_date", date)
      .eq("students.status", "ACTIVE");

    if (classId) {
      query = query.eq("students.class_id", classId);
    }
    if (sectionId) {
      query = query.eq("students.section_id", sectionId);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const records: DailyRecord[] = ((data || []) as unknown[]).map((row) => {
      const r = row as Record<string, unknown>;
      const students = (r.students as Record<string, unknown> | null) || {};
      return {
        id: String(r.id || ""),
        student_id: String(students.id || ""),
        roll_number: (students.roll_number as string | null) || null,
        student_name: `${String(students.first_name || "")} ${String(students.last_name || "")}`,
        father_name: (students.father_name as string | null) || null,
        class_id: String(students.class_id || ""),
        section_id: (students.section_id as string | null) || null,
        status: String(r.status || "PRESENT"),
        marked_by: String(r.marked_by || ""),
        created_at: String(r.created_at || ""),
      };
    });

    records.sort((a, b) => compareRollNumbers(a.roll_number, b.roll_number));

    const total = records.length;
    const present = records.filter((r) => r.status === "PRESENT").length;
    const absent = records.filter((r) => r.status === "ABSENT").length;
    const leave = records.filter((r) => r.status === "LEAVE").length;

    const result: DailyReportData = {
      date,
      session_id: sessionId,
      total,
      present,
      absent,
      leave,
      percentage: total > 0 ? Math.round((present / total) * 100) : 0,
      records,
    };

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate daily report" },
      { status: 500 }
    );
  }
}


