import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface HistoryRecord {
  id: string;
  attendance_date: string;
  status: string;
  marked_by: string;
  created_at: string;
}

interface StudentHistoryData {
  student_id: string;
  session_id: string;
  total: number;
  present: number;
  absent: number;
  leave: number;
  percentage: number;
  records: HistoryRecord[];
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const studentId = searchParams.get("student_id");
    const sessionId = searchParams.get("session_id");
    const startDate = searchParams.get("start_date");
    const endDate = searchParams.get("end_date");

    if (!studentId || !sessionId) {
      return NextResponse.json({ error: "Missing student_id or session_id" }, { status: 400 });
    }

    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
    }

    let query = supabase
      .from("attendance")
      .select("*")
      .eq("student_id", studentId)
      .eq("academic_session_id", sessionId)
      .order("attendance_date", { ascending: true });

    if (startDate) {
      query = query.gte("attendance_date", startDate);
    }
    if (endDate) {
      query = query.lte("attendance_date", endDate);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const records: HistoryRecord[] = ((data || []) as unknown[]).map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: String(r.id || ""),
        attendance_date: String(r.attendance_date || ""),
        status: String(r.status || "PRESENT"),
        marked_by: String(r.marked_by || ""),
        created_at: String(r.created_at || ""),
      };
    });

    const total = records.length;
    const present = records.filter((r) => r.status === "PRESENT").length;
    const absent = records.filter((r) => r.status === "ABSENT").length;
    const leave = records.filter((r) => r.status === "LEAVE").length;

    const result: StudentHistoryData = {
      student_id: studentId,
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
      { error: err instanceof Error ? err.message : "Failed to generate student history" },
      { status: 500 }
    );
  }
}
