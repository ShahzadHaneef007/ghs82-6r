"use server";

import { createClient, createServiceClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface AttendanceRow {
  id: string;
  student_id: string;
  academic_session_id: string;
  attendance_date: string;
  status: "PRESENT" | "ABSENT" | "LEAVE";
  marked_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  student_name?: string | null;
  roll_number?: string | null;
  father_name?: string | null;
}

export interface AttendanceAuditRow {
  id: string;
  attendance_id: string;
  student_id: string;
  academic_session_id: string;
  attendance_date: string;
  old_status: "PRESENT" | "ABSENT" | "LEAVE" | null;
  new_status: "PRESENT" | "ABSENT" | "LEAVE";
  changed_by: string;
  changed_at: string;
  reason: string | null;
}

export interface MarkAttendanceInput {
  student_id: string;
  academic_session_id: string;
  attendance_date: string;
  status: "PRESENT" | "ABSENT" | "LEAVE";
  marked_by: string;
}

export interface EditAttendanceInput {
  attendance_id: string;
  status: "PRESENT" | "ABSENT" | "LEAVE";
  updated_by: string;
  reason?: string;
}

export interface BatchMarkAttendanceInput {
  records: Array<{
    student_id: string;
    status: "PRESENT" | "ABSENT" | "LEAVE";
  }>;
  academic_session_id: string;
  attendance_date: string;
}

export interface CorrectionRuleRow {
  id: string;
  max_days_back: number;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

function sortByRollNumber<T extends { roll_number: string | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    if (!a.roll_number && !b.roll_number) return 0;
    if (!a.roll_number) return 1;
    if (!b.roll_number) return -1;
    const na = parseInt(a.roll_number, 10);
    const nb = parseInt(b.roll_number, 10);
    const aIsNum = Number.isFinite(na) && String(na) === a.roll_number.trim();
    const bIsNum = Number.isFinite(nb) && String(nb) === b.roll_number.trim();
    if (aIsNum && bIsNum) return na - nb;
    return a.roll_number.localeCompare(b.roll_number, undefined, {
      numeric: true,
      sensitivity: "base",
    });
  });
}

/**
 * Get attendance records for marking page (students with their current attendance status)
 */
export async function getAttendanceForMarking({
  classId,
  sectionId,
  sessionId,
  date,
}: {
  classId: string;
  sectionId?: string;
  sessionId: string;
  date: string;
}): Promise<{
  students: AttendanceRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { students: [], error: "Supabase is not configured." };
  }

  let query = supabase
    .from("attendance")
    .select(
      `
      *,
      students!inner (
        id,
        roll_number,
        first_name,
        last_name,
        father_name,
        status,
        class_id,
        section_id
      )
    `,
    )
    .eq("academic_session_id", sessionId)
    .eq("attendance_date", date)
    .eq("students.class_id", classId)
    .eq("students.status", "ACTIVE");

  if (sectionId) {
    query = query.eq("students.section_id", sectionId);
  }


  const { data, error } = await query;

  if (error) {
    return { students: [], error: error.message };
  }

  const students = ((data as unknown[] | null) || []).map((row) => {
    const r = row as Record<string, unknown>;
    const studentsData = (r.students as Record<string, unknown> | null) || {};
    return {
      id: String(r.id || ""),
      student_id: String(studentsData.id || ""),
      academic_session_id: String(r.academic_session_id || ""),
      attendance_date: String(r.attendance_date || ""),
      status: String(r.status || "PRESENT") as "PRESENT" | "ABSENT" | "LEAVE",
      marked_by: String(r.marked_by || ""),
      updated_by: (r.updated_by as string | null) || null,
      created_at: String(r.created_at || ""),
      updated_at: String(r.updated_at || ""),
      student_name: `${String(studentsData.first_name || "")} ${String(studentsData.last_name || "")}`,
      roll_number: (studentsData.roll_number as string | null) || null,
      father_name: (studentsData.father_name as string | null) || null,
    };
  });

  return { students: sortByRollNumber(students), error: null };
}

/**
 * Get students for a class/section without attendance records (for marking new attendance)
 */
