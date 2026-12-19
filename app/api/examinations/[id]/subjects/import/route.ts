import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import {
  parseExaminationSubjectsCsv,
  type CsvIssue,
  type ExaminationSubjectCsvRow,
} from "@/lib/examinations/examinationSubjectsCsv";

const MAX_FILE_SIZE = 2 * 1024 * 1024;

interface ExistingSubject {
  id: string;
  class_id: string;
  section_id: string;
  subject_id: string;
  maximum_marks: number;
  passing_marks: number;
}

interface MergedSubject {
  id?: string;
  class_id: string;
  section_id: string;
  subject_id: string;
  maximum_marks: number;
  passing_marks: number;
}

interface ResolvedRow {
  row: ExaminationSubjectCsvRow;
  classId: string;
  sectionId: string;
  subjectId: string;
}

function subjectKey(subject: {
  class_id: string;
  section_id: string;
  subject_id: string;
}): string {
  return `${subject.class_id}:${subject.section_id}:${subject.subject_id}`;
}

function buildNameMap(
  rows: Array<{ id: string; name: string }>,
): { map: Map<string, string>; duplicates: Set<string> } {
  const map = new Map<string, string>();
  const duplicates = new Set<string>();
  for (const row of rows) {
    const key = row.name.trim().toLowerCase();
    if (map.has(key)) duplicates.add(key);
    map.set(key, row.id);
  }
  return { map, duplicates };
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const { id } = await params;
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: "No file provided." },
        { status: 400 },
      );
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      return NextResponse.json(
        { success: false, error: "Please upload a .csv file." },
        { status: 400 },
      );
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: "File is too large. Maximum size is 2 MB." },
        { status: 400 },
      );
    }

    const parsed = parseExaminationSubjectsCsv(await file.text());
    if (parsed.errors.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "The CSV contains errors that must be fixed before importing.",
          errors: parsed.errors,
        },
        { status: 400 },
      );
    }
    if (parsed.rows.length === 0) {
      return NextResponse.json({
        success: true,
        updated: 0,
        inserted: 0,
        total: 0,
        message: "No data rows found.",
      });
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
    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "You do not have permission to import examination subjects." },
        { status: 403 },
      );
    }

    const { data: exam, error: examError } = await supabase
      .from("examinations")
      .select("id, status, academic_session_id")
      .eq("id", id)
      .single();

    if (examError || !exam) {
      return NextResponse.json(
        { success: false, error: "Examination not found." },
        { status: 404 },
      );
    }
    if (exam.status !== "DRAFT") {
      return NextResponse.json(
        { success: false, error: "Only draft examinations can be updated." },
        { status: 400 },
      );
    }

    const { data: examClassRows, error: examClassError } = await supabase
      .from("examination_classes")
      .select("class_id, section_id")
      .eq("examination_id", id);

    if (examClassError) {
      return NextResponse.json(
        { success: false, error: examClassError.message },
        { status: 500 },
      );
    }

    const validClassSections = new Set(
      (examClassRows || []).map(
        (row) => `${String(row.class_id)}:${String(row.section_id)}`,
      ),
    );

    const { data: existingRows, error: existingError } = await supabase
      .from("examination_subjects")
      .select("id, class_id, section_id, subject_id, maximum_marks, passing_marks")
      .eq("examination_id", id);

    if (existingError) {
      return NextResponse.json(
        { success: false, error: existingError.message },
        { status: 500 },
      );
    }

    const existing = (existingRows || []) as ExistingSubject[];
    const existingById = new Map(existing.map((row) => [row.id, row]));
    const existingByKey = new Map(
      existing.map((row) => [subjectKey(row), row]),
    );

    const { data: classRows, error: classError } = await supabase
      .from("classes")
      .select("id, name")
      .eq("archived", false);
    if (classError) {
      return NextResponse.json(
        { success: false, error: classError.message },
        { status: 500 },
      );
    }

    const { data: sectionRows, error: sectionError } = await supabase
      .from("sections")
      .select("id, name, class_id")
      .eq("archived", false);
    if (sectionError) {
      return NextResponse.json(
        { success: false, error: sectionError.message },
        { status: 500 },
      );
    }

    const { data: subjectRows, error: subjectError } = await supabase
      .from("subjects")
      .select("id, name")
      .eq("archived", false);
    if (subjectError) {
      return NextResponse.json(
        { success: false, error: subjectError.message },
        { status: 500 },
      );
    }

    const classes = buildNameMap((classRows || []) as Array<{ id: string; name: string }>);
    const subjects = buildNameMap(
      (subjectRows || []) as Array<{ id: string; name: string }>,
    );

    const sections = new Map<string, string>();
    const sectionDuplicates = new Set<string>();
    for (const row of (sectionRows || []) as Array<{
      id: string;
      name: string;
      class_id: string;
    }>) {
      const key = `${String(row.class_id).toLowerCase()}:${row.name.trim().toLowerCase()}`;
      if (sections.has(key)) sectionDuplicates.add(key);
      sections.set(key, row.id);
    }

    const issues: CsvIssue[] = [];
    const resolved: ResolvedRow[] = [];
    const seenKeys = new Set<string>();
    const seenIds = new Set<string>();

    for (const row of parsed.rows) {
      const rowNumber = row.row ?? 0;
      const className = row.class_name.trim();
      const sectionName = row.section_name.trim();
      const subjectName = row.subject_name.trim();
      const classId = classes.map.get(className.toLowerCase());
      const sectionKey = `${classId?.toLowerCase() ?? ""}:${sectionName.toLowerCase()}`;
      const sectionId = sections.get(sectionKey);
      const subjectId = subjects.map.get(subjectName.toLowerCase());

      if (!classId) {
        issues.push({
          row: rowNumber,
          message: `Class "${className}" was not found.`,
        });
        continue;
      }
      if (classes.duplicates.has(className.toLowerCase())) {
        issues.push({
          row: rowNumber,
          message: `Class "${className}" is ambiguous.`,
        });
        continue;
      }
      if (!sectionId) {
        issues.push({
          row: rowNumber,
          message: `Section "${sectionName}" was not found for class "${className}".`,
        });
        continue;
      }
      if (sectionDuplicates.has(sectionKey)) {
        issues.push({
          row: rowNumber,
          message: `Section "${sectionName}" for class "${className}" is ambiguous.`,
        });
        continue;
      }
      if (!subjectId) {
        issues.push({
          row: rowNumber,
          message: `Subject "${subjectName}" was not found.`,
        });
        continue;
      }
      if (subjects.duplicates.has(subjectName.toLowerCase())) {
        issues.push({
          row: rowNumber,
          message: `Subject "${subjectName}" is ambiguous.`,
        });
        continue;
      }
      if (!validClassSections.has(`${classId}:${sectionId}`)) {
        issues.push({
          row: rowNumber,
          message: `Class ${className} / Section ${sectionName} is not participating in this examination.`,
        });
        continue;
      }

      const key = `${classId}:${sectionId}:${subjectId}`;
      if (seenKeys.has(key)) {
        issues.push({
          row: rowNumber,
          message: "Duplicate class/section/subject row.",
        });
        continue;
      }
      seenKeys.add(key);

      if (row.id) {
        if (seenIds.has(row.id)) {
          issues.push({
            row: rowNumber,
            message: "Duplicate examination subject ID.",
          });
          continue;
        }
        seenIds.add(row.id);
        const existingSubject = existingById.get(row.id);
        if (!existingSubject) {
          issues.push({
            row: rowNumber,
            message: "Examination subject ID was not found in this examination.",
          });
          continue;
        }
        if (subjectKey(existingSubject) !== key) {
          issues.push({
            row: rowNumber,
            message: "Examination subject ID does not match the class/section/subject in the row.",
          });
          continue;
        }
      }

      resolved.push({ row, classId, sectionId, subjectId });
    }

    if (issues.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "The CSV contains errors that must be fixed before importing.",
          errors: issues,
        },
        { status: 400 },
      );
    }

    const merged: MergedSubject[] = existing.map((row) => ({ ...row }));
    const mergedByKey = new Map(merged.map((row) => [subjectKey(row), row]));

    for (const item of resolved) {
      const key = subjectKey({
        class_id: item.classId,
        section_id: item.sectionId,
        subject_id: item.subjectId,
      });
      const existingSubject = existingByKey.get(key);

      if (item.row.id) {
        const target = mergedByKey.get(key);
        if (!target) continue;
        target.maximum_marks = item.row.maximum_marks;
        target.passing_marks = item.row.passing_marks;
        continue;
      }

      if (existingSubject) {
        const target = mergedByKey.get(key);
        if (!target) continue;
        target.maximum_marks = item.row.maximum_marks;
        target.passing_marks = item.row.passing_marks;
        continue;
      }

      const created: MergedSubject = {
        class_id: item.classId,
        section_id: item.sectionId,
        subject_id: item.subjectId,
        maximum_marks: item.row.maximum_marks,
        passing_marks: item.row.passing_marks,
      };
      merged.push(created);
      mergedByKey.set(key, created);
    }

    const duplicateKeys = new Set<string>();
    const validationIssues: CsvIssue[] = [];
    for (const entry of merged) {
      const key = subjectKey(entry);
      if (duplicateKeys.has(key)) {
        validationIssues.push({
          row: 0,
          message: `Duplicate subject entry for class/section/subject ${key}.`,
        });
        continue;
      }
      duplicateKeys.add(key);

      if (entry.maximum_marks <= 0) {
        validationIssues.push({
          row: 0,
          message: "Maximum marks must be greater than zero.",
        });
      }
      if (entry.passing_marks < 0 || entry.passing_marks > entry.maximum_marks) {
        validationIssues.push({
          row: 0,
          message: "Passing marks must be between zero and the maximum marks.",
        });
      }
    }

    const { data: classSubjectRows, error: classSubjectError } = await supabase
      .from("class_subjects")
      .select("class_id, subject_id")
      .eq("academic_session_id", exam.academic_session_id);
    if (classSubjectError) {
      return NextResponse.json(
        { success: false, error: classSubjectError.message },
        { status: 500 },
      );
    }

    const { data: addAssignmentRows, error: addAssignmentError } = await supabase
      .from("student_subject_assignments")
      .select("subject_id")
      .eq("academic_session_id", exam.academic_session_id)
      .eq("assignment_type", "ADD")
      .eq("is_active", true);
    if (addAssignmentError) {
      return NextResponse.json(
        { success: false, error: addAssignmentError.message },
        { status: 500 },
      );
    }

    const configuredSubjects = new Set(
      (classSubjectRows || []).map(
        (row) => `${String(row.class_id)}:${String(row.subject_id)}`,
      ),
    );
    const addableSubjects = new Set(
      (addAssignmentRows || []).map((row) => String(row.subject_id)),
    );

    for (const entry of merged) {
      const key = `${entry.class_id}:${entry.subject_id}`;
      if (!configuredSubjects.has(key) && !addableSubjects.has(entry.subject_id)) {
        validationIssues.push({
          row: 0,
          message: `Subject is not configured for class ${entry.class_id} in this academic session.`,
        });
      }
    }

    if (validationIssues.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "The CSV contains errors that must be fixed before importing.",
          errors: validationIssues,
        },
        { status: 400 },
      );
    }

    let updated = 0;
    let inserted = 0;

    for (const entry of merged) {
      if (entry.id) {
        const original = existingById.get(entry.id);
        if (!original) continue;
        if (
          original.maximum_marks === entry.maximum_marks &&
          original.passing_marks === entry.passing_marks
        ) {
          continue;
        }
        const { error } = await supabase
          .from("examination_subjects")
          .update({
            maximum_marks: entry.maximum_marks,
            passing_marks: entry.passing_marks,
          })
          .eq("id", entry.id);
        if (error) {
          return NextResponse.json(
            { success: false, error: `Failed to update subject: ${error.message}` },
            { status: 500 },
          );
        }
        updated += 1;
        continue;
      }

      const { error } = await supabase.from("examination_subjects").insert({
        examination_id: id,
        class_id: entry.class_id,
        section_id: entry.section_id,
        subject_id: entry.subject_id,
        maximum_marks: entry.maximum_marks,
        passing_marks: entry.passing_marks,
      });
      if (error) {
        return NextResponse.json(
          { success: false, error: `Failed to insert subject: ${error.message}` },
          { status: 500 },
        );
      }
      inserted += 1;
    }

    revalidatePath("/examinations");
    revalidatePath(`/examinations/${id}`);

    return NextResponse.json({
      success: true,
      updated,
      inserted,
      total: merged.length,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to import examination subjects.",
      },
      { status: 500 },
    );
  }
}