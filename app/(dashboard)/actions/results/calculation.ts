"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type {
  CalculationEngineInput,
  CalculationEngineResult,
  CreateGradingConfigInput,
  ExaminationGradeBoundary,
  ExaminationGradingConfig,
  ExaminationResultSnapshot,
  ExaminationStudentResultSnapshot,
  OverallResultStatus,
  ResultOverview,
  StudentOverallCalculation,
  SubjectCalculationResult,
  SubjectResultStatus,
} from "@/types/index";
import {
  evaluateSubject,
  determineOverallStatus,
  calculateGrade,
  applyCompetitionRanking,
  round2,
} from "@/app/(dashboard)/actions/results/engine";

/**
 * List all grading configurations.
 */
export async function getGradingConfigs(): Promise<{
  configs: ExaminationGradingConfig[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { configs: [], error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("examination_grading_config")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return { configs: [], error: error.message };
  }

  return {
    configs: (data || []).map((c) => ({
      id: String(c.id),
      name: String(c.name),
      is_active: Boolean(c.is_active),
      version: Number(c.version),
      created_by: (c.created_by as string | null) || null,
      created_at: String(c.created_at),
    })),
    error: null,
  };
}

/**
 * Get the active grading configuration with its grade boundaries.
 */
export async function getActiveGradingConfig(): Promise<{
  config: ExaminationGradingConfig | null;
  boundaries: ExaminationGradeBoundary[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { config: null, boundaries: [], error: "Supabase is not configured." };
  }

  const { data: configData, error: configError } = await supabase
    .from("examination_grading_config")
    .select("*")
    .eq("is_active", true)
    .order("version", { ascending: false })
    .maybeSingle();

  if (configError) {
    return { config: null, boundaries: [], error: configError.message };
  }

  if (!configData) {
    return { config: null, boundaries: [], error: null };
  }

  const config: ExaminationGradingConfig = {
    id: String(configData.id),
    name: String(configData.name),
    is_active: Boolean(configData.is_active),
    version: Number(configData.version),
    created_by: (configData.created_by as string | null) || null,
    created_at: String(configData.created_at),
  };

  const { data: boundaryData, error: boundaryError } = await supabase
    .from("examination_grade_boundaries")
    .select("*")
    .eq("grading_config_id", config.id)
    .order("min_percentage", { ascending: true });

  if (boundaryError) {
    return { config: null, boundaries: [], error: boundaryError.message };
  }

  const boundaries: ExaminationGradeBoundary[] = (boundaryData || []).map((b) => ({
    id: String(b.id),
    grading_config_id: String(b.grading_config_id),
    grade: String(b.grade),
    min_percentage: Number(b.min_percentage),
    max_percentage: Number(b.max_percentage),
    grade_point: b.grade_point ? Number(b.grade_point) : null,
    is_pass: Boolean(b.is_pass),
    created_at: String(b.created_at),
  }));

  return { config, boundaries, error: null };
}

/**
 * Create a new grading configuration with grade boundaries.
 */
export async function createGradingConfig(
  input: CreateGradingConfigInput,
): Promise<{ success: boolean; error?: string; configId?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Verify ADMIN role
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return { success: false, error: "Authentication required." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authUser.id)
    .single();

  if (!profile || profile.role !== "ADMIN") {
    return { success: false, error: "Only administrators can create grading configurations." };
  }

  // Validate grade boundaries
  if (!input.grade_boundaries || input.grade_boundaries.length === 0) {
    return { success: false, error: "At least one grade boundary is required." };
  }

  // Sort by min_percentage and check for overlaps/gaps
  const sorted = [...input.grade_boundaries].sort((a, b) => a.min_percentage - b.min_percentage);

  for (let i = 0; i < sorted.length; i++) {
    const boundary = sorted[i];
    if (boundary.min_percentage < 0 || boundary.min_percentage > 100) {
      return { success: false, error: `Grade ${boundary.grade}: min_percentage must be between 0 and 100.` };
    }
    if (boundary.max_percentage < 0 || boundary.max_percentage > 100) {
      return { success: false, error: `Grade ${boundary.grade}: max_percentage must be between 0 and 100.` };
    }
    if (boundary.min_percentage > boundary.max_percentage) {
      return { success: false, error: `Grade ${boundary.grade}: min_percentage cannot exceed max_percentage.` };
    }
    if (i > 0) {
      const prev = sorted[i - 1];
      if (boundary.min_percentage <= prev.max_percentage) {
        return {
          success: false,
          error: `Grade ${boundary.grade} overlaps with grade ${prev.grade} at ${boundary.min_percentage}%.`,
        };
      }
    }
  }

  const now = new Date().toISOString();
  const makeActive = input.is_active ?? true;

  // Only one grading configuration may be active (unique index).
  if (makeActive) {
    const { error: deactivateError } = await supabase
      .from("examination_grading_config")
      .update({ is_active: false })
      .eq("is_active", true);
    if (deactivateError) {
      return { success: false, error: deactivateError.message };
    }
  }

  // Create the grading config
  const { data: configData, error: configError } = await supabase
    .from("examination_grading_config")
    .insert({
      name: input.name,
      is_active: makeActive,
      version: input.version ?? 1,
      created_by: authUser.id,
      created_at: now,
    })
    .select("id")
    .single();

  if (configError || !configData) {
    return { success: false, error: configError?.message || "Failed to create grading configuration." };
  }

  const configId = configData.id;

  // Insert grade boundaries
  if (input.grade_boundaries.length > 0) {
    const { error: boundaryError } = await supabase.from("examination_grade_boundaries").insert(
      input.grade_boundaries.map((b) => ({
        grading_config_id: configId,
        grade: b.grade,
        min_percentage: b.min_percentage,
        max_percentage: b.max_percentage,
        grade_point: b.grade_point ?? null,
        is_pass: b.is_pass ?? true,
        created_at: now,
      })),
    );

    if (boundaryError) {
      // No multi-table transaction available: remove the orphaned config.
      await supabase.from("examination_grading_config").delete().eq("id", configId);
      return { success: false, error: boundaryError.message };
    }
  }

  revalidatePath("/examinations/grading");
  return { success: true, configId };
}

/**
 * Centralized result calculation engine.
 * Calculates subject-wise and overall results for all students in an
 * examination + class + section combination.
 *
 * Rules:
 * - Zero is a valid numeric mark.
 * - ABSENT is distinct from zero (result_status = ABSENT, no percentage).
 * - NULL/pending means marks not yet entered (result_status = PENDING, excluded from totals).
 * - A student passes when obtained_marks >= passing_marks.
 * - Overall INCOMPLETE when any required subject mark is pending.
 * - Overall ABSENT_ALL when all subjects are ABSENT.
 * - Overall PASS when all non-absent, non-pending subjects are passed.
 * - Overall FAIL when any non-absent, non-pending subject is failed.
 */
export async function calculateResults({
  examination_id,
  class_id,
  section_id,
  academic_session_id,
  grading_config_id,
}: CalculationEngineInput): Promise<CalculationEngineResult> {
  const supabase = createClient();

  if (!supabase) {
    return {
      snapshot_id: null,
      total_students: 0,
      completed_students: 0,
      incomplete_students: 0,
      passed_students: 0,
      failed_students: 0,
      absent_students: 0,
      average_percentage: null,
      highest_percentage: null,
      lowest_percentage: null,
      student_results: [],
      errors: ["Supabase is not configured."],
    };
  }

  const errors: string[] = [];

  // Authorization: ADMIN always; TEACHER only for an assigned class-section-session.
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return {
      snapshot_id: null,
      total_students: 0,
      completed_students: 0,
      incomplete_students: 0,
      passed_students: 0,
      failed_students: 0,
      absent_students: 0,
      average_percentage: null,
      highest_percentage: null,
      lowest_percentage: null,
      student_results: [],
      errors: ["Authentication required."],
    };
  }

  const { data: callerProfile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authUser.id)
    .single();

  if (!callerProfile) {
    return {
      snapshot_id: null,
      total_students: 0,
      completed_students: 0,
      incomplete_students: 0,
      passed_students: 0,
      failed_students: 0,
      absent_students: 0,
      average_percentage: null,
      highest_percentage: null,
      lowest_percentage: null,
      student_results: [],
      errors: ["Caller profile not found."],
    };
  }

  if (callerProfile.role !== "ADMIN") {
    const { data: teacherAssignment } = await supabase
      .from("teacher_assignments")
      .select("id")
      .eq("teacher_id", authUser.id)
      .eq("class_id", class_id)
      .eq("section_id", section_id)
      .eq("academic_session_id", academic_session_id)
      .eq("status", "ACTIVE")
      .limit(1)
      .maybeSingle();

    if (!teacherAssignment) {
      return {
        snapshot_id: null,
        total_students: 0,
        completed_students: 0,
        incomplete_students: 0,
        passed_students: 0,
        failed_students: 0,
        absent_students: 0,
        average_percentage: null,
        highest_percentage: null,
        lowest_percentage: null,
        student_results: [],
        errors: ["You are not assigned to this class-section and session."],
      };
    }
  }

  // Get the active grading config (or the specified one)
  let boundaries: ExaminationGradeBoundary[] = [];

  if (grading_config_id) {
    const { data: cfgData, error: cfgError } = await supabase
      .from("examination_grading_config")
      .select("*")
      .eq("id", grading_config_id)
      .single();

    if (cfgError || !cfgData) {
      return {
        snapshot_id: null,
        total_students: 0,
        completed_students: 0,
        incomplete_students: 0,
        passed_students: 0,
        failed_students: 0,
        absent_students: 0,
        average_percentage: null,
        highest_percentage: null,
        lowest_percentage: null,
        student_results: [],
        errors: [`Grading config ${grading_config_id} not found: ${cfgError?.message || "not found"}`],
      };
    }

    const { data: bdData, error: bdError } = await supabase
      .from("examination_grade_boundaries")
      .select("*")
      .eq("grading_config_id", grading_config_id)
      .order("min_percentage", { ascending: true });

    if (bdError) {
      return {
        snapshot_id: null,
        total_students: 0,
        completed_students: 0,
        incomplete_students: 0,
        passed_students: 0,
        failed_students: 0,
        absent_students: 0,
        average_percentage: null,
        highest_percentage: null,
        lowest_percentage: null,
        student_results: [],
        errors: [bdError.message],
      };
    }
    boundaries = (bdData || []).map((b) => ({
      id: String(b.id),
      grading_config_id: String(b.grading_config_id),
      grade: String(b.grade),
      min_percentage: Number(b.min_percentage),
      max_percentage: Number(b.max_percentage),
      grade_point: b.grade_point ? Number(b.grade_point) : null,
      is_pass: Boolean(b.is_pass),
      created_at: String(b.created_at),
    }));
  } else {
    const { data: cfgData, error: cfgError } = await supabase
      .from("examination_grading_config")
      .select("*")
      .eq("is_active", true)
      .order("version", { ascending: false })
      .maybeSingle();

    if (cfgError) {
      return {
        snapshot_id: null,
        total_students: 0,
        completed_students: 0,
        incomplete_students: 0,
        passed_students: 0,
        failed_students: 0,
        absent_students: 0,
        average_percentage: null,
        highest_percentage: null,
        lowest_percentage: null,
        student_results: [],
        errors: [cfgError.message],
      };
    }

    if (cfgData) {
      const { data: bdData, error: bdError } = await supabase
        .from("examination_grade_boundaries")
        .select("*")
        .eq("grading_config_id", cfgData.id)
        .order("min_percentage", { ascending: true });

      if (!bdError && bdData) {
        boundaries = (bdData || []).map((b) => ({
          id: String(b.id),
          grading_config_id: String(b.grading_config_id),
          grade: String(b.grade),
          min_percentage: Number(b.min_percentage),
          max_percentage: Number(b.max_percentage),
          grade_point: b.grade_point ? Number(b.grade_point) : null,
          is_pass: Boolean(b.is_pass),
          created_at: String(b.created_at),
        }));
      }
    }
  }

  // Get examination subjects for this examination + class + section
  const { data: examClasses, error: ecError } = await supabase
    .from("examination_classes")
    .select("id, section_id")
    .eq("examination_id", examination_id)
    .eq("class_id", class_id)
    .eq("section_id", section_id)
    .maybeSingle();

  if (ecError || !examClasses) {
    return {
      snapshot_id: null,
      total_students: 0,
      completed_students: 0,
      incomplete_students: 0,
      passed_students: 0,
      failed_students: 0,
      absent_students: 0,
      average_percentage: null,
      highest_percentage: null,
      lowest_percentage: null,
      student_results: [],
      errors: ["Examination class-section not found."],
    };
  }

  const { data: subjects, error: subjectsError } = await supabase
    .from("examination_subjects")
    .select(
      `
      id, class_id, section_id, subject_id, maximum_marks, passing_marks,
      subjects!examination_subjects_subject_id_fkey (name)
    `,
    )
    .eq("examination_id", examination_id)
    .eq("class_id", class_id)
    .eq("section_id", section_id)
    .order("created_at", { ascending: true });

  if (subjectsError) {
    return {
      snapshot_id: null,
      total_students: 0,
      completed_students: 0,
      incomplete_students: 0,
      passed_students: 0,
      failed_students: 0,
      absent_students: 0,
      average_percentage: null,
      highest_percentage: null,
      lowest_percentage: null,
      student_results: [],
      errors: [subjectsError.message],
    };
  }

  const subjectList = (subjects || []) as Array<Record<string, unknown>>;

  if (subjectList.length === 0) {
    return {
      snapshot_id: null,
      total_students: 0,
      completed_students: 0,
      incomplete_students: 0,
      passed_students: 0,
      failed_students: 0,
      absent_students: 0,
      average_percentage: null,
      highest_percentage: null,
      lowest_percentage: null,
      student_results: [],
      errors: ["No subjects configured for this examination and class-section."],
    };
  }

  // Get all active students for this class + section + session
  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select("id, first_name, last_name, roll_number, admission_number")
    .eq("class_id", class_id)
    .eq("section_id", section_id)
    .eq("academic_session_id", academic_session_id)
    .eq("status", "ACTIVE")
    .order("roll_number");

  if (studentsError) {
    return {
      snapshot_id: null,
      total_students: 0,
      completed_students: 0,
      incomplete_students: 0,
      passed_students: 0,
      failed_students: 0,
      absent_students: 0,
      average_percentage: null,
      highest_percentage: null,
      lowest_percentage: null,
      student_results: [],
      errors: [studentsError.message],
    };
  }

  const studentList = (students || []) as Array<Record<string, unknown>>;

  if (studentList.length === 0) {
    return {
      snapshot_id: null,
      total_students: 0,
      completed_students: 0,
      incomplete_students: 0,
      passed_students: 0,
      failed_students: 0,
      absent_students: 0,
      average_percentage: null,
      highest_percentage: null,
      lowest_percentage: null,
      student_results: [],
      errors: [],
    };
  }

   const studentIds = studentList.map((s) => String(s.id));
   const subjectIds = subjectList.map((s) => String(s.id));

   // Fetch student subject assignments for effective subject resolution
   // Effective subjects = class subjects + student ADD - student EXCLUDE
   const { data: classSubjects } = await supabase
     .from("class_subjects")
     .select("subject_id")
     .eq("class_id", class_id)
     .eq("academic_session_id", academic_session_id);

   const classSubjectIds = new Set(
     (classSubjects || []).map((cs) => String((cs as Record<string, unknown>).subject_id))
   );

   const { data: studentAssignments } = await supabase
     .from("student_subject_assignments")
     .select("student_id, subject_id, assignment_type")
     .eq("academic_session_id", academic_session_id)
     .eq("is_active", true)
     .in("student_id", studentIds.length > 0 ? studentIds : ["00000000-0000-0000-0000-000000000000"]);

   // Build map: student_id -> Set of eligible subject_ids
   const studentEligibleSubjects = new Map<string, Set<string>>();
   for (const studentId of studentIds) {
     const eligible = new Set<string>();
     // Start with class subjects
     for (const csId of classSubjectIds) {
       eligible.add(csId);
     }
     studentEligibleSubjects.set(studentId, eligible);
   }

   // Apply student-specific assignments
   (studentAssignments || []).forEach((a) => {
     const r = a as Record<string, unknown>;
     const sid = String(r.student_id);
     const subjectId = String(r.subject_id);
     const assignmentType = String(r.assignment_type);
     const eligible = studentEligibleSubjects.get(sid);
     if (!eligible) return;
     if (assignmentType === "ADD") {
       eligible.add(subjectId);
     } else if (assignmentType === "EXCLUDE") {
       eligible.delete(subjectId);
     }
   });

   // Get all marks for these students and subjects in one query
   const { data: marksData, error: marksError } = await supabase
     .from("marks")
     .select("examination_subject_id, student_id, obtained_marks, is_absent")
     .in("examination_subject_id", subjectIds)
     .in("student_id", studentIds);

  if (marksError) {
    return {
      snapshot_id: null,
      total_students: 0,
      completed_students: 0,
      incomplete_students: 0,
      passed_students: 0,
      failed_students: 0,
      absent_students: 0,
      average_percentage: null,
      highest_percentage: null,
      lowest_percentage: null,
      student_results: [],
      errors: [marksError.message],
    };
  }

  // Build marks lookup: key = subjectId:studentId
  const marksLookup = new Map<string, { obtained_marks: number | null; is_absent: boolean }>();
  (marksData || []).forEach((m) => {
    const mark = m as Record<string, unknown>;
    const key = `${String(mark.examination_subject_id)}:${String(mark.student_id)}`;
    marksLookup.set(key, {
      obtained_marks: mark.obtained_marks as number | null,
      is_absent: Boolean(mark.is_absent),
    });
  });

  // Calculate per-student results
  const studentResults: StudentOverallCalculation[] = [];
  let completedCount = 0;
  let incompleteCount = 0;
  let passedCount = 0;
  let failedCount = 0;
  let absentCount = 0;
  const allPercentages: number[] = [];

  for (const student of studentList) {
    const studentId = String(student.id);
    const subjectResults: SubjectCalculationResult[] = [];
    let totalMaxMarks = 0;
    let totalObtainedMarks = 0;
    let passedSubjects = 0;
    let failedSubjects = 0;
    let absentSubjects = 0;
    let pendingSubjects = 0;

    for (const subject of subjectList) {
      const examinationSubjectId = String(subject.id);
      const masterSubjectId = String(subject.subject_id);

      // Skip subjects the student is not eligible for (effective subjects).
      // Eligibility sets hold master subjects.id values, so compare against
      // examination_subjects.subject_id (not examination_subjects.id).
      const eligible = studentEligibleSubjects.get(studentId);
      if (eligible && !eligible.has(masterSubjectId)) {
        continue;
      }

      const maxMarks = Number(subject.maximum_marks);
      const passingMarks = Number(subject.passing_marks);
      const subjectName = (subject.subjects as Record<string, unknown> | null)?.name
        ? String((subject.subjects as Record<string, unknown>).name)
        : null;

      const key = `${examinationSubjectId}:${studentId}`;
      const mark = marksLookup.get(key);

      const obtainedMarks: number | null = mark ? mark.obtained_marks : null;
      const isAbsent = mark ? mark.is_absent : false;

      const evaluated = evaluateSubject({
        maximum_marks: maxMarks,
        passing_marks: passingMarks,
        obtained_marks: obtainedMarks,
        is_absent: isAbsent,
      });

      if (!evaluated.valid && evaluated.validation_error) {
        errors.push(
          `Student ${studentId}, subject ${subjectName || examinationSubjectId}: ${evaluated.validation_error}`
        );
      }

      if (evaluated.result_status === "ABSENT") {
        absentSubjects++;
        totalMaxMarks += maxMarks;
        // obtained contributes 0
      } else if (evaluated.result_status === "PENDING") {
        pendingSubjects++;
      } else if (evaluated.valid) {
        // Totals accumulate max marks for all entered subjects; ABSENT
        // contributes max marks (obtained 0); PENDING contributes nothing.
        totalMaxMarks += maxMarks;
        totalObtainedMarks += obtainedMarks as number;
        if (evaluated.result_status === "PASS") {
          passedSubjects++;
        } else {
          failedSubjects++;
        }
      } else {
        // Invalid numeric mark (negative / over maximum): counts as a
        // failed subject for status purposes and surfaces in errors[].
        failedSubjects++;
      }

      const { grade, grade_point } = calculateGrade(evaluated.percentage, boundaries);

      subjectResults.push({
        examination_subject_id: examinationSubjectId,
        student_id: studentId,
        subject_name: subjectName,
        maximum_marks: maxMarks,
        passing_marks: passingMarks,
        obtained_marks: obtainedMarks,
        is_absent: isAbsent,
        percentage: evaluated.percentage,
        result_status: evaluated.result_status,
        grade,
        grade_point,
      });
    }

    const totalSubjects = subjectResults.length;
    const overallPercentage =
      totalMaxMarks > 0 ? round2((totalObtainedMarks / totalMaxMarks) * 100) : null;

    const overallResultStatus = determineOverallStatus({
      total_subjects: totalSubjects,
      pending_subjects: pendingSubjects,
      absent_subjects: absentSubjects,
      failed_subjects: failedSubjects,
    });

    if (overallResultStatus === "INCOMPLETE") {
      incompleteCount++;
    } else {
      completedCount++;
      if (overallPercentage !== null) {
        allPercentages.push(overallPercentage);
      }
    }

    if (overallResultStatus === "PASS") passedCount++;
    if (overallResultStatus === "FAIL") failedCount++;
    if (overallResultStatus === "ABSENT_ALL") absentCount++;

    studentResults.push({
      student_id: studentId,
      student_name: `${String(student.first_name || "")} ${String(student.last_name || "")}`.trim() || null,
      roll_number: (student.roll_number as string | null) || null,
      admission_number: (student.admission_number as string | null) || null,
      examination_id,
      class_id,
      section_id,
      academic_session_id,
      total_maximum_marks: totalMaxMarks,
      total_obtained_marks: totalObtainedMarks,
      overall_percentage: overallPercentage,
      total_passed_subjects: passedSubjects,
      total_failed_subjects: failedSubjects,
      total_absent_subjects: absentSubjects,
      total_pending_subjects: pendingSubjects,
      total_subjects: totalSubjects,
      overall_result_status: overallResultStatus,
      rank: null,
      subject_results: subjectResults,
    });
  }

  // Competition ranking (1, 1, 3) within this examination + class + section.
  // INCOMPLETE results and results without a percentage get no rank.
  const ranks = applyCompetitionRanking(studentResults);
  studentResults.forEach((s, i) => {
    s.rank = ranks[i];
  });

  // Calculate aggregate statistics
  const averagePercentage =
    allPercentages.length > 0
      ? allPercentages.reduce((sum, p) => sum + p, 0) / allPercentages.length
      : null;

  const highestPercentage = allPercentages.length > 0 ? Math.max(...allPercentages) : null;
  const lowestPercentage = allPercentages.length > 0 ? Math.min(...allPercentages) : null;

  return {
    snapshot_id: null,
    total_students: studentList.length,
    completed_students: completedCount,
    incomplete_students: incompleteCount,
    passed_students: passedCount,
    failed_students: failedCount,
    absent_students: absentCount,
    average_percentage: averagePercentage ? Math.round(averagePercentage * 100) / 100 : null,
    highest_percentage: highestPercentage ? Math.round(highestPercentage * 100) / 100 : null,
    lowest_percentage: lowestPercentage ? Math.round(lowestPercentage * 100) / 100 : null,
    student_results: studentResults,
    errors,
  };
}

/**
 * Publish calculation results by creating an immutable snapshot.
 * This is called as part of the publication workflow.
 */
export async function publishCalculationResults({
  examination_id,
  class_id,
  section_id,
  academic_session_id,
}: {
  examination_id: string;
  class_id: string;
  section_id: string;
  academic_session_id: string;
}): Promise<{ success: boolean; error?: string; snapshot_id?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Verify ADMIN role
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return { success: false, error: "Authentication required." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authUser.id)
    .single();

  if (!profile || profile.role !== "ADMIN") {
    return { success: false, error: "Only administrators can publish results." };
  }

  // Prerequisite: every examination subject for this examination + class-section
  // must be PUBLISHED (subjects are section-scoped).
  const { data: examSubjects, error: esError } = await supabase
    .from("examination_subjects")
    .select("id, section_id, mark_status")
    .eq("examination_id", examination_id)
    .eq("class_id", class_id)
    .eq("section_id", section_id);

  if (esError) {
    return { success: false, error: esError.message };
  }

  if (!examSubjects || examSubjects.length === 0) {
    return { success: false, error: "No examination subjects found for this examination and class-section." };
  }

  const unpublished = examSubjects.filter(
    (s) => ((s as Record<string, unknown>).mark_status as string | null) !== "PUBLISHED",
  );
  if (unpublished.length > 0) {
    return {
      success: false,
      error: `Cannot publish final results: ${unpublished.length} subject(s) are not yet PUBLISHED. Publish every subject first.`,
    };
  }

  // Prerequisite: an active grading configuration with boundaries must exist.
  const { config, boundaries, error: configError } = await getActiveGradingConfig();
  if (configError) {
    return { success: false, error: configError };
  }
  if (!config || boundaries.length === 0) {
    return {
      success: false,
      error: "Cannot publish final results: no active grading configuration exists. Create one under Examinations > Grading.",
    };
  }

  // First, calculate results (server-side; marks/totals/ranks are never
  // trusted from the client).
  const calculation = await calculateResults({
    examination_id,
    class_id,
    section_id,
    academic_session_id,
  });

  if (calculation.errors.length > 0) {
    return { success: false, error: calculation.errors.join("; ") };
  }

  // Check that no required marks are pending
  if (calculation.incomplete_students > 0) {
    const incomplete = calculation.student_results.filter(
      (s) => s.overall_result_status === "INCOMPLETE",
    );
    const samples = incomplete.slice(0, 10).map((s) => {
      const pendingSubjects = s.subject_results
        .filter((sr) => sr.result_status === "PENDING")
        .map((sr) => sr.subject_name || "subject")
        .join(", ");
      const label = `${s.roll_number ? `Roll ${s.roll_number} ` : ""}${s.student_name || s.student_id}`;
      return pendingSubjects ? `${label} (pending: ${pendingSubjects})` : label;
    });
    const more = incomplete.length > samples.length ? `; and ${incomplete.length - samples.length} more` : "";
    return {
      success: false,
      error: `Cannot publish: ${calculation.incomplete_students} student(s) have incomplete results (pending marks). Examples: ${samples.join("; ")}${more}. Enter marks or mark absent for every pending subject, save, then publish final results again.`,
    };
  }

  if (calculation.total_students === 0) {
    return { success: false, error: "Cannot publish: no active students found for this class-section and session." };
  }

  const now = new Date().toISOString();

  // Create the snapshot
  const { data: snapshotData, error: snapshotError } = await supabase
    .from("examination_result_snapshot")
    .insert({
      examination_id,
      class_id,
      section_id,
      academic_session_id,
      grading_config_id: config.id,
      grading_config_version: config.version,
      calculation_version: "1.0",
      published_by: authUser.id,
      published_at: now,
      total_students: calculation.total_students,
      passed_students: calculation.passed_students,
      failed_students: calculation.failed_students,
      absent_students: calculation.absent_students,
      incomplete_students: calculation.incomplete_students,
      average_percentage: calculation.average_percentage,
      highest_percentage: calculation.highest_percentage,
      lowest_percentage: calculation.lowest_percentage,
    })
    .select("id")
    .single();

  if (snapshotError || !snapshotData) {
    return { success: false, error: snapshotError?.message || "Failed to create result snapshot." };
  }

  const snapshotId = snapshotData.id as string;

  // Snapshots are inserted in sequence (PostgREST has no multi-table
  // transaction); on any failure the snapshot row is deleted and its
  // children cascade-delete, so a failed publication never blocks retry
  // via the UNIQUE (examination, class, section) guard.
  async function cleanupSnapshot() {
    await supabase!.from("examination_result_snapshot").delete().eq("id", snapshotId);
  }

  // All calculated students enter the snapshot, including ABSENT_ALL
  // (rank is null for them). Ranks were attached by calculateResults
  // using competition ranking (1, 1, 3).
  const rankedStudents = calculation.student_results;

  // Insert student results (identity fields frozen at publication time)
  const studentResultInserts = rankedStudents.map((s) => ({
    snapshot_id: snapshotId,
    student_id: s.student_id,
    student_name: s.student_name,
    roll_number: s.roll_number,
    admission_number: s.admission_number,
    examination_id: s.examination_id,
    class_id: s.class_id,
    section_id: s.section_id,
    academic_session_id: s.academic_session_id,
    total_maximum_marks: s.total_maximum_marks,
    total_obtained_marks: s.total_obtained_marks,
    overall_percentage: s.overall_percentage,
    total_passed_subjects: s.total_passed_subjects,
    total_failed_subjects: s.total_failed_subjects,
    total_absent_subjects: s.total_absent_subjects,
    total_pending_subjects: s.total_pending_subjects,
    total_subjects: s.total_subjects,
    overall_result_status: s.overall_result_status,
    rank: s.rank,
    created_at: now,
  }));

  const { error: studentResultError } = await supabase
    .from("examination_student_result")
    .insert(studentResultInserts);

  if (studentResultError) {
    await cleanupSnapshot();
    return { success: false, error: studentResultError.message };
  }

  // Get the inserted student results with their IDs
  const { data: insertedStudentResults, error: insertError } = await supabase
    .from("examination_student_result")
    .select("id, student_id")
    .eq("snapshot_id", snapshotId);

  if (insertError || !insertedStudentResults) {
    await cleanupSnapshot();
    return { success: false, error: insertError?.message || "Failed to retrieve inserted student results." };
  }

  // Build student_id -> result_id map
  const studentResultIdMap = new Map<string, string>();
  (insertedStudentResults as Array<Record<string, unknown>>).forEach((r) => {
    studentResultIdMap.set(String(r.student_id), String(r.id));
  });

  // Build subject result inserts with correct student_result_id
  const validSubjectInserts: Array<Record<string, unknown>> = [];
  for (const student of rankedStudents) {
    const studentResultId = studentResultIdMap.get(student.student_id);
    if (!studentResultId) continue;
    for (const subj of student.subject_results) {
      validSubjectInserts.push({
        student_result_id: studentResultId,
        examination_subject_id: subj.examination_subject_id,
        student_id: subj.student_id,
        subject_name: subj.subject_name,
        maximum_marks: subj.maximum_marks,
        passing_marks: subj.passing_marks,
        obtained_marks: subj.obtained_marks,
        is_absent: subj.is_absent,
        percentage: subj.percentage,
        result_status: subj.result_status,
        grade: subj.grade,
        grade_point: subj.grade_point,
        created_at: now,
      });
    }
  }

  if (validSubjectInserts.length > 0) {
    const { error: subjectResultError } = await supabase
      .from("examination_subject_result")
      .insert(validSubjectInserts);

    if (subjectResultError) {
      await cleanupSnapshot();
      return { success: false, error: subjectResultError.message };
    }
  }

  revalidatePath("/examinations/approval");
  revalidatePath("/examinations/results");
  return { success: true, snapshot_id: snapshotId };
}

