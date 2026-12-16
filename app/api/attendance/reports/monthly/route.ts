import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { compareRollNumbers } from "@/lib/students/sort";

interface MonthlySummaryEntry {
  student_id: string;
  roll_number: string | null;
  student_name: string;
  father_name: string | null;
  class_id: string;
  section_id: string | null;
  total: number;
  present: number;
  absent: number;
  leave: number;
  percentage: number;
}

interface MonthlyReportData {
  month: string;
  session_id: string;
  class_id: string | null;
  section_id: string | null;
  total_students: number;
  grand_total: number;
  grand_present: number;
  grand_percentage: number;
  summary: MonthlySummaryEntry[];
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("session_id");
    const classId = searchParams.get("class_id");
    const sectionId = searchParams.get("section_id");
    const month = searchParams.get("month");

    if (!sessionId || !month) {
      return NextResponse.json({ error: "Missing session_id or month" }, { status: 400 });
    }

    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
    }

    const [year, monthNum] = month.split("-").map(Number);
    const lastDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
    const startDate = `${year}-${String(monthNum).padStart(2, "0")}-01`;
    const endDate = `${year}-${String(monthNum).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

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
      .eq("students.status", "ACTIVE")
      .gte("attendance_date", startDate)
      .lte("attendance_date", endDate);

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

    const studentMap = new Map<string, MonthlySummaryEntry>();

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
          class_id: String(students.class_id || ""),
          section_id: (students.section_id as string | null) || null,
          total: 0,
          present: 0,
          absent: 0,
          leave: 0,
          percentage: 0,
        });
      }
      const s = studentMap.get(sid)!;
      s.total++;
      if (String(r.status) === "PRESENT") s.present++;
      else if (String(r.status) === "ABSENT") s.absent++;
      else if (String(r.status) === "LEAVE") s.leave++;
    });

    const summary: MonthlySummaryEntry[] = Array.from(studentMap.values()).map((s) => ({
      ...s,
      percentage: s.total > 0 ? Math.round((s.present / s.total) * 100) : 0,
    }));
    summary.sort((a, b) => compareRollNumbers(a.roll_number, b.roll_number));

    const grandTotal = summary.reduce((acc, s) => acc + s.total, 0);
    const grandPresent = summary.reduce((acc, s) => acc + s.present, 0);

    const result: MonthlyReportData = {
      month,
      session_id: sessionId,
      class_id: classId || null,
      section_id: sectionId || null,
      total_students: summary.length,
      grand_total: grandTotal,
      grand_present: grandPresent,
      grand_percentage: grandTotal > 0 ? Math.round((grandPresent / grandTotal) * 100) : 0,
      summary,
    };

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate monthly report" },
      { status: 500 }
    );
  }
}

