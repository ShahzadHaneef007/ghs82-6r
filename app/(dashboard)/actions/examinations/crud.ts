"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface ExaminationRow {
  id: string;
  title: string;
  examination_type: "FIRST_TERM" | "MID_TERM" | "SECOND_TERM" | "FINAL_TERM" | "MONTHLY_TEST" | "ANNUAL_EXAMINATION" | "OTHER";
  academic_session_id: string;
  start_date: string | null;
  end_date: string | null;
  status: "DRAFT" | "PUBLISHED" | "CLOSED";
  created_by: string | null;
  created_at: string;
  updated_at: string;
  session_name?: string | null;
  class_count?: number;
  subject_count?: number;
}

export interface ExaminationClassRow {
  id: string;
  examination_id: string;
  class_id: string;
  class_name?: string | null;
  section_id: string;
  section_name?: string | null;
  created_at: string;
}

export interface ExaminationSubjectRow {
  id: string;
  examination_id: string;
  class_id: string;
  class_name?: string | null;
  section_id: string;
  section_name?: string | null;
  subject_id: string;
  subject_name?: string | null;
  maximum_marks: number;
  passing_marks: number;
  created_at: string;
}

export interface ExaminationWithDetails extends ExaminationRow {
  classes: ExaminationClassRow[];
  subjects: ExaminationSubjectRow[];
}

interface ExaminationRowWithRelations {
  id: string;
  title: string;
  examination_type: string;
  academic_session_id: string;
  start_date: string | null;
  end_date: string | null;
  status: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  academic_sessions?: { name: string | null } | null;
  _count?: { classes: number; subjects: number };
}

interface ExaminationClassesWithRelations {
  id: string;
  examination_id: string;
  class_id: string;
  section_id: string;
  classes?: { name: string | null } | null;
  sections?: { name: string | null } | null;
  created_at: string;
}

interface ExaminationSubjectsWithRelations {
  id: string;
  examination_id: string;
  class_id: string;
  section_id: string;
  classes?: { name: string | null } | null;
  sections?: { name: string | null } | null;
  subject_id: string;
  subjects?: { name: string | null } | null;
  maximum_marks: number;
  passing_marks: number;
  created_at: string;
}

export interface CreateExaminationInput {
  title: string;
  examination_type: ExaminationRow["examination_type"];
  academic_session_id: string;
  start_date: string;
  end_date: string;
  classes: Array<{
    class_id: string;
    section_id: string;
  }>;
  subjects: Array<{
    class_id: string;
    section_id: string;
    subject_id: string;
    maximum_marks: number;
    passing_marks: number;
  }>;
}

export interface UpdateExaminationInput {
  id: string;
  title?: string;
  examination_type?: ExaminationRow["examination_type"];
  academic_session_id?: string;
  start_date?: string;
  end_date?: string;
  status?: "DRAFT" | "PUBLISHED" | "CLOSED";
}

export interface UpdateExaminationClassesInput {
  examination_id: string;
  classes: Array<{
    class_id: string;
    section_id: string;
  }>;
}

export interface UpdateExaminationSubjectsInput {
  examination_id: string;
  subjects: Array<{
    class_id: string;
    section_id: string;
    subject_id: string;
    maximum_marks: number;
    passing_marks: number;
  }>;
}

/**
 * List examinations with optional filters
 */
export async function listExaminations({
  sessionId,
  status,
  examinationType,
}: {
  sessionId?: string;
  status?: "DRAFT" | "PUBLISHED" | "CLOSED";
  examinationType?: ExaminationRow["examination_type"];
}): Promise<{
  examinations: ExaminationRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { examinations: [], error: "Supabase is not configured." };
  }

  let query = supabase
    .from("examinations")
    .select(
      `
      *,
      academic_sessions!examinations_academic_session_id_fkey (name)
    `,
    )
    .order("created_at", { ascending: false });

  if (sessionId) {
    query = query.eq("academic_session_id", sessionId);
  }
  if (status) {
    query = query.eq("status", status);
  }
  if (examinationType) {
    query = query.eq("examination_type", examinationType);
  }

  const { data, error } = await query;

  if (error) {
    return { examinations: [], error: error.message };
  }

  const examinations = ((data as unknown as ExaminationRowWithRelations[] | null) || []).map(
    (row: ExaminationRowWithRelations) => ({
      id: row.id,
      title: row.title,
      examination_type: row.examination_type as ExaminationRow["examination_type"],
      academic_session_id: row.academic_session_id,
      start_date: row.start_date,
      end_date: row.end_date,
      status: row.status as "DRAFT" | "PUBLISHED" | "CLOSED",
      created_by: row.created_by,
      created_at: row.created_at,
      updated_at: row.updated_at,
      session_name: row.academic_sessions?.name || null,
    }),
  );

  return { examinations, error: null };
}

/**
 * Get a single examination with its classes and subjects
 */
export async function getExaminationById(
  id: string,
): Promise<{
  examination: ExaminationWithDetails | null;
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { examination: null, error: "Supabase is not configured." };
  }

  const { data: examData, error: examError } = await supabase
    .from("examinations")
    .select(
      `
      *,
      academic_sessions!examinations_academic_session_id_fkey (name)
    `,
    )
    .eq("id", id)
    .single();

  if (examError || !examData) {
    return { examination: null, error: examError?.message || "Examination not found." };
  }

  const { data: classesData, error: classesError } = await supabase
    .from("examination_classes")
    .select(
      `
      *,
      classes!examination_classes_class_id_fkey (name),
      sections!examination_classes_section_id_fkey (name)
    `,
    )
    .eq("examination_id", id)
    .order("created_at", { ascending: true });

  if (classesError) {
    return { examination: null, error: classesError.message };
  }

  const { data: subjectsData, error: subjectsError } = await supabase
    .from("examination_subjects")
    .select(
      `
      *,
      classes!examination_subjects_class_id_fkey (name),
      sections!examination_subjects_section_id_fkey (name),
      subjects!examination_subjects_subject_id_fkey (name)
    `,
    )
    .eq("examination_id", id)
    .order("created_at", { ascending: true });

  if (subjectsError) {
    return { examination: null, error: subjectsError.message };
  }

  const exam = examData as unknown as ExaminationRowWithRelations;
  const classesRows = (classesData as unknown as ExaminationClassesWithRelations[] | null) || [];
  const subjectsRows = (subjectsData as unknown as ExaminationSubjectsWithRelations[] | null) || [];

  const examination: ExaminationWithDetails = {
    id: exam.id,
    title: exam.title,
    examination_type: exam.examination_type as ExaminationRow["examination_type"],
    academic_session_id: exam.academic_session_id,
    start_date: exam.start_date,
    end_date: exam.end_date,
    status: exam.status as "DRAFT" | "PUBLISHED" | "CLOSED",
    created_by: exam.created_by,
    created_at: exam.created_at,
    updated_at: exam.updated_at,
    session_name: exam.academic_sessions?.name || null,
    classes: classesRows.map((row) => ({
      id: row.id,
      examination_id: row.examination_id,
      class_id: row.class_id,
      class_name: row.classes?.name || null,
      section_id: row.section_id,
      section_name: row.sections?.name || null,
      created_at: row.created_at,
    })),
    subjects: subjectsRows.map((row) => ({
      id: row.id,
      examination_id: row.examination_id,
      class_id: row.class_id,
      class_name: row.classes?.name || null,
      section_id: row.section_id,
      section_name: row.sections?.name || null,
      subject_id: row.subject_id,
      subject_name: row.subjects?.name || null,
      maximum_marks: row.maximum_marks,
      passing_marks: row.passing_marks,
      created_at: row.created_at,
    })),
  };

  return { examination, error: null };
}