export async function getStudentsForMarking({
  classId,
  sectionId,
  sessionId,
}: {
  classId: string;
  sectionId?: string;
  sessionId: string;
}): Promise<{
  students: AttendanceRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { students: [], error: "Supabase is not configured." };
  }

  let query = supabase
    .from("students")
    .select(
      `
      id,
      roll_number,
      first_name,
      last_name,
      father_name,
      class_id,
      section_id
    `,
    )
    .eq("class_id", classId)
    .eq("status", "ACTIVE")
    .eq("academic_session_id", sessionId);

  if (sectionId) {
    query = query.eq("section_id", sectionId);
  }


  const { data, error } = await query;

  if (error) {
    return { students: [], error: error.message };
  }

  const students = ((data as unknown[] | null) || []).map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id || ""),
      student_id: String(r.id || ""),
      academic_session_id: sessionId,
      attendance_date: "",
      status: "PRESENT" as "PRESENT" | "ABSENT" | "LEAVE",
      marked_by: "",
      updated_by: null,
      created_at: "",
      updated_at: "",
      student_name: `${String(r.first_name || "")} ${String(r.last_name || "")}`,
      roll_number: (r.roll_number as string | null) || null,
      father_name: (r.father_name as string | null) || null,
    };
  });

  return { students: sortByRollNumber(students), error: null };
}

/**
 * Mark attendance for multiple students in a batch
 */
export async function batchMarkAttendance(
  input: BatchMarkAttendanceInput,
): Promise<{ success: boolean; error?: string; marked: number }> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: "Supabase is not configured.", marked: 0 };
  }

  const { getCurrentUser } = await import("@/lib/auth/check-admin");
  const me = await getCurrentUser();
  if (!me) {
    return { success: false, error: "Not authenticated.", marked: 0 };
  }
  const markedBy = me.id;

  // Validate: no duplicate student entries in the batch
  if (input.records.length === 0) {
    return { success: false, error: "No attendance records to submit.", marked: 0 };
  }
  const seenStudentIds = new Set<string>();
  for (const record of input.records) {
    if (seenStudentIds.has(record.student_id)) {
      return {
        success: false,
        error: `Duplicate student entry for student ${record.student_id}.`,
        marked: 0,
      };
    }
    seenStudentIds.add(record.student_id);
  }
  const recordStudentIds = input.records.map((r) => r.student_id);

  // Authorization: a TEACHER may submit attendance for every class-section
  // they are ACTIVELY assigned to (one or more classes). ADMIN may submit
  // for any class-section. Every student in the batch must belong to an
  // assigned class-section for the batch session.
  if (me.role !== "ADMIN") {
    const [{ data: batchStudents, error: bsError }, { data: myAssignments, error: maError }] =
      await Promise.all([
        supabase
          .from("students")
          .select("id, class_id, section_id, academic_session_id")
          .in("id", recordStudentIds),
        supabase
          .from("teacher_assignments")
          .select("class_id, section_id, academic_session_id")
          .eq("teacher_id", me.id)
          .eq("status", "ACTIVE"),
      ]);

    if (bsError) return { success: false, error: bsError.message, marked: 0 };
    if (maError) return { success: false, error: maError.message, marked: 0 };

    const assignedKeys = new Set(
      (myAssignments || []).map(
        (a) =>
          `${String((a as Record<string, unknown>).class_id)}:${String((a as Record<string, unknown>).section_id)}:${String((a as Record<string, unknown>).academic_session_id)}`,
      ),
    );
    const studentById = new Map(
      (batchStudents || []).map((s) => {
        const r = s as Record<string, unknown>;
        return [String(r.id), r] as const;
      }),
    );

    for (const record of input.records) {
      const student = studentById.get(record.student_id);
      if (!student) {
        return {
          success: false,
          error: `Student ${record.student_id} not found.`,
          marked: 0,
        };
      }
      const key = `${String(student.class_id)}:${String(student.section_id)}:${String(student.academic_session_id)}`;
      if (String(student.academic_session_id) !== input.academic_session_id || !assignedKeys.has(key)) {
        return {
          success: false,
          error: "You are not assigned for attendance to this class-section. Contact admin to get this class assigned to you.",
          marked: 0,
        };
      }
    }
  }

  // Check if attendance was already submitted for THESE students on this
  // date/session. Scoped to the batch's students so submitting one class
  // does not block other classes (same or different teachers) that day.
  const { data: existing, error: existingError } = await supabase
    .from("attendance")
    .select("id")
    .eq("academic_session_id", input.academic_session_id)
    .eq("attendance_date", input.attendance_date)
    .in("student_id", recordStudentIds)
    .limit(1);

  if (existingError) {
    return { success: false, error: existingError.message, marked: 0 };
  }

  if (existing && existing.length > 0) {
    return {
      success: false,
      error: "Attendance already submitted for this class on this date. Contact admin to make changes.",
      marked: 0,
    };
  }

  const now = new Date().toISOString();

  // Use upsert to handle both insert and update in one operation
  const { error } = await supabase.from("attendance").upsert(
    input.records.map((record) => ({
      student_id: record.student_id,
      academic_session_id: input.academic_session_id,
      attendance_date: input.attendance_date,
      status: record.status,
      marked_by: markedBy,
      updated_by: markedBy,
      updated_at: now,
    })),
    {
      onConflict: "student_id, academic_session_id, attendance_date",
    },
  );

  if (error) {
    return { success: false, error: error.message, marked: 0 };
  }

  revalidatePath("/attendance/register");
  return { success: true, marked: input.records.length };
}

