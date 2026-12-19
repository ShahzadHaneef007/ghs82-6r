import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import {
  buildExaminationSubjectsCsv,
  type ExaminationSubjectCsvRow,
} from "@/lib/examinations/examinationSubjectsCsv";

function safeFilePart(value: string): string {
  return (
    value
      .replace(/[^\w-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "examination"
  );
}

function relationName(value: unknown): string {
  if (Array.isArray(value)) {
    return value.length > 0 ? String((value[0] as { name?: string }).name ?? "") : "";
  }
  if (value && typeof value === "object") {
    return String((value as { name?: string }).name ?? "");
  }
  return "";
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const { id } = await params;
    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Supabase is not configured." },
        { status: 500 },
      );
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 },
      );
    }
    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "You do not have permission to export examination subjects." },
        { status: 403 },
      );
    }

    const { data: exam, error: examError } = await supabase
      .from("examinations")
      .select("id, title")
      .eq("id", id)
      .single();

    if (examError || !exam) {
      return NextResponse.json(
        { success: false, error: "Examination not found." },
        { status: 404 },
      );
    }

    const template = new URL(req.url).searchParams.get("template") === "1";
    const filename = `${
      template ? "examination-subjects-template" : "examination-subjects"
    }-${safeFilePart(String(exam.title ?? ""))}-${id.slice(0, 8)}.csv`;

    if (template) {
      return new NextResponse(buildExaminationSubjectsCsv([], { template: true, blankRows: 5 }), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const { data: rows, error: rowsError } = await supabase
      .from("examination_subjects")
      .select(
        `
        id,
        class_id,
        section_id,
        subject_id,
        maximum_marks,
        passing_marks,
        classes!examination_subjects_class_id_fkey (name),
        sections!examination_subjects_section_id_fkey (name),
        subjects!examination_subjects_subject_id_fkey (name)
      `,
      )
      .eq("examination_id", id)
      .order("class_id", { ascending: true })
      .order("section_id", { ascending: true })
      .order("subject_id", { ascending: true });

    if (rowsError) {
      return NextResponse.json(
        { success: false, error: rowsError.message },
        { status: 500 },
      );
    }

    const csvRows: ExaminationSubjectCsvRow[] = ((rows || []) as Record<string, unknown>[]).map(
      (row) => ({
        id: String(row.id),
        class_name: relationName(row.classes),
        section_name: relationName(row.sections),
        subject_name: relationName(row.subjects),
        maximum_marks: Number(row.maximum_marks),
        passing_marks: Number(row.passing_marks),
      }),
    );

    const csv = buildExaminationSubjectsCsv(csvRows, { template: false, blankRows: 5 });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to export examination subjects.",
      },
      { status: 500 },
    );
  }
}