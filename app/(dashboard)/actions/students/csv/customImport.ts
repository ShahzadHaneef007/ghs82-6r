"use server";

import { createServiceClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface CustomCsvImportResult {
  success: boolean;
  imported: number;
  updated: number;
  archived: number;
  failed: number;
  errors: Array<{ row: number; enrollment_no: string | null; error: string }>;
  error?: string;
}

export interface CustomCsvImportPreview {
  success: boolean;
  rows: Array<{
    rowNumber: number;
    data: {
      enrollment_no: string | null;
      sr_no: string | null;
      student_name: string | null;
      first_name: string | null;
      last_name: string;
      date_of_birth: string | null;
      form_b: string | null;
      contact_number: string | null;
      address: string | null;
      father_name: string | null;
      class: string | null;
      section: string | null;
      academic_session: string | null;
      status: string | null;
      roll_number: string | null;
      gender: string | null;
    };
    errors: string[];
    valid: boolean;
  }>;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  error?: string;
}

const REQUIRED_FIELDS_CUSTOM = [
  "enrollment no",
  "student name",
  "class",
  "section",
  "roll number",
  "gender",
  "academic session",
];

const VALID_STATUSES = ["ACTIVE", "ARCHIVED"];

function normalizeHeader(h: string | null | undefined): string {
  return String(h || "").trim().toLowerCase();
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
      if (currentRow.length > 1 || currentRow[0] !== "") {
        rows.push(currentRow);
      }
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
    if (currentRow.length > 1 || currentRow[0] !== "") {
      rows.push(currentRow);
    }
  }

  return rows;
}

function parseDateOfBirth(dateStr: string): string | null {
  if (!dateStr) return null;
  // Try YYYY-MM-DD first
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return dateStr;
  }
  // Try DD/MM/YYYY
  const ddmmyyyy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
  const match = dateStr.match(ddmmyyyy);
  if (match) {
    const [, day, month, year] = match;
    const result = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    return result;
  }
  // Try DD-MM-YYYY
  const ddmmyyyy2 = /^(\d{1,2})-(\d{1,2})-(\d{4})$/;
  const match2 = dateStr.match(ddmmyyyy2);
  if (match2) {
    const [, day, month, year] = match2;
    const result = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    return result;
  }
  // Try MM/DD/YYYY
  const mmddyyyy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
  const match3 = dateStr.match(mmddyyyy);
  if (match3) {
    const [, month, day, year] = match3;
    const result = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    return result;
  }
  return null; // Invalid format
}

function normalizeGender(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = String(raw).trim().toUpperCase();
  if (!v) return null;
  if (["MALE", "M", "BOY"].includes(v)) return "MALE";
  if (["FEMALE", "F", "GIRL"].includes(v)) return "FEMALE";
  if (["OTHER", "OTHERS"].includes(v)) return "OTHER";
  return null;
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const trimmed = fullName.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: "" };
  }
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

