import { NextResponse } from "next/server";
import { prepareMarksCsv } from "@/lib/marks/marksCsvImportServer";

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
    return NextResponse.json({
      success: true,
      plan: result.data.plan,
      context: result.data.context,
      recordedBy: result.data.user.full_name || result.data.user.id,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to preview CSV." },
      { status: 500 },
    );
  }
}