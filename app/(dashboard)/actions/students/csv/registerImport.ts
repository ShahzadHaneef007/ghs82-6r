"use server";

import { createServiceClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface RegisterCsvPreviewRow {
  rowNumber: number;
  data: {
    admission_number: string | null;
    roll_number: string | null;
    first_name: string | null;
    last_name: string | null;
    father_name: string | null;
    date_of_birth: string | null;
    gender: string | null;
    class: string | null;
    section: string | null;
    academic_session: string | null;
    status: string | null;
    form_b: string | null;
    sis_student_id: string | null;
    phone: string | null;
    address: string | null;
    subject_assignments: string | null;
  };
  errors: string[];
  valid: boolean;
}

export interface RegisterCsvPreview {
  success: boolean;
  rows: RegisterCsvPreviewRow[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  error?: string;
}

export interface RegisterCsvImportResult {
  success: boolean;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
  errors: Array<{ row: number; admission_number: string | null; error: string }>;
  error?: string;
}

const REQUIRED_FIELDS = ["admission_number", "first_name", "class", "section", "academic_session"];
const VALID_GENDERS = ["MALE", "FEMALE", "OTHER"];
const VALID_STATUSES = ["ACTIVE", "ARCHIVED"];

function normalizeHeader(h: string | null | undefined): string {
  return String(h || "").trim().toLowerCase().replace(/\s+/g, "_");
}

function parseCsvBuffer(buffer: Buffer): string[][] {
  const text = buffer.toString("utf-8");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const char = text[i];

    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        currentField += '"';
        i += 2;
        continue;
      }
      inQuotes = !inQuotes;
      i++;
      continue;
    }

    if (char === "," && !inQuotes) {
      currentRow.push(currentField);
      currentField = "";
      i++;
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      currentRow.push(currentField);
      if (currentRow.length > 1 || currentRow[0] !== "") rows.push(currentRow);
      currentRow = [];
      currentField = "";
      i++;
      continue;
    }

    currentField += char;
    i++;
  }

  if (currentRow.length > 0 || currentField !== "") {
    currentRow.push(currentField);
    if (currentRow.length > 1 || currentRow[0] !== "") rows.push(currentRow);
  }

  return rows;
}

function parseSubjectAssignments(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function parseRegisterCsv(buffer: Buffer): Promise<RegisterCsvPreview> {
  try {
    const rawRows = parseCsvBuffer(buffer);

    if (!rawRows || rawRows.length < 2) {
      return { success: false, rows: [], totalRows: 0, validRows: 0, invalidRows: 0, error: "No data found in the CSV file." };
    }

    const headers = (rawRows[0] as string[]).map(normalizeHeader);
    const dataRows = rawRows.slice(1) as string[][];

    const rows: RegisterCsvPreviewRow[] = [];
    let validRows = 0;
    let invalidRows = 0;
    const seenAdmission = new Set<string>();

    dataRows.forEach((rawRow, index) => {
      const rowNumber = index + 2;
      if (rawRow.every((c) => c.trim() === "")) return;

      const rowData: Record<string, string> = {};
      headers.forEach((header, colIndex) => {
        rowData[header] = rawRow[colIndex] ? String(rawRow[colIndex]).trim() : "";
      });

      const errors: string[] = [];

      REQUIRED_FIELDS.forEach((field) => {
        if (!rowData[field]) errors.push(`${field} is required.`);
      });

      const admission = rowData["admission_number"];
      if (admission) {
        if (seenAdmission.has(admission)) {
          errors.push(`Duplicate admission number "${admission}" within the file.`);
        }
        seenAdmission.add(admission);
        if (!/^[A-Z0-9-]+$/i.test(admission)) {
          errors.push("Admission Number should contain only letters, numbers, and hyphens.");
        }
      }

      if (rowData["roll_number"] && !/^[A-Z0-9-]+$/i.test(rowData["roll_number"])) {
        errors.push("Roll Number should contain only letters, numbers, and hyphens.");
      }

      if (rowData["date_of_birth"]) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(rowData["date_of_birth"])) {
          errors.push("Date of Birth must be in YYYY-MM-DD format.");
        }
      }

      if (rowData["gender"] && !VALID_GENDERS.includes(rowData["gender"].toUpperCase())) {
        errors.push(`Gender must be one of: ${VALID_GENDERS.join(", ")}.`);
      }

      if (rowData["status"] && !VALID_STATUSES.includes(rowData["status"].toUpperCase())) {
        errors.push(`Status must be one of: ${VALID_STATUSES.join(", ")}.`);
      }

      // Validate subject assignments tokens
      const tokens = parseSubjectAssignments(rowData["subject_assignments"]);
      for (const token of tokens) {
        if (!/^[+-]/.test(token)) {
          errors.push(`Invalid subject_assignments token "${token}". Use +SUBJECT for ADD or -SUBJECT for EXCLUDE.`);
        } else if (token.length <= 1) {
          errors.push(`Invalid subject_assignments token "${token}". Missing subject name.`);
        }
      }

      const valid = errors.length === 0;
      if (valid) validRows++;
      else invalidRows++;

      rows.push({
        rowNumber,
        data: {
          admission_number: admission || null,
          roll_number: rowData["roll_number"] || null,
          first_name: rowData["first_name"] || null,
          last_name: rowData["last_name"] || null,
          father_name: rowData["father_name"] || null,
          date_of_birth: rowData["date_of_birth"] || null,
          gender: rowData["gender"] ? rowData["gender"].toUpperCase() : null,
          class: rowData["class"] || null,
          section: rowData["section"] || null,
          academic_session: rowData["academic_session"] || null,
          status: rowData["status"] ? rowData["status"].toUpperCase() : "ACTIVE",
          form_b: rowData["form_b"] || null,
          sis_student_id: rowData["sis_student_id"] || null,
          phone: rowData["phone"] || null,
          address: rowData["address"] || null,
          subject_assignments: rowData["subject_assignments"] || null,
        },
        errors,
        valid,
      });
    });

    return { success: true, rows, totalRows: rows.length, validRows, invalidRows };
  } catch (err) {
    return {
      success: false,
      rows: [],
      totalRows: 0,
      validRows: 0,
      invalidRows: 0,
      error: err instanceof Error ? err.message : "Failed to parse CSV file.",
    };
  }
}