export async function parseCustomCsvFile(fileBuffer: Buffer): Promise<CustomCsvImportPreview> {
  try {
    const rawRows = parseCsvBuffer(fileBuffer);

    if (!rawRows || rawRows.length < 2) {
      return {
        success: false,
        rows: [],
        totalRows: 0,
        validRows: 0,
        invalidRows: 0,
        error: "No data found in the CSV file.",
      };
    }

    const headers = (rawRows[0] as string[]).map(normalizeHeader);
    const dataRows = rawRows.slice(1) as string[][];

    const rows: CustomCsvImportPreview["rows"] = [];
    let validRows = 0;
    let invalidRows = 0;

    dataRows.forEach((rawRow, index) => {
      const rowNumber = index + 2;
      const rowData: Record<string, string> = {};
      headers.forEach((header, colIndex) => {
        rowData[header] = rawRow[colIndex] ? String(rawRow[colIndex]).trim() : "";
      });

      // Flexible field getter - matches headers containing the key phrase
      const getField = (key: string): string => {
        const matchedHeader = headers.find((h) => h.includes(key));
        return matchedHeader ? rowData[matchedHeader] : "";
      };

      const errors: string[] = [];

      REQUIRED_FIELDS_CUSTOM.forEach((field) => {
        if (!getField(field)) {
          errors.push(`${field} is required.`);
        }
      });

      if (getField("date of birth")) {
        const parsedDob = parseDateOfBirth(getField("date of birth"));
        if (!parsedDob) {
          errors.push("Date of Birth must be in YYYY-MM-DD or DD/MM/YYYY format.");
        }
      }

      if (getField("status") && !VALID_STATUSES.includes(getField("status"))) {
        errors.push(`Status must be one of: ${VALID_STATUSES.join(", ")}.`);
      }

      const enrollmentNo = getField("enrollment no") || null;
      if (enrollmentNo && !/^[A-Z0-9-]+$/i.test(enrollmentNo)) {
        errors.push("Enrollment No should contain only letters, numbers, and hyphens.");
      }

      if (getField("gender")) {
        if (!normalizeGender(getField("gender"))) {
          errors.push('Gender should be MALE, FEMALE, or OTHER.');
        }
      }

      const { firstName, lastName } = splitName(getField("student name") || "");

      const valid = errors.length === 0;
      if (valid) validRows++;
      else invalidRows++;

      rows.push({
        rowNumber,
        data: {
          enrollment_no: enrollmentNo,
          sr_no: getField("sr no") || getField("sis id") || null,
          student_name: getField("student name") || null,
          first_name: firstName || null,
          last_name: lastName,  // Keep empty string, not null
          date_of_birth: getField("date of birth") ? parseDateOfBirth(getField("date of birth")) : null,
          form_b: getField("form-b") || getField("form b") || getField("formb") || null,
          contact_number: getField("contact number") || getField("phone") || null,
          address: getField("address") || null,
          father_name: getField("father name") || null,
          class: getField("class") || null,
          section: getField("section") || null,
          academic_session: getField("academic session") || null,
          status: getField("status") || "ACTIVE",
          roll_number: getField("roll number") || null,
          gender: normalizeGender(getField("gender")),
        },
        errors,
        valid,
      });
    });


    return {
      success: true,
      rows,
      totalRows: rows.length,
      validRows,
      invalidRows,
    };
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

export async function importStudentsFromCustomCsv(
  rows: Array<{
    rowNumber: number;
    enrollment_no: string | null;
    sr_no: string | null;
    first_name: string | null;
    last_name: string;
    date_of_birth: string | null;
    form_b: string | null;
    contact_number: string | null;
    address: string | null;
    father_name: string | null;
    class: string | null;
    section: string | null;
    academic_session: string | null;
    status: string | null;
    roll_number: string | null;
    gender: string | null;
    resolvedClassId?: string | null;
    resolvedSectionId?: string | null;
    resolvedSessionId?: string | null;
  }>,
  createdBy: string
): Promise<CustomCsvImportResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return {
      success: false,
      imported: 0,
      updated: 0,
      archived: 0,
      failed: 0,
      errors: [],
      error: "Supabase is not configured.",
    };
  }

  const errors: CustomCsvImportResult["errors"] = [];
  let imported = 0;
  let updated = 0;
  let archived = 0;

  const classCache = new Map<string, string | null>();
  const sectionCache = new Map<string, string | null>();
  const sessionCache = new Map<string, string | null>();

  // Track all Form-B values from CSV for archive logic
  const csvFormBValues = new Set<string>();
  const csvClassSectionMap = new Map<string, Set<string>>(); // class:section -> Set of Form-B

  async function resolveClassId(name: string | null): Promise<string | null> {
    if (!name) return null;
    if (classCache.has(name)) return classCache.get(name) || null;
    const { data, error } = await supabase!
      .from("classes")
      .select("id")
      .eq("name", name)
      .eq("archived", false)
      .single();
    const id = data?.id || null;
    classCache.set(name, id);
    if (error) console.error(`Class "${name}" not found:`, error.message);
    return id;
  }

  async function resolveSectionId(name: string | null, classId: string | null): Promise<string | null> {
    if (!name || !classId) return null;
    const cacheKey = `${classId}:${name}`;
    if (sectionCache.has(cacheKey)) return sectionCache.get(cacheKey) || null;
    const { data, error } = await supabase!
      .from("sections")
      .select("id")
      .eq("name", name)
      .eq("class_id", classId)
      .eq("archived", false)
      .single();
    const id = data?.id || null;
    sectionCache.set(cacheKey, id);
    if (error) console.error(`Section "${name}" not found:`, error.message);
    return id;
  }

  async function resolveSessionId(name: string | null): Promise<string | null> {
    if (!name) return null;
    if (sessionCache.has(name)) return sessionCache.get(name) || null;
    const { data, error } = await supabase!
      .from("academic_sessions")
      .select("id")
      .eq("name", name)
      .eq("archived", false)
      .single();
    const id = data?.id || null;
    sessionCache.set(name, id);
    if (error) console.error(`Session "${name}" not found:`, error.message);
    return id;
  }

  // First pass: resolve class/section/session for each row and collect Form-B values
  for (const row of rows) {
    let classId: string | null = null;
    if (row.class) {
      classId = await resolveClassId(row.class);
      if (!classId) {
        errors.push({ row: row.rowNumber, enrollment_no: row.enrollment_no, error: `Class "${row.class}" not found.` });
        continue;
      }
    }

    let sessionId: string | null = null;
    if (row.academic_session) {
      sessionId = await resolveSessionId(row.academic_session);
      if (!sessionId) {
        errors.push({ row: row.rowNumber, enrollment_no: row.enrollment_no, error: `Academic session "${row.academic_session}" not found.` });
        continue;
      }
    }

    let sectionId: string | null = null;
    if (row.section) {
      if (!classId) {
        errors.push({ row: row.rowNumber, enrollment_no: row.enrollment_no, error: `Section "${row.section}" requires a valid class.` });
        continue;
      }
      sectionId = await resolveSectionId(row.section, classId);
      if (!sectionId) {
        errors.push({ row: row.rowNumber, enrollment_no: row.enrollment_no, error: `Section "${row.section}" not found in class "${row.class}".` });
        continue;
      }
    }

    // Store classId, sectionId, sessionId on row for later use
    row.resolvedClassId = classId;
    row.resolvedSectionId = sectionId;
    row.resolvedSessionId = sessionId;

    // Collect Form-B for archive logic
    if (row.form_b) {
      csvFormBValues.add(row.form_b);
      if (classId && sectionId) {
        const key = `${classId}:${sectionId}`;
        if (!csvClassSectionMap.has(key)) {
          csvClassSectionMap.set(key, new Set());
        }
        csvClassSectionMap.get(key)!.add(row.form_b);
      }
    }
  }

  // Second pass: upsert students (update if Form-B exists, insert otherwise)
  for (const row of rows) {
    try {
      const classId = row.resolvedClassId;
      const sectionId = row.resolvedSectionId;
      const sessionId = row.resolvedSessionId;

      if (!classId || !sectionId) {
        errors.push({ row: row.rowNumber, enrollment_no: row.enrollment_no, error: "Class and Section are required." });
        continue;
      }

      if (!row.form_b) {
        errors.push({ row: row.rowNumber, enrollment_no: row.enrollment_no, error: "Form-B is required for upsert." });
        continue;
      }

      // Check if student exists by Form-B
      const { data: existingStudent, error: findError } = await supabase!
        .from("students")
        .select("id, admission_number, roll_number, first_name, last_name, father_name, date_of_birth, gender, sis_student_id, phone, address, form_b, class_id, section_id, academic_session_id, status")
        .eq("form_b", row.form_b)
        .maybeSingle();

      if (findError) {
        errors.push({ row: row.rowNumber, enrollment_no: row.enrollment_no, error: findError.message });
        continue;
      }

      const now = new Date().toISOString();
      const studentData = {
        admission_number: row.enrollment_no,
        roll_number: row.roll_number || null,
        first_name: row.first_name,
        last_name: row.last_name,
        father_name: row.father_name || null,
        date_of_birth: row.date_of_birth || null,
        gender: normalizeGender(row.gender),
        sis_student_id: row.sr_no || null,
        phone: row.contact_number || null,
        address: row.address || null,
        form_b: row.form_b,
        class_id: classId,
        section_id: sectionId,
        academic_session_id: sessionId,
        status: row.status || "ACTIVE",
        updated_by: createdBy,
        updated_at: now,
      };

      if (existingStudent) {
        // Compare fields to see if update is needed
        const fieldsToCompare = [
          "admission_number", "first_name", "last_name", "father_name",
          "date_of_birth", "sis_student_id", "phone", "address",
          "class_id", "section_id", "academic_session_id", "status",
          "roll_number", "gender"
        ];

        let hasChanges = false;
        for (const field of fieldsToCompare) {
          const newVal = studentData[field as keyof typeof studentData];
          const oldVal = existingStudent[field as keyof typeof existingStudent];
          if (newVal !== oldVal && !(newVal === null && oldVal === "") && !(newVal === "" && oldVal === null)) {
            hasChanges = true;
            break;
          }
        }

        if (!hasChanges) {
          continue;
        }

        // Update existing student
        const { error } = await supabase!
          .from("students")
          .update(studentData)
          .eq("id", existingStudent.id);

        if (error) {
          errors.push({ row: row.rowNumber, enrollment_no: row.enrollment_no, error: error.message });
        } else {
          updated++;
        }
      } else {
        // Insert new student
        const { error } = await supabase!
          .from("students")
          .insert({
            ...studentData,
            created_by: createdBy,
            created_at: now,
          });

        if (error) {
          errors.push({ row: row.rowNumber, enrollment_no: row.enrollment_no, error: error.message });
        } else {
          imported++;
        }
      }
    } catch (err) {
      errors.push({
        row: row.rowNumber,
        enrollment_no: row.enrollment_no,
        error: err instanceof Error ? err.message : "Unknown error",
      });
    }
  }

  // Third pass: Archive students in class/section combos from CSV that are not in CSV
  for (const [classSectionKey, csvFormBs] of csvClassSectionMap.entries()) {
    const [classId, sectionId] = classSectionKey.split(":");

    // Get all students in this class/section with Form-B
    const { data: allStudents, error: fetchError } = await supabase!
      .from("students")
      .select("id, form_b")
      .eq("class_id", classId)
      .eq("section_id", sectionId)
      .neq("status", "ARCHIVED");

    if (fetchError) {
      console.error(`Failed to fetch students for archive check:`, fetchError.message);
      continue;
    }

    for (const student of allStudents || []) {
      if (student.form_b && !csvFormBs.has(student.form_b)) {
        // Student not in CSV, archive them
        const { error: archiveError } = await supabase!
          .from("students")
          .update({
            status: "ARCHIVED",
            updated_by: createdBy,
            updated_at: new Date().toISOString(),
          })
          .eq("id", student.id);

        if (archiveError) {
          console.error(`Failed to archive student ${student.id}:`, archiveError.message);
        } else {
          archived++;
        }
      }
    }
  }

  revalidatePath("/students");

  return {
    success: errors.length === 0,
    imported,
    updated,
    archived,
    failed: errors.length,
    errors,
  };
}