async function validateClassSections(
  classes: Array<{ class_id: string; section_id: string }>,
): Promise<string | null> {
  if (classes.length === 0) return null;

  const supabase = createClient();
  if (!supabase) return "Supabase is not configured.";

  const sectionIds = Array.from(new Set(classes.map((c) => c.section_id)));
  const { data, error } = await supabase
    .from("sections")
    .select("id, class_id")
    .in("id", sectionIds);

  if (error) return error.message;

  const sectionClassMap = new Map<string, string>();
  for (const row of (data || []) as Array<{ id: string; class_id: string }>) {
    sectionClassMap.set(row.id, row.class_id);
  }

  for (const cls of classes) {
    if (!sectionClassMap.has(cls.section_id)) {
      return `Section ${cls.section_id} was not found.`;
    }
    if (sectionClassMap.get(cls.section_id) !== cls.class_id) {
      return `Section ${cls.section_id} does not belong to class ${cls.class_id}.`;
    }
  }

  return null;
}

async function validateClassSubjects(
  subjects: Array<{ class_id: string; subject_id: string }>,
  academicSessionId: string,
): Promise<string | null> {
  if (subjects.length === 0) return null;

  const supabase = createClient();
  if (!supabase) return "Supabase is not configured.";

  const pairs = Array.from(
    new Set(subjects.map((s) => `${s.class_id}:${s.subject_id}`)),
  );

  const { data, error } = await supabase
    .from("class_subjects")
    .select("class_id, subject_id")
    .eq("academic_session_id", academicSessionId);

  if (error) return error.message;

  const configured = new Set<string>();
  for (const row of (data || []) as Array<{ class_id: string; subject_id: string }>) {
    configured.add(`${row.class_id}:${row.subject_id}`);
  }

  // Also allow subjects that have student-specific assignments in this session
  const { data: studentSubjectData } = await supabase
    .from("student_subject_assignments")
    .select("student_id, subject_id")
    .eq("academic_session_id", academicSessionId)
    .eq("assignment_type", "ADD")
    .eq("is_active", true);

  if (studentSubjectData) {
    // Get student class_ids for these assignments
    const studentIds = Array.from(new Set(studentSubjectData.map((s: { student_id: string }) => s.student_id)));
    if (studentIds.length > 0) {
      const { data: students } = await supabase
        .from("students")
        .select("id, class_id")
        .in("id", studentIds);

      const studentClassMap = new Map<string, string>();
      for (const s of (students || []) as Array<{ id: string; class_id: string }>) {
        studentClassMap.set(s.id, s.class_id);
      }

      for (const ss of studentSubjectData as Array<{ student_id: string; subject_id: string }>) {
        const classId = studentClassMap.get(ss.student_id);
        if (classId) {
          configured.add(`${classId}:${ss.subject_id}`);
        }
      }
    }
  }

  for (const pair of pairs) {
    if (!configured.has(pair)) {
      return `Subject is not configured for the selected class in this academic session (${pair}).`;
    }
  }

  return null;
}

/**
 * Create a new examination with classes and subjects
 */
