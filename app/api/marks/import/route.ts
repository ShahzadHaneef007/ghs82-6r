import { NextResponse } from "next/server";
import { prepareMarksCsv } from "@/lib/marks/marksCsvImportServer";

const CHUNK_SIZE = 100;

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const formData = await req.formData();
    const examinationSubjectId = formData.get("examinationSubjectId");
    const result = await prepareMarksCsv(
      formData,
      typeof examinationSubjectId === "string" && examinationSubjectId
        ? examinationSubjectId
        : undefined,
    );
    if (!result.ok) {
      return NextResponse.json(result.body, { status: result.status });
    }

    const { plan, supabase, user } = result.data;
    if (plan.validMarks.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "No valid marks to import.",
          plan,
        },
        { status: 400 },
      );
    }

    let saved = 0;
    const updatedAt = new Date().toISOString();

    const seenMarks = new Set<string>();
    const uniqueValidMarks: typeof plan.validMarks = [];
    let duplicateMarks = 0;
    for (const mark of plan.validMarks) {
      const key = `${mark.examination_subject_id}|${mark.student_id}`;
      if (seenMarks.has(key)) {
        duplicateMarks++;
        continue;
      }
      seenMarks.add(key);
      uniqueValidMarks.push(mark);
    }

    for (let i = 0; i < uniqueValidMarks.length; i += CHUNK_SIZE) {
      const chunk = uniqueValidMarks.slice(i, i + CHUNK_SIZE).map((mark) => ({
        examination_subject_id: mark.examination_subject_id,
        student_id: mark.student_id,
        obtained_marks: mark.obtained_marks,
        is_absent: mark.is_absent,
        entered_by: user.id,
        updated_at: updatedAt,
      }));

      const { error } = await supabase
        .from("marks")
        .upsert(chunk, { onConflict: "examination_subject_id,student_id" });

      if (error) {
        return NextResponse.json(
          {
            success: false,
            error: `Failed to save marks: ${error.message}`,
            saved,
          },
          { status: 500 },
        );
      }
      saved += chunk.length;
    }

    return NextResponse.json({
      success: true,
      saved,
      skipped: plan.summary.skippedCells,
      totalRows: plan.summary.totalRows,
      validRows: plan.summary.validRows,
      invalidRows: plan.summary.invalidRows,
      marksToSave: plan.summary.marksToSave,
      duplicateMarks,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to import CSV." },
      { status: 500 },
    );
  }
}