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
  const examinationId = searchParams.get("examinationId");
  const classId = searchParams.get("classId");
  const sectionId = searchParams.get("sectionId");

  if (!examinationId || !classId || !sectionId) {
    return jsonResponse(
      {
        error:
          "Missing required parameters: examinationId, classId, sectionId",
      },
      400,
    );
  }

  const supabase = createServiceClient();
  if (!supabase) {
    return serverErrorResponse();
  }

  // Find the snapshot for this examination + class + section.
  // UNIQUE (examination_id, class_id, section_id) guarantees at most one row.
  const { data: snapshot, error: snapError } = await supabase
    .from("examination_result_snapshot")
    .select(
      `
      id,
      examination_id,
      class_id,
      section_id,
      academic_session_id,
      examinations (title),
      classes (name),
      sections (name)
    `,
    )
    .eq("examination_id", examinationId)
    .eq("class_id", classId)
    .eq("section_id", sectionId)
    .single();

  if (snapError || !snapshot) {
    return jsonResponse(
      { error: "No result snapshot found for this examination/class/section." },
      404,
    );
  }

  const snap = snapshot as Record<string, unknown>;
  const exams = snap.examinations as Record<string, unknown> | null;
  const cls = snap.classes as Record<string, unknown> | null;
  const sec = snap.sections as Record<string, unknown> | null;

  // Load student results for this snapshot, ordered by rank.
  const { data: studentResults, error: srError } = await supabase
    .from("examination_student_result")
    .select(
      `
      student_id,
      total_obtained_marks,
      total_maximum_marks,
      overall_percentage,
      overall_result_status,
      rank,
      students (first_name, last_name, roll_number)
    `,
    )
    .eq("snapshot_id", String(snap.id))
    .order("rank", { ascending: true });

  if (srError) {
    return serverErrorResponse("Failed to load student results.");
  }

  const students = ((studentResults || []) as Array<Record<string, unknown>>).map(
    (r) => {
      const st = r.students as Record<string, unknown> | null;
      const status = String(r.overall_result_status || "").toLowerCase();

      return {
        studentId: String(r.student_id || ""),
        name: `${String(st?.first_name || "")} ${String(st?.last_name || "")}`.trim(),
        rollNumber: (st?.roll_number as string | null) || null,
        overallStatus: status || "pending",
        percentage:
          r.overall_percentage === null || r.overall_percentage === undefined
            ? null
            : Number(r.overall_percentage),
        rank: r.rank === null || r.rank === undefined ? null : Number(r.rank),
        totalObtained: Number(r.total_obtained_marks || 0),
        totalMaximum: Number(r.total_maximum_marks || 0),
      };
    },
  );

  return jsonResponse({
    examination: String((exams?.title as string | null) || ""),
    class: String((cls?.name as string | null) || ""),
    section: String((sec?.name as string | null) || ""),
    students,
  });
}