export async function importStudentsFromRegisterCsv(
  rows: Array<RegisterCsvPreviewRow["data"] & { rowNumber: number }>,
  createdBy: string
): Promise<RegisterCsvImportResult> {
  const supabase = createServiceClient();
  const errors: RegisterCsvImportResult["errors"] = [];
  let imported = 0;
  let updated = 0;
  let skipped = 0;

  const classCache = new Map<string, string | null>();
  const sectionCache = new Map<string, string | null>();
  const sessionCache = new Map<string, string | null>();
  const subjectCache = new Map<string, string | null>();

  async function resolveClassId(name: string): Promise<string | null> {
    if (classCache.has(name)) return classCache.get(name) || null;
    const { data } = await supabase.from("classes").select("id").eq("name", name).eq("archived", false).single();
    let id = data?.id || null;
    if (!id) {
      // Auto-create missing class so imports don't fail on new grade levels.
      const { data: created, error: createError } = await supabase
        .from("classes")
        .insert({ name, sort_order: 0 })
        .select("id")
        .single();
      if (!createError && created?.id) id = created.id;
    }
    classCache.set(name, id);
    return id;
  }

  async function resolveSectionId(name: string, classId: string): Promise<string | null> {
    const key = `${classId}:${name}`;
    if (sectionCache.has(key)) return sectionCache.get(key) || null;
    const { data } = await supabase
      .from("sections")
      .select("id")
      .eq("name", name)
      .eq("class_id", classId)
      .eq("archived", false)
      .single();
    let id = data?.id || null;
    if (!id) {
      // Auto-create missing section within the class.
      const { data: created, error: createError } = await supabase
        .from("sections")
        .insert({ name, class_id: classId })
        .select("id")
        .single();
      if (!createError && created?.id) id = created.id;
    }
    sectionCache.set(key, id);
    return id;
  }

  async function resolveSessionId(name: string): Promise<string | null> {
    if (sessionCache.has(name)) return sessionCache.get(name) || null;
    const { data } = await supabase.from("academic_sessions").select("id").eq("name", name).eq("archived", false).single();
    let id = data?.id || null;
    if (!id) {
      // Derive a date range from the session name (e.g. "2026-2027") and auto-create.
      const match = name.match(/(\d{4})\s*[-/]\s*(\d{4})/);
      const startYear = match ? Number(match[1]) : new Date().getFullYear();
      const endYear = match ? Number(match[2]) : startYear + 1;
      const { data: created, error: createError } = await supabase
        .from("academic_sessions")
        .insert({
          name,
          start_date: `${startYear}-01-01`,
          end_date: `${endYear}-12-31`,
          is_active: false,
          archived: false,
        })
        .select("id")
        .single();
      if (!createError && created?.id) id = created.id;
    }
    sessionCache.set(name, id);
    return id;
  }

  async function resolveSubjectId(name: string): Promise<string | null> {
    if (subjectCache.has(name)) return subjectCache.get(name) || null;
    const { data } = await supabase.from("subjects").select("id").eq("name", name).maybeSingle();
    const id = data?.id || null;
    subjectCache.set(name, id);
    return id;
  }

  // Check admission number uniqueness against DB for the whole batch
  const admissions = rows.map((r) => r.admission_number).filter(Boolean) as string[];
  const existingByAdmission = new Map<string, string>();
  if (admissions.length > 0) {
    const { data: existing } = await supabase
      .from("students")
      .select("id, admission_number")
      .in("admission_number", admissions);
    for (const s of existing || []) {
      existingByAdmission.set(String(s.admission_number), String(s.id));
    }
  }

  for (const row of rows) {
    try {
      const admission = row.admission_number as string;

      const classId = await resolveClassId(row.class as string);
      if (!classId) {
        errors.push({ row: row.rowNumber, admission_number: admission, error: `Class "${row.class}" not found.` });
        continue;
      }

      const sessionId = await resolveSessionId(row.academic_session as string);
      if (!sessionId) {
        errors.push({ row: row.rowNumber, admission_number: admission, error: `Academic session "${row.academic_session}" not found.` });
        continue;
      }

      const sectionId = await resolveSectionId(row.section as string, classId);
      if (!sectionId) {
        errors.push({ row: row.rowNumber, admission_number: admission, error: `Section "${row.section}" not found in class "${row.class}".` });
        continue;
      }

      const now = new Date().toISOString();
      const studentData = {
        admission_number: admission,
        roll_number: row.roll_number || null,
        first_name: row.first_name as string,
        last_name: (row.last_name as string) || null,
        father_name: row.father_name || null,
        date_of_birth: row.date_of_birth || null,
        gender: row.gender || null,
        sis_student_id: row.sis_student_id || null,
        phone: row.phone || null,
        address: row.address || null,
        form_b: row.form_b || null,
        class_id: classId,
        section_id: sectionId,
        academic_session_id: sessionId,
        status: (row.status as string) || "ACTIVE",
        updated_by: createdBy,
        updated_at: now,
      };

      const existingId = existingByAdmission.get(admission);
      let studentId: string;

      if (existingId) {
        const { error } = await supabase.from("students").update(studentData).eq("id", existingId);
        if (error) {
          errors.push({ row: row.rowNumber, admission_number: admission, error: error.message });
          continue;
        }
        studentId = existingId;
        updated++;
      } else {
        const { data: inserted, error } = await supabase
          .from("students")
          .insert({ ...studentData, created_by: createdBy, created_at: now })
          .select("id")
          .single();

        if (error || !inserted) {
          errors.push({ row: row.rowNumber, admission_number: admission, error: error?.message || "Failed to insert student." });
          continue;
        }
        studentId = inserted.id;
        imported++;
      }

      // Apply subject assignments (+ ADD / - EXCLUDE) as overrides relative to class subjects.
      const tokens = parseSubjectAssignments(row.subject_assignments);
      if (tokens.length > 0) {
        const desired: Array<{ subjectId: string; type: "ADD" | "EXCLUDE"; name: string }> = [];
        let tokenError = false;

        for (const token of tokens) {
          const isExclude = token.startsWith("-");
          const name = token.replace(/^[+-]/, "");
          const subjectId = await resolveSubjectId(name);
          if (!subjectId) {
            errors.push({ row: row.rowNumber, admission_number: admission, error: `Subject "${name}" not found.` });
            tokenError = true;
            break;
          }
          desired.push({ subjectId, type: isExclude ? "EXCLUDE" : "ADD", name });
        }

        if (!tokenError) {
          const hasAdd = desired.some((d) => d.type === "ADD");
          // If the CSV provides an explicit list (+ subjects), make the
          // student's effective subject set exactly that list: exclude every
          // class subject not listed.
          let classSubjectIds: string[] = [];
          if (hasAdd) {
            const { data: classSubjects } = await supabase
              .from("class_subjects")
              .select("subject_id")
              .eq("class_id", classId)
              .eq("academic_session_id", sessionId);
            classSubjectIds = (classSubjects || []).map((cs) => String((cs as Record<string, unknown>).subject_id));
            for (const subjectId of classSubjectIds) {
              if (!desired.some((d) => d.subjectId === subjectId)) {
                desired.push({ subjectId, type: "EXCLUDE", name: "" });
              }
            }
          }

          // Fetch current active overrides for this student/session
          const { data: current } = await supabase
            .from("student_subject_assignments")
            .select("id, subject_id, assignment_type")
            .eq("student_id", studentId)
            .eq("academic_session_id", sessionId)
            .eq("is_active", true);

          const currentMap = new Map<string, { id: string; type: string }>();
          for (const c of current || []) currentMap.set(String(c.subject_id), { id: String(c.id), type: String(c.assignment_type) });

          const desiredMap = new Map(desired.map((d) => [d.subjectId, d]));

          // Remove (deactivate) overrides no longer present in the desired set
          for (const [subjectId, cur] of currentMap) {
            if (!desiredMap.has(subjectId)) {
              await supabase
                .from("student_subject_assignments")
                .update({ is_active: false, effective_end_date: now })
                .eq("id", cur.id);
            }
          }

          // Add/update desired overrides
          for (const d of desired) {
            const existing = currentMap.get(d.subjectId);
            if (existing) {
              if (existing.type !== d.type) {
                await supabase.from("student_subject_assignments").update({ assignment_type: d.type }).eq("id", existing.id);
              }
            } else {
              await supabase.from("student_subject_assignments").insert({
                student_id: studentId,
                subject_id: d.subjectId,
                academic_session_id: sessionId,
                assignment_type: d.type,
                assigned_by: createdBy,
                change_reason: "CSV register import",
              });
            }
          }
        }
      }
    } catch (err) {
      errors.push({ row: row.rowNumber, admission_number: row.admission_number, error: err instanceof Error ? err.message : "Unknown error" });
    }
  }

  skipped = rows.length - imported - updated - errors.length;

  revalidatePath("/students");

  return {
    success: errors.length === 0,
    imported,
    updated,
    skipped,
    failed: errors.length,
    errors,
  };
}