export async function createExamination(
  input: CreateExaminationInput,
  createdBy: string,
): Promise<{ success: boolean; error?: string; examinationId?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Validate: maximum marks must be greater than zero
  for (const subject of input.subjects) {
    if (subject.maximum_marks <= 0) {
      return {
        success: false,
        error: `Maximum marks must be greater than zero for subject ${subject.subject_id}.`,
      };
    }
    if (subject.passing_marks > subject.maximum_marks) {
      return {
        success: false,
        error: `Passing marks cannot exceed maximum marks for subject ${subject.subject_id}.`,
      };
    }
  }

  // Validate: no duplicate subjects for the same class/section
  const seenSubjectKeys = new Set<string>();
  const classSectionKeys = new Set(
    input.classes.map((cls) => `${cls.class_id}:${cls.section_id}`),
  );
  for (const subject of input.subjects) {
    const key = `${subject.class_id}:${subject.section_id}:${subject.subject_id}`;
    if (seenSubjectKeys.has(key)) {
      return {
        success: false,
        error: `Duplicate subject entry for class ${subject.class_id} section ${subject.section_id} and subject ${subject.subject_id}.`,
      };
    }
    if (!classSectionKeys.has(`${subject.class_id}:${subject.section_id}`)) {
      return {
        success: false,
        error: `Subject ${subject.subject_id} is not assigned to class ${subject.class_id} section ${subject.section_id}.`,
      };
    }
    seenSubjectKeys.add(key);
  }

  // Validate: no duplicate classes
  const seenClassKeys = new Set<string>();
  for (const cls of input.classes) {
    if (!cls.section_id) {
      return {
        success: false,
        error: `Section is required for class ${cls.class_id}.`,
      };
    }
    const key = `${cls.class_id}:${cls.section_id}`;
    if (seenClassKeys.has(key)) {
      return {
        success: false,
        error: `Duplicate class entry for class ${cls.class_id}.`,
      };
    }
    seenClassKeys.add(key);
  }

  const sectionError = await validateClassSections(input.classes);
  if (sectionError) {
    return { success: false, error: sectionError };
  }

  const subjectError = await validateClassSubjects(input.subjects, input.academic_session_id);
  if (subjectError) {
    return { success: false, error: subjectError };
  }

  const now = new Date().toISOString();

  // Create the examination
  const { data: examData, error: examError } = await supabase
    .from("examinations")
    .insert({
      title: input.title,
      examination_type: input.examination_type,
      academic_session_id: input.academic_session_id,
      start_date: input.start_date,
      end_date: input.end_date,
      status: "DRAFT",
      created_by: createdBy,
      created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();

  if (examError || !examData) {
    return { success: false, error: examError?.message || "Failed to create examination." };
  }

  const examinationId = examData.id;

  // Insert examination classes
  if (input.classes.length > 0) {
    const { error: classesError } = await supabase.from("examination_classes").insert(
      input.classes.map((cls) => ({
        examination_id: examinationId,
        class_id: cls.class_id,
        section_id: cls.section_id,
        created_at: now,
      })),
    );

    if (classesError) {
      return { success: false, error: classesError.message };
    }
  }

  // Insert examination subjects
  if (input.subjects.length > 0) {
    const { error: subjectsError } = await supabase.from("examination_subjects").insert(
      input.subjects.map((subj) => ({
        examination_id: examinationId,
        class_id: subj.class_id,
        section_id: subj.section_id,
        subject_id: subj.subject_id,
        maximum_marks: subj.maximum_marks,
        passing_marks: subj.passing_marks,
        created_at: now,
      })),
    );

    if (subjectsError) {
      return { success: false, error: subjectsError.message };
    }
  }

  revalidatePath("/examinations");
  return { success: true, examinationId };
}

/**
 * Update examination details
 */
export async function updateExamination(
  input: UpdateExaminationInput,
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Get existing examination to check status
  const { data: existing, error: fetchError } = await supabase
    .from("examinations")
    .select("id, status, title")
    .eq("id", input.id)
    .single();

  if (fetchError || !existing) {
    return { success: false, error: "Examination not found." };
  }

  // If published, only allow closing (controlled changes)
  if (existing.status === "PUBLISHED" && input.status !== "CLOSED") {
    return {
      success: false,
      error: "Published examinations can only be closed. Changes to published examinations are controlled.",
    };
  }

  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.title !== undefined) updateData.title = input.title;
  if (input.examination_type !== undefined) updateData.examination_type = input.examination_type;
  if (input.academic_session_id !== undefined) updateData.academic_session_id = input.academic_session_id;
  if (input.start_date !== undefined) updateData.start_date = input.start_date;
  if (input.end_date !== undefined) updateData.end_date = input.end_date;
  if (input.status !== undefined) updateData.status = input.status;

  const { error } = await supabase.from("examinations").update(updateData).eq("id", input.id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/examinations");
  revalidatePath(`/examinations/${input.id}`);
  return { success: true };
}

/**
 * Publish an examination
 */
export async function publishExamination(
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return updateExamination({ id, status: "PUBLISHED" });
}

/**
 * Close an examination
 */
export async function closeExamination(
  id: string,
): Promise<{ success: boolean; error?: string }> {
  return updateExamination({ id, status: "CLOSED" });
}

/**
 * Delete an examination (only if DRAFT)
 */
export async function deleteExaminationSubject(
  id: string,
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();
  if (!supabase) return { success: false, error: "Supabase is not configured." };

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "Authentication required." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profile?.role !== "ADMIN") {
    return { success: false, error: "Admin access required." };
  }

  const { error: marksError } = await supabase
    .from("marks")
    .delete()
    .eq("examination_subject_id", id);
  if (marksError) return { success: false, error: marksError.message };

  const { error } = await supabase
    .from("examination_subjects")
    .delete()
    .eq("id", id);
  if (error) return { success: false, error: error.message };

  revalidatePath("/examinations/approval");
  revalidatePath("/examinations/my");
  return { success: true };
}

/**
 * Delete an examination (only if DRAFT)
 */
export async function deleteExamination(
  id: string,
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Only allow deletion of draft examinations
  const { data: existing, error: fetchError } = await supabase
    .from("examinations")
    .select("id, status")
    .eq("id", id)
    .single();

  if (fetchError || !existing) {
    return { success: false, error: "Examination not found." };
  }

  if (existing.status !== "DRAFT") {
    return {
      success: false,
      error: "Only draft examinations can be deleted. Published or closed examinations must remain for historical records.",
    };
  }

  const { error } = await supabase.from("examinations").delete().eq("id", id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/examinations");
  return { success: true };
}

/**
 * Update participating classes for an examination
 */
export async function updateExaminationClasses(
  input: UpdateExaminationClassesInput,
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Validate: no duplicate classes
  const seenClassKeys = new Set<string>();
  for (const cls of input.classes) {
    if (!cls.section_id) {
      return {
        success: false,
        error: `Section is required for class ${cls.class_id}.`,
      };
    }
    const key = `${cls.class_id}:${cls.section_id}`;
    if (seenClassKeys.has(key)) {
      return {
        success: false,
        error: `Duplicate class entry for class ${cls.class_id}.`,
      };
    }
    seenClassKeys.add(key);
  }

  const sectionError = await validateClassSections(input.classes);
  if (sectionError) {
    return { success: false, error: sectionError };
  }

  const now = new Date().toISOString();

  // Delete existing classes
  const { error: deleteError } = await supabase
    .from("examination_classes")
    .delete()
    .eq("examination_id", input.examination_id);

  if (deleteError) {
    return { success: false, error: deleteError.message };
  }

  // Insert new classes
  if (input.classes.length > 0) {
    const { error: insertError } = await supabase.from("examination_classes").insert(
      input.classes.map((cls) => ({
        examination_id: input.examination_id,
        class_id: cls.class_id,
        section_id: cls.section_id,
        created_at: now,
      })),
    );

    if (insertError) {
      return { success: false, error: insertError.message };
    }
  }

  revalidatePath("/examinations");
  revalidatePath(`/examinations/${input.examination_id}`);
  return { success: true };
}

/**
 * Update subjects for an examination
 */
export async function updateExaminationSubjects(
  input: UpdateExaminationSubjectsInput,
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Validate: maximum marks must be greater than zero
  for (const subject of input.subjects) {
    if (subject.maximum_marks <= 0) {
      return {
        success: false,
        error: `Maximum marks must be greater than zero for subject ${subject.subject_id}.`,
      };
    }
    if (subject.passing_marks > subject.maximum_marks) {
      return {
        success: false,
        error: `Passing marks cannot exceed maximum marks for subject ${subject.subject_id}.`,
      };
    }
  }

  // Validate: no duplicate subjects for the same class/section
  const seenSubjectKeys = new Set<string>();
  for (const subject of input.subjects) {
    const key = `${subject.class_id}:${subject.section_id}:${subject.subject_id}`;
    if (seenSubjectKeys.has(key)) {
      return {
        success: false,
        error: `Duplicate subject entry for class ${subject.class_id} section ${subject.section_id} and subject ${subject.subject_id}.`,
      };
    }
    seenSubjectKeys.add(key);
  }

  const { data: existingExam } = await supabase
    .from("examinations")
    .select("academic_session_id")
    .eq("id", input.examination_id)
    .single();
  if (!existingExam) {
    return { success: false, error: "Examination not found." };
  }

  const { data: examClasses } = await supabase
    .from("examination_classes")
    .select("class_id, section_id")
    .eq("examination_id", input.examination_id);
  const validClassSections = new Set(
    (examClasses || []).map(
      (row) => `${String(row.class_id)}:${String(row.section_id)}`,
    ),
  );
  for (const subject of input.subjects) {
    if (!validClassSections.has(`${subject.class_id}:${subject.section_id}`)) {
      return {
        success: false,
        error: `Subject ${subject.subject_id} is not assigned to class ${subject.class_id} section ${subject.section_id} in this examination.`,
      };
    }
  }

  const subjectError = await validateClassSubjects(
    input.subjects,
    existingExam.academic_session_id,
  );
  if (subjectError) {
    return { success: false, error: subjectError };
  }

  const now = new Date().toISOString();

  // Fetch existing subjects for this examination (preserve IDs so marks,
  // which reference examination_subjects.id with ON DELETE CASCADE, are not lost).
  const { data: existingSubjects } = await supabase
    .from("examination_subjects")
    .select("id, class_id, section_id, subject_id, maximum_marks, passing_marks")
    .eq("examination_id", input.examination_id);

  const existingMap = new Map<string, string>();
  for (const s of (existingSubjects || [])) {
    const r = s as Record<string, unknown>;
    const key = `${String(r.class_id)}:${String(r.section_id)}:${String(r.subject_id)}`;
    existingMap.set(key, String(r.id));
  }

  // Determine which existing subjects are being removed (not present in input).
  const inputKeys = new Set<string>();
  for (const subj of input.subjects) {
    inputKeys.add(`${subj.class_id}:${subj.section_id}:${subj.subject_id}`);
  }
  const toRemove = [...existingMap.keys()].filter((k) => !inputKeys.has(k));

  // Safety: never delete a subject that already has marks entered (cascade would
  // wipe all marks for that subject). Require marks to be cleared first.
  if (toRemove.length > 0) {
    const removeIds = toRemove.map((k) => existingMap.get(k)!);
    const { data: marksOnRemoved } = await supabase
      .from("marks")
      .select("id")
      .in("examination_subject_id", removeIds);
    if (marksOnRemoved && marksOnRemoved.length > 0) {
      return {
        success: false,
        error: "Cannot remove subjects that already have marks entered. Clear the marks first.",
      };
    }
  }

  // Delete only removed subjects (safe: verified no marks on them above).
  if (toRemove.length > 0) {
    const removeIds = toRemove.map((k) => existingMap.get(k)!);
    const { error: deleteError } = await supabase
      .from("examination_subjects")
      .delete()
      .in("id", removeIds);
    if (deleteError) {
      return { success: false, error: deleteError.message };
    }
  }

  // Update existing subjects in place (preserve IDs → marks unaffected) or insert new ones.
  for (const subj of input.subjects) {
    const key = `${subj.class_id}:${subj.section_id}:${subj.subject_id}`;
    const existingId = existingMap.get(key);
    if (existingId) {
      const { error: updateError } = await supabase
        .from("examination_subjects")
        .update({ maximum_marks: subj.maximum_marks, passing_marks: subj.passing_marks })
        .eq("id", existingId);
      if (updateError) {
        return { success: false, error: updateError.message };
      }
    } else {
      const { error: insertError } = await supabase.from("examination_subjects").insert({
        examination_id: input.examination_id,
        class_id: subj.class_id,
        section_id: subj.section_id,
        subject_id: subj.subject_id,
        maximum_marks: subj.maximum_marks,
        passing_marks: subj.passing_marks,
        created_at: now,
      });
      if (insertError) {
        return { success: false, error: insertError.message };
      }
    }
  }

  revalidatePath("/examinations");
  revalidatePath(`/examinations/${input.examination_id}`);
  return { success: true };
}

/**
 * Get examinations for a teacher's assigned classes and subjects.
 * Only examinations whose session, class and section match one of the
 * teacher's active assignments are returned.
 */
export async function getTeacherExaminations({
  sessionId,
}: {
  sessionId?: string;
}): Promise<{
  examinations: ExaminationRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { examinations: [], error: "Supabase is not configured." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", (await supabase.auth.getUser()).data.user?.id)
    .single();

  if (!profile || profile.role !== "TEACHER") {
    // Non-teachers: list all examinations (admin path).
    let query = supabase
      .from("examinations")
      .select(
        `
        *,
        academic_sessions!examinations_academic_session_id_fkey (name)
      `,
      )
      .order("created_at", { ascending: false });
    if (sessionId) {
      query = query.eq("academic_session_id", sessionId);
    }
    const { data, error } = await query;
    if (error) {
      return { examinations: [], error: error.message };
    }
    const examinations = ((data as unknown as ExaminationRowWithRelations[] | null) || []).map(
      (row: ExaminationRowWithRelations) => ({
        id: row.id,
        title: row.title,
        examination_type: row.examination_type as ExaminationRow["examination_type"],
        academic_session_id: row.academic_session_id,
        start_date: row.start_date,
        end_date: row.end_date,
        status: row.status as "DRAFT" | "PUBLISHED" | "CLOSED",
        created_by: row.created_by,
        created_at: row.created_at,
        updated_at: row.updated_at,
        session_name: row.academic_sessions?.name || null,
      }),
    );
    return { examinations, error: null };
  }

  const teacherId = profile.id;

  type RawRow = Record<string, unknown>;
  function rstr(row: RawRow | null, key: string): string | null {
    if (!row) return null;
    const v = row[key];
    return typeof v === "string" ? v : null;
  }

  const { data: classesData, error: classesError } = await supabase
    .from("examination_classes")
    .select(
      `
      examination_id,
      class_id,
      section_id,
      examinations!examination_classes_examination_id_fkey (
        id,
        title,
        examination_type,
        academic_session_id,
        status,
        start_date,
        end_date,
        created_by,
        created_at,
        updated_at,
        academic_sessions!examinations_academic_session_id_fkey (name)
      )
    `,
    )
    .order("created_at", { ascending: true });

  if (classesError) {
    return { examinations: [], error: classesError.message };
  }

  const { data: assignments } = await supabase
    .from("teacher_assignments")
    .select("class_id, section_id, subject_id, academic_session_id")
    .eq("teacher_id", teacherId);

  if (!assignments) {
    return { examinations: [], error: null };
  }

  const assignmentKeys = new Set(
    assignments.map((a) => `${a.class_id}:${a.section_id}:${a.academic_session_id}`),
  );

  const seen = new Set<string>();
  const examinations: ExaminationRow[] = [];
  for (const row of (classesData as RawRow[] | null) || []) {
    if (!row) continue;
    const exam = row.examinations as RawRow[] | null;
    const examRow = (exam && exam.length > 0 ? exam[0] : null) as RawRow | null;
    if (!examRow) continue;
    const key = `${rstr(row, "class_id")}:${rstr(row, "section_id")}:${rstr(examRow, "academic_session_id")}`;
    if (!assignmentKeys.has(key)) continue;
    if (sessionId && rstr(examRow, "academic_session_id") !== sessionId) continue;
    if (seen.has(rstr(examRow, "id") || "")) continue;
    seen.add(rstr(examRow, "id") || "");
    examinations.push({
      id: rstr(examRow, "id") || "",
      title: rstr(examRow, "title") || "",
      examination_type: (rstr(examRow, "examination_type") || "OTHER") as ExaminationRow["examination_type"],
      academic_session_id: rstr(examRow, "academic_session_id") || "",
      start_date: rstr(examRow, "start_date"),
      end_date: rstr(examRow, "end_date"),
      status: (rstr(examRow, "status") || "DRAFT") as "DRAFT" | "PUBLISHED" | "CLOSED",
      created_by: rstr(examRow, "created_by"),
      created_at: rstr(examRow, "created_at") || "",
      updated_at: rstr(examRow, "updated_at") || "",
      session_name: (() => {
        const sessions = examRow.academic_sessions as RawRow | null;
        return rstr(sessions, "name");
      })(),
    });
  }

  examinations.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
  return { examinations, error: null };
}
