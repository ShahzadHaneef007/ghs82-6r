"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminId } from "@/lib/auth/check-admin";
import { revalidatePath } from "next/cache";

export interface MatrixStudent {
  id: string;
  first_name: string | null;
  last_name: string | null;
  father_name: string | null;
  class_id: string;
  class_name: string | null;
  section_id: string | null;
  section_name: string | null;
  subjects: Array<{
    id: string;
    name: string | null;
    checked: boolean;
    source: "class" | "student";
  }>;
  availableSubjects: Array<{ id: string; name: string | null }>;
}

export async function getStudentSubjectMatrix({
  classId,
  sectionId,
  academicSessionId,
}: {
  classId: string;
  sectionId?: string | null;
  academicSessionId: string;
}): Promise<{ students: MatrixStudent[]; error: string | null }> {
  const supabase = createClient();
  if (!supabase) {
    return { students: [], error: "Supabase is not configured." };
  }

  // Fetch active students in this class-section-session
  let studentQuery = supabase
    .from("students")
    .select("id, first_name, last_name, father_name, class_id, section_id")
    .eq("class_id", classId)
    .eq("academic_session_id", academicSessionId)
    .eq("status", "ACTIVE")
    .order("first_name");

  if (sectionId) {
    studentQuery = studentQuery.eq("section_id", sectionId);
  }

  const { data: studentsData, error: studentError } = await studentQuery;
  if (studentError) {
    return { students: [], error: studentError.message };
  }

  const students = (studentsData || []) as Array<Record<string, unknown>>;
  const studentIds = students.map((s) => String(s.id));

  // Fetch classes and sections separately to avoid ambiguous FK embeds
  const { data: classesData } = await supabase
    .from("classes")
    .select("id, name")
    .eq("id", classId);

  const className = ((classesData || [])[0] as Record<string, unknown> | undefined)?.name as string | null;

  const sectionIdFilter = sectionId || "";
  const { data: sectionsData } = await supabase
    .from("sections")
    .select("id, name")
    .eq("id", sectionIdFilter);

  const sectionNames = new Map<string, string | null>();
  for (const sec of (sectionsData || []) as Array<Record<string, unknown>>) {
    sectionNames.set(String(sec.id), sec.name as string | null);
  }

  // Fetch class subjects
  const { data: classSubjectsData } = await supabase
    .from("class_subjects")
    .select("subject_id, subjects (name)")
    .eq("class_id", classId)
    .eq("academic_session_id", academicSessionId);

  const classSubjectMap = new Map<string, string | null>();
  for (const cs of (classSubjectsData || []) as Array<Record<string, unknown>>) {
    const subjectId = cs.subject_id as string;
    const subjectsRel = cs.subjects as Record<string, unknown> | null;
    classSubjectMap.set(subjectId, (subjectsRel?.name as string | null) || null);
  }

  // Fetch student-specific ADD/EXCLUDE assignments (active)
  let studentAssignments: Array<Record<string, unknown>> = [];
  if (studentIds.length > 0) {
    const { data } = await supabase
      .from("student_subject_assignments")
      .select("student_id, subject_id, assignment_type, is_active, subjects (name)")
      .eq("academic_session_id", academicSessionId)
      .eq("is_active", true)
      .in("student_id", studentIds);
    studentAssignments = (data || []) as Array<Record<string, unknown>>;
  }

  // Fetch all subjects for the "register" menu
  const { data: allSubjectsData } = await supabase
    .from("subjects")
    .select("id, name")
    .eq("archived", false)
    .order("name");

  const allSubjects = ((allSubjectsData || []) as Array<{ id: string; name: string | null }>).map(
    (s) => ({ id: s.id, name: s.name }),
  );

  // Build matrix
    const matrixStudents: MatrixStudent[] = students.map((s) => {
    const studentId = String(s.id);

    // Gather this student's assignments
    const studentAssigns = studentAssignments.filter(
      (a) => String(a.student_id) === studentId,
    );
    const excludedSet = new Set(
      studentAssigns
        .filter((a) => a.assignment_type === "EXCLUDE")
        .map((a) => String(a.subject_id)),
    );
    const addedSet = new Set(
      studentAssigns
        .filter((a) => a.assignment_type === "ADD")
        .map((a) => String(a.subject_id)),
    );

    // Build subject list - ALL class subjects shown as checkboxes.
    // Excluded subjects appear as unchecked so the user can re-check them.
    const subjects = Array.from(classSubjectMap.keys()).map((sid) => {
      const isExcluded = excludedSet.has(sid);
      const isAdded = addedSet.has(sid);
      const classSubjectName = classSubjectMap.get(sid);
      const fallbackName = allSubjects.find((sub) => sub.id === sid)?.name || null;
      return {
        id: sid,
        name: classSubjectName || fallbackName,
        checked: !isExcluded, // excluded subjects show as unchecked
        source: isAdded ? ("student" as const) : ("class" as const),
      };
    });

    // Add student-added subjects that aren't already class subjects
    for (const sid of addedSet) {
      if (!classSubjectMap.has(sid)) {
        const addedSubject = studentAssigns.find(
          (a) => String(a.subject_id) === sid && a.assignment_type === "ADD",
        );
        const addedSubjectsRel = addedSubject?.subjects as Record<string, unknown> | null;
        const name = (addedSubjectsRel?.name as string | null) ||
          allSubjects.find((sub) => sub.id === sid)?.name || null;
        subjects.push({
          id: sid,
          name,
          checked: true,
          source: "student" as const,
        });
      }
    }

    // Available subjects = subjects not yet assigned to this student at all
    const assignedIds = new Set(subjects.map((s) => s.id));
    const availableSubjects = allSubjects.filter((sub) => !assignedIds.has(sub.id));

    return {
      id: studentId,
      first_name: (s.first_name as string | null) || null,
      last_name: (s.last_name as string | null) || null,
      father_name: (s.father_name as string | null) || null,
      class_id: String(s.class_id),
      class_name: className,
      section_id: s.section_id ? String(s.section_id) : null,
      section_name: s.section_id ? sectionNames.get(String(s.section_id)) ?? null : null,
      subjects,
      availableSubjects,
    };
  });

  return { students: matrixStudents, error: null };
}

