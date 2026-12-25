export type UserRole = "ADMIN" | "TEACHER";

export type AttendanceStatus = "PRESENT" | "ABSENT" | "LEAVE";

export type SyncStatus = "PENDING" | "SUCCESS" | "FAILED" | "SKIPPED";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  status: "ACTIVE" | "INACTIVE";
  phone: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface AcademicSession {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface SchoolClass {
  id: string;
  name: string;
  sort_order: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Section {
  id: string;
  class_id: string;
  name: string;
  sort_order: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface ClassSubject {
  id: string;
  class_id: string;
  subject_id: string;
  academic_session_id: string | null;
  created_at: string;
  class_name?: string | null;
  subject_name?: string | null;
}

export interface Student {
  id: string;
  admission_number: string;
  roll_number: string | null;
  first_name: string;
  last_name: string;
  father_name: string | null;
  date_of_birth: string | null;
  gender: "MALE" | "FEMALE" | "OTHER" | null;
  sis_student_id: string | null;
  phone: string | null;
  address: string | null;
  class_id: string | null;
  section_id: string | null;
  academic_session_id: string | null;
  status: "ACTIVE" | "ARCHIVED";
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  class_name?: string | null;
  section_name?: string | null;
  session_name?: string | null;
}

export interface TeacherAssignment {
  id: string;
  teacher_id: string;
  class_id: string;
  section_id: string | null;
  subject_id: string;
  academic_session_id: string;
  created_at: string;
}

export interface Examination {
  id: string;
  title: string;
  examination_type: ExaminationType;
  academic_session_id: string;
  start_date: string | null;
  end_date: string | null;
  status: ExaminationStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  session_name?: string | null;
  class_count?: number;
  subject_count?: number;
}

export interface ExaminationClass {
  id: string;
  examination_id: string;
  class_id: string;
  class_name?: string | null;
  section_id: string | null;
  section_name?: string | null;
  created_at: string;
}

export interface ExaminationSubject {
  id: string;
  examination_id: string;
  class_id: string;
  class_name?: string | null;
  subject_id: string;
  subject_name?: string | null;
  maximum_marks: number;
  passing_marks: number;
  created_at: string;
}

export interface ExaminationWithDetails extends Examination {
  classes: ExaminationClass[];
  subjects: ExaminationSubject[];
}

export type ExaminationType =
  | "FIRST_TERM"
  | "MID_TERM"
  | "SECOND_TERM"
  | "FINAL_TERM"
  | "MONTHLY_TEST"
  | "ANNUAL_EXAMINATION"
  | "OTHER";

export type ExaminationStatus = "DRAFT" | "PUBLISHED" | "CLOSED";

export interface MarkEntry {
  id: string;
  examination_subject_id: string;
  student_id: string;
  obtained_marks: number | null;
  is_absent: boolean;
  entered_by: string;
  created_at: string;
  updated_at: string;
}

export interface Attendance {
  id: string;
  student_id: string;
  academic_session_id: string;
  attendance_date: string;
  status: AttendanceStatus;
  marked_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  student_name?: string | null;
  roll_number?: string | null;
  father_name?: string | null;
}

export interface AttendanceAudit {
  id: string;
  attendance_id: string;
  student_id: string;
  academic_session_id: string;
  attendance_date: string;
  old_status: AttendanceStatus | null;
  new_status: AttendanceStatus;
  changed_by: string;
  changed_at: string;
  reason: string | null;
}

export interface CorrectionRule {
  id: string;
  max_days_back: number;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface StatCard {
  title: string;
  value: string;
  change: string;
  icon: string;
  color: string;
}

export interface SISDevice {
  id: string;
  device_id: string;
  device_name: string;
  api_key_hash: string;
  is_active: boolean;
  last_sync_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SISDeviceRegister {
  device_id: string;
  device_name: string;
  api_key: string;
}

export interface SISDeviceAuth {
  device_id: string;
  api_key: string;
}

export interface SISSyncLog {
  id: string;
  device_id: string;
  operation_type: "ATTENDANCE" | "RESULT";
  academic_session_id: string;
  class_id: string;
  section_id: string | null;
  examination_id: string | null;
  subject_id: string | null;
  record_id: string;
  sync_status: "PENDING" | "SUCCESS" | "FAILED" | "SKIPPED";
  error_message: string | null;
  synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SISSyncReport {
  device_id: string;
  operation_type: "ATTENDANCE" | "RESULT";
  academic_session_id: string;
  class_id: string;
  section_id?: string | null;
  examination_id?: string | null;
  subject_id?: string | null;
  record_id: string;
  sync_status: "PENDING" | "SUCCESS" | "FAILED" | "SKIPPED";
  error_message?: string | null;
}

export interface SISAttendanceRecord {
  student_id: string;
  sis_student_id: string | null;
  roll_number: string | null;
  student_name: string;
  father_name: string | null;
  attendance_date: string;
  status: "PRESENT" | "ABSENT" | "LEAVE";
}

export interface SISResultRecord {
  student_id: string;
  sis_student_id: string | null;
  roll_number: string | null;
  student_name: string;
  father_name: string | null;
  examination_id: string;
  examination_title: string;
  subject_id: string;
  subject_name: string;
  maximum_marks: number;
  passing_marks: number;
  obtained_marks: number | null;
  result_status: "PASS" | "FAIL" | "ABSENT";
}

export interface SISClassOption {
  value: string;
  label: string;
}

export interface SISExaminationOption {
  value: string;
  label: string;
}

// ============================================
// Grading configuration types
// ============================================
export interface ExaminationGradingConfig {
  id: string;
  name: string;
  is_active: boolean;
  version: number;
  created_by: string | null;
  created_at: string;
}

export interface ExaminationGradeBoundary {
  id: string;
  grading_config_id: string;
  grade: string;
  min_percentage: number;
  max_percentage: number;
  grade_point: number | null;
  is_pass: boolean;
  created_at: string;
}

export interface CreateGradingConfigInput {
  name: string;
  is_active?: boolean;
  version?: number;
  grade_boundaries: Array<{
    grade: string;
    min_percentage: number;
    max_percentage: number;
    grade_point?: number | null;
    is_pass?: boolean;
  }>;
}

export interface UpdateGradingConfigInput {
  id: string;
  name?: string;
  is_active?: boolean;
  version?: number;
}

// ============================================
// Result calculation types
// ============================================
export type SubjectResultStatus = "PASS" | "FAIL" | "ABSENT" | "PENDING";
export type OverallResultStatus = "PASS" | "FAIL" | "ABSENT_ALL" | "INCOMPLETE";

export interface SubjectCalculationResult {
  examination_subject_id: string;
  student_id: string;
  subject_name: string | null;
  maximum_marks: number;
  passing_marks: number;
  obtained_marks: number | null;
  is_absent: boolean;
  percentage: number | null;
  result_status: SubjectResultStatus;
  grade: string | null;
  grade_point: number | null;
}

export interface StudentOverallCalculation {
  student_id: string;
  student_name: string | null;
  roll_number: string | null;
  admission_number: string | null;
  examination_id: string;
  class_id: string;
  section_id: string;
  academic_session_id: string;
  total_maximum_marks: number;
  total_obtained_marks: number;
  overall_percentage: number | null;
  total_passed_subjects: number;
  total_failed_subjects: number;
  total_absent_subjects: number;
  total_pending_subjects: number;
  total_subjects: number;
  overall_result_status: OverallResultStatus;
  rank: number | null;
  subject_results: SubjectCalculationResult[];
}

export interface CalculationEngineInput {
  examination_id: string;
  class_id: string;
  section_id: string;
  academic_session_id: string;
  grading_config_id?: string;
}

export interface CalculationEngineResult {
  snapshot_id: string | null;
  total_students: number;
  completed_students: number;
  incomplete_students: number;
  passed_students: number;
  failed_students: number;
  absent_students: number;
  average_percentage: number | null;
  highest_percentage: number | null;
  lowest_percentage: number | null;
  student_results: StudentOverallCalculation[];
  errors: string[];
}

// ============================================
// Published snapshot types
// ============================================
export interface ExaminationResultSnapshot {
  id: string;
  examination_id: string;
  class_id: string;
  section_id: string;
  academic_session_id: string;
  grading_config_id: string | null;
  grading_config_version: number;
  calculation_version: string;
  published_by: string | null;
  published_at: string;
  total_students: number;
  passed_students: number;
  failed_students: number;
  absent_students: number;
  incomplete_students: number;
  average_percentage: number | null;
  highest_percentage: number | null;
  lowest_percentage: number | null;
}

export interface ExaminationStudentResultSnapshot {
  id: string;
  snapshot_id: string;
  student_id: string;
  student_name: string | null;
  roll_number: string | null;
  admission_number: string | null;
  examination_id: string;
  class_id: string;
  section_id: string;
  academic_session_id: string;
  total_maximum_marks: number;
  total_obtained_marks: number;
  overall_percentage: number | null;
  total_passed_subjects: number;
  total_failed_subjects: number;
  total_absent_subjects: number;
  total_pending_subjects: number;
  total_subjects: number;
  overall_result_status: OverallResultStatus;
  rank: number | null;
  subject_results: ExaminationSubjectResultSnapshot[];
  father_name?: string | null;
}

export interface ExaminationSubjectResultSnapshot {
  id: string;
  examination_subject_id: string;
  subject_name: string | null;
  maximum_marks: number;
  passing_marks: number;
  obtained_marks: number | null;
  is_absent: boolean;
  percentage: number | null;
  result_status: SubjectResultStatus;
  grade: string | null;
  grade_point: number | null;
}

export interface ResultOverview {
  total_students: number;
  completed_results: number;
  incomplete_results: number;
  passed_students: number;
  failed_students: number;
  absent_students: number;
  average_percentage: number | null;
  highest_percentage: number | null;
  lowest_percentage: number | null;
  students: ExaminationStudentResultSnapshot[];
  subject_breakdown: Array<{
    subject_name: string;
    total: number;
    passed: number;
    failed: number;
    absent: number;
  }>;
}

// ============================================
// Stage 3B report types (read-only snapshot views)
// ============================================
export interface ReportSchoolInfo {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  logoUrl: string | null;
  principalName?: string | null;
  motto?: string | null;
  footerNote?: string | null;
}

export interface SchoolSettings {
  id: string;
  school_name: string;
  principal_name: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  logo_url: string | null;
  motto: string | null;
  report_footer: string | null;
  updated_at: string | null;
}

export interface SchoolSettingsInput {
  school_name: string;
  principal_name: string;
  address: string;
  phone: string;
  email: string;
  logo_url: string;
  motto: string;
  report_footer: string;
}

export type AnnouncementCategory = "Results" | "Notice" | "General";

export interface Announcement {
  id: string;
  title: string;
  message: string | null;
  category: AnnouncementCategory;
  target_url: string | null;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface AnnouncementInput {
  title: string;
  message: string;
  category: AnnouncementCategory;
  target_url: string;
  is_active: boolean;
  display_order: number;
}

export interface StudentReportCardData {
  student_result_id: string;
  snapshot_id: string;
  student_id: string;
  student_name: string | null;
  father_name: string | null;
  roll_number: string | null;
  admission_number: string | null;
  examination_title: string | null;
  examination_type: string | null;
  class_name: string | null;
  section_name: string | null;
  session_name: string | null;
  published_at: string | null;
  total_maximum_marks: number;
  total_obtained_marks: number;
  overall_percentage: number | null;
  overall_result_status: OverallResultStatus;
  rank: number | null;
  total_subjects: number;
  total_passed_subjects: number;
  total_failed_subjects: number;
  total_absent_subjects: number;
  total_pending_subjects: number;
  subject_results: ExaminationSubjectResultSnapshot[];
}

export interface ClassResultSheetData {
  snapshot_id: string;
  examination_title: string | null;
  examination_type: string | null;
  class_name: string | null;
  section_name: string | null;
  session_name: string | null;
  published_at: string | null;
  total_students: number;
  passed_students: number;
  failed_students: number;
  absent_students: number;
  incomplete_students: number;
  average_percentage: number | null;
  highest_percentage: number | null;
  lowest_percentage: number | null;
  subjects: string[];
  students: ExaminationStudentResultSnapshot[];
}

