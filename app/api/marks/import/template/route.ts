import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import {
  resolveMarksCsvContext,
  resolveMarksCsvSubjectScope,
} from "@/lib/marks/marksCsvContext";
import { buildMarksCsvTemplate } from "@/lib/marks/marksCsvImport";

function safeFilePart(value: string): string {
  return value
    .replace(/[^\w-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "marks";
}

export async function GET(req: Request): Promise<NextResponse> {
  try {
    const examinationSubjectId = new URL(req.url).searchParams.get(
      "examinationSubjectId",
    );
    if (!examinationSubjectId) {
      return NextResponse.json(
        { success: false, error: "Missing examinationSubjectId." },
        { status: 400 },
      );
    }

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
    if (user.role !== "ADMIN" && user.role !== "TEACHER") {
      return NextResponse.json(
        { success: false, error: "You do not have permission to download templates." },
        { status: 403 },
      );
    }

    const scope = await resolveMarksCsvSubjectScope({
      supabase,
      examinationSubjectId,
    });
    if (!scope.ok) {
      return NextResponse.json(
        { success: false, error: scope.error },
        { status: scope.status },
      );
    }

    const resolved = await resolveMarksCsvContext({
      supabase,
      user,
      metadata: {
        sessionName: scope.scope.session.name,
        examTerm: scope.scope.examination.title,
        className: scope.scope.class.name,
        sectionName: scope.scope.section.name,
        teacherName: user.full_name,
      },
    });
    if (!resolved.ok) {
      return NextResponse.json(
        { success: false, error: resolved.error },
        { status: resolved.status },
      );
    }

    const csv = buildMarksCsvTemplate(resolved.context, {
      teacherName: user.full_name,
    });
    const filename = `marks-template-${safeFilePart(
      scope.scope.examination.title,
    )}-${safeFilePart(scope.scope.class.name)}-${safeFilePart(
      scope.scope.section.name,
    )}.csv`;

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
        error: err instanceof Error ? err.message : "Failed to download template.",
      },
      { status: 500 },
    );
  }
}