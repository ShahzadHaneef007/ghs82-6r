import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { records, academic_session_id, attendance_date, marked_by } = body;

    if (!Array.isArray(records) || records.length === 0) {
      return NextResponse.json({ error: "No records provided" }, { status: 400 });
    }

    if (!academic_session_id || !attendance_date) {
      return NextResponse.json({ error: "Missing session or date" }, { status: 400 });
    }

    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
    }

    // Get the current user's ID from auth
    const { data: { user } } = await supabase.auth.getUser();
    const markedById = user?.id || marked_by;

    const now = new Date().toISOString();

    // Validate no duplicates in batch
    const seen = new Set<string>();
    for (const record of records) {
      if (seen.has(record.student_id)) {
        return NextResponse.json(
          { error: `Duplicate student ${record.student_id} in batch` },
          { status: 400 }
        );
      }
      seen.add(record.student_id);
    }

    // Upsert attendance records
    const { error } = await supabase.from("attendance").upsert(
      (records as unknown[]).map((record) => {
        const rec = record as Record<string, unknown>;
        return {
          student_id: String(rec.student_id || ""),
          academic_session_id,
          attendance_date,
          status: String(rec.status || "PRESENT"),
          marked_by: markedById,
          updated_by: markedById,
          updated_at: now,
        };
      }),
      {
        onConflict: "student_id, academic_session_id, attendance_date",
      },
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, marked: records.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to mark attendance" },
      { status: 500 }
    );
  }
}
