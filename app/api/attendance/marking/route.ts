import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const classId = searchParams.get("classId");
    const sectionId = searchParams.get("sectionId");
    const sessionId = searchParams.get("sessionId");
    const date = searchParams.get("date");

    if (!classId || !sessionId || !date) {
      return NextResponse.json({ error: "Missing required parameters" }, { status: 400 });
    }

    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
    }

    // Get students for the class/section/session who are active
    let studentQuery = supabase
      .from("students")
      .select("id, roll_number, first_name, last_name, father_name, class_id, section_id")
      .eq("class_id", classId)
      .eq("academic_session_id", sessionId)
      .eq("status", "ACTIVE");

    if (sectionId) {
      studentQuery = studentQuery.eq("section_id", sectionId);
    }

    studentQuery = studentQuery.order("roll_number");

    const { data: students, error: studentError } = await studentQuery;

    if (studentError) {
      return NextResponse.json({ error: studentError.message }, { status: 500 });
    }

    // Get existing attendance records for this date
    const { data: attendance, error: attendanceError } = await supabase
      .from("attendance")
      .select("student_id, status")
      .eq("academic_session_id", sessionId)
      .eq("attendance_date", date);

    if (attendanceError) {
      return NextResponse.json({ error: attendanceError.message }, { status: 500 });
    }

    const attendanceMap = new Map<string, string>();
    (attendance || []).forEach((a) => {
      const att = a as Record<string, unknown>;
      attendanceMap.set(String(att.student_id || ""), String(att.status || ""));
    });

    const result = ((students || []) as unknown[]).map((s) => {
      const st = s as Record<string, unknown>;
      return {
        id: String(st.id || ""),
        student_id: String(st.id || ""),
        academic_session_id: sessionId,
        attendance_date: date,
        status: attendanceMap.get(String(st.id || "")) || "PRESENT",
        marked_by: attendanceMap.get(String(st.id || "")) ? "" : "",
        updated_by: null,
        created_at: "",
        updated_at: "",
        student_name: `${String(st.first_name || "")} ${String(st.last_name || "")}`,
        roll_number: (st.roll_number as string | null) || null,
        father_name: (st.father_name as string | null) || null,
      };
    });

    return NextResponse.json({ students: result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load students" },
      { status: 500 }
    );
  }
}
