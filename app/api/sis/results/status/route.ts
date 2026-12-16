import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import {
  getSISReadToken,
  validateSISReadToken,
  unauthorizedResponse,
  jsonResponse,
  serverErrorResponse,
} from "@/lib/auth/sis/bearer-auth";

export async function GET(req: Request) {
  const headers = req.headers;
  const token = getSISReadToken(headers);
  if (!validateSISReadToken(token)) {
    return unauthorizedResponse();
  }

  const { searchParams } = new URL(req.url);
  const sessionParam = searchParams.get("session");

  const supabase = createServiceClient();
  if (!supabase) {
    return serverErrorResponse();
  }

  // Resolve the session: explicit param, else the active non-archived session.
  let sessionId: string | null = null;
  let sessionName: string | null = null;

  if (sessionParam) {
    const { data: session, error: sessionError } = await supabase
      .from("academic_sessions")
      .select("id, name")
      .eq("id", sessionParam)
      .single();

    if (sessionError || !session) {
      return jsonResponse({ error: "Academic session not found." }, 404);
    }

    sessionId = String(session.id);
    sessionName = String(session.name);
  } else {
    const { data: sessions, error: sessionError } = await supabase
      .from("academic_sessions")
      .select("id, name")
      .eq("is_active", true)
      .eq("archived", false)
      .order("created_at", { ascending: false })
      .limit(1);

    if (sessionError) {
      return serverErrorResponse("Failed to load academic session.");
    }

    const session = (sessions || [])[0];
    if (!session) {
      return jsonResponse(
        { error: "No active academic session found." },
        404,
      );
    }

    sessionId = String(session.id);
    sessionName = String(session.name);
  }

  // Load published result snapshots for the session, joined with names.
  const { data: snapshots, error: snapError } = await supabase
    .from("examination_result_snapshot")
    .select(
      `
      id,
      examination_id,
      class_id,
      section_id,
      academic_session_id,
      published_at,
      total_students,
      passed_students,
      failed_students,
      absent_students,
      incomplete_students,
      examinations (title),
      classes (name),
      sections (name)
    `,
    )
    .eq("academic_session_id", sessionId)
    .order("published_at", { ascending: false });

  if (snapError) {
    return serverErrorResponse("Failed to load result snapshots.");
  }

  const examinations = ((snapshots || []) as Array<Record<string, unknown>>).map(
    (s) => {
      const exams = s.examinations as Record<string, unknown> | null;
      const cls = s.classes as Record<string, unknown> | null;
      const sec = s.sections as Record<string, unknown> | null;
      const publishedAt = s.published_at as string | null;

      return {
        examinationId: String(s.examination_id || ""),
        examinationName: String((exams?.title as string | null) || ""),
        classId: String(s.class_id || ""),
        className: String((cls?.name as string | null) || ""),
        sectionId: String(s.section_id || ""),
        sectionName: String((sec?.name as string | null) || ""),
        published: Boolean(publishedAt),
        publishedAt,
        totalStudents: Number(s.total_students || 0),
        passedStudents: Number(s.passed_students || 0),
        failedStudents: Number(s.failed_students || 0),
        absentStudents: Number(s.absent_students || 0),
        incompleteStudents: Number(s.incomplete_students || 0),
      };
    },
  );

  const ready =
    examinations.length > 0 && examinations.every((e) => e.published);

  return jsonResponse({
    ready,
    session: {
      id: sessionId,
      name: sessionName,
    },
    examinations,
  });
}