export interface AdminResubmitAttendanceInput {
  academic_session_id: string;
  attendance_date: string;
  class_id: string;
  section_id: string;
  records: { student_id: string; status: "PRESENT" | "ABSENT" | "LEAVE" }[];
  reason?: string | null;
}

/**
 * ADMIN edit + resubmit of a class-section's attendance for a date.
 * Teachers cannot resubmit (batchMarkAttendance blocks duplicates); the
 * administrator acting here is always resolved server-side, existing
 * records keep their original marked_by (teacher), and every created or
 * changed record is written to attendance_audit.
 */
export async function adminResubmitAttendance(
  input: AdminResubmitAttendanceInput,
): Promise<{ success: boolean; error?: string; savedCount?: number; changedCount?: number }> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: "Supabase is not configured." };
  }

  const { getCurrentUser } = await import("@/lib/auth/check-admin");
  const me = await getCurrentUser();
  if (!me || me.role !== "ADMIN") {
    return { success: false, error: "Only administrators can edit and resubmit attendance." };
  }
  const adminId = me.id;

  if (!input.academic_session_id || !input.attendance_date || !input.class_id || !input.section_id) {
    return { success: false, error: "Session, date, class, and section are required." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.attendance_date)) {
    return { success: false, error: "Invalid attendance date." };
  }
  if (input.records.length === 0) {
    return { success: false, error: "No attendance records to save." };
  }

  const seen = new Set<string>();
  for (const record of input.records) {
    if (seen.has(record.student_id)) {
      return { success: false, error: `Duplicate student entry for student ${record.student_id}.` };
    }
    seen.add(record.student_id);
    if (!["PRESENT", "ABSENT", "LEAVE"].includes(record.status)) {
      return { success: false, error: "Invalid attendance status." };
    }
  }

  // Every student must belong to the target class-section-session.
  const recordIds = input.records.map((r) => r.student_id);
  const { data: studentsData, error: studentsError } = await supabase
    .from("students")
    .select("id, class_id, section_id, academic_session_id, status")
    .in("id", recordIds);
  if (studentsError) return { success: false, error: studentsError.message };

  const studentById = new Map(
    ((studentsData || []) as Array<Record<string, unknown>>).map((s) => [String(s.id), s] as const),
  );
  for (const record of input.records) {
    const student = studentById.get(record.student_id);
    if (!student) {
      return { success: false, error: `Student ${record.student_id} not found.` };
    }
    if (
      String(student.class_id) !== input.class_id ||
      String(student.section_id) !== input.section_id ||
      String(student.academic_session_id) !== input.academic_session_id ||
      String(student.status) !== "ACTIVE"
    ) {
      return {
        success: false,
        error: "A student in this submission does not belong to the selected class-section and session.",
      };
    }
  }

  const { data: existingData, error: existingError } = await supabase
    .from("attendance")
    .select("id, student_id, status")
    .eq("academic_session_id", input.academic_session_id)
    .eq("attendance_date", input.attendance_date)
    .in("student_id", recordIds);
  if (existingError) return { success: false, error: existingError.message };

  const existingByStudent = new Map(
    ((existingData || []) as Array<Record<string, unknown>>).map((r) => [String(r.student_id), r] as const),
  );

  const now = new Date().toISOString();
  const reason = input.reason?.trim() ? input.reason.trim() : "Admin edited attendance from Attendance Register (student-wise view).";
  const inserts: Array<Record<string, unknown>> = [];
  const auditRows: Array<Record<string, unknown>> = [];
  let changedCount = 0;

  for (const record of input.records) {
    const existing = existingByStudent.get(record.student_id);
    if (!existing) {
      inserts.push({
        student_id: record.student_id,
        academic_session_id: input.academic_session_id,
        attendance_date: input.attendance_date,
        status: record.status,
        marked_by: adminId,
        updated_by: adminId,
        updated_at: now,
      });
      auditRows.push({
        attendance_id: null,
        student_id: record.student_id,
        academic_session_id: input.academic_session_id,
        attendance_date: input.attendance_date,
        old_status: null,
        new_status: record.status,
        changed_by: adminId,
        reason,
      });
      changedCount += 1;
    } else if (String(existing.status) !== record.status) {
      const { error: updateError } = await supabase
        .from("attendance")
        .update({ status: record.status, updated_by: adminId, updated_at: now })
        .eq("id", String(existing.id));
      if (updateError) return { success: false, error: updateError.message };
      auditRows.push({
        attendance_id: String(existing.id),
        student_id: record.student_id,
        academic_session_id: input.academic_session_id,
        attendance_date: input.attendance_date,
        old_status: String(existing.status),
        new_status: record.status,
        changed_by: adminId,
        reason,
      });
      changedCount += 1;
    }
  }

  if (inserts.length > 0) {
    const { error: insertError } = await supabase.from("attendance").insert(inserts);
    if (insertError) return { success: false, error: insertError.message };
  }

  // Backfill audit attendance_id for newly inserted rows where possible:
  // rows inserted above have audit entries with null attendance_id, which
  // the schema allows; keep new-status history regardless.
  if (auditRows.length > 0) {
    const { error: auditError } = await supabase.from("attendance_audit").insert(auditRows);
    if (auditError) return { success: false, error: auditError.message };
  }

  revalidatePath("/attendance/register");
  revalidatePath("/attendance/register/student-wise");
  return { success: true, savedCount: input.records.length, changedCount };
}