/**
 * Get published result snapshots for an examination.
 */
export async function getPublishedSnapshots({
  examination_id,
  class_id,
  section_id,
}: {
  examination_id?: string;
  class_id?: string;
  section_id?: string;
}): Promise<{
  snapshots: ExaminationResultSnapshot[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { snapshots: [], error: "Supabase is not configured." };
  }

  let query = supabase
    .from("examination_result_snapshot")
    .select("*")
    .order("published_at", { ascending: false });

  if (examination_id) {
    query = query.eq("examination_id", examination_id);
  }
  if (class_id) {
    query = query.eq("class_id", class_id);
  }
  if (section_id) {
    query = query.eq("section_id", section_id);
  }

  const { data, error } = await query;

  if (error) {
    return { snapshots: [], error: error.message };
  }

  return {
    snapshots: (data || []).map((s) => ({
      id: String(s.id),
      examination_id: String(s.examination_id),
      class_id: String(s.class_id),
      section_id: String(s.section_id),
      academic_session_id: String(s.academic_session_id),
      grading_config_id: (s.grading_config_id as string | null) || null,
      grading_config_version: Number(s.grading_config_version),
      calculation_version: String(s.calculation_version),
      published_by: (s.published_by as string | null) || null,
      published_at: String(s.published_at),
      total_students: Number(s.total_students),
      passed_students: Number(s.passed_students),
      failed_students: Number(s.failed_students),
      absent_students: Number(s.absent_students),
      incomplete_students: Number(s.incomplete_students),
      average_percentage: s.average_percentage ? Number(s.average_percentage) : null,
      highest_percentage: s.highest_percentage ? Number(s.highest_percentage) : null,
      lowest_percentage: s.lowest_percentage ? Number(s.lowest_percentage) : null,
    })),
    error: null,
  };
}

