import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getEffectiveSubjectsForClassSection } from "@/app/(dashboard)/actions/student-subjects/crud";

export async function GET(request: NextRequest) {
  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const classId = searchParams.get("class_id");
  const sectionId = searchParams.get("section_id");
  const sessionId = searchParams.get("session_id");

  if (!classId || !sessionId) {
    return NextResponse.json({ error: "class_id and session_id are required." }, { status: 400 });
  }

  const { subjects, error } = await getEffectiveSubjectsForClassSection(
    classId,
    sectionId || null,
    sessionId
  );

  if (error) {
    return NextResponse.json({ error }, { status: 500 });
  }

  return NextResponse.json({ subjects });
}