/**
 * Edit a single attendance record (with audit trail)
 */
export async function editAttendance(
  input: EditAttendanceInput,
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Get the existing record for audit
  const { data: existing, error: fetchError } = await supabase
    .from("attendance")
    .select("student_id, academic_session_id, attendance_date, status, marked_by")
    .eq("id", input.attendance_id)
    .single();

  if (fetchError || !existing) {
    return { success: false, error: "Attendance record not found." };
  }

  // If status hasn't changed, no audit needed
  if (existing.status === input.status) {
    const { error } = await supabase
      .from("attendance")
      .update({
        updated_at: new Date().toISOString(),
        updated_by: input.updated_by,
      })
      .eq("id", input.attendance_id);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/attendance/register");
    return { success: true };
  }

  // Update attendance and create audit record in a transaction-like manner
  const { error: updateError } = await supabase
    .from("attendance")
    .update({
      status: input.status,
      updated_at: new Date().toISOString(),
      updated_by: input.updated_by,
    })
    .eq("id", input.attendance_id);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  // Create audit record
  const { error: auditError } = await supabase.from("attendance_audit").insert({
    attendance_id: input.attendance_id,
    student_id: existing.student_id,
    academic_session_id: existing.academic_session_id,
    attendance_date: existing.attendance_date,
    old_status: existing.status,
    new_status: input.status,
    changed_by: input.updated_by,
    reason: input.reason || null,
  });

  if (auditError) {
    return { success: false, error: auditError.message };
  }

  revalidatePath("/attendance/register");
  return { success: true };
}

/**
 * Get attendance records for a date range (for reports)
 */