/**
 * Get detailed student results for a snapshot.
 */
export async function getSnapshotStudentResults({
  snapshot_id,
}: {
  snapshot_id: string;
}): Promise<{
  results: ExaminationStudentResultSnapshot[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { results: [], error: "Supabase is not configured." };
  }

  // Get student results for this snapshot
  const { data: studentResults, error: srError } = await supabase
    .from("examination_student_result")
    .select(
      `
      *,
      students!examination_student_result_student_id_fkey (
        first_name, last_name, roll_number, admission_number
      )
    `,
    )
    .eq("snapshot_id", snapshot_id)
    .order("rank", { ascending: true, nullsFirst: false });

  if (srError) {
    return { results: [], error: srError.message };
  }

  const studentResultList = (studentResults || []) as Array<Record<string, unknown>>;

  // Get subject results for each student result
  const studentResultIds = studentResultList.map((r) => String(r.id));

  const subjectResultsMap = new Map<string, Array<Record<string, unknown>>>();
  if (studentResultIds.length > 0) {
    const { data: subjectResults, error: ssrError } = await supabase
      .from("examination_subject_result")
      .select(
        `
        *,
        examination_subjects!examination_subject_result_examination_subject_id_fkey (
          subjects!examination_subjects_subject_id_fkey (name)
        )
      `,
      )
      .in("student_result_id", studentResultIds);

    if (ssrError) {
      return { results: [], error: ssrError.message };
    }

    (subjectResults || []).forEach((r) => {
      const studentResultId = String(r.student_result_id);
      if (!subjectResultsMap.has(studentResultId)) {
        subjectResultsMap.set(studentResultId, []);
      }
      subjectResultsMap.get(studentResultId)!.push(r);
    });
  }

  const results: ExaminationStudentResultSnapshot[] = studentResultList.map((r) => {
    const studentsRel = r.students as Record<string, unknown> | null;
    const subjectResults = (subjectResultsMap.get(String(r.id)) || []).map((sr) => {
      const examSubjectsRel = sr.examination_subjects as Record<string, unknown> | null;
      const subjectsRel2 = examSubjectsRel?.subjects as Record<string, unknown> | null;
      return {
        id: String(sr.id),
        examination_subject_id: String(sr.examination_subject_id),
        subject_name: (sr.subject_name as string | null) || (subjectsRel2 ? String(subjectsRel2.name || "") : null),
        maximum_marks: Number(sr.maximum_marks),
        passing_marks: Number(sr.passing_marks),
        obtained_marks: sr.obtained_marks as number | null,
        is_absent: Boolean(sr.is_absent),
        percentage: sr.percentage ? Number(sr.percentage) : null,
        result_status: sr.result_status as SubjectResultStatus,
        grade: (sr.grade as string | null) || null,
        grade_point: sr.grade_point ? Number(sr.grade_point) : null,
      };
    });

    return {
      id: String(r.id),
      snapshot_id: String(r.snapshot_id),
      student_id: String(r.student_id),
      student_name:
        (r.student_name as string | null) ||
        (studentsRel
          ? `${String(studentsRel.first_name || "")} ${String(studentsRel.last_name || "")}`.trim() || null
          : null),
      roll_number: (r.roll_number as string | null) || (studentsRel?.roll_number as string | null) || null,
      admission_number:
        (r.admission_number as string | null) || (studentsRel?.admission_number as string | null) || null,
      examination_id: String(r.examination_id),
      class_id: String(r.class_id),
      section_id: String(r.section_id),
      academic_session_id: String(r.academic_session_id),
      total_maximum_marks: Number(r.total_maximum_marks),
      total_obtained_marks: Number(r.total_obtained_marks),
      overall_percentage: r.overall_percentage ? Number(r.overall_percentage) : null,
      total_passed_subjects: Number(r.total_passed_subjects),
      total_failed_subjects: Number(r.total_failed_subjects),
      total_absent_subjects: Number(r.total_absent_subjects),
      total_pending_subjects: Number(r.total_pending_subjects),
      total_subjects: Number(r.total_subjects),
      overall_result_status: r.overall_result_status as OverallResultStatus,
      rank: r.rank ? Number(r.rank) : null,
      subject_results: subjectResults,
    };
  });

  return { results, error: null };
}

