"use server";

import { createClient } from "@/lib/supabase/server";
import { resolveEligibleStudentIds } from "@/lib/marks/eligibility";
import { batchSaveMarks } from "@/app/(dashboard)/actions/marks/crud";
import { revalidatePath } from "next/cache";

export interface MarksCsvImportResult {
  success: boolean;
  saved?: number;
  skipped?: number;
  totalRows?: number;
  validRows?: number;
  invalidRows?: number;
  error?: string;
  rowErrors?: Array<{ row: number; message: string }>;
}

interface CsvRow {
  [key: string]: string;
}

function parseCsv(text: string): { headers: string[]; rows: CsvRow[] } | { error: string } {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return { error: "The CSV file is empty." };
  }

  const headers = lines[0]
    .split(",")
    .map((h) => h.trim().replace(/^"|"$/g, ""));
  if (headers.length === 0) {
    return { error: "The CSV file has no header row." };
  }

  const rows: CsvRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i]
      .split(",")
      .map((v) => v.trim().replace(/^"|"$/g, ""));
    const row: CsvRow = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] || "";
    });
    rows.push(row);
  }

  return { headers, rows };
}

export async function downloadMarksTemplate(
  examinationSubjectId: string,
): Promise<{ success: boolean; csv?: string; filename?: string; error?: string }> {
  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { success: false, error: "Authentication required." };
  }

  // Fetch examination subject details
  const { data: examSubject, error: esError } = await supabase
    .from("examination_subjects")
    .select(
      `
      id,
      class_id,
      section_id,
      subject_id,
      maximum_marks,
      passing_marks,
      mark_status,
      examinations!examination_subjects_examination_id_fkey (
        id,
        title,
        examination_type,
        academic_session_id,
        academic_sessions!examinations_academic_session_id_fkey (name)
      ),
      subjects!examination_subjects_subject_id_fkey (name),
      classes!examination_subjects_class_id_fkey (name),
      sections!examination_subjects_section_id_fkey (name)
    `)
    .eq("id", examinationSubjectId)
    .single();

  if (esError || !examSubject) {
    return { success: false, error: "Examination subject not found." };
  }

  const record = examSubject as Record<string, unknown>;
  const exams = record.examinations as Record<string, unknown> | null;
  const sessions = exams?.academic_sessions as Record<string, unknown> | null;
  const subjects = record.subjects as Record<string, unknown> | null;
  const classes = record.classes as Record<string, unknown> | null;
  const sections = record.sections as Record<string, unknown> | null;

  const sessionName = sessions ? String(sessions.name || "") : "";
  const examTitle = exams ? String(exams.title || "") : "";
  const examType = exams ? String(exams.examination_type || "") : "";
  const className = classes ? String(classes.name || "") : "";
  const sectionName = sections ? String(sections.name || "") : "";
  const subjectName = subjects ? String(subjects.name || "") : "";

  // Fetch eligible students for this examination subject
  const academicSessionId = exams ? String(exams.academic_session_id || "") : "";
  const sectionId = String(record.section_id || "") || null;
  const classId = String(record.class_id || "");
  const subjectId = String(record.subject_id || "");

  const { ids: eligibleIds } = await resolveEligibleStudentIds(supabase, {
    classId,
    sectionId: sectionId || null,
    academicSessionId,
    subjectId,
  });

  const { data: students, error: studentError } = await supabase
    .from("students")
    .select(
      `
      id,
      roll_number,
      first_name,
      last_name,
      father_name
      `,
    )
    .eq("class_id", record.class_id)
    .eq("section_id", record.section_id)
    .eq("academic_session_id", academicSessionId)
    .eq("status", "ACTIVE")
    .in("id", eligibleIds && eligibleIds.length > 0 ? eligibleIds : ["__none__"])
    .order("roll_number");

  if (studentError) {
    return { success: false, error: "Failed to load students." };
  }

  // Fetch existing marks for this examination subject
  const studentIds = (students || []).map((s) => String(s.id));
  const marksMap = new Map<string, { obtained_marks: number | null; is_absent: boolean }>();
  if (studentIds.length > 0) {
    const { data: marks } = await supabase
      .from("marks")
      .select("student_id, obtained_marks, is_absent")
      .eq("examination_subject_id", examinationSubjectId)
      .in("student_id", studentIds);
    (marks || []).forEach((m) => {
      const mark = m as Record<string, unknown>;
      marksMap.set(String(mark.student_id), {
        obtained_marks: (mark.obtained_marks as number | null) ?? null,
        is_absent: (mark.is_absent as boolean) ?? false,
      });
    });
  }

  // Sort students by roll number (numeric-aware)
  const sortedStudents = (students || []).slice().sort((a, b) => {
    const ra = String((a as Record<string, unknown>).roll_number || "");
    const rb = String((b as Record<string, unknown>).roll_number || "");
    const na = parseInt(ra, 10);
    const nb = parseInt(rb, 10);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    return ra.localeCompare(rb, undefined, { numeric: true, sensitivity: "base" });
  });

  // Build CSV
  const headers = [
    "Academic Session",
    "Exam / Term",
    "Class",
    "Section",
    "Roll Number",
    "Student Name",
    subjectName,
  ];

  const escapeCsv = (value: string): string => {
    if (/[",\r\n]/.test(value)) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  };

  const lines: string[] = [headers.join(",")];

  for (const student of sortedStudents) {
    const st = student as Record<string, unknown>;
    const studentId = String(st.id);
    const mark = marksMap.get(studentId);
    const rollNumber = String(st.roll_number || "");
    const firstName = st.first_name || "";
    const lastName = st.last_name || "";
    const studentName = `${firstName} ${lastName}`.trim();

    let marksValue = "";
    if (mark && mark.is_absent) {
      marksValue = "A";
    } else if (mark && mark.obtained_marks !== null) {
      marksValue = String(mark.obtained_marks);
    }

    const row: string[] = [
      sessionName,
      `${examTitle} (${examType})`,
      className,
      sectionName,
      rollNumber,
      studentName,
      marksValue,
    ];
    lines.push(row.map(escapeCsv).join(","));
  }

  const csv = lines.join("\r\n");
  const safeName = subjectName.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "marks";
  const filename = `marks-template-${safeName}.csv`;

  return { success: true, csv, filename };
}

export async function importMarksFromCsv(
  examinationSubjectId: string,
  file: File,
): Promise<MarksCsvImportResult> {
  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { success: false, error: "Authentication required." };
  }

  // Fetch examination subject for validation and max marks
  const { data: examSubject, error: esError } = await supabase
    .from("examination_subjects")
    .select("id, maximum_marks, class_id, section_id, mark_status")
    .eq("id", examinationSubjectId)
    .single();

  if (esError || !examSubject) {
    return { success: false, error: "Examination subject not found." };
  }

  const esRecord = examSubject as Record<string, unknown>;
  const maxMarks = Number(esRecord.maximum_marks);

  // Check mark_status - teachers cannot edit APPROVED/PUBLISHED/SUBMITTED
  const markStatus = String(esRecord.mark_status || "DRAFT");
  if (markStatus === "APPROVED" || markStatus === "PUBLISHED") {
    return {
      success: false,
      error: `Cannot import marks that are ${markStatus.toLowerCase()}. Only an administrator can modify ${markStatus.toLowerCase()} marks.`,
    };
  }

  const text = await file.text();
  const parsed = parseCsv(text);
  if ("error" in parsed) {
    return { success: false, error: parsed.error };
  }

  const { headers, rows } = parsed;

  // Validate required headers
  const requiredHeaders = [
    "Academic Session",
    "Exam / Term",
    "Class",
    "Section",
    "Roll Number",
    "Student Name",
  ];
  const missing = requiredHeaders.filter((h) => !headers.includes(h));
  if (missing.length > 0) {
    return {
      success: false,
      error: `Missing required column(s): ${missing.join(", ")}.`,
    };
  }

  // Find the subject column (any column not in required headers)
  const subjectColumns = headers.filter((h) => !requiredHeaders.includes(h));
  if (subjectColumns.length === 0) {
    return {
      success: false,
      error: "No subject column found. The CSV must include a column for the subject marks.",
    };
  }

  // Fetch students for roll number lookup
  const { data: students, error: studentError } = await supabase
    .from("students")
    .select("id, roll_number, first_name, last_name")
    .eq("class_id", esRecord.class_id)
    .eq("section_id", esRecord.section_id)
    .eq("status", "ACTIVE");

  if (studentError) {
    return { success: false, error: "Failed to load students." };
  }

  // Build roll number to student ID map
  const rollToStudent = new Map<string, string>();
  for (const student of students || []) {
    const st = student as Record<string, unknown>;
    const roll = String(st.roll_number || "");
    if (roll) {
      rollToStudent.set(roll, String(st.id));
    }
  }

  const marksToSave: Array<{
    examination_subject_id: string;
    student_id: string;
    obtained_marks: number | null;
    is_absent: boolean;
  }> = [];

  const rowErrors: Array<{ row: number; message: string }> = [];
  let validRows = 0;
  let invalidRows = 0;
  let skippedCells = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNumber = i + 2; // header is row 1
    const rollNumber = String(row["Roll Number"] || "").trim();
    const studentName = String(row["Student Name"] || "").trim();

    if (!rollNumber) {
      rowErrors.push({ row: rowNumber, message: "Roll Number is required." });
      invalidRows++;
      continue;
    }

    const studentId = rollToStudent.get(rollNumber);
    if (!studentId) {
      rowErrors.push({ row: rowNumber, message: `No active student found with Roll Number "${rollNumber}".` });
      invalidRows++;
      continue;
    }

    const subjectColumn = subjectColumns[0];
    const marksValue = String(row[subjectColumn] || "").trim();

    let obtained_marks: number | null = null;
    let is_absent = false;

    if (marksValue === "" || marksValue.toLowerCase() === "pending") {
      // Skip empty marks - don't save
      skippedCells++;
      continue;
    }

    if (marksValue.toLowerCase() === "a" || marksValue.toLowerCase() === "absent") {
      is_absent = true;
    } else {
      const parsedMarks = parseInt(marksValue, 10);
      if (isNaN(parsedMarks) || parsedMarks < 0) {
        rowErrors.push({ row: rowNumber, message: `Invalid marks value "${marksValue}" for ${studentName}.` });
        invalidRows++;
        continue;
      }
      if (parsedMarks > maxMarks) {
        rowErrors.push({ row: rowNumber, message: `Marks (${parsedMarks}) exceed maximum (${maxMarks}) for ${studentName}.` });
        invalidRows++;
        continue;
      }
      obtained_marks = parsedMarks;
    }

    marksToSave.push({
      examination_subject_id: examinationSubjectId,
      student_id: studentId,
      obtained_marks,
      is_absent,
    });
    validRows++;
  }

  if (marksToSave.length === 0) {
    return {
      success: false,
      error: "No valid marks found to import. Please check your CSV file.",
      rowErrors,
    };
  }

  const result = await batchSaveMarks(marksToSave, user.id);

  if (!result.success) {
    return {
      success: false,
      error: result.error || "Failed to save marks.",
      rowErrors,
    };
  }

  revalidatePath(`/marks/entry/${examinationSubjectId}`);

  return {
    success: true,
    saved: result.savedCount ?? marksToSave.length,
    skipped: skippedCells,
    totalRows: rows.length,
    validRows,
    invalidRows,
    rowErrors,
  };
}