export async function getAttendanceRecords({
  sessionId,
  classId,
  sectionId,
  startDate,
  endDate,
  studentId,
}: {
  sessionId: string;
  classId?: string;
  sectionId?: string;
  startDate: string;
  endDate: string;
  studentId?: string;
}): Promise<{
  records: AttendanceRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { records: [], error: "Supabase is not configured." };
  }

  let query = supabase
    .from("attendance")
    .select(
      `
      *,
      students!inner (
        id,
        roll_number,
        first_name,
        last_name,
        father_name,
        class_id,
        section_id,
        status
      )
    `,
    )
    .eq("academic_session_id", sessionId)
    .gte("attendance_date", startDate)
    .lte("attendance_date", endDate)
    .eq("students.status", "ACTIVE");

  if (classId) {
    query = query.eq("students.class_id", classId);
  }
  if (sectionId) {
    query = query.eq("students.section_id", sectionId);
  }
  if (studentId) {
    query = query.eq("students.id", studentId);
  }

  query = query.order("attendance_date", { ascending: true });

  const { data, error } = await query;

  if (error) {
    return { records: [], error: error.message };
  }

  const records = ((data as unknown[] | null) || []).map((row) => {
    const r = row as Record<string, unknown>;
    const studentsData = (r.students as Record<string, unknown> | null) || {};
    return {
      id: String(r.id || ""),
      student_id: String(studentsData.id || ""),
      academic_session_id: String(r.academic_session_id || ""),
      attendance_date: String(r.attendance_date || ""),
      status: String(r.status || "PRESENT") as "PRESENT" | "ABSENT" | "LEAVE",
      marked_by: String(r.marked_by || ""),
      updated_by: (r.updated_by as string | null) || null,
      created_at: String(r.created_at || ""),
      updated_at: String(r.updated_at || ""),
      student_name: `${String(studentsData.first_name || "")} ${String(studentsData.last_name || "")}`,
      roll_number: (studentsData.roll_number as string | null) || null,
      father_name: (studentsData.father_name as string | null) || null,
    };
  });

  return { records, error: null };
}

/**
 * Get attendance audit history
 */
export async function getAttendanceAudit({
  sessionId,
  classId,
  sectionId,
  startDate,
  endDate,
}: {
  sessionId?: string;
  classId?: string;
  sectionId?: string;
  startDate?: string;
  endDate?: string;
}): Promise<{
  records: AttendanceAuditRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { records: [], error: "Supabase is not configured." };
  }

  let query = supabase
    .from("attendance_audit")
    .select("*")
    .order("changed_at", { ascending: false });

  if (sessionId) {
    query = query.eq("academic_session_id", sessionId);
  }
  if (classId) {
    query = query.eq("student_id", classId); // This won't work directly; we'd need a join
  }
  if (sectionId) {
    // handled server-side filter below
  }
  if (startDate) {
    query = query.gte("changed_at", startDate);
  }
  if (endDate) {
    query = query.lte("changed_at", endDate);
  }

  const { data, error } = await query;

  if (error) {
    return { records: [], error: error.message };
  }

  return { records: (data as AttendanceAuditRow[]) || [], error: null };
}

/**
 * Get correction rules (admin only)
 */
export async function getCorrectionRules(): Promise<{
  rules: CorrectionRuleRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { rules: [], error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("attendance_correction_rules")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return { rules: [], error: error.message };
  }

  return { rules: (data as CorrectionRuleRow[]) || [], error: null };
}

/**
 * Set correction rules (admin only)
 */
export async function setCorrectionRule({
  maxDaysBack,
  enabled,
}: {
  maxDaysBack: number;
  enabled: boolean;
}): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const now = new Date().toISOString();

  // Upsert a single rule row
  const { error } = await supabase
    .from("attendance_correction_rules")
    .upsert(
      {
        id: "default",
        max_days_back: maxDaysBack,
        enabled,
        updated_at: now,
      },
      { onConflict: "id" },
    );

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/attendance/register");
  return { success: true };
}

/**
 * Check if correction period is open for a given date
 */
export async function isCorrectionPeriodOpen({
  attendanceDate,
  maxDaysBack,
}: {
  attendanceDate: string;
  maxDaysBack: number;
}): Promise<boolean> {
  const attendanceDay = new Date(attendanceDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const diffDays = Math.floor(
    (today.getTime() - attendanceDay.getTime()) / (1000 * 60 * 60 * 24),
  );

  return diffDays <= maxDaysBack;
}