/**
 * Get ADMIN result overview with filters.
 */
export async function getResultOverview({
  examination_id,
  class_id,
  section_id,
  academic_session_id,
  subject_id,
}: {
  examination_id?: string;
  class_id?: string;
  section_id?: string;
  academic_session_id?: string;
  subject_id?: string;
}): Promise<{
  overview: ResultOverview;
  error: string | null;
}> {
  const emptyOverview: ResultOverview = {
    total_students: 0,
    completed_results: 0,
    incomplete_results: 0,
    passed_students: 0,
    failed_students: 0,
    absent_students: 0,
    average_percentage: null,
    highest_percentage: null,
    lowest_percentage: null,
    students: [],
      subject_breakdown: [],
  };

  const supabase = createClient();

  if (!supabase) {
    return { overview: emptyOverview, error: "Supabase is not configured." };
  }

  // ADMIN sees all snapshots; TEACHER sees only snapshots matching an
  // ACTIVE teacher_assignments row (class+section+session), enforced
  // server-side regardless of client-supplied filters (RLS second layer).
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return { overview: emptyOverview, error: "Authentication required." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authUser.id)
    .single();

  const role = profile?.role as string | undefined;
  if (role !== "ADMIN" && role !== "TEACHER") {
    return { overview: emptyOverview, error: "You are not authorized to view results." };
  }

  let teacherScope: Set<string> | null = null;
  if (role === "TEACHER") {
    const { data: assignments, error: assignError } = await supabase
      .from("teacher_assignments")
      .select("class_id, section_id, academic_session_id")
      .eq("teacher_id", authUser.id)
      .eq("status", "ACTIVE");
    if (assignError) {
      return { overview: emptyOverview, error: assignError.message };
    }
    teacherScope = new Set(
      ((assignments || []) as Array<Record<string, unknown>>).map(
        (a) => `${a.class_id}|${a.section_id}|${a.academic_session_id}`,
      ),
    );
    if (teacherScope.size === 0) {
      return { overview: emptyOverview, error: null };
    }
  }

  // Get the latest snapshot for each examination+class+section combination
  let query = supabase
    .from("examination_result_snapshot")
    .select("*")
    .order("published_at", { ascending: false });

  if (examination_id) {
    query = query.eq("examination_id", examination_id);
  }
  if (class_id) {
    query = query.eq("class_id", class_id);
  }
  if (section_id) {
    query = query.eq("section_id", section_id);
  }

  const { data: snapshots, error: snapError } = await query;

  if (snapError) {
    return {
      overview: {
        total_students: 0,
        completed_results: 0,
        incomplete_results: 0,
        passed_students: 0,
        failed_students: 0,
        absent_students: 0,
        average_percentage: null,
        highest_percentage: null,
        lowest_percentage: null,
        students: [],
      subject_breakdown: [],
      },
      error: snapError.message,
    };
  }

  // Filter to academic_session_id if provided (need to join examinations)
  let filteredSnapshots = (snapshots || []) as Array<Record<string, unknown>>;

  if (teacherScope) {
    filteredSnapshots = filteredSnapshots.filter((s) =>
      teacherScope!.has(`${s.class_id}|${s.section_id}|${s.academic_session_id}`),
    );
  }

  if (academic_session_id) {
    // Get examination session IDs
    const examIds = filteredSnapshots.map((s) => String(s.examination_id));
    if (examIds.length > 0) {
      const { data: exams } = await supabase
        .from("examinations")
        .select("id, academic_session_id")
        .in("id", examIds);
      const sessionExamIds = new Set(
        (exams || [])
          .filter((e) => String(e.academic_session_id) === academic_session_id)
          .map((e) => String(e.id)),
      );
      filteredSnapshots = filteredSnapshots.filter((s) => sessionExamIds.has(String(s.examination_id)));
    } else {
      filteredSnapshots = [];
    }
  }

  // Get student results for all snapshots
  const snapshotIds = filteredSnapshots.map((s) => String(s.id));
  const allStudentResults: ExaminationStudentResultSnapshot[] = [];

  if (snapshotIds.length > 0) {
    const { data: studentResults, error: srError } = await supabase
      .from("examination_student_result")
      .select(
        `
        *,
        students!examination_student_result_student_id_fkey (
          first_name, last_name, roll_number, admission_number
        )
      `,
      )
      .in("snapshot_id", snapshotIds);

    if (srError) {
      return {
        overview: {
          total_students: 0,
          completed_results: 0,
          incomplete_results: 0,
          passed_students: 0,
          failed_students: 0,
          absent_students: 0,
          average_percentage: null,
          highest_percentage: null,
          lowest_percentage: null,
          students: [],
      subject_breakdown: [],
        },
        error: srError.message,
      };
    }

    // Build snapshot_id -> student results map
    const snapshotStudentMap = new Map<string, Array<Record<string, unknown>>>();
    (studentResults || []).forEach((r) => {
      const sid = String(r.snapshot_id);
      if (!snapshotStudentMap.has(sid)) {
        snapshotStudentMap.set(sid, []);
      }
      snapshotStudentMap.get(sid)!.push(r);
    });

    // Get subject results for all student results
    const studentResultIds = (studentResults || []).map((r) => String(r.id));
  const subjectResultsMap = new Map<string, Array<Record<string, unknown>>>();
    if (studentResultIds.length > 0) {
      const { data: subjectResults, error: ssrError } = await supabase
        .from("examination_subject_result")
        .select(
          `
          *,
          examination_subjects!examination_subject_result_examination_subject_id_fkey (
            subjects!examination_subjects_subject_id_fkey (name)
          )
        `,
        )
        .in("student_result_id", studentResultIds);

      if (!ssrError && subjectResults) {
        (subjectResults || []).forEach((r) => {
          const sid = String(r.student_result_id);
          if (!subjectResultsMap.has(sid)) {
            subjectResultsMap.set(sid, []);
          }
          subjectResultsMap.get(sid)!.push(r);
        });
      }
    }

    // Build results
    for (const snapshot of filteredSnapshots) {
      const snapId = String(snapshot.id);
      const studentsForSnapshot = snapshotStudentMap.get(snapId) || [];

      for (const r of studentsForSnapshot) {
        const studentsRel = r.students as Record<string, unknown> | null;
        const subjectResults = (subjectResultsMap.get(String(r.id)) || []).map((sr) => {
          const examSubjectsRel = sr.examination_subjects as Record<string, unknown> | null;
          const subjectsRel2 = examSubjectsRel?.subjects as Record<string, unknown> | null;
          return {
            id: String(sr.id),
            examination_subject_id: String(sr.examination_subject_id),
            subject_name: (sr.subject_name as string | null) || (subjectsRel2 ? String(subjectsRel2.name || "") : null),
            maximum_marks: Number(sr.maximum_marks),
            passing_marks: Number(sr.passing_marks),
            obtained_marks: sr.obtained_marks as number | null,
            is_absent: Boolean(sr.is_absent),
            percentage: sr.percentage ? Number(sr.percentage) : null,
            result_status: sr.result_status as SubjectResultStatus,
            grade: (sr.grade as string | null) || null,
            grade_point: sr.grade_point ? Number(sr.grade_point) : null,
          };
        });

        allStudentResults.push({
          id: String(r.id),
          snapshot_id: snapId,
          student_id: String(r.student_id),
          student_name:
            (r.student_name as string | null) ||
            (studentsRel
              ? `${String(studentsRel.first_name || "")} ${String(studentsRel.last_name || "")}`.trim() || null
              : null),
          roll_number: (r.roll_number as string | null) || (studentsRel?.roll_number as string | null) || null,
          admission_number:
            (r.admission_number as string | null) || (studentsRel?.admission_number as string | null) || null,
          examination_id: String(r.examination_id),
          class_id: String(r.class_id),
          section_id: String(r.section_id),
          academic_session_id: String(r.academic_session_id),
          total_maximum_marks: Number(r.total_maximum_marks),
          total_obtained_marks: Number(r.total_obtained_marks),
          overall_percentage: r.overall_percentage ? Number(r.overall_percentage) : null,
          total_passed_subjects: Number(r.total_passed_subjects),
          total_failed_subjects: Number(r.total_failed_subjects),
          total_absent_subjects: Number(r.total_absent_subjects),
          total_pending_subjects: Number(r.total_pending_subjects),
          total_subjects: Number(r.total_subjects),
          overall_result_status: r.overall_result_status as OverallResultStatus,
          rank: r.rank ? Number(r.rank) : null,
          subject_results: subjectResults,
        });
      }
    }
  }

  // Optional subject filter: keep only students who have a result row
  // for an examination subject mapped to the requested master subject.
  if (subject_id) {
    let examSubjectIdsQuery = supabase
      .from("examination_subjects")
      .select("id")
      .eq("subject_id", subject_id);
    if (class_id) {
      examSubjectIdsQuery = examSubjectIdsQuery.eq("class_id", class_id);
    }
    if (section_id) {
      examSubjectIdsQuery = examSubjectIdsQuery.eq("section_id", section_id);
    }
    const { data: examSubjectsForSubjectScoped } = await examSubjectIdsQuery;
    const examSubjectIds = new Set(
      (examSubjectsForSubjectScoped || []).map((s) => String((s as Record<string, unknown>).id)),
    );
    for (let i = allStudentResults.length - 1; i >= 0; i--) {
      const hasSubject = allStudentResults[i].subject_results.some((sr) =>
        examSubjectIds.has(sr.examination_subject_id),
      );
      if (!hasSubject) allStudentResults.splice(i, 1);
    }
  }

  // Compute overview statistics
  const completedStudents = allStudentResults.filter(
    (s) => s.overall_result_status !== "INCOMPLETE",
  );
  const passedStudents = completedStudents.filter((s) => s.overall_result_status === "PASS");
  const failedStudents = completedStudents.filter((s) => s.overall_result_status === "FAIL");
  const absentStudents = completedStudents.filter((s) => s.overall_result_status === "ABSENT_ALL");
  const incompleteStudents = allStudentResults.filter((s) => s.overall_result_status === "INCOMPLETE");

  const percentages = completedStudents
    .filter((s) => s.overall_percentage !== null)
    .map((s) => s.overall_percentage!);

  const averagePercentage =
    percentages.length > 0
      ? percentages.reduce((sum, p) => sum + p, 0) / percentages.length
      : null;

  const highestPercentage = percentages.length > 0 ? Math.max(...percentages) : null;
  const lowestPercentage = percentages.length > 0 ? Math.min(...percentages) : null;

  const subjectBreakdownMap = new Map<string, { total: number; passed: number; failed: number; absent: number }>();
  for (const s of allStudentResults) {
    for (const sr of s.subject_results) {
      const name = sr.subject_name || "Unknown";
      if (!subjectBreakdownMap.has(name)) {
        subjectBreakdownMap.set(name, { total: 0, passed: 0, failed: 0, absent: 0 });
      }
      const entry = subjectBreakdownMap.get(name)!;
      entry.total++;
      if (sr.result_status === "PASS") entry.passed++;
      else if (sr.result_status === "FAIL") entry.failed++;
      else if (sr.result_status === "ABSENT") entry.absent++;
    }
  }
  const subject_breakdown = [...subjectBreakdownMap.entries()].map(([subject_name, v]) => ({
    subject_name,
    ...v,
  }));

  allStudentResults.sort((a, b) => {
    const ra = a.roll_number || "";
    const rb = b.roll_number || "";
    const na = parseInt(ra, 10);
    const nb = parseInt(rb, 10);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    return ra.localeCompare(rb, undefined, { numeric: true, sensitivity: "base" });
  });

  return {
    overview: {
      total_students: allStudentResults.length,
      completed_results: completedStudents.length,
      incomplete_results: incompleteStudents.length,
      passed_students: passedStudents.length,
      failed_students: failedStudents.length,
      absent_students: absentStudents.length,
      average_percentage: averagePercentage !== null ? round2(averagePercentage) : null,
      highest_percentage: highestPercentage !== null ? round2(highestPercentage) : null,
      lowest_percentage: lowestPercentage !== null ? round2(lowestPercentage) : null,
      students: allStudentResults,
      subject_breakdown,
    },
    error: null,
  };
}

