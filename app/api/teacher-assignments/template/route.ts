import { NextResponse } from "next/server";
import {
  buildTeacherAssignmentsTemplateCsv,
} from "@/lib/teacher-assignments/teacherAssignmentsCsv";

export async function GET(): Promise<NextResponse> {
  try {
    const csv = buildTeacherAssignmentsTemplateCsv();
    const filename = "teacher_assignments_import_template.csv";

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
      { error: err instanceof Error ? err.message : "Template generation failed" },
      { status: 500 },
    );
  }
}