export async function saveStudentSubjectMatrix({
  studentId,
  academicSessionId,
  excludedSubjectIds,
  addedSubjectIds,
}: {
  studentId: string;
  academicSessionId: string;
  excludedSubjectIds: string[];
  addedSubjectIds: string[];
}): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can save student subject assignments." };
  }

  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Deactivate existing active assignments for excluded subjects
  // (set is_active=false, effective_end_date=now)
  const now = new Date().toISOString();

  // Handle exclusions: create or reactivate EXCLUDE assignments
  for (const subjectId of excludedSubjectIds) {
    // Check if there's an existing active EXCLUDE
    const { data: existing } = await supabase
      .from("student_subject_assignments")
      .select("id")
      .eq("student_id", studentId)
      .eq("subject_id", subjectId)
      .eq("academic_session_id", academicSessionId)
      .eq("assignment_type", "EXCLUDE")
      .eq("is_active", true)
      .maybeSingle();

    if (!existing) {
      // Check if there's an inactive one to reactivate
      const { data: inactive } = await supabase
        .from("student_subject_assignments")
        .select("id")
        .eq("student_id", studentId)
        .eq("subject_id", subjectId)
        .eq("academic_session_id", academicSessionId)
        .eq("assignment_type", "EXCLUDE")
        .eq("is_active", false)
        .maybeSingle();

      if (inactive) {
        await supabase
          .from("student_subject_assignments")
          .update({ is_active: true, effective_end_date: null })
          .eq("id", inactive.id);
      } else {
        await supabase.from("student_subject_assignments").insert({
          student_id: studentId,
          subject_id: subjectId,
          academic_session_id: academicSessionId,
          assignment_type: "EXCLUDE",
          assigned_by: adminId,
          change_reason: "Excluded via matrix",
        });
      }
    }

    // Deactivate any active ADD for this subject (it's now excluded)
    await supabase
      .from("student_subject_assignments")
      .update({ is_active: false, effective_end_date: now })
      .eq("student_id", studentId)
      .eq("subject_id", subjectId)
      .eq("academic_session_id", academicSessionId)
      .eq("assignment_type", "ADD")
      .eq("is_active", true);
  }

  // Handle additions: create ADD assignments
  for (const subjectId of addedSubjectIds) {
    // Check for existing active ADD
    const { data: existing } = await supabase
      .from("student_subject_assignments")
      .select("id")
      .eq("student_id", studentId)
      .eq("subject_id", subjectId)
      .eq("academic_session_id", academicSessionId)
      .eq("assignment_type", "ADD")
      .eq("is_active", true)
      .maybeSingle();

    if (!existing) {
      // Check for inactive ADD to reactivate
      const { data: inactive } = await supabase
        .from("student_subject_assignments")
        .select("id")
        .eq("student_id", studentId)
        .eq("subject_id", subjectId)
        .eq("academic_session_id", academicSessionId)
        .eq("assignment_type", "ADD")
        .eq("is_active", false)
        .maybeSingle();

      if (inactive) {
        await supabase
          .from("student_subject_assignments")
          .update({ is_active: true, effective_end_date: null })
          .eq("id", inactive.id);
      } else {
        await supabase.from("student_subject_assignments").insert({
          student_id: studentId,
          subject_id: subjectId,
          academic_session_id: academicSessionId,
          assignment_type: "ADD",
          assigned_by: adminId,
          change_reason: "Added via matrix",
        });
      }
    }

    // Deactivate any active EXCLUDE for this subject (it's now added)
    await supabase
      .from("student_subject_assignments")
      .update({ is_active: false, effective_end_date: now })
      .eq("student_id", studentId)
      .eq("subject_id", subjectId)
      .eq("academic_session_id", academicSessionId)
      .eq("assignment_type", "EXCLUDE")
      .eq("is_active", true);
  }

  // Handle re-checking previously excluded subjects (remove exclusion)
  // This is handled by: if a subject is in effective set and checked, ensure no active EXCLUDE
  // We'll do this for all subjects not in excludedSubjectIds
  // Actually, this is already handled above - if a subject isn't in excludedSubjectIds,
  // we don't create/reactivate EXCLUDE. But existing EXCLUDEs need to be deactivated.
  // Let's deactivate EXCLUDEs for subjects that are checked (not in excludedSubjectIds)
  // We'll do this by getting all current active EXCLUDEs and deactivating those not in excludedSubjectIds
  const { data: activeExcludes } = await supabase
    .from("student_subject_assignments")
    .select("id, subject_id")
    .eq("student_id", studentId)
    .eq("academic_session_id", academicSessionId)
    .eq("assignment_type", "EXCLUDE")
    .eq("is_active", true);

  for (const ex of (activeExcludes || []) as Array<Record<string, unknown>>) {
    if (!excludedSubjectIds.includes(String(ex.subject_id))) {
      await supabase
        .from("student_subject_assignments")
        .update({ is_active: false, effective_end_date: now })
        .eq("id", String(ex.id));
    }
  }

  // Similarly, deactivate ADDs for subjects not in addedSubjectIds
  // (but keep class subjects - they're not ADDs, they're inherent)
  const { data: activeAdds } = await supabase
    .from("student_subject_assignments")
    .select("id, subject_id")
    .eq("student_id", studentId)
    .eq("academic_session_id", academicSessionId)
    .eq("assignment_type", "ADD")
    .eq("is_active", true);

  for (const ad of (activeAdds || []) as Array<Record<string, unknown>>) {
    if (!addedSubjectIds.includes(String(ad.subject_id))) {
      await supabase
        .from("student_subject_assignments")
        .update({ is_active: false, effective_end_date: now })
        .eq("id", String(ad.id));
    }
  }

  revalidatePath("/student-subjects");
  return { success: true };
}