export interface PublishableClassSection {
  examination_id: string;
  examination_title: string | null;
  class_id: string;
  class_name: string | null;
  section_id: string;
  section_name: string | null;
  academic_session_id: string;
  subject_count: number;
}

/**
 * List examination + class + section groups whose subjects are all
 * PUBLISHED and for which no final result snapshot exists yet.
 * ADMIN-only. Used by the approval dashboard to offer final publication.
 */
export async function unpublishFinalResults({
  examination_id,
  class_id,
  section_id,
}: {
  examination_id: string;
  class_id: string;
  section_id: string;
}): Promise<{ success: boolean; error?: string }> {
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

  const { error } = await supabase
    .from("examination_result_snapshot")
    .delete()
    .eq("examination_id", examination_id)
    .eq("class_id", class_id)
    .eq("section_id", section_id);

  if (error) return { success: false, error: error.message };

  revalidatePath("/examinations/approval");
  return { success: true };
}
export async function listPublishableClassSections(): Promise<{
  groups: PublishableClassSection[];
  error: string | null;
}> {
  const supabase = createClient();
  if (!supabase) {
    return { groups: [], error: "Supabase is not configured." };
  }

  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return { groups: [], error: "Authentication required." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authUser.id)
    .single();

  if (!profile || profile.role !== "ADMIN") {
    return { groups: [], error: "Only administrators can publish final results." };
  }

  const { data: subjects, error: subjectsError } = await supabase
    .from("examination_subjects")
    .select("id, examination_id, class_id, section_id, mark_status");
  if (subjectsError) {
    return { groups: [], error: subjectsError.message };
  }

  // Group by examination + class + section; keep groups where every subject is PUBLISHED.
  const groupsByExamClassSection = new Map<
    string,
    { count: number; allPublished: boolean }
  >();
  for (const s of subjects || []) {
    const r = s as Record<string, unknown>;
    const key = `${String(r.examination_id)}:${String(r.class_id)}:${String(r.section_id)}`;
    const entry = groupsByExamClassSection.get(key) || { count: 0, allPublished: true };
    entry.count++;
    if ((r.mark_status as string | null) !== "PUBLISHED") entry.allPublished = false;
    groupsByExamClassSection.set(key, entry);
  }

  const publishableExamClassSections = [...groupsByExamClassSection.entries()]
    .filter(([, v]) => v.allPublished)
    .map(([key, v]) => {
      const [examination_id, class_id, section_id] = key.split(":");
      return { examination_id, class_id, section_id, subject_count: v.count };
    });

  if (publishableExamClassSections.length === 0) {
    return { groups: [], error: null };
  }

  const examClassKeys = new Set(
    publishableExamClassSections.map(
      (g) => `${g.examination_id}:${g.class_id}:${g.section_id}`,
    ),
  );

  const { data: examClasses, error: ecError } = await supabase
    .from("examination_classes")
    .select("examination_id, class_id, section_id")
    .in("examination_id", [...new Set(publishableExamClassSections.map((g) => g.examination_id))]);
  if (ecError) {
    return { groups: [], error: ecError.message };
  }

  const { data: snapshots } = await supabase
    .from("examination_result_snapshot")
    .select("examination_id, class_id, section_id");
  const snapshotKeys = new Set(
    (snapshots || []).map((s) => {
      const r = s as Record<string, unknown>;
      return `${String(r.examination_id)}:${String(r.class_id)}:${String(r.section_id)}`;
    }),
  );

  const candidates = (examClasses || []).filter((ec) => {
    const r = ec as Record<string, unknown>;
    const sectionKey = `${String(r.examination_id)}:${String(r.class_id)}:${String(r.section_id)}`;
    return examClassKeys.has(sectionKey) && !snapshotKeys.has(sectionKey);
  });

  if (candidates.length === 0) {
    return { groups: [], error: null };
  }

  // Resolve display names.
  const examIds = [...new Set(candidates.map((c) => String((c as Record<string, unknown>).examination_id)))];
  const classIds = [...new Set(candidates.map((c) => String((c as Record<string, unknown>).class_id)))];
  const sectionIds = [...new Set(candidates.map((c) => String((c as Record<string, unknown>).section_id)))];

  const [{ data: exams }, { data: classes }, { data: sections }] = await Promise.all([
    supabase.from("examinations").select("id, title, academic_session_id").in("id", examIds),
    supabase.from("classes").select("id, name").in("id", classIds),
    supabase.from("sections").select("id, name").in("id", sectionIds),
  ]);

  const examMap = new Map((exams || []).map((e) => [String((e as Record<string, unknown>).id), e as Record<string, unknown>]));
  const classMap = new Map((classes || []).map((c) => [String((c as Record<string, unknown>).id), String((c as Record<string, unknown>).name)]));
  const sectionMap = new Map((sections || []).map((s) => [String((s as Record<string, unknown>).id), String((s as Record<string, unknown>).name)]));

  const subjectCountByKey = new Map(
    publishableExamClassSections.map((g) => [
      `${g.examination_id}:${g.class_id}:${g.section_id}`,
      g.subject_count,
    ]),
  );

  const groups: PublishableClassSection[] = candidates.map((ec) => {
    const r = ec as Record<string, unknown>;
    const examinationId = String(r.examination_id);
    const classId = String(r.class_id);
    const sectionId = String(r.section_id);
    const exam = examMap.get(examinationId);
    return {
      examination_id: examinationId,
      examination_title: exam ? String(exam.title || "") : null,
      class_id: classId,
      class_name: classMap.get(classId) || null,
      section_id: sectionId,
      section_name: sectionMap.get(sectionId) || null,
      academic_session_id: exam ? String(exam.academic_session_id) : "",
      subject_count: subjectCountByKey.get(`${examinationId}:${classId}:${sectionId}`) || 0,
    };
  });

  return { groups, error: null };
}
