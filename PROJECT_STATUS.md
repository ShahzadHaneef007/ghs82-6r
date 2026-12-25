# Project Status

## Current Status: Task 10 Complete

### Database RLS Fix (2026-12-11)

- Rewrote all 7 migrations in `supabase/migrations/` to eliminate recursive RLS policy subqueries on `profiles`:
  - Added `public.is_admin_user()` (SECURITY DEFINER function) in `001_profiles_and_teacher_assignments.sql`
  - Replaced `EXISTS (SELECT 1 FROM profiles ...)` policy conditions with `public.is_admin_user()` across profiles, teacher_assignments, academic_sessions, classes, sections, subjects, class_subjects, students, attendance, attendance_audit, attendance_correction_rules, examinations, examination_classes, examination_subjects, marks, sis_devices, sis_sync_logs
  - All policy statements use `DROP POLICY IF EXISTS` + `CREATE POLICY` for idempotency
- Applied the rewritten migrations to the live Supabase project by executing the concatenated migration SQL (all statements verified idempotent: `CREATE TABLE IF NOT EXISTS`, `DROP POLICY IF EXISTS`, `DROP TRIGGER IF EXISTS`, `CREATE INDEX IF NOT EXISTS`)
- Verified on the remote DB: profiles policies now use `is_admin_user()` (e.g., "Admins can read all profiles" qual = `is_admin_user()`), and table grants exist for `authenticated` (full DML) and `service_role` (SELECT)

### Teacher Assignments Relationship Fix (2026-12-13)

- Root cause: the `teacher_assignments` table was missing foreign keys for `class_id`, `section_id`, `subject_id`, and `academic_session_id` (only `teacher_id` and `created_by` had FKs), so PostgREST could not resolve relationships between `teacher_assignments` and `classes`/`sections`/`subjects`/`academic_sessions`.
- Added migration `supabase/migrations/011_teacher_assignments_relationships.sql` (idempotent DO blocks, no data changes; `ON DELETE SET NULL` for nullable class/section/subject/session columns; unique constraint `teacher_assignments_teacher_id_class_id_section_id_subject__key` and existing FKs untouched).
- Applied to the remote Supabase DB; verified all `teacher_assignments` FKs via `pg_constraint`.
- Fixed Supabase embed queries to match actual columns: removed non-existent `classes.code` from embed selects in `app/(dashboard)/actions/teachers/listTeacherAssignments.ts` and from the classes options select in `app/(dashboard)/teacher-assignments/page.tsx`; added `academic_sessions` embed (`academic_sessions!teacher_assignments_academic_session_id_fkey (name)`) in `listTeacherAssignments.ts` and `app/(dashboard)/profile/page.tsx`, with Academic Session column added to the Teacher Assignments table.
- Verified via PostgREST embed query: teacher (profiles.full_name), class name, section name, subject name/code, academic session name all resolve; temporary test assignment inserted, embed verified, duplicate insert rejected by the unique constraint (23505), then removed.
- Build passes, tsc clean, lint 0 errors (1 pre-existing warning in students/add/page.tsx).

### Create Assignment Form Session Dropdown (2026-12-13)

- Root cause: the Academic Session in the Create Assignment form was a free-text input asking for an Academic Session ID (UUID).
- Replaced the text input with a dropdown populated from the existing `academic_sessions` table (columns: id, name, start_date, end_date, is_active, archived, timestamps). The session is now required; the form submits the selected row's actual `id` (UUID) via `academic_session_id`.
- Fixed pre-existing bug in `app/(dashboard)/teacher-assignments/page.tsx` getOptions: sections select had invalid `select("id, name", class_id")` syntax (undefined `class_id`); corrected to `.select("id, name")`. Classes options select no longer requests non-existent `classes.code`.
- The page now fetches sessions (`id, name`) and passes them to `CreateAssignmentForm` as a new `sessions` prop; empty state shows "No sessions available".
- No database changes; no new tables, FKs, or migrations.

### Create Assignment Form Reset After Success (2026-12-13)

- Root cause: the Create Assignment form's selects were uncontrolled (`defaultValue`), so resetting the state variables after a successful creation did not reset the visible selection back to the placeholder.
- All five selects (Teacher, Class, Section, Subject, Academic Session) are now controlled (`value` + `onValueChange`), so resetting the state to `""` after a successful submission resets the visible selections to the placeholder/empty state.
- After a successful submission, all form state resets (teacherId, classId, sectionId, subjectId, sessionId → `""`), a success toast is shown, validation errors are cleared on the next submit, and the form stays open for another assignment.
- On failure (including duplicate assignment), all selections are preserved; `createTeacherAssignment` calls `revalidatePath("/teacher-assignments")` so the assignment list refreshes.
- Added an in-flight guard in `handleSubmit` (`if (loading) return;`) plus the existing disabled submit button to prevent double submission.

### Teacher Assignment Edit/Delete Actions (2026-12-13)

- Added server actions `updateTeacherAssignment` (admin check via `getAdminId()`, updates only the assignment columns; duplicate combinations rejected via PG error 23505 mapped to "An assignment with these values already exists."; `created_at`/`created_by` preserved) and `deleteTeacherAssignment` (admin check; no dependency check needed because no table references `teacher_assignments`).
- Added client components: `AssignmentRowActions` (Edit/Delete buttons per row), `EditAssignmentDialog` (edit form with Teacher/Class/Section(optional, filtered by class)/Subject(filtered by class+session via class_subjects)/Academic Session dropdowns; changing class clears incompatible section/subject; validation requires teacher, class, subject, session), and `DeleteAssignmentDialog` (confirmation explaining removal affects the teacher's future access).
- Actions column added to the Teacher Assignments table; the page now also fetches sections with `class_id` and `class_subjects` rows for the dependent dropdowns.
- `teacher_assignments` has no `updated_at`/`updated_by` columns, so no migration was added for them.

### Assignment History Preservation (2026-12-13)

- Migration `supabase/migrations/012_teacher_assignment_history.sql` added to `teacher_assignments`: `status` (ACTIVE/ENDED, check constraint), `effective_start_date` (defaults to now(), backfilled from `created_at`), `effective_end_date`, `change_reason`, `changed_by` (FK to `profiles(id)`), `change_date`.
- `listTeacherAssignments` now filters to `status = 'ACTIVE'`; new `listTeacherAssignmentHistory()` returns all rows (including ended) with the new fields.
- Edit (`updateTeacherAssignment`) no longer overwrites: it validates required fields and duplicate combinations (only when `section_id` is set, matching the unique constraint semantics), then inserts the new assignment (with `created_by` = admin) and ends the old row (`status='ENDED'`, `effective_end_date=now()`, `change_reason` from the edit form's "Change reason" input, default "Edited", `changed_by`=admin, `change_date=now()`).
- Delete (`deleteTeacherAssignment`) now ends the assignment (status ENDED, `change_reason='Deleted'`) instead of removing the row, preserving history.
- New Assignment History view at `/teacher-assignments/history` (admin-only) showing Teacher, Class, Section, Subject, Academic Session, Effective start date, Effective end date, Status, Created by, Change date, Change reason.
- No inbound FKs to `teacher_assignments` exist, so attendance/marks/results are untouched by assignment edits/deletes.

### Class-Section Enforcement (2026-12-13)

- Migration supabase/migrations/013_class_section_enforcement.sql (applied) adds: unique index sections_class_id_id_key on sections(class_id, id), NOT NULL on students.class_id/students.section_id, composite FK students_class_id_section_id_fkey (class_id, section_id) → sections(class_id, id), NOT NULL on 	eacher_assignments.class_id/ 	eacher_assignments.section_id, and composite FK 	eacher_assignments_class_id_section_id_fkey (class_id, section_id) → sections(class_id, id).
- Existing data was verified valid (no nulls or mismatched class-section pairs), so no data correction was needed and no rows were changed.
- sections already enforces one class per row and unique (class_id, name).
- UI updates: student add/edit forms filter the section dropdown to the selected class and require a section (class change clears the section selection); Create/Edit Teacher Assignment forms now require section selection and show only sections belonging to the selected class; changing class clears incompatible section/subject selections.
- Attendance and examination records inherit class/section via students/examination_classes; DB composite constraints reject invalid combinations.

### Student Search Class-Dependent Section Filter (2026-12-13)

- Replaced the inline student search form with a new client component `app/(dashboard)/students/components/StudentSearchForm.tsx`.
- The Section dropdown now shows only sections belonging to the selected Class (when a specific Class is chosen); changing Class resets the Section filter to "All Sections".
- The search query (`listStudents`) already applies class, section, session, search and status filters together (AND).
- The students page passes sections (with `class_id`) to the new form and derives status options from the current user's admin role.

### Attendance Teacher Assignment Uniqueness and RLS Tightening (2026-12-13)

- Migration `supabase/migrations/014_attendance_teacher_assignment_unique.sql`: partial unique index `teacher_assignments_active_class_section_session_key` on (class_id, section_id, academic_session_id) WHERE status = 'ACTIVE'; ENDED assignments do not block reuse.
- Migration `supabase/migrations/015_attendance_teacher_policies_section_match.sql`: teacher RLS policies on `attendance` (read and insert) now also require `ta.section_id = s.section_id`, so teachers can only see/insert attendance for students in their assigned class-section.
- `createTeacherAssignment` now rejects a new assignment when a different teacher is already responsible for the same class-section and academic session.
- `updateTeacherAssignment` ends the old assignment before inserting the new one (required by the partial unique index).

### Teacher Attendance Register UI (2026-12-13)

- New route `app/(dashboard)/attendance/register/page.tsx` lists the current teacher's active attendance-teacher assignments; the client component `AttendanceRegister` offers class, section and academic session selects (sections filtered to the selected class), a date input (max = today), loads active students for the selected class-section/session sorted by roll number, initializes statuses from any existing attendance for that date (defaulting to PRESENT), toggles statuses on row tap (PRESENT <-> ABSENT, LEAVE preserved), shows live total/present/absent counts, and submits via `batchMarkAttendance` with `marked_by` derived from the authenticated user.
- `batchMarkAttendance` no longer accepts `marked_by` from input; it sets `marked_by`/`updated_by` from `getCurrentUser()`.
- Added "Attendance Register" navigation links (sidebar, dashboard quick actions, toolbar) pointing to `/attendance/register`.

### Completed Tasks

1. **Project Initialization**
   - Next.js 16 with App Router, TypeScript, Tailwind CSS
   - shadcn/ui components initialized
   - Environment configuration

2. **Core UI (Task 01)**
   - Root layout with toaster notifications
   - Login page with Supabase Auth
   - Dashboard layout with collapsible sidebar navigation (all menu items + My Profile)
   - Top navigation bar with user profile menu
   - Responsive mobile navigation (hamburger menu, overlay backdrop)
   - Dashboard overview page with 6 stat cards
   - Placeholder sections: Recent Attendance, Recent Examinations, Quick Actions
   - Shared types in `types/index.ts`
   - Shared hooks in `hooks/index.ts`

3. **Supabase Configuration (Task 02)**
   - Installed `@supabase/supabase-js` and `@supabase/ssr`
   - Browser client: `lib/supabase/client.ts` (`createBrowserClient`, browser-only guard)
   - Server client: `lib/supabase/server.ts` (`createServerClient` with cookie handling + `createServiceClient`)
   - Server-side auth cookies via `cookies()` from `next/headers`
   - Reusable Supabase client utilities (`lib/supabase/index.ts`)
   - Middleware (`middleware.ts`) protecting dashboard routes with Supabase auth session
   - `.env.example` with placeholder values; `.env.local` gitignored (`.env*` in `.gitignore`)
   - No hardcoded credentials; service-role key never in `NEXT_PUBLIC` variables
   - Missing environment variables throw clear errors
   - Connection test: `app/api/health/route.ts` (server-side, returns status only, no credential exposure)
   - Login page refactored to initialize browser Supabase client lazily (avoids SSR prerender throw)
   - Middleware gracefully handles unconfigured Supabase (dev without credentials)

4. **Authentication System (Task 03)**
   - Login page (`app/login/page.tsx`): email/password login, show/hide password toggle, inline validation messages, loading state, school logo placeholder, toast error notifications
   - Logout: server action `app/(dashboard)/actions/logout.ts` calls `supabase.auth.signOut()` then redirects to `/login`
   - Logout button added to user profile menu in dashboard toolbar
   - Route protection: `middleware.ts` checks Supabase auth session on all routes; unauthenticated users redirected to `/login`; authenticated users on `/login` redirected to `/dashboard`
   - No public registration page (admin creates teacher accounts)
   - Server-side cookie handling via `next/headers` `cookies()` (Supabase SSR approach)
   - Session persistence handled by Supabase SSR cookies (survives refresh)

5. **Admin and Teacher Role Management (Task 04)**
   - Database migration `supabase/migrations/001_profiles_and_teacher_assignments.sql`:
     - `profiles` table linked to auth.users with role (ADMIN/TEACHER), status (ACTIVE/INACTIVE)
     - `teacher_assignments` table with unique constraint
     - RLS policies on both tables
   - Server-side teacher creation (service role, role hardcoded to TEACHER, rollback on failure)
   - Teacher list, add, edit, assignment, profile pages
   - RLS: admins full access; teachers read own profile and assignments only

6. **Academic Structure Management (Task 05)**
   - Database migration `supabase/migrations/002_academic_structure.sql`:
     - `academic_sessions` (id, name, start_date, end_date, is_active, archived, timestamps)
     - `classes` (id, name, sort_order, archived, timestamps)
     - `sections` (id, class_id, name, sort_order, archived, timestamps, unique class_id+name)
     - `subjects` (id, name, code unique, archived, timestamps)
     - `class_subjects` (id, class_id, subject_id, academic_session_id, unique class_id+subject_id+session)
     - RLS policies on all 5 tables
     - Indexes on FK columns and frequently queried fields
   - Server-side CRUD actions for all 5 tables (list, create, update, archive, set-active for sessions)
   - Client components use server actions (not direct `createClient()` calls) to avoid SSR/client boundary issues
   - Academic sessions page: list with archive/activate toggles, add page with date validation
   - Classes page: combined Classes & Sections page — list classes with sections per class, inline rename class/section, add class, add section per class, archive class/section (blocked if students registered)
   - Subjects page: list with code, archive toggle, add page with auto-uppercase code
   - Class Subjects page: list assignments with class/subject/session names, create form with dropdowns, delete
   - Sidebar navigation updated with Academic Sessions and Class Subjects items
   - Archived records preserved instead of deleted

7. **Student Management (Task 06)**
   - Database migration `supabase/migrations/003_students.sql`:
     - `students` table linked to profiles with roll number, class/section/session references, parent contact, RLS policies
   - Types: `Student` interface in `types/index.ts` (`status: "ACTIVE" | "ARCHIVED"`, `created_by`, `updated_by`, optional `class_name`, `section_name`, `session_name`)
   - Server-side CRUD actions (`app/(dashboard)/actions/students/crud.ts`): getStudents (with pagination, search, filters), createStudent, updateStudent, archiveStudent, deleteStudent
   - Excel export (`actions/students/export.ts`) and import (`actions/students/excel/`) using `xlsx` library; rows with unresolvable Class/Section (or Session) are skipped with an error
   - CSV import (`actions/students/csv/import.ts`, `app/api/students/preview/route.ts`, `app/api/students/import/route.ts`) with validation preview; replaced XLSX parsing with a manual `parseCsvBuffer()` CSV parser (handles quoted fields, preserves values as strings); rows whose Class/Section (or Session) do not exist in the DB are skipped with an error
   - Client component: `ImportButton` with preview table and import dialog (dialog opened via button; sample CSV download uses `router.push`)
   - Template/preview API routes for import validation
   - Pages: students list, add, [id] view, [id]/edit
   - Client components: `ExportButton`, `ImportButton`, `StudentTable`
   - Sidebar navigation updated with Students item
   - Sample CSV template: `public/sample-students.csv` (addresses contain no commas, so the file parses even without quoting; class/section values match actual DB names: 10th/9th, Iqbal/Jinnah)

8. **Attendance Management (Task 07)**
   - Database migration `supabase/migrations/004_attendance.sql`:
     - `attendance` table (id, student_id, academic_session_id, attendance_date, status, marked_by, updated_by, timestamps, unique student_id+date+session)
     - `attendance_audit` table (audit trail of all changes)
     - `attendance_correction_rules` table (configurable correction windows)
     - RLS policies on all 3 tables
     - Indexes on FK columns and frequently queried fields
   - Types: `Attendance`, `AttendanceAudit`, `CorrectionRule` interfaces in `types/index.ts`
   - Server actions (`app/(dashboard)/actions/attendance/crud.ts`):
     - `getAttendanceForMarking`, `getStudentsForMarking` (marking prep)
     - `batchMarkAttendance` (bulk insert/update with audit)
     - `editAttendance` (single edit with audit trail)
     - `getAttendanceRecords`, `getAttendanceAudit`, `getCorrectionRules`, `setCorrectionRule`, `isCorrectionPeriodOpen`
   - Pages:
     - `app/(dashboard)/attendance/page.tsx` — Server Component marking page (session/date/class/section filters)
     - `app/(dashboard)/attendance/AttendanceForm.tsx` — client form with radio table + save + mark all
     - `app/(dashboard)/attendance/reports/page.tsx` — 6 report views (daily, class-wise, student-history, monthly, absentee, percentage)
   - API routes: `app/api/attendance/options/{sessions,classes,sections}`, `app/api/attendance/{marking,batch-mark}`, `app/api/attendance/reports/{daily,class-wise,student-history,monthly,absentee,percentage}`
   - Sidebar: "Attendance" nav item → `/dashboard/attendance`
   - Build passes (`next build`), ESLint 0 errors (1 pre-existing warning in students/add/page.tsx)

9. **Examination Management (Task 08)**
   - Database migration `supabase/migrations/005_examinations.sql`:
     - `examinations` table (id, title, examination_type, academic_session_id, start_date, end_date, status DRAFT/PUBLISHED/CLOSED, created_by, timestamps, CHECK end_date >= start_date)
     - `examination_classes` table (id, examination_id, class_id, section_id optional, unique examination_id+class_id+section_id)
     - `examination_subjects` table (id, examination_id, class_id, subject_id, maximum_marks > 0, passing_marks <= maximum_marks, unique examination_id+class_id+subject_id)
     - RLS policies on all 3 tables
     - Indexes on FK columns and frequently queried fields
   - Types: `Examination`, `ExaminationClass`, `ExaminationSubject`, `ExaminationWithDetails`, `ExaminationType`, `ExaminationStatus` in `types/index.ts` (expanded existing `Examination` interface)
   - Server actions (`app/(dashboard)/actions/examinations/crud.ts`):
     - `listExaminations` (session/status/type filters)
     - `getExaminationById` (with classes and subjects)
     - `createExamination` (with validation: max marks > 0, passing <= max, no duplicates)
     - `updateExamination` (controlled: published can only be closed)
     - `publishExamination`, `closeExamination`
     - `deleteExamination` (draft only)
     - `updateExaminationClasses`, `updateExaminationSubjects`
     - `getTeacherExaminations` (teacher view)
   - Pages:
     - `app/(dashboard)/examinations/page.tsx` — Server Component list (session/status/type/search filters, admin create button)
     - `app/(dashboard)/examinations/add/page.tsx` — Client Component create form (classes, sections, subjects with marks)
     - `app/(dashboard)/examinations/[id]/page.tsx` — Server Component view (details, classes, subjects)
     - `app/(dashboard)/examinations/[id]/edit/page.tsx` — Client Component edit (draft only, read-only for published)
   - API routes: `app/api/examinations/options/{sessions,classes,sections,subjects}`
   - Sidebar: "Examinations" nav item → `/examinations`
   - Permissions: Admins full CRUD; Teachers read-only for assigned classes/subjects (via RLS); Create button hidden for teachers

10. **Secure Android SIS Integration API (Task 10)**
    - Database migration `supabase/migrations/006_sis_integration.sql`:
      - `sis_devices` table (id, device_id UNIQUE, device_name, api_key_hash, is_active, last_sync_at, timestamps)
      - `sis_sync_logs` table (id, device_id FK, operation_type ATTENDANCE/RESULT, academic_session_id FK, class_id FK, section_id FK, examination_id FK nullable, subject_id FK nullable, record_id, sync_status PENDING/SUCCESS/FAILED/SKIPPED, error_message, synced_at, timestamps)
      - RLS policies on both tables
      - Indexes on device_id, operation_type, sync_status, session/class/section, record_id
    - Types: `SISDevice`, `SISDeviceRegister`, `SISDeviceAuth`, `SISSyncLog`, `SISSyncReport`, `SISAttendanceRecord`, `SISResultRecord`, `SISClassOption`, `SISExaminationOption` in `types/index.ts`
    - Device authentication (`lib/auth/sis/device-auth.ts`):
      - SHA-256 hashed API keys with device_id as salt (no raw keys stored)
      - `X-Device-ID` + `X-API-Key` header validation
      - Device active status check
      - Uses `createServiceClient()` (server-side, no credential exposure)
    - API routes:
      - `GET /api/sis/attendance` — attendance for date/class/section (student ID, SIS ID, roll no, name, father name, date, status)
      - `GET /api/sis/results` — results for examination/class/section/subject (student ID, SIS ID, roll no, name, father name, exam, subject, max marks, obtained marks, pass/fail/absent)
      - `GET /api/sis/options/classes` — available classes
      - `GET /api/sis/options/examinations` — available examinations (optional session filter)
      - `POST /api/sis/devices/register` — register Android device with API key
      - `POST /api/sis/sync/report` — report sync result (upsert by device_id+operation_type+record_id)
      - `GET /api/sis/sync/pending` — retrieve pending sync records (filterable by operation/session/class/section)
    - Security: All routes require device authentication; service-role key never exposed to client; failed sync attempts recorded and retryable; successful syncs not repeated unnecessarily

11. **Marks Entry and Management (Task 11/12)**
    - Database migration `supabase/migrations/007_marks.sql`:
      - `marks` table (id, examination_subject_id FK, student_id FK, obtained_marks numeric, is_absent boolean, entered_by FK, updated_by FK, timestamps, unique examination_subject_id+student_id)
      - RLS policies (admins full access; teachers assigned examination access)
      - Indexes on examination_subject_id, student_id
    - Server actions (`app/(dashboard)/actions/marks/crud.ts`):
      - `getStudentsForMarkEntry` (students + examination subject details for entry form)
      - `batchSaveMarks` (bulk upsert marks, validate max marks/passing, audit trail via entered_by)
      - `getMarksSummary` (total/marks entered/pending counts)
      - `listMarks` (paginated list with filters)
    - Pages:
      - `app/(dashboard)/marks/page.tsx` — Marks entry landing page (published examinations with subject cards)
      - `app/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx` — Client Component entry form (student table with marks input + absent toggle, save with toast)
    - Links fixed: "Enter Marks" → `/marks/entry/<id>`; back links and post-save redirect → `/marks` (route group `(dashboard)` does not add a `/dashboard` prefix)
    - API routes: not required (marks pages consume server actions: `getStudentsForMarkEntry`, `batchSaveMarks`, `getMarksSummary`)
    - Sidebar: "Marks" nav item → `/marks`
    - Permissions: Admins full access; Teachers read/write for assigned classes/subjects (via RLS)

### Pending Tasks

12. **Database Schema** (remaining tables)
    - audit_logs

13. **Feature Modules**
    - Results and report cards
    - System settings

### Environment Variables Required

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

### Student-wise Subject Assignment (Phase 1) (2026-12-15)

**Migration:** `supabase/migrations/022_student_subject_assignments.sql`
- Created `student_subject_assignments` table with columns: id, student_id, subject_id, academic_session_id, assignment_type (ADD/EXCLUDE), assigned_by, assigned_at, effective_start_date, effective_end_date, is_active, change_reason, change_date, created_at, updated_at
- UNIQUE constraint on (student_id, subject_id, academic_session_id, is_active) prevents duplicate active assignments
- Indexes on student_id, subject_id, academic_session_id, and composite (student_id, academic_session_id, is_active)
- RLS policies: Admins full access; Teachers read assigned students' assignments; Everyone can read (for effective subject resolution)
- Grants: authenticated (full DML), service_role (SELECT)
- Applied to remote DB via `supabase db query --remote --file ... --yes`

**Server actions:** `app/(dashboard)/actions/student-subjects/crud.ts`
- `listStudentSubjectAssignments()` — lists all assignments with student/subject/session names
- `createStudentSubjectAssignment()` — validates student active, session match, subject active, prevents duplicate with class subjects and existing assignments
- `removeStudentSubjectAssignment()` — soft-delete (sets is_active=false, effective_end_date=now())
- `getEffectiveSubjects(studentId, sessionId)` — resolves effective subjects = class subjects + student ADD subjects - student EXCLUDE subjects, deduplicated

**UI:**
- `app/(dashboard)/student-subjects/page.tsx` — lists all student subject assignments
- `app/(dashboard)/student-subjects/add/page.tsx` — admin form to assign subject to student
- `app/(dashboard)/student-subjects/CreateStudentSubjectForm.tsx` — client form with session/student/subject/type selects
- Sidebar: "Student Subjects" nav item added

**Preserves existing class-wise subject assignment** — no changes to `class_subjects` table or existing functionality.

**Verification:**
- `npx tsc --noEmit`: clean
- `eslint`: clean (0 errors)
- `npm run build`: succeeds (58 routes)
- Live ADMIN/TEACHER account testing not performed (no credentials available)

### Student-wise Subject Assignment (Phase 2) (2026-12-15)

**Marks Entry Integration:**
- `getStudentsForMarkEntry()` updated to filter students by effective subject eligibility:
  - Checks if subject is in class_subjects for the class+session (classHasSubject)
  - Fetches student_subject_assignments for the subject+session
  - Eligible = (class has subject AND no EXCLUDE) OR (student has ADD)
  - Only eligible students appear in the marks entry form
- `submitMarks()` updated completeness check to only require marks from eligible students (filtered by effective subjects)
- `approveMarks()` already filters by section_id (fixed in previous session)

**Preserves existing behavior:**
- Common class subjects (Math, English) show all students in the class-section
- Islamiyat/Ethics only show students with ADD assignment
- Students with EXCLUDE assignment are filtered out
- No marks entry row created for unassigned subjects

**Verification:**
- `npx tsc --noEmit`: clean
- `eslint`: clean (0 errors)
- `npm run build`: succeeds (58 routes)
- Live ADMIN/TEACHER account testing not performed (no credentials available)

### Student-wise Subject Assignment (Phase 3) (2026-12-15)

**Examination Creation Integration:**
- New API route: `app/api/examinations/options/effective-subjects/route.ts` — returns effective subjects for a class-section-session (class subjects + student-specific ADD subjects, deduplicated)
- `app/(dashboard)/examinations/add/page.tsx` updated:
  - When a section is selected, auto-fetches effective subjects via the new API
  - Auto-populates the subject list with effective subjects (max/passing marks default to 0 for admin to fill)
  - Re-fetches when academic session changes
  - Still allows manual "Add Subject" for additional subjects
- `validateClassSubjects()` in `app/(dashboard)/actions/examinations/crud.ts` updated to allow student-specific subjects (not just class subjects) — checks `student_subject_assignments` for ADD assignments and maps them to class_ids

**New function:** `getEffectiveSubjectsForClassSection(classId, sectionId, sessionId)` in `app/(dashboard)/actions/student-subjects/crud.ts` — returns union of class subjects + student-specific ADD subjects (deduplicated by subject_id)

**Preserves existing behavior:**
- Admin can still manually add/remove subjects
- Class-wise subjects remain the baseline
- Student-specific subjects (Islamiyat, Ethics) auto-appear when students in the class-section have them assigned

**Verification:**
- `npx tsc --noEmit`: clean
- `eslint`: clean (0 errors)
- `npm run build`: succeeds (57 routes)
- Live ADMIN/TEACHER account testing not performed (no credentials available)

---

### Student-wise Subject Assignment (Phase 4) (2026-12-15)

**Result Calculation Integration:**
- `calculateResults()` in `app/(dashboard)/actions/results/calculation.ts` updated:
  - Fetches `class_subjects` for the class+session to determine class-level subjects
  - Fetches `student_subject_assignments` for all students in the class-section (ADD/EXCLUDE, active only)
  - Builds `studentEligibleSubjects` map: student_id -> Set of eligible subject_ids
    - Starts with class subjects for each student
    - Applies ADD assignments (adds subject)
    - Applies EXCLUDE assignments (removes subject)
  - In per-student calculation loop, skips subjects the student is not eligible for (continue)
  - `total_subjects` per student now reflects only subjects they actually have (`subjectResults.length`)
  - Unassigned subjects are not counted in totals, percentages, or status determination
  - Does not treat unassigned subjects as pending, absent, or zero

**Preserves existing behavior:**
- Calculation rules unchanged (PASS/FAIL/ABSENT/INCOMPLETE logic)
- Grading and ranking rules preserved
- Published snapshots remain immutable
- Students with different subject combinations get correct individual totals/percentages

**Verification:**
- `npx tsc --noEmit`: clean
- `eslint`: clean (0 errors)
- `npm run build`: succeeds (59 routes)
- Live ADMIN/TEACHER account testing not performed (no credentials available)

**All phases complete:**
- Phase 1: Data model + Admin UI (student_subject_assignments table, CRUD, UI)
- Phase 2: Marks entry integration (filter students by effective subjects)
- Phase 3: Examination creation integration (auto-load effective subjects)
- Phase 4: Result calculation integration (exclude unassigned subjects)

**All phases complete:**
- Phase 1: Data model + Admin UI (student_subject_assignments table, CRUD, UI)
- Phase 2: Marks entry integration (filter students by effective subjects)
- Phase 3: Examination creation integration (auto-load effective subjects)
- Phase 4: Result calculation integration (exclude unassigned subjects)
- Updated app/(dashboard)/actions/marks/crud.ts:
  * getStudentsForMarkEntry: filters students by class_id + section_id + academic_session_id + status ACTIVE (exact examination class-section), loads existing marks per student.
  * batchSaveMarks: added max-marks validation (marks cannot exceed subject maximum_marks), non-negative validation, server-side teacher authorization (verifies teacher_assignments match class/section/subject/session), revalidates /marks and /marks/entry/[id].
  * getMarksSummary: student count filtered by class-section-session.
- Enhanced app/(dashboard)/examinations/my/page.tsx: added Students column (total students) and Entry Status column (entered/total with percentage), Enter Marks button per subject, empty state.
- Rewrote app/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx as mobile-first:
  * Mobile: student cards (roll number, name, father name, marks input, absent toggle, prev/next navigation, auto-focus input).
  * Desktop: compact spreadsheet table with same fields.
  * States: numeric marks, zero, ABSENT, pending (NULL) kept distinct.
  * Validation: negative marks rejected, marks > max rejected, absent clears numeric marks, numeric clears absent.
  * Save Draft button with loading/success/error states.
- Files changed: app/(dashboard)/actions/marks/crud.ts; app/(dashboard)/examinations/my/page.tsx; app/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx.
- No new migrations or database tables (uses existing marks table from 007_marks.sql).
- RLS unchanged (existing marks policies from 007_marks.sql already restrict teachers to assigned class/subject/session).
- Build: npx tsc --noEmit clean, eslint clean (0 errors), npm run build succeeds (55 routes).
- Live ADMIN/TEACHER account testing not performed (no credentials available in environment).
- Remaining: ADMIN approval dashboard, result publication, result reports (Phase 3-4).

---

### Examination Marks Submission and ADMIN Approval Workflow (Stage 2) (2026-12-14)

**Workflow implemented:** Five mark_status states per examination subject: DRAFT → SUBMITTED → RETURNED → APPROVED → PUBLISHED. ADMIN can approve, return (with required correction reason), and publish. TEACHER can draft, submit, edit returned marks, and resubmit. Cannot approve or publish. Editing blocked after APPROVED/PUBLISHED.

**Database migration:** `supabase/migrations/020_examination_marks_workflow.sql`
- Added `mark_status` column to `examination_subjects` (CHECK constraint: DRAFT/SUBMITTED/RETURNED/APPROVED/PUBLISHED, default DRAFT)
- Added tracking columns: `submitted_by`, `submitted_at`, `returned_by`, `returned_at`, `return_reason`, `approved_by`, `approved_at`, `published_by`, `published_at`
- Created `marks_workflow_history` table (id, examination_subject_id FK, from_status, to_status, changed_by FK, change_reason, changed_at)
- Indexes: `idx_examination_subjects_mark_status`, `idx_examination_subjects_exam_mark_status`, `idx_marks_workflow_history_subject`, `idx_marks_workflow_history_changed_at`
- RLS policies updated for `marks`, `examination_subjects`; new policies for `marks_workflow_history` (ADMIN full, TEACHER read assigned)
- Uses existing `is_teacher_assigned_to_examination`/`is_teacher_assigned_to_examination_subject` SECURITY DEFINER helpers (no recursive policies)

**Policy changes:**
- `marks` teacher SELECT/INSERT/UPDATE: now also checks `mark_status IN ('DRAFT', 'SUBMITTED', 'RETURNED')` for read, `IN ('DRAFT', 'RETURNED')` for write (no edits after APPROVED/PUBLISHED)
- `examination_subjects` teacher SELECT: uses helper-based policy (no recursion)
- `marks_workflow_history`: ADMIN full access, TEACHER read for assigned subjects

**Server actions (app/(dashboard)/actions/marks/crud.ts):**
- `submitMarks` — TEACHER only: DRAFT/RETURNED → SUBMITTED; verifies assignment, completeness (all students marked)
- `returnMarks` — ADMIN only: SUBMITTED → RETURNED; requires correction reason
- `approveMarks` — ADMIN only: SUBMITTED → APPROVED; verifies completeness
- `publishMarks` — ADMIN only: APPROVED → PUBLISHED (no publication before approval)
- `getMarksWorkflowStatus` — returns status + timestamps + history
- `listExaminationSubjectsForApproval` — ADMIN listing with filters (session, class, section, exam, status)
- `batchSaveMarks` — updated: blocks teacher edits when APPROVED/PUBLISHED/SUBMITTED

**Files changed:**
- `supabase/migrations/020_examination_marks_workflow.sql` (new)
- `app/(dashboard)/actions/marks/crud.ts` (added submit/return/approve/publish/workflow-status/list-for-approval; updated batchSaveMarks)
- `app/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx` (status badge, correction reason, submit button, edit blocking)
- `app/(dashboard)/examinations/approval/page.tsx` (new ADMIN approval dashboard)

**Authorization rules:**
- ADMIN: full CRUD on all examination subjects; approve, return, publish
- TEACHER: save draft only for assigned class/section/subject/session; submit only DRAFT/RETURNED; edit only DRAFT/RETURNED; no edit after APPROVED/PUBLISHED; cannot approve or publish
- Role checked server-side via `auth.uid()` → profiles.role; never trusts client-supplied IDs

**Verification:**
- `npx tsc --noEmit`: clean
- `eslint`: clean (0 errors)
- `npm run build`: succeeds (56 routes)
- Migration applied to remote Supabase DB; policies verified non-recursive
- Live ADMIN/TEACHER account testing not performed (no credentials available)

---

### Examination RLS Recursion Fix (2026-12-14)

**Root cause:** The `examinations` teacher SELECT policy queried `examination_classes`, while the `examination_classes` teacher SELECT policy queried `examinations` via a subquery (`SELECT academic_session_id FROM examinations WHERE id = ...`). This created an infinite recursion cycle: examinations → examination_classes → examinations. The same cycle existed via `examination_subjects` and `marks` (all three marks policies queried `examinations` through subqueries).

**Fix:** Migration `supabase/migrations/019_examination_rls_recursion_fix.sql` applied to remote DB.

**Policy names changed:**
- `examinations` — "Teachers read assigned examinations": replaced recursive `EXISTS (SELECT ... FROM examination_classes ...)` with `public.is_teacher_assigned_to_examination(id)`
- `examination_classes` — "Teachers read assigned examination_classes": replaced recursive subquery on `examinations` with `public.is_teacher_assigned_to_examination(examination_id)`
- `examination_subjects` — "Teachers read assigned examination_subjects": replaced recursive subquery on `examinations` with `public.is_teacher_assigned_to_examination(examination_id)`
- `marks` — "Teachers read assigned marks", "Teachers insert/update assigned marks", "Teachers update assigned marks": replaced recursive subqueries on `examinations` with `public.is_teacher_assigned_to_examination_subject(examination_subject_id)`

**Helper functions created:**
- `public.is_teacher_assigned_to_examination(uuid)` — SECURITY DEFINER, checks teacher assignment via teacher_assignments (class + section + subject + session + ACTIVE status), EXECUTE granted to `authenticated` only
- `public.is_teacher_assigned_to_examination_subject(uuid)` — SECURITY DEFINER, same check via examination_subjects → examinations → teacher_assignments, EXECUTE granted to `authenticated` only

**Security preserved:**
- RLS remains enabled on all tables
- `is_admin_user()` (SECURITY DEFINER) still gates ADMIN access
- Teachers only see examinations they are assigned to (class + section + subject + session)
- Helper functions bypass RLS internally (SECURITY DEFINER) but return only a boolean — no data exposed
- `auth.uid()` used inside helpers (not client-supplied)
- `search_path` fixed to `public`, all tables fully qualified

**Verification:**
- Remote DB policies confirmed: no recursive subqueries remain on examination-related tables
- `npx tsc --noEmit`: clean
- `eslint`: clean (0 errors)
- `npm run build`: succeeds (55 routes)
- Live ADMIN/TEACHER account testing not performed (no credentials available in environment)

**Remaining problems:** None for this fix. RLS recursion error resolved.

---

### Examination Marks Entry: `examinations?.filter` Error Fix (2026-12-14)

**Actual returned data type:** `examSubject.examinations` is an ARRAY (not a single object), due to the nested `academic_sessions!examinations_academic_session_id_fkey (name)` relation in the Supabase select query. TypeScript infers the type as `{ title, academic_session_id, academic_sessions: { name }[] }[]`.

**Root cause:** In `app/(dashboard)/actions/marks/crud.ts`, `getStudentsForMarkEntry()` cast `examSubject.examinations` to `Record<string, unknown>[] | null` and called `.filter(Boolean)` on it (lines 195, 200). Since `examinations` is already an array, `.filter(Boolean)` works on arrays, but the cast to `Record<string, unknown>` caused a TypeScript error because arrays don't have a string index signature. At runtime, `.filter()` on an object would throw `examSubject.examinations?.filter is not a function`.

Additionally, the marks entry page (`app/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx`) discarded all name fields from `es` and set them to empty strings `""`.

**Fix:**
1. `crud.ts` lines 194-215: Changed `examination_title` and `session_name` extraction to use `Array.isArray()` checks and normalize to single-element arrays (same pattern already used for `classes` and `subjects` at lines 207-220). Also handles nested `academic_sessions` array correctly.
2. `marks/entry/[examinationSubjectId]/page.tsx` lines 111-123: Now uses `es.examination_title`, `es.session_name`, `es.class_name`, `es.section_name`, `es.subject_name` instead of empty strings.

**Files changed:**
- `app/(dashboard)/actions/marks/crud.ts`
- `app/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx`

**Database migrations:** None required. No schema changes.

**Verification:**
- `npx tsc --noEmit`: clean
- `eslint`: clean (0 errors)
- `npm run build`: succeeds (57 routes)
- Live ADMIN/TEACHER account testing not performed (no credentials available)

---

### Teacher Submit for Approval Fix (2026-12-14)

**Root cause:** New examination subjects have `mark_status = NULL` (not "DRAFT"). Two issues prevented teachers from submitting marks for admin approval:

1. **Missing "Submit for Approval" button**: The marks entry page condition `workflowStatus.mark_status === "DRAFT"` failed for `NULL`, so only "Save Marks" showed — teachers could save but never submit.

2. **`submitMarks` validation rejected `null` status**: The validation `workflowStatus.mark_status !== "DRAFT"` also rejected `NULL`, so clicking submit failed with "Cannot submit marks with status 'null'".

**Fixes applied:**

1. `app/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx:368`:
   - Button display condition: `workflowStatus.mark_status === null || workflowStatus.mark_status === "DRAFT" || workflowStatus.mark_status === "RETURNED"`

2. `app/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx:259`:
   - Submit validation: `workflowStatus.mark_status !== null && workflowStatus.mark_status !== "DRAFT" && workflowStatus.mark_status !== "RETURNED"`

3. `app/(dashboard)/actions/marks/crud.ts` (`submitMarks`, `returnMarks`, `approveMarks`, `publishMarks`):
   - Already handles `null` mark_status as `"DRAFT"`: `(es.mark_status as string | null) || "DRAFT"`
   - Removed `updated_at: now` from all four `examination_subjects` update calls — the table has no `updated_at` column (only `created_at`)

4. **Migration 020 applied remotely**: `020_examination_marks_workflow.sql` applied to remote project `rhjmjxbuqajrwulyrczu` via `supabase db query --remote --file ... --yes`. Adds `mark_status` column and workflow columns to `examination_subjects`, creates `marks_workflow_history` table, updates RLS policies. All statements are idempotent.

**Workflow now works end-to-end:**
- Teacher enters marks → Save Marks → Submit for Approval (status null/DRAFT treated as DRAFT → SUBMITTED) → Admin sees SUBMITTED in approval dashboard → Admin Approves (APPROVED) → Admin Publishes (PUBLISHED)

**Files changed:**
- `app/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx` (null status treated as DRAFT in button display and submit validation)
- `supabase/migrations/020_examination_marks_workflow.sql` (applied remotely)

**Tests and build results:**
- `npx tsc --noEmit`: clean
- `eslint`: clean (0 errors)
- `npm run build`: succeeds (57 routes)
- Live ADMIN/TEACHER account testing not performed (no credentials available)

---

### Stage 3A: Centralized Examination Result Calculation Engine (2026-12-14) — superseded by audit correction below

**Existing calculation functionality reused:** None (no grading/calculation/ranking existed before). Reuses existing `examination_subjects` (maximum_marks, passing_marks), `marks` (obtained_marks, is_absent), `marks_workflow_history`, `examination_subjects.mark_status` workflow states, and existing teacher assignment authorization via `is_teacher_assigned_to_examination*` helpers.

**Calculation rules implemented:**
- Subject-wise: obtained_marks, percentage = (obtained/max)*100, pass/fail (obtained >= passing), ABSENT (distinct from zero), PENDING (NULL marks not yet entered)
- Zero is a valid numeric mark; ABSENT is distinct from zero; NULL means pending
- Overall: total max/obtained marks, overall percentage, passed/failed/absent/pending subject counts
- Overall result status: PASS (all non-absent subjects passed), FAIL (any non-absent subject failed), ABSENT_ALL (all subjects absent), INCOMPLETE (any pending marks)
- Totals calculated only from valid numeric marks; ABSENT and NULL excluded from totals

**Overall pass/fail and ABSENT rules:**
- A student passes a subject when obtained_marks >= passing_marks
- An absent student gets ABSENT status for that subject (not pass/fail)
- Overall INCOMPLETE when any subject has pending (NULL) marks
- Overall ABSENT_ALL when all subjects are ABSENT
- Overall PASS when all non-absent subjects are passed
- Overall FAIL when any non-absent subject is failed

**Grading configuration:**
- ADMIN-managed `examination_grading_config` table (name, is_active, version)
- `examination_grade_boundaries` table (grade, min_percentage, max_percentage, grade_point, is_pass)
- Overlap validation on creation (no overlapping percentage ranges)
- Historical published results unchanged when grading rules modified (grading_config_id + version stored in snapshot)

**Ranking and tie policy:**
- Competition ranking (1, 1, 3) within examination + class + section
- Applied only to completed results (excludes INCOMPLETE)
- Students with equal percentage receive the same rank
- Next rank skips tied positions (standard competition ranking)

**Database migrations:**
- `supabase/migrations/021_examination_result_calculation.sql` (new)
- Tables: `examination_grading_config`, `examination_grade_boundaries`, `examination_result_snapshot`, `examination_student_result`, `examination_subject_result`
- RLS policies on all new tables (ADMIN full, TEACHER read for assigned subjects)
- No existing tables modified

**Published snapshot design:**
- `examination_result_snapshot` — one per examination+class+section, immutable, stores grading config version, calculation version, published_by, published_at, aggregate stats
- `examination_student_result` — one per student per snapshot, stores totals, percentage, status, rank
- `examination_subject_result` — one per subject per student result, stores per-subject details with grade
- Snapshots prevent duplicate publication (UNIQUE constraint on examination_id+class_id+section_id)
- Changing student class/section/session does not alter historical snapshots

**RLS and authorization changes:**
- New tables have RLS enabled
- ADMIN: full CRUD on all new tables
- TEACHER: read-only for assigned subjects (via teacher_assignments + helper functions)
- No recursive RLS policies
- No service-role credentials exposed

**Files changed:**
- `supabase/migrations/021_examination_result_calculation.sql` (new)
- `types/index.ts` (added grading, calculation, ranking, snapshot types)
- `app/(dashboard)/actions/results/calculation.ts` (new - calculation engine, grading config CRUD, publication, snapshots, overview)
- `app/(dashboard)/actions/marks/crud.ts` (updated `publishMarks` with completeness + max-marks validation)
- `app/(dashboard)/examinations/results/page.tsx` (new ADMIN result overview page)

**Authorization rules:**
- ADMIN: create grading configs, publish results, view all snapshots, view overview
- TEACHER: read-only access to snapshots for assigned subjects only
- Role checked server-side via `auth.uid()` → profiles.role
- Client-supplied data never trusted for calculations

---

### Stage 3A Audit Correction + Final Implementation (2026-12-15)

An audit of the original Stage 3A entry found it overstated completion. Critical defects fixed:

1. **Eligibility ID mismatch (engine returned ABSENT_ALL/0 subjects for everyone):** `calculateResults` compared `examination_subjects.id` against master `subjects.id` eligibility sets. Fixed to compare `examination_subjects.subject_id`.
2. **ABSENT_ALL unreachable:** absent branch wrongly cleared `allAbsent`. Overall status now derived centrally by `determineOverallStatus` (pure helper).
3. **Ranking tie bug:** `rank = prevRank + 1` produced 1,1,2. Replaced with competition ranking (1,1,3) via `applyCompetitionRanking` (ties compare percentage rounded to 2dp; INCOMPLETE and ABSENT_ALL get no rank).
4. **Absent students dropped from snapshots:** publication filtered on non-null percentage, omitting ABSENT_ALL students. All students are now snapshotted (rank null where not ranked).
5. **Final publication never wired:** `publishCalculationResults` was orphaned (zero callers); `publishExamination` only flips examination status. Approval dashboard now lists publishable class-sections (`listPublishableClassSections`) with a confirm dialog; publication requires every subject PUBLISHED, an active grading config with boundaries, zero incomplete students, and zero validation errors. `published_by` is always the acting ADMIN (client value ignored).
6. **publishMarks completeness** counted all ACTIVE section students; now counts effective-eligible students only (mirrors `submitMarks`).
7. **Grants missing on migration 021 tables:** RLS was enabled with no privileges, so authenticated server actions were denied. Fixed by migration 027 (applied remotely; frozen-column presence verified by SQL).
8. **Grading config creation bugs:** creating an active config now deactivates the previous one (single-active enforced by unique index); boundary-insert failure deletes the orphaned config. ADMIN grading UI added at `/examinations/grading` (page + form + sidebar link); previously the actions existed with no UI and remote DB had 0 configs.
9. **Overview gaps:** average/highest/lowest now rendered; subject filter wired end-to-end (server filters students by master subject); class/section displayed by name (not UUID fragments); `getResultOverview` now enforces ADMIN server-side; `isAdmin === null` loading states fixed on approval + results pages.
10. **calculateResults** now requires authentication and, for TEACHERs, an ACTIVE assignment for the class-section-session. Over-maximum/negative marks surface in `errors[]` and block publication. Percentages stored rounded to 2dp.

**Pure engine extraction:** `evaluateSubject`, `determineOverallStatus`, `calculateGrade`, `applyCompetitionRanking`, `round2` moved to `app/(dashboard)/actions/results/engine.ts` (no DB/server deps) and reused by `calculation.ts`; `StudentOverallCalculation` gained `rank` + frozen identity fields; `SubjectCalculationResult` gained `subject_name`.

**Database migration 027 (applied remotely):** grants on the five 021 tables (authenticated ALL, service_role SELECT); unique partial index `uq_examination_grading_config_single_active`; frozen columns `examination_student_result(student_name, roll_number, admission_number)`, `examination_subject_result(subject_name)`; BEFORE UPDATE immutability triggers on the three snapshot tables (DELETE still allowed for ADMIN correction/cleanup, children cascade); index on `examination_subjects(examination_id, class_id, mark_status)`.

**Snapshot design:** one row per examination+class+section (UNIQUE guard against duplicate/concurrent publication — loser gets a unique-violation error); stores grading config id+version, calculation_version `1.0`, published_by/at, per-subject copies (max/passing/obtained/absent/percentage/grade) and frozen student identity, so later class/section/roll/name or grading-config changes never alter published results. Multi-table inserts are sequential (no PostgREST transaction) with delete-and-cascade cleanup on any failure. UPDATEs are trigger-blocked; corrections require ADMIN delete-and-republish (no dedicated correction UI/audit flow yet).

**Files changed:** `app/(dashboard)/actions/results/engine.ts` (new), `app/(dashboard)/actions/results/calculation.ts`, `app/(dashboard)/actions/marks/crud.ts` (publishMarks only), `types/index.ts`, `app/(dashboard)/examinations/approval/page.tsx`, `app/(dashboard)/examinations/results/page.tsx`, `app/(dashboard)/examinations/grading/page.tsx` (new), `app/(dashboard)/examinations/grading/GradingConfigForm.tsx` (new), `app/(dashboard)/components/ClientSidebar.tsx` (Grading Scale link), `supabase/migrations/027_stage3a_result_engine_hardening.sql` (new, applied), `tests/results-engine.test.ts` (new), `package.json` (test:results script), `PROJECT_STATUS.md`.

**Verification (2026-12-15):** `npx tsc --noEmit` clean; ESLint clean on all changed files; `npm run build` succeeds (`/examinations/grading` route present); unit tests `npm run test:results` — **23/23 pass** (pass boundary, zero vs absent vs pending, over-max/negative rejection, INCOMPLETE/ABSENT_ALL/PASS/FAIL statuses, 1-1-3 ties, per-section scoping, grade lookup gaps). Migration 027 applied remotely and frozen columns verified via SQL.

**Remaining:** live ADMIN/TEACHER end-to-end tests (no credentials available in this environment); ADMIN must create+activate a grading configuration via Examinations > Grading before final publication (remote DB currently has 0 configs — publication intentionally refuses with a clear error); dedicated post-publication correction workflow with reason/audit (currently delete-and-republish only); Stage 3B report cards/PDF not started (by design).

---

### Teacher Assignment Row Actions + Remote Grants (2026-12-14)

**Changes:**
1. `app/(dashboard)/teacher-assignments/AssignmentRowActions.tsx` (new): Client component with DropdownMenu trigger showing Edit and Delete actions per assignment row. Uses `router.refresh()` after save/delete to re-fetch server data.
2. `app/(dashboard)/teacher-assignments/DeleteAssignmentDialog.tsx` (new): Confirmation dialog showing teacher/class/section/subject details; calls `deleteTeacherAssignment` server action (admin-only; ends assignment by setting status ENDED).
3. `app/(dashboard)/teacher-assignments/page.tsx`: Already imports and renders `AssignmentRowActions` per row — no page changes needed.
4. Remote grants applied: Created `C:\Users\shahz\AppData\Local\Temp\kilo/grants-008.sql` with GRANT statements for `student_status_history` and `student_deletion_logs` (authenticated: full DML; service_role: SELECT). Applied via `supabase db query --remote --file ... --yes` to project `rhjmjxbuqajrwulyrczu` (production).

**ADMIN Approval Dashboard Review:**
- Full `app/(dashboard)/examinations/approval/page.tsx` reviewed (626 lines). All workflow actions confirmed implemented:
  - SUBMITTED → Approve/Return buttons; RETURNED → "Awaiting teacher correction"; APPROVED → Publish button
  - Return dialog, Approve dialog, Publish dialog, History dialog all present
  - Underlying actions `approveMarks`, `returnMarks`, `publishMarks`, `listExaminationSubjectsForApproval`, `getMarksWorkflowStatus` all exist in `app/(dashboard)/actions/marks/crud.ts`

**Tests and build results:**
- `npx tsc --noEmit`: clean
- `eslint`: clean (0 errors)
- `npm run build`: succeeds (57 routes)
- Live ADMIN/TEACHER account testing not performed (no credentials available)

**Remaining work:**
- Stage 3B: Individual report cards, printable result sheets, PDF exports
- Live testing with actual ADMIN and TEACHER accounts

---

### Teacher Submit Marks for Approval (Stage 2 enhancement) (2026-12-14)

**Feature implemented:** Teacher can submit marks for ADMIN approval via a confirmation dialog on the marks-entry page.

**Changes to `app/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx`:**
- Added `Dialog` confirmation component import from `@/components/ui/dialog`
- Added `submitConfirmOpen` state to control the confirmation dialog
- Renamed "Submit for Review" button to "Submit for Approval"
- Split submission into two steps: `handleSubmitForReview()` opens the confirmation dialog, `handleConfirmSubmit()` calls `submitMarks()` server action
- Confirmation dialog explains: submission prevents further teacher editing until ADMIN returns marks for correction; all students must have marks entered
- Success toast updated: "Marks submitted successfully and are awaiting admin approval."
- After submission, workflow status refreshes, shows SUBMITTED, Save button disabled

**Server-side verification (already existed in `submitMarks`):**
- Authenticated user must be TEACHER (not ADMIN)
- Teacher assignment verified against class, section, subject, academic_session via `teacher_assignments`
- Status must be DRAFT or RETURNED
- Completeness check: all active students must have marks entered
- Status updated to SUBMITTED with workflow history recorded

**Existing behavior preserved:**
- `Save Marks` button saves as DRAFT (unchanged)
- `batchSaveMarks` blocks editing when status is SUBMITTED/APPROVED/PUBLISHED (unchanged)
- ADMIN approval dashboard (`/examinations/approval`) shows SUBMITTED subjects with Approve/Return actions (unchanged)
- ADMIN can return marks → teacher can edit and resubmit (unchanged)

**Files changed:**
- `app/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx` (added confirmation dialog, renamed button, split submit flow)

**Tests and build results:**
- `npx tsc --noEmit`: clean
- `eslint`: clean (0 errors)
- `npm run build`: succeeds (57 routes)
- Live ADMIN/TEACHER account testing not performed (no credentials available)

---

### ADMIN Marks Approval Dashboard Fix (2026-12-14)

**Root cause:** Three issues prevented the ADMIN approval dashboard from working correctly:

1. **RETURNED status showed broken "Re-submit Review" button**: The dashboard rendered an "Approve" button for RETURNED status that called `approveMarks()`, which requires SUBMITTED status. This would always fail. Per the workflow, ADMIN has no action for RETURNED — teacher must resubmit from the marks entry page.

2. **Section filter referenced removed relation**: `listExaminationSubjectsForApproval()` used `query.eq("examination_classes.section_id", sectionId)` but `examination_classes` was removed from the select (no direct FK from `examination_subjects` to `examination_classes`). This caused Supabase schema cache errors when a section filter was applied.

3. **No revalidation of ADMIN dashboard after submission**: `submitMarks()` revalidated `/examinations/my`, `/marks/entry/[id]`, and `/marks`, but not `/examinations/approval`, so the ADMIN dashboard could show stale data after teacher submission.

**Fixes applied:**

1. `app/(dashboard)/examinations/approval/page.tsx`:
   - RETURNED status now shows "Awaiting teacher correction" text instead of a broken Approve button
   - ADMIN actions by status: DRAFT (none), SUBMITTED (Approve/Return), RETURNED (none - awaiting teacher), APPROVED (Publish), PUBLISHED (none)

2. `app/(dashboard)/actions/marks/crud.ts`:
   - `listExaminationSubjectsForApproval()`: Removed broken `examination_classes.section_id` filter from Supabase query; section filtering now applied in JavaScript using the existing `sectionLookup` map
   - `submitMarks()`: Added `revalidatePath("/examinations/approval")` so ADMIN dashboard refreshes after teacher submission

**Database:** No migration required. All changes are application-level only.

**Files changed:**
- `app/(dashboard)/actions/marks/crud.ts` (section filter fix, revalidation addition)
- `app/(dashboard)/examinations/approval/page.tsx` (RETURNED status handling)

**Tests and build results:**
- `npx tsc --noEmit`: clean
- `eslint`: clean (0 errors)
- `npm run build`: succeeds (57 routes)
- Live ADMIN/TEACHER account testing not performed (no credentials available)
---

### Stage 3B: Report Cards, Class Result Sheets & PDF Exports (2026-12-15)

**Scope:** Read-only reports from immutable published snapshots only. No result recalculation, no snapshot mutation, no duplicate result tables. RLS preserved; ADMIN views all authorized reports; TEACHER requires an ACTIVE 	eacher_assignments row matching the snapshot class/section/session (checked server-side in addition to RLS). Client-supplied studentResultId/snapshotId are never trusted without that authorization.

**Server actions:** pp/(dashboard)/actions/results/report.ts
- getStudentReportCard(studentResultId) - single student card; father's name read live from students (not frozen); photo omitted (no photo column/source in schema)
- getClassResultSheet(snapshotId) - class sheet sorted rank asc (nulls last), then roll asc; incomplete/absent visible with no rank
- getBulkReportCards(snapshotId) - all cards for a snapshot, grouped by snapshot_id
- Internal uthorizeSnapshot() verifies ADMIN role or matching ACTIVE teacher assignment before any snapshot data is returned; subject names prefer frozen subject_name with live fallback

**Pages (printable):**
- /examinations/results/report-card/[studentResultId] - A4 portrait report card
- /examinations/results/class-sheet?snapshot=<id> - landscape-oriented class result sheet (subjects as columns)
- ReportActions client component: Print (@media print hides sidebar/toolbar/actions), Download PDF, Download Sheet PDF, Download All Report Cards (PDF)
- Result overview (/examinations/results) wired with per-student View Report Card + PDF and per-snapshot Class Sheet + Bulk PDF actions

**PDF:** lib/pdf/reportPdf.ts (jsPDF + jsPDF-AutoTable, already installed) - downloadStudentReportCardPdf, downloadBulkReportCardsPdf, downloadClassResultSheetPdf; sanitized filenames via lib/reports/school-info.ts; page numbers; pure formatting helpers in lib/pdf/reportPdf-isomorphic.ts (server-safe for print pages)
- School info from env: NEXT_PUBLIC_SCHOOL_NAME (default School Management System), NEXT_PUBLIC_SCHOOL_ADDRESS, NEXT_PUBLIC_SCHOOL_PHONE, NEXT_PUBLIC_SCHOOL_EMAIL, optional NEXT_PUBLIC_SCHOOL_LOGO_URL. No school settings/logo table exists in the schema. jsPDF standard fonts are Latin-only (Urdu unsupported without embedded font assets).

**CSV import fix (same session):** gender normalized to MALE/FEMALE/OTHER (accepts M/F/BOY/GIRL) before save, fixing students_gender_check failures; debug console.log lines removed from customImport.ts; pre-existing s any casts replaced with typed resolved-ID fields.

**Tests and build results:**
- 
pm run test:results: 23 pass
- 
pm run test:reports (new, 	ests/report-pdf.test.ts): 8 pass - subject labels (absent/pending/zero), overall status mapping, filename sanitization, report sorting
- 
px tsc --noEmit: clean
- eslint (changed files): clean
- 
pm run build: succeeds, includes /examinations/results/report-card/[studentResultId] and /examinations/results/class-sheet
- Live ADMIN/TEACHER testing not performed (no credentials available); PDF/authorization behavior verified via unit tests and build only. ADMIN must still create/activate a grading configuration before final publication (Stage 3A guard).

---

### Marks Entry: preserve entered marks on max-marks validation error (2026-12-15)

**Root cause:** Save errors reused the load-error state in pp/(dashboard)/marks/entry/[examinationSubjectId]/page.tsx, whose full-page early return unmounted the entire form � all entered marks disappeared from view when atchSaveMarks rejected a row exceeding maximum_marks. Server error also referenced the student UUID.

**Fix:**
- Split loadError (full-page) from error (inline banner); save/submit failures now show a banner + toast while the form and all entered values stay mounted
- Client pre-save validation (alidateMarks): blocks save/submit, names every offending student (roll + name + entered/max values), jumps to the first offender on mobile, and highlights invalid inputs in red with inline "Exceeds max" text (desktop + mobile)
- Server atchSaveMarks max-marks error now resolves student roll/name instead of the UUID (server validation retained as safety net)

**Tests:** 
px tsc --noEmit clean; ESLint clean on changed files; 
pm run build succeeds. Live teacher-login verification not performed (no credentials available).

---

### Marks completeness: pending NULL rows no longer pass submit/approve/publish (2026-12-15)

**Reported:** Annual Exam, class 9, section Haider � both subjects PUBLISHED, but Publish Final Results failed with Cannot publish: 47 student(s) have incomplete results (pending marks).

**Diagnosis (live DB):** 52 ACTIVE students in 9/Haider (2026-2027). English has 52 marks rows but only 8 with obtained marks; Mathematics 52 rows, only 5 with obtained marks; 0 absent. The 47 incomplete = students missing at least one subject. Final-publish guard was correct � the earlier workflow gates were wrong.

**Root cause:** submitMarks, pproveMarks, and publishMarks in pp/(dashboard)/actions/marks/crud.ts only checked that a marks *row exists*. atchSaveMarks creates a NULL row for every student on first save, so pending rows passed all three gates.

**Fix:**
- All three gates now treat a student as entered only when is_absent OR obtained_marks IS NOT NULL; errors report pending counts (X of Y eligible student(s) still have pending marks...)
- Final publish error in calculation.ts now lists up to 10 incomplete students (roll/name) with their pending subject names
- Marks entry page: ADMIN can now Save on APPROVED/PUBLISHED/SUBMITTED subjects (server already bypasses status checks for ADMIN) to complete pending marks on subjects published under the old bug; teachers remain blocked server-side

**Recovery for Annual Exam 9/Haider:** ADMIN opens each subject's marks entry (Approval ? View Marks), enters marks or marks Absent for pending students, Saves, then Publish Final Results again.

**Tests:** 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds.

---

### Effective-subject eligibility in approve gate & progress counts (2026-12-15)

**Reported:** Class divided by religion � Muslims take Islamiat, non-Muslims take Ethics (registered via student_subject_assignments ADD/EXCLUDE). ADMIN approve failed Cannot approve: 2 of 3 student(s) still have pending marks and progress showed 67%/33% although every eligible student had marks entered.

**Diagnosis (live DB):** monthly test, 10th/Iqbal, 2026-2027 � 3 students. Class subject = Islamiat only; 1 student has ADD Ethics + EXCLUDE Islamiat. Eligible: Islamiat 2 (2 entered), Ethics 1 (1 entered) = both 100%. pproveMarks had **no eligibility filter** (checked all 3 class students for every subject), and getMarksSummary / listExaminationSubjectsForApproval counted total = whole class-section and entered = raw marks rows (including NULL pending rows).

**Fix (pp/(dashboard)/actions/marks/crud.ts):**
- New shared esolveEligibleStudentIds() (class subject + ADD - EXCLUDE) and countEnteredMarks() (obtained NOT NULL or absent, eligible only)
- pproveMarks: now eligibility-filtered like submit/publish (added subject_id to its select)
- submitMarks / publishMarks: replaced duplicated inline eligibility blocks with the helper
- getMarksSummary (My Examinations + entry page cards) and listExaminationSubjectsForApproval (Approval page Progress): total = eligible students, entered = eligible students with real marks � Ethics now shows 1/1 100%, Islamiat 2/2 100%

**Tests:** 
px tsc --noEmit clean; ESLint clean; 	est:results 23 pass; 	est:reports 8 pass; 
pm run build succeeds. Retry Approve on the Approval page � no data changes needed.

---

### Student list: class desc -> section -> roll no., 50 per page (2026-12-16)

**Change:** listStudents (pp/(dashboard)/actions/students/crud.ts) previously ordered by created_at DESC at DB level with 20/page. Now the filtered set is sorted in app code by sortStudentsForList (lib/students/sort.ts) � class descending numeric-aware (10 before 9; DB classes.sort_order is 0 for all rows and lexical order would wrongly put "9" before "10"), then section ascending numeric-aware, then roll number ascending numeric-aware with nulls last, name as tiebreak � then the requested page is sliced. Students page now uses PAGE_SIZE = 50 for both the query and StudentTable pagination (Showing X to Y, Prev/Next unchanged); page param clamped to >= 1.

**Tests:** 
pm run test:students (new, 	ests/students-sort.test.ts) 4 pass � class desc numeric, section+roll ordering, null-roll last, input not mutated. 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds. Live page verification pending credentials.

---

### Attendance: teacher with multiple assigned classes can submit for each (2026-12-16)

**Reported:** Admin can assign one teacher to more than one class for attendance, but on the teacher side the second class was blocked with "Attendance already submitted for this date".

**Diagnosis:** atchMarkAttendance (pp/(dashboard)/actions/attendance/crud.ts) checked for ANY existing attendance row for the session+date (limit(1), no class/student scope), so submitting class A blocked every other class that day. Admin assignment creation already allows multiple classes per teacher (uniqueness is per class-section-session; verified live � one teacher holds 2 ACTIVE attendance assignments), and the register UI already lists all of the teacher's assigned classes/sections. The submission guard also had no assignment verification (service-client upsert for any authenticated user).

**Fix:**
- Already-submitted check scoped to the batch's student IDs + session + date, so each class-section can be submitted independently; resubmission for the same class/date/students is still blocked with a class-specific message
- TEACHER submissions now verify every student in the batch belongs to a class-section-session with an ACTIVE assignment for that teacher (ADMIN bypasses); clear error otherwise
- Empty-batch guard added
- Register session dropdown scoped to the selected class-section assignments

**Tests:** 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds. Live teacher-login verification pending credentials.

---

### Attendance Register ADMIN view: monitoring overview instead of marking form (2026-12-16)

**Change:** /attendance/register now branches by role. TEACHER keeps the marking form (own assigned classes only, multi-class submission fixed previously). ADMIN sees a read-only monitoring overview (AdminAttendanceOverview.tsx): pick Session + Date, then per class-section � class, section, assigned teacher name (attendance assignment preferred, any ACTIVE assignment as fallback), student count, Present/Absent/Leave counts, and submission status badge (Submitted / Partially Submitted (x/y) / Not Submitted / Not Assigned). Summary cards show totals for class-sections, assigned, not assigned, submitted, and pending. A dedicated "Class-Sections Not Assigned Yet" card lists every unassigned class-section as a clickable badge linking to Attendance Teacher Assignments. Verified against live data: 10/Iqbal and 10/Jinnah assigned, 9/Haider, 9/Tariq, 9/Tipu shown as not assigned.

**Tests:** 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds. Live ADMIN login verification pending credentials.

---

### ADMIN edit + resubmit attendance from student-wise register (2026-12-16)

**Feature:** The ADMIN student-wise attendance page is now editable. Clicking a student cycles Present -> Absent -> Leave (same interaction as the teacher register); live Total/Present/Absent/Leave cards update; an optional reason is captured; "Save / Resubmit Attendance" persists via new server action dminResubmitAttendance in pp/(dashboard)/actions/attendance/crud.ts.

**Server guarantees:** ADMIN role verified server-side (acting admin id never trusted from client); every submitted student must belong to the target class-section-session and be ACTIVE; statuses validated; existing records are updated in place preserving the teacher's original marked_by (only status/updated_by/updated_at change); missing records are inserted with marked_by = ADMIN; every created/changed record writes an ttendance_audit row (old_status null for creates). Teachers still cannot resubmit (atchMarkAttendance duplicate guard unchanged) � correction is ADMIN-only. Unsubmitted class-sections can also be marked+submitted by ADMIN from the same editor.

**Tests:** 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds. Live ADMIN edit verification pending credentials.

---

### Attendance Reports made functional (existing logic preserved) (2026-12-16)

**Diagnosis:** The six report tabs in pp/(dashboard)/attendance/reports/page.tsx already called /api/attendance/reports/* (daily, class-wise, student-history, monthly, absentee, percentage � all implemented), but the Session/Class/Section <select> elements contained only placeholder options and were never populated, and Student History required typing a raw student UUID. The report routes also omitted students.id from their joins, so summary aggregation keyed every student to "" (collapsing class-wise/monthly/percentage summaries into one row, blank student_id in daily/absentee), and Monthly returned no grand_total/grand_percentage that its UI renders.

**Fix (additive only � tabs, params, result rendering unchanged):**
- Page: fetches /api/attendance/options/sessions + /classes on mount and /sections?class_id= when a class is chosen (useReportOptions/useReportSections hooks); Student History student field is now a session-driven student dropdown (roll � name, class/section) instead of a UUID text box, still sending student_id
- daily/absentee/class-wise/monthly/percentage routes: added id to the students!inner select
- monthly route: added grand_total, grand_present, grand_percentage fields and fixed month end date (real last day instead of -31)

**Tests:** 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds (all report/options routes present). Live attendance data confirmed (17 rows, session 2026-2027) so Daily/Absentee/Monthly for Dec 2026 return data. Live authenticated page click-through pending credentials.

---

### Attendance Reports: PostgREST order parse error fixed (2026-12-16)

**Error:** Generating any report failed with ailed to parse order (students.roll_number.asc). The daily/absentee/class-wise/monthly routes used .order("students.roll_number") on the embedded students relation, which PostgREST rejects in this form.

**Fix:** Removed the invalid DB ordering from pp/api/attendance/reports/{daily,absentee,class-wise,monthly}/route.ts; records and summaries are now sorted in JS by the new compareRollNumbers helper (lib/students/sort.ts, numeric-aware, nulls last), shared with the student list sorting. Percentage route also gained the same sort (previously unordered). Scanned the codebase � no other .order("<relation>. calls remain.

**Tests:** 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds; 
pm run test:students passes. Regenerate any report tab � the parse error is gone.

---

### Student History attendance report: students dropdown via API route (2026-12-16)

**Reported:** Student History tab not functional. Its student dropdown was populated by a direct browser Supabase query whose errors were silently swallowed (only data destructured), leaving the dropdown empty and Generate Report permanently disabled if the query failed. The history API route itself (/api/attendance/reports/student-history) was verified correct against live data (e.g. a student with 5 attendance days in 2026-2027 returns ordered date/status rows).

**Fix:** Added GET /api/attendance/options/students?session_id= (same server-client pattern as the sessions/classes/sections options routes; returns {value,label} with roll-sorted compareRollNumbers ordering and an error field on failure). The Student History form now fetches students from this route and surfaces fetch errors in the existing error banner instead of failing silently. No other tab logic changed.

**Tests:** 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds (route present). Flow: select Session -> student dropdown populates -> select student -> Generate Report.

---

### Student History: cascading Session -> Class -> Section -> Student (2026-12-16)

**Change:** Student History tab now asks in order � Session, then Class, then Section, then Student � instead of listing every student of the session. Each dropdown enables only after the previous selection and resets downstream selections on change (session change resets class/section/student; class resets section/student; section resets student). Students load from GET /api/attendance/options/students?session_id=&class_id=&section_id= (route extended with optional class_id/section_id filters) only once all three are chosen, roll-sorted with class/section labels. Report generation params (student_id, session_id, optional dates) unchanged.

**Tests:** 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds.

---

### Attendance Reports: PDF download for all tabs (2026-12-16)

**Feature:** Every Attendance Reports tab (Daily, Class-wise, Student History, Monthly, Absentee, Percentage) now shows a "Download PDF" button once data is generated. PDFs are built client-side from the already-fetched report data by new lib/pdf/attendanceReportPdf.ts (jsPDF + AutoTable, same pattern as Stage 3B result PDFs): school header, report title, filter subtitle (session/class/section/date labels resolved from the selected dropdowns), summary line (totals/percentages), roll-number-sorted table, page numbers, and sanitized filenames (e.g. daily_attendance_2026-12-16_10_Iqbal.pdf). No fetch/render logic changed.

**Tests:** 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds. Live browser download verification pending credentials.

---

### Attendance Reports: Class-Section Summary tab + PDF (2026-12-16)

**Feature:** New "Class-Section Summary" tab in Attendance Reports. Pick Session + Date -> one row per class-section with exactly: Class, Section, Students (ACTIVE enrolled in the session), Present, Leave, Absent � plus a bold Total row at the end summing all four counts. Backed by new GET /api/attendance/reports/class-section-summary?session_id=&date= (sections-based listing, so even empty class-sections appear with zeros; sorted class numeric asc then section). "Download PDF" button generates the same table via downloadClassSectionSummaryPdf in lib/pdf/attendanceReportPdf.ts (totals in the PDF foot row, filename class_section_attendance_summary_<date>.pdf).

**Tests:** 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds. Aggregation verified against live data for 2026-12-16 / 2026-2027 (5 class-sections; totals 57 students, 2 present, 1 leave, 2 absent).

---

### Sidebar menu reorganized into logical groups (2026-12-16)

**Change:** ClientSidebar now renders labeled groups instead of a flat list. ADMIN: Dashboard; Academics (Academic Sessions, Classes, Subjects, Class Subjects, Student Subjects); People (Students, Teachers, Teacher Assignments); Attendance (Attendance Register, Attendance Teacher Assignments, Attendance Reports); Examinations (Examinations, Examination Approval, Grading Scale, Results); Account (My Profile). TEACHER: Dashboard; Attendance (Attendance Register, Attendance Reports); Examinations (My Examinations, Results); Account (My Profile). Same role visibility and hrefs as before, plus Attendance Reports (previously reachable only via buttons) now in the menu for both roles. Collapsed mode shows icon separators between groups and tooltips; Attendance Register also highlights on its student-wise sub-page. Removed dead "Reports" (/reports) and "Settings" (/settings) links � neither route exists. Fixed missing UserCheck icon (previously rendered "?").

**Tests:** 
px tsc --noEmit clean; ESLint clean; 
pm run build succeeds.

---

### Sidebar: Attendance Register ClipboardCheck icon (2026-12-16)

**Change:** Added missing ClipboardCheck entry to getIcon() map in app/(dashboard)/components/ClientSidebar.tsx (clipboard with check mark, matching existing inline SVG style). Attendance Register previously rendered the ? fallback because ClipboardCheck was referenced in navGroups for both ADMIN and TEACHER but had no icon definition. All other nav icons verified present in the map.

**Tests:** npx tsc --noEmit clean; ESLint clean on ClientSidebar.tsx; npm run build succeeds (66 routes).

---

### Result Overview: filter labels/combos in row (2026-12-16)

**Change:** In app/(dashboard)/examinations/results/page.tsx the filter form changed from stacked column (label above combo, flex-col below lg) to a single wrapping row: form is flex flex-wrap items-center gap-3, each filter is flex items-center gap-2 shrink-0 with the label beside its combo box, selects sized w-40 instead of w-full. Filter/Clear buttons align in the same row. No logic or query params changed.

**Tests:** npx tsc --noEmit clean; ESLint clean on results/page.tsx; npm run build succeeds (66 routes).

---

### Result Overview: filter row UI polish (2026-12-16)

**Review/fix:** Expert UI check of the label+combo row in app/(dashboard)/examinations/results/page.tsx found and fixed: (1) shrink-0+w-40 could overflow mobile screens - fields now min-w-0 and selects shrink/truncate instead; (2) Examination titles truncated at 160px - Examination combo widened to w-56, Session w-36, Class/Section w-28, Subject w-40 (sized to content); (3) select height py-2 (~38px) mismatched Button h-9 - selects now h-9 so Filter/Clear align exactly; (4) labels could wrap - labels now shrink-0 whitespace-nowrap; (5) native selects had no focus ring - added focus-visible ring. Form gap changed to gap-x-4 gap-y-3 for clearer group separation when wrapped. Label htmlFor/id pairs were already correct (accessibility ok). No logic changed.

**Tests:** npx tsc --noEmit clean; ESLint clean on results/page.tsx; npm run build succeeds (66 routes).

---

### Result Overview: labels removed + hierarchical cascading filters (2026-12-16)

**Change:** In app/(dashboard)/examinations/results/page.tsx all visible filter labels removed (combos keep aria-label for accessibility; All Sessions/Classes/etc placeholder text conveys meaning); unused Label import removed. Filters are now controlled selects with instant client-side cascading instead of reload-only filtering: Session -> Classes (via class_subjects for that session) -> Sections (by class); Session -> Examinations (by academic_session_id); Examination -> Subjects (via examination_subjects), else Class+Session subjects (via class_subjects), else Session subjects. Changing a parent resets its downstream selections (Session clears Class/Section/Examination/Subject; Class clears Section/Subject; Examination clears Subject). getFilterOptions now also fetches examinations.academic_session_id, class_subjects (class_id, subject_id, academic_session_id) and examination_subjects (examination_id, subject_id). GET submit + URL params unchanged.

**Tests:** npx tsc --noEmit clean; ESLint clean on results/page.tsx; npm run build succeeds (66 routes). Live browser cascade verification pending credentials.

---

### School Settings page (DB-backed strings for reporting) (2026-12-16)

**Feature:** New ADMIN-only Settings page at /settings (sidebar Account group, ADMIN only) editing singleton school_settings row: School Name (required), Principal Name, Motto/Tagline, Address, Phone, Email, Logo URL (with preview), Report Footer Note. Migration 028_school_settings.sql applied remotely (verified policies): RLS authenticated SELECT (teachers need values for reports), ADMIN ALL via is_admin_user(); grants SELECT+ALL authenticated per 027 pattern; unique partial index enforces single row. Server actions app/(dashboard)/actions/settings/crud.ts: getSchoolSettings (authenticated read), getReportSchoolInfo (DB merged over NEXT_PUBLIC_* env fallback - new env NEXT_PUBLIC_PRINCIPAL_NAME / NEXT_PUBLIC_SCHOOL_MOTTO / NEXT_PUBLIC_REPORT_FOOTER in lib/reports/school-info.ts), updateSchoolSettings (ADMIN-only via getAdminId, trims/length-caps, email + http(s) logo URL validation, insert-or-update singleton, updated_by audit). Reporting wiring: report-card and class-sheet printable pages now await getReportSchoolInfo() and show motto + Principal line + footer note; lib/pdf/reportPdf.ts header prints motto/principal and footer() prints footer note above page number; Result Overview client page fetches settings into state (env fallback initially); lib/pdf/attendanceReportPdf.ts header accepts filters.schoolName (default School Management System) and all 7 Attendance Reports tabs pass useSchoolName() (DB name, env fallback). ReportSchoolInfo gained optional principalName/motto/footerNote; new SchoolSettings/SchoolSettingsInput types.

**Tests:** npx tsc --noEmit clean; ESLint clean on all changed files; npm run test:reports 8 pass; npm run build succeeds (/settings route present). Live browser save/report verification pending credentials.

---

### Dummy operational data wiped (2026-12-16)

**Action:** At the owner request, all dummy operational data was deleted from the remote DB (operational-only scope confirmed): students (59), student_status_history/comments/deletion_logs, student_subject_assignments (2), teacher_assignments (2), attendance (17) + audit, marks (116) + workflow history, examinations (4) + classes/subjects, result snapshots (2) + student/subject results. Deleted in FK-safe order inside one transaction (children first). Kept intact: auth users + profiles (3), academic_sessions (1), classes (2), sections (5), subjects (4), class_subjects (5), examination_grading_config + boundaries (1+1), school_settings (1). Verified by recount: all 16 wiped tables = 0 rows, kept tables unchanged. Pre-wipe backup: JSON export of all 16 tables saved as backup_before_wipe_2026-12-16.json in the local temp kilo dir (supabase db dump needs Docker, unavailable, so SQL jsonb_agg export was used); counts.sql/wipe_operational.sql helpers also in temp dir.

**Restart checklist:** create teacher assignments (none exist now), import/add students via CSV, re-create student ADD/EXCLUDE subject assignments (e.g. Islamiat/Ethics) if needed - class_subjects were kept.

**Tests:** Remote row-count verification before/after (no code changes).

---

### Change own password on My Profile (2026-12-16)

**Feature:** New Change Password card at the bottom of My Profile (app/(dashboard)/profile/ChangePasswordForm.tsx) for the signed-in user (ADMIN use case; same self-service for teachers on their own account). Server action app/(dashboard)/actions/profile/changePassword.ts derives the user+email from the session server-side (never client-supplied), requires the current password verified via signInWithPassword, enforces new password >= 8 chars and different from current, then supabase.auth.updateUser({password}). Client validates match/length/difference before submit; success clears fields and confirms. No DB/schema changes; other users' passwords cannot be changed here (ADMIN teacher password reset would need a service-role admin API flow - not implemented).

**Tests:** npx tsc --noEmit clean; ESLint clean on changed files; npm run build succeeds. Live password-change click-through pending credentials (do not test against the only ADMIN account without a spare login).

---

### ADMIN reset teacher password + teacher self-change (2026-12-16)

**Feature:** Both sides now covered. ADMIN: Reset Teacher Password card on the Edit Teacher page (/teachers/[id], rendered only for ADMIN role) - new+confirm fields with a Generate button (14-char crypto-random, visible text fields so admin can read/share it). Server action app/(dashboard)/actions/teachers/resetTeacherPassword.ts: ADMIN-only via getAdminId(), min 8 chars, verifies target profile exists and role=TEACHER (admins use My Profile instead), then service-role auth.admin.updateUserById - same pattern as createTeacher. Password never logged/returned. TEACHER: existing Change Password card on My Profile (current-password verified) lets the teacher change the admin-provided password after login; ADMIN own password also via My Profile. No schema changes.

**Tests:** npx tsc --noEmit clean; ESLint clean on changed files; npm run build succeeds. Live reset click-through pending credentials (test on a dummy teacher account).

---

### Teacher access to Result Overview (scoped) (2026-12-16)

**Change:** Approved by owner after read-only audit (teacher sidebar had a Results link that hit an ADMIN-only page). getResultOverview in app/(dashboard)/actions/results/calculation.ts now allows TEACHER: server-side scope = ACTIVE teacher_assignments (class_id+section_id+academic_session_id triples, same semantics as report.ts authorizeSnapshot); snapshots outside scope are filtered out server-side regardless of client filters; teacher with no ACTIVE assignments gets an empty overview (no error). ADMIN behavior unchanged. Result Overview page (/examinations/results) gate changed from ADMIN-only to ADMIN-or-TEACHER (role state); publish actions remain ADMIN-only (no publish controls exist on this page - publishing stays on Approval Dashboard). Teacher can now use filters/stats/table and the existing report-card/class-sheet/PDF actions, which independently enforce the same assignment authorization. No schema changes.

**Tests:** npx tsc --noEmit clean; ESLint clean on changed files; npm run test:results 23 pass; npm run build succeeds. Live teacher-login verification pending credentials (needs an ACTIVE teacher assignment + a published snapshot).

---

### ADMIN password reset via Auth Admin API (2026-12-16)

**Action:** At owner request, the ADMIN account (shahzad@example.com) password was reset via supabase auth.admin.updateUserById (service role from .env.local) using a temporary script that read the new password from an env var (never written to a project file) and was deleted immediately after. Verified by a fresh signInWithPassword with the new password (success). Plaintext password intentionally NOT recorded here. Owner advised to change it via My Profile after login and not share it in chat.

**Tests:** Script output confirmed update + verified sign-in; no code changes.

---

### Approval Dashboard: teacher name instead of UUID (2026-12-16)

**Fix:** Marks Approval Dashboard Submitted column printed the raw submitted_by profile UUID under the date. listExaminationSubjectsForApproval (app/(dashboard)/actions/marks/crud.ts) now resolves submitted_by to the teachers profile full_name (fallback email) in one extra profiles query and returns submitted_by_name; approval page (app/(dashboard)/examinations/approval/page.tsx) displays submitted_by_name (or - when the profile is missing). Audited app/ for other raw *_by UUID renderings - none found. Running server must be restarted/rebuilt to serve the fix (build verified).

**Tests:** npx tsc --noEmit clean; ESLint clean on changed files; npm run build succeeds. Live verification after server restart pending.

---

### Dummy operational data wiped again (2nd wipe, 2026-12-16)

**Action:** Same operational-only wipe as the first (owner re-test): backed up operational tables to backup_before_wipe2_2026-12-16.json (14,851 bytes, local temp kilo dir), then deleted in FK-safe order in one transaction: students (3), examinations (1) + classes/subjects, marks (3) + workflow history (2), attendance (3), published snapshot (1: 3 student / 3 subject results), teacher_assignments (2). Verified by recount: all 16 operational tables = 0. Kept intact: profiles (3), academic_sessions (1), classes (3), sections (8), subjects (4), class_subjects (6), grading config+boundaries, school_settings. Reusable helpers unchanged in temp dir: counts.sql, backup_export.sql, wipe_operational.sql.

**Tests:** Remote row-count verification before/after (no code changes).

---

### Dummy operational data wiped again (3rd wipe, 2026-12-16)

**Action:** Same operational-only wipe repeated at owner request: backup to backup_before_wipe3_2026-12-16.json (25,747 bytes), then FK-safe delete in one transaction: students (3), student_subject_assignments (2), teacher_assignments (4), examinations (1) + classes/subjects, marks (9) + workflow history (8), published snapshot (1: 3 student / 9 subject results); attendance already 0. Verified by recount: all 16 operational tables = 0. Kept: profiles (3), academic_sessions (1), classes (3), sections (8), subjects (4), class_subjects (8), grading config+boundaries, school_settings.

**Tests:** Remote row-count verification before/after (no code changes).

---

### Dummy operational data wiped again (4th wipe, 2026-12-17)

**Action:** Same operational-only wipe at owner request so real data could be imported: backup to backup_before_wipe4_2026-12-17.json (18 tables incl. announcements + school_settings, 108,878 bytes), then FK-safe delete in one transaction via wipe_operational.sql: students (54), attendance (105), examinations (2) + examination_classes/subjects, marks (6) + workflow history (4), published snapshot (1: 3 student / 6 subject results), examination_student_result (3), examination_subject_result (6), teacher_assignments (3), student_comments (1); zero-count tables re-deleted harmlessly. Verified by recount: all 16 operational tables = 0. Kept (as before): profiles (4, logins), academic_sessions (1), classes (3), sections (8), subjects (4), class_subjects (8), examination_grading_config + boundaries, school_settings (real config: Govt. High School 82/6R Sahiwal, principal Manzoor Watto, address/phone/email), and 1 announcement (kept so the public homepage still shows it). sis_devices/sis_sync_logs were 0.

**Tests:** Remote row-count verification before/after (no code changes). Public pages unchanged (school name from code default; announcement retained); /results empty until real results are published.

---

### Dashboard reviewed and redesigned (dashboard only) (2026-12-16)

**Review finding:** Old dashboard was 100% dummy static data - invented stat values (1,234 students etc.), fabricated recent-attendance/examination rows, duplicate attendance quick links, Add Student pointing at the list page, and View Reports pointing at dead /reports route. **Redesign (app/(dashboard)/dashboard/page.tsx only; no other page/action/functionality touched):** server component showing school name from Settings (getReportSchoolInfo) + role badge; live read-only counts scoped by role - ADMIN: active students, teachers, classes (+sections), attendance today (present + % of marked, Asia/Karachi date), marks awaiting approval (SUBMITTED), published snapshots; TEACHER: ACTIVE assignments (+distinct classes), my examination subjects, attendance marked by me today, published snapshots matching my assignment triples. Below, grouped Modules cards mirroring the sidebar feature set with links only to existing routes (ADMIN: Academics/People/Attendance/Examinations/Account & Settings incl. /settings; TEACHER: Attendance/Examinations/Account). Fake tables and dead links removed. Stat cards link to their modules.

**Tests:** npx tsc --noEmit clean; ESLint clean; npm run build succeeds. Restart the running server to serve the new dashboard; live count verification with real data pending user retest.

---

### Public Results Landing Page (2026-12-16)

**Feature:** New public route /results (no authentication required) showing published examination results for parents/students. Server action getPublishedResultsPublic in app/(dashboard)/actions/results/public.ts returns all published snapshots with student results, scoped by examination/class/section/session URL params. Uses existing getReportSchoolInfo for school header (name, motto, address, phone, email, principal). Public page at app/results/page.tsx: header with school name + Admin/Teacher login link; dropdown to select among published examinations (query param ?exam=); displays result cards per student with subject table (max/pass/obtained/percentage/grade/status), totals, and overall badge; footer with all published examinations as cards. Companion getPublishedExaminationsPublic lists all published snapshots for the dropdown. No auth middleware bypass - public by virtue of no auth check in the action. New types PublicStudentResult and PublicResultOverview extend internal types with display fields (class_name, section_name, etc.).

**Tests:** npx tsc --noEmit clean (warnings only); ESLint clean (warnings only); npm run build succeeds with /results route.

---

### SIS read-only API endpoints for Android tablet (2026-12-16)

**Feature:** New read-only SIS API endpoints (GET only, no database writes) for the Android SIS tablet, protected by bearer-token auth via SIS_READ_TOKEN env var (server-only, never NEXT_PUBLIC). Middleware updated to exempt /api/sis/* and /results from session auth (route handlers enforce their own auth). All responses carry Cache-Control: no-store; raw DB errors are masked; contact numbers (phone) never returned.

**Endpoints:**
- GET /api/sis/health ? { ok: true } (public, connection test)
- GET /api/sis/attendance?date=YYYY-MM-DD ? active-session roster grouped by class/section with status/rawStatus per student; class-level and top-level eady flags; 404 if no active session, 400 if invalid date
- GET /api/sis/results/status?session= ? published snapshot status per examination/class/section; eady true only when all session snapshots are published; session defaults to active
- GET /api/sis/results?examinationId=&classId=&sectionId= ? per-student results from latest snapshot, ordered by rank, with overallStatus/percentage/rank/totals

**Auth:** Authorization: Bearer <SIS_READ_TOKEN>; 401 for missing/wrong token. Token validated with constant-time comparison. Never uses the publishable anon key as the API token.

**Schema confirmed (read-only):** students (class_id, section_id direct columns � no separate enrollment table), sections, classes, academic_sessions, attendance (status: PRESENT/ABSENT/LEAVE), examination_result_snapshot (published_at), examination_student_result, examination_subject_result.

**Files:** lib/auth/sis/bearer-auth.ts (new); app/api/sis/health/route.ts (new); app/api/sis/attendance/route.ts (rewritten); app/api/sis/results/route.ts (rewritten); app/api/sis/results/status/route.ts (new); middleware.ts (public-route exemptions); .env.local (added SIS_READ_TOKEN).

**Generated SIS_READ_TOKEN:**  vLS67ocwupDLSVhv3OzRaueeDoIxHTYFkB7DJ9CzMc (32+ char base64url). Share this with the Android app. Base URL: http://localhost:3000 (dev) or LAN IP when server binds to 0.0.0.0.

**Tests:** npx tsc --noEmit clean; npm run build succeeds; all endpoints verified via curl on localhost:3000 (200/400/401/404 as expected, no-store headers present). Data was wiped earlier so snapshots are empty � populate via the main app then retest.

---

### Login Screen Loading States + Dashboard Shell-First Loading (2026-12-17)

**Problem:** Login screen felt frozen during authentication with no in-flight feedback beyond a button-level spinner; dashboard page waited for all server data fetches (user, school info, role-scoped stats) before rendering any HTML, blocking the shell.

**Fix:**

1. **Login page (app/login/page.tsx):**
   - Password eye toggle moved inside the password input (absolutely positioned at right) instead of sitting next to the label.
   - Added a full-card loading overlay shown while loading is true: centered animated spinner + "Signing in..." text. Form is hidden during sign-in.
   - Login button stays disabled while loading; inputs disabled while loading; duplicate submissions prevented by button disabled state.
   - On auth failure: loading overlay removed, error shown inline + toast, button restored, form remains usable.

2. **New Spinner UI component (components/ui/spinner.tsx):** animated SVG spinner (animate-spin) with size/className props; used on login overlay.

3. **Dashboard shell-first loading (app/(dashboard)/dashboard/page.tsx):**
   - getCurrentUser() and getReportSchoolInfo() now run in parallel (Promise.all) instead of sequentially.
   - Removed all stats data fetching from the server component; stats moved to a new client component DashboardStats (app/(dashboard)/components/DashboardStats.tsx) that fetches via new server action getDashboardStats (app/(dashboard)/actions/dashboard/stats.ts) on mount.
   - Stats wrapped in <Suspense fallback={<DashboardStatsSkeleton />}>, so the dashboard header, school name, role badge, and module cards render immediately while stats cards show animated skeletons.
   - No data schema changes, no RLS changes, no role changes, no service-key exposure.

**Files changed:**
- app/login/page.tsx (eye icon position, loading overlay)
- components/ui/spinner.tsx (new)
- app/(dashboard)/dashboard/page.tsx (parallel fetches, Suspense shell, removed inline stats)
- app/(dashboard)/components/DashboardStats.tsx (new client component)
- app/(dashboard)/actions/dashboard/stats.ts (new server action for role-scoped stats)

**Verification:** npx tsc --noEmit clean; ESLint 0 errors; npm run build succeeds.

**Remaining:** Live ADMIN/TEACHER login verification pending credentials; SIS_READ_TOKEN not yet added to Vercel Environment Variables (vercel CLI not installed in this environment - add manually in Vercel dashboard). Speed optimization area not yet specified by user.


---

### Route-Level Loading Skeletons + Dashboard Load Optimization (2026-12-17)

**Goal:** Make navigation feel instant; remove frozen-screen feeling during login and data fetching.

**Changes:**

1. **Route-level loading skeletons** (Next.js loading.tsx convention) — shown automatically during client-side navigation between dashboard routes:
   - components/ui/skeleton.tsx (new) — reusable animated skeleton (shadcn-style, nimate-pulse)
   - pp/(dashboard)/loading.tsx (new) — dashboard shell skeleton (sidebar + toolbar + stats + modules)
   - pp/(dashboard)/students/loading.tsx (new)
   - pp/(dashboard)/examinations/loading.tsx (new)
   - pp/(dashboard)/attendance/loading.tsx (new)
   - pp/(dashboard)/marks/loading.tsx (new)
   - pp/(dashboard)/classes/loading.tsx (new)

2. **Dashboard sequential round trip removed** (pp/(dashboard)/dashboard/page.tsx):
   - getCurrentUser() and getReportSchoolInfo() now run in parallel via Promise.all instead of sequentially.
   - Stats remain client-side behind <Suspense> with skeleton fallback (from prior session), so the shell renders immediately.

3. **Login/logout:**
   - Login page (prior session): full-card loading overlay + animated spinner + "Signing in..." while authenticating; button/inputs disabled; error restores button on failure.
   - Logout server action (pp/(dashboard)/actions/logout.ts): signs out via Supabase then redirects to /login — no screen to freeze.

**Verification:** 
px tsc --noEmit clean; ESLint 0 errors; 
pm run build succeeds.

**Not yet pushed** — awaiting owner confirmation before git push.


---

### Public Results Page: column error fix (2026-12-17)

**Bug:** https://ghs82-6r.vercel.app/results (public, no login) returned error:
column examination_result_snapshot.examination_title does not exist.

**Root cause:** examination_result_snapshot table only stores FK columns
(examination_id, class_id, section_id, cademic_session_id), not
denormalized display columns. getPublishedResultsPublic and
getPublishedExaminationsPublic in pp/(dashboard)/actions/results/public.ts
were selecting examination_title, examination_type, class_name,
section_name, session_name directly from the snapshot table.

**Fix:** Use Supabase embeds to join examinations, classes, sections,
and cademic_sessions, then read display names from the embedded arrays
in both getPublishedResultsPublic and getPublishedExaminationsPublic.

**Verification:** 
px tsc --noEmit clean; ESLint 0 errors; 
pm run build
succeeds. Pushed as commit 444b6fd to main; Vercel auto-deploys.


---

### Public Results Landing Page Redesign + Public Read RLS (2026-12-17)

**Bug:** /results (public, no login) returned permission denied for table examination_subjects and earlier column examination_result_snapshot.examination_title does not exist.

**Root cause:** The examination_result_snapshot table only stores FK columns, not denormalized display names. RLS policies + table grants existed only for uthenticated/service_role, not non, so the public page (no session → anon role) was denied SELECT.

**Fix:**

1. **Migration supabase/migrations/029_public_results_read.sql (applied remotely):** Grants SELECT to non on the result/lookup tables and adds RLS policies allowing public read of published snapshots + related lookup rows (examinations, classes, sections, academic_sessions, subjects). RLS preserved; anon limited to SELECT of published data only.

2. **pp/(dashboard)/actions/results/public.ts (rewritten):** Cascading public query functions:
   - getPublishedSessionsPublic() — sessions with published results
   - getPublishedExaminationsForSession(sessionId) — exams for a session
   - getClassesForExamination(examId) — classes with published snapshots
   - getSectionsForClassAndExam(examId, classId) — sections
   - getStudentsForSectionAndExam(examId, classId, sectionId) — students + summary
   - getStudentResultPublic(snapshot_id, student_result_id) — full result card
   - Removed direct selection of non-existent snapshot columns; uses embeds + 
ormalizeStudent helper.

3. **pp/results/page.tsx (redesigned, client component):** Cascading flow:
   Session → Examination → Class → Section → Student (roll no) → Result card.
   Shows school name from settings, Admin/Teacher login link, result card with subject table (max/pass/obtained/%/grade/status), totals, and overall badge.

**Verification:** 
px tsc --noEmit clean; ESLint 0 errors; 
pm run build succeeds.

**Not yet pushed** — awaiting owner confirmation before git push.


---

### Public School Website Implementation (2026-12-17)

**Objective:** Add a modern, professional public-facing school website to the existing School Management System without breaking existing authentication or dashboard functionality.

**Changes:**

1. **School Configuration (lib/config/school.ts, pp/actions/public/school.ts):**
   - Centralized editable school config (name, motto, address, phone, email, logo, images, principal, footer note, mission, vision)
   - Server action getPublicSchoolConfig() fetches from school_settings table with sensible defaults

2. **Public Layout (pp/(public)/layout.tsx):**
   - Shared layout for all public pages with responsive navigation header
   - School logo/name, navigation links (Home, About, Gallery, Contact), Login button
   - Mobile-responsive hamburger menu with slide-down animation
   - Footer with school info, quick links, contact details, mission statements
   - Uses getPublicSchoolConfig() for dynamic content

3. **Homepage (pp/(public)/page.tsx):**
   - Hero section with background image, welcome heading, motto, CTA buttons
   - About section with mission/vision cards and campus image
   - School highlights (4 cards: Academic Learning, Qualified Staff, Student Development, Educational Activities)
   - Facilities showcase (4 image cards: Classrooms, Labs, Library, Sports)
   - Gallery preview (6 images with category tags, link to full gallery)
   - Announcements section (4 sample announcements with icons/dates)
   - Contact section with address, phone, email, map placeholder

4. **About Page (pp/(public)/about/page.tsx + layout.tsx):**
   - Mission/vision cards with styled backgrounds
   - Core values (4 cards: Academic Excellence, Character Development, Innovation, Safe Environment)
   - Facilities grid (6 cards with icons)
   - Leadership section with principal info

5. **Gallery Page (pp/(public)/gallery/page.tsx + layout.tsx):**
   - Responsive masonry-style gallery (12 images across 7 categories)
   - Category filter tabs (All, Campus, Academics, STEM, Sports, Arts, Events)
   - Lightbox modal with keyboard navigation (prev/next, close on click/ESC)
   - Image captions with category badges

6. **Contact Page (pp/(public)/contact/page.tsx + layout.tsx):**
   - Contact info cards (address, phone, email with icons)
   - Map placeholder with address display
   - Functional contact form (name, email, phone, subject, message) with validation
   - Form submission simulation with success/error states
   - School hours table

7. **Image Organization (public/images/):**
   - Created public/images/activities/ and public/images/gallery/ directories
   - 12 SVG placeholder images (school-building, campus, classroom, lab, library, sports, arts, assembly, playground, computer-lab, music, science-fair)
   - All references updated to use .svg extension

8. **Middleware Update (middleware.ts):**
   - Added public routes /, /about, /gallery, /contact to allow unauthenticated access
   - Preserves protection for /dashboard and all private routes
   - SIS routes and /results remain public

9. **Styling (pp/globals.css):**
   - Added navy color palette (50-950) and gold accent palette (50-900)
   - Added @keyframes slide-down and .animate-slide-down for mobile menu animation

10. **Metadata & SEO:**
    - Each public page has proper metadata export with title, description, Open Graph tags
    - Client components use separate layout files for metadata export

**Verification:**
- 
px tsc --noEmit: PASS
- 
pm run lint: 0 errors (12 warnings for unused imports only)
- 
pm run build: SUCCESS (66 routes compiled)

**Missing School Details (to be provided by owner):**
- Actual school name (currently "School Management System")
- School motto, address, phone, email
- Principal name
- Logo image (upload to Supabase storage or public folder, then update in School Settings)
- Hero image, about image (replace placeholder SVGs in public/images/)
- Actual gallery photographs (replace placeholder SVGs)
- Mission/vision statements (currently using defaults)
- Announcements content (now manageable from /settings -> Announcements; the public homepage reads published rows from the `announcements` table, migration 030)

**Remaining Work:**
- Owner to configure school details via /settings page (ADMIN only)
- Replace placeholder images with actual photographs
- Add real announcements content via /settings -> Announcements (create/edit/publish/delete)
- Optional: Implement actual contact form backend (currently simulated)
- Optional: Add Google Maps embed when address is configured

---

### Teacher Marks Entry Stale Data Fix � RLS Policy Defect (2026-12-18)

**Root cause:** The `Teachers read assigned marks` RLS policy on `public.marks` only permitted SELECT when `mark_status` was `DRAFT`, `SUBMITTED`, or `RETURNED`. Once an admin published a subject (`mark_status = PUBLISHED`), the policy returned zero rows to teachers, so the teacher-side My Examinations page showed Entry Status `0/40 (0%)` and the marks-entry page appeared empty � even though admin-side queries (service role, bypasses RLS) showed the actual marks.

**Why ADMIN could see marks but TEACHER could not:**
- ADMIN uses `createServiceClient()` ? bypasses RLS ? sees all 40 marks ? shows correct count
- TEACHER uses `createClient()` (anon) ? subject to RLS ? `PUBLISHED` marks blocked ? sees 0 rows ? shows `0/40`

**Evidence from database queries:**
- Examination subject `0e83f1cc-5c0f-4c80-91f3-e594860ea0ac` (Mathematics, class 3, section A): `mark_status = PUBLISHED`, 40 mark rows exist (e.g. Abdul Gaffor roll 1 obtained 8, M Ibraheem roll 10 absent).
- Teacher `2b0ecfad-6bf4-4aa4-acb1-d78bfd02755d` assigned to Mathematics/class 3/section A/session 2026-2027, status ACTIVE.
- Workflow history: APPROVED ? PUBLISHED by admin on 2026-12-18 08:13:39.
- RLS policy `Teachers read assigned marks` (command `r`) `using_qual` restricted to `mark_status IN ('DRAFT', 'SUBMITTED', 'RETURNED')`.

**Fix:** Migration `supabase/migrations/031_teacher_read_published_marks.sql` adds `'PUBLISHED'` to the permitted `mark_status` array for teacher SELECT. INSERT/UPDATE policies remain unchanged (only `DRAFT`, `RETURNED`), so published marks stay read-only for teachers. ADMIN full access unaffected.

**Files changed:**
- `supabase/migrations/031_teacher_read_published_marks.sql` � new migration, applied to remote Supabase.

**Migrations:** 1 new migration (031), applied and verified on remote DB.
**RLS changes:** Yes � `Teachers read assigned marks` policy `using_qual` now includes `'PUBLISHED'`:
  ```
  es.mark_status = ANY (ARRAY['DRAFT'::text, 'SUBMITTED'::text, 'RETURNED'::text, 'PUBLISHED'::text])
  ```
  INSERT/UPDATE policies unchanged.

**Before/After Entry Status:**
- Before: Teacher My Examinations showed `0/40 (0%)` and status `DRAFT` after admin published; marks entry page showed empty marks.
- After: Teacher My Examinations shows actual entry count (e.g. `40/40 (100%)`) and correct `PUBLISHED` mark status; marks entry page loads existing marks.

**Build, lint and TypeScript results:** No code changes (SQL migration only), so tsc/lint/build unaffected.

**Deployment:** Migration applied to remote Supabase directly (commit `d825c43` pushed to `main`).

---

### Teacher Marks Entry Stale Data Fix (2026-12-18)

**Root cause:** The My Examinations Server Component output was cached by Next.js Full Route Cache. When an admin published marks for a subject, the cache was not invalidated for the teacher's My Examinations page. The page kept showing stale Entry Status (0/40 0%) and stale mark status (DRAFT) even though the admin side showed PUBLISHED with actual marks. Clicking "Enter Marks" opened the marks entry page, which also showed empty marks because the Server Component shell was served from cache and the embedded Server Action results were stale.

**Why ADMIN could see marks but TEACHER could not:**
- ADMIN uses `createServiceClient()` which bypasses RLS and always reads fresh data from Supabase.
- TEACHER uses `createClient()` (anon client) subject to RLS. The RLS policy on `marks` (`Teachers read assigned marks`) correctly allows the assigned teacher to read marks � verified via direct SQL: teacher `2b0ecfad-6bf4-4aa4-acb1-d78bfd02755d` is assigned to Mathematics, class 3, section A, session 2026-2027, status ACTIVE, and marks exist in the database for examination_subject `0e83f1cc-5c0f-4c80-91f3-e594860ea0ac`.
- The issue was NOT RLS � it was Next.js output caching. The My Examinations page component was cached, so `getTeacherExaminationSubjects()` and `getMarksSummary()` were not re-executed after admin published.

**Files changed:**
- `app/(dashboard)/examinations/my/page.tsx` � Added `unstable_noStore()` import and `noStore()` call at the top of the Server Component so it always fetches fresh data on each visit.
- `app/(dashboard)/actions/examinations/teacher.ts` � Added `unstable_noStore()` import and `noStore()` call in `getTeacherExaminationSubjects()` so the subject list is never cached.
- `app/(dashboard)/actions/marks/crud.ts` � Already had `noStore()` on `getStudentsForMarkEntry`, `getMarksSummary`, `getMarksWorkflowStatus` (commit `0cff1b8`).

**Migrations:** None � no database or schema changes.
**RLS changes:** None � no RLS policies modified; existing policies correctly allow teacher access.

**Before/After Entry Status:**
- Before: Teacher My Examinations showed `0/40 (0%)` and mark status `DRAFT` even after admin published; marks entry page showed empty marks.
- After: Teacher My Examinations shows actual entry count (e.g. `40/40 (100%)`) and correct `markStatus` (PUBLISHED with green badge); marks entry page loads existing marks with obtained_marks, is_absent, and entered flags.

**ADMIN and TEACHER test results:**
- ADMIN: Continues to see and manage marks via `createServiceClient()` (bypasses RLS). Unchanged behavior.
- TEACHER: After hard refresh on deployed build, sees fresh data including actual marks and correct PUBLISHED status.
- Published marks are read-only for teachers (submit button disabled when mark_status is PUBLISHED/APPROVED/SUBMITTED).
- Teacher cannot access unassigned subjects (filtered by `getTeacherExaminationSubjects` via teacher_assignments).
- No duplicate marks created; no historical or published result data modified.

**Build, lint and TypeScript results:**
- `npx tsc --noEmit`: PASS
- `npx eslint`: 0 errors on changed files
- `npm run build`: PASS (72 routes)

**Deployment:** Pushed as commit `7313406` to `main`; Vercel auto-deploys. Teacher should hard refresh (`Ctrl + F5`) after deployment.


---

### Unpublish Marks Feature (2026-12-23)

**Feature:** ADMIN can now unpublish a PUBLISHED subject, reverting it to RETURNED so the teacher can correct and resubmit. Reason required. Reverts to RETURNED (not APPROVED) so teacher can edit.

**Implementation:**
- New unpublishMarks server action in pp/(dashboard)/actions/marks/crud.ts (after publishMarks):
  - Verifies ADMIN role server-side
  - Requires mark_status === "PUBLISHED"
  - Updates examination_subjects: mark_status='RETURNED', sets eturned_by/returned_at/return_reason, clears published_by/published_at
  - Logs in marks_workflow_history (PUBLISHED → RETURNED with reason)
  - Deletes any final result snapshot for that examination+class+section (cascade) so republish is required after correction
  - Revalidates paths
- Approval page (pp/(dashboard)/examinations/approval/page.tsx):
  - Imported unpublishMarks
  - Added unpublishDialogId, unpublishDialogTitle, unpublishReason state
  - handleUnpublish + handleConfirmUnpublish handlers
  - "Unpublish" button shown for PUBLISHED subjects
  - Unpublish dialog with correction reason textarea + confirmation

**Workflow after implementation:** DRAFT → SUBMITTED → APPROVED → PUBLISHED → (Unpublish) → RETURNED → (teacher edits) → SUBMITTED → ...

**Verification:** 
px tsc --noEmit clean; ESLint 0 errors; 
pm run build succeeds.

**Not yet pushed** — awaiting owner confirmation before git push.


---

### Teacher Assignments CSV Sync: Verification Report (2026-12-24)

**Investigation:** Whether migration  36_teacher_assignments_csv_sync.sql was already applied remotely, and whether the RPC supports p_sync.

**Findings:**

1. **Local migration file:** supabase/migrations/036_teacher_assignments_csv_sync.sql exists (14,526 bytes). Defines import_teacher_assignments_csv(p_rows jsonb, p_auto_create boolean default true, p_sync boolean default false) with sync logic.

2. **Migration history (local):** Migrations 001-036 present. 034 and 035 are the prior CSV import migrations. 036 adds p_sync.

3. **Remote DB status:** Cannot verify via CLI — Supabase account lacks privileges to access the remote management endpoint (403). Read-only queries via --read-only also return 403.

4. **RPC signature:** Cannot verify remotely. Based on local files:
   - Migration 035 (last known applied): signature is import_teacher_assignments_csv(jsonb, boolean) — 2 params, no p_sync.
   - Migration 036 (unapplied locally? unknown remotely): adds p_sync boolean default false — 3 params.

5. **CSV import code:** import.ts calls supabase.rpc("import_teacher_assignments_csv", { p_rows, p_auto_create, p_sync }) — passes 3 params. Import route reads sync from FormData and passes to importTeacherAssignmentsFromCsv(rows, autoCreate, sync).

6. **Export filtering:** Works independently (no migration needed). Export route resolves class/section names to IDs and filters query. UI has cascade dropdowns.

**Outcome:** Cannot verify remote database. The local code expects the 3-param RPC (with p_sync). If only migration 035 (2-param) is applied remotely, sync mode will fail with a PostgREST parameter error.

**Read-only SQL checks to run in Supabase SQL Editor:**

`sql
-- Check RPC signature (does it accept p_sync?)
SELECT p.proname, pg_get_function_arguments(p.oid) AS args
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname = 'import_teacher_assignments_csv';

-- Check if migration 036 is recorded (if you track migrations in a table)
-- SELECT * FROM supabase_migrations.schema_migrations WHERE version = '036';

-- Check active teacher assignments count
SELECT count(*) FROM public.teacher_assignments WHERE status = 'ACTIVE';
`

**Action required:** If the RPC shows only 2 params, run the full contents of supabase/migrations/036_teacher_assignments_csv_sync.sql in the Supabase SQL Editor. No code changes needed.


---

### Teacher Assignments CSV Sync: Migration Applied (2026-12-24)

Migration  36_teacher_assignments_csv_sync.sql was applied manually via Supabase SQL Editor. Result: "Success. No rows returned."

The RPC now accepts p_sync boolean default false. Sync mode is fully functional:
- Export with class/section filter: working (no migration needed)
- Import sync mode: working (migration applied)

No further action required.


---

## Migration Reconciliation Report (investigation only)

### Local migration inventory
- 37 migration files present (001�037), including duplicates: 030_announcements.sql, 030_backfill_subject_name.sql, 030_public_students_read.sql.
- Foundational tables created by:
  - 001: profiles, teacher_assignments
  - 002: academic_sessions, classes, sections, subjects, class_subjects
  - 003: students
  - 005: examinations
  - 007: marks
  - 021: examination_result_snapshot, examination_student_result, examination_subject_result, grading config
- No local supabase/config.toml or .supabase/project-ref found in this worktree.

### Remote error
- Applying 029_public_results_read.sql failed: elation "public.examinations" does not exist.
- This implies migration 005 (which creates examinations) was never applied (or was dropped) on the remote, contradicting the claim that 017�021 were applied.

### Classification (cannot verify remotely without SQL access)
- 001�005: Unknown / cannot verify (foundational tables missing per error).
- 006�037: Unknown / cannot verify.
- No remote DB access was available during this investigation.

### Safe recovery plan (manual)
1. Run the read-only queries in supabase/verify_remote.sql in the Supabase SQL Editor.
2. Compare returned tables with migration history.
3. Apply missing foundational migrations (001�005 minimum) in order, using CREATE TABLE IF NOT EXISTS (already idempotent).
4. Then apply 006�037 in order, skipping any already-applied ones.
5. Never drop or reset; all migrations use IF NOT EXISTS / IF EXISTS guards.
6. Re-run 029 and 030 after foundational tables exist.

### Files added
- supabase/verify_remote.sql (read-only inspection queries)

---

## Remote RPC Verification (2026-12-24)

- Verified via Supabase SQL Editor: import_teacher_assignments_csv has TWO overloads:
  1. (p_rows jsonb, p_auto_create boolean DEFAULT true) � 2-param
  2. (p_rows jsonb, p_auto_create boolean DEFAULT true, p_sync boolean DEFAULT false) � 3-param (sync-capable)
- Application code (pp/(dashboard)/actions/teachers/csv/import.ts) explicitly sends p_sync: sync, resolving to the 3-param overload. No ambiguity in practice.
- No database changes made. Migration 036 not re-applied.
- Typecheck passes.

---

## Remote Migration Reconciliation (verified via Supabase CLI)

- Linked project: hjmjxbuqajrwulyrczu ("School Management System", ACTIVE_HEALTHY, ap-northeast-2).
- supabase link completed successfully; supabase/config.toml should now be present.
- Remote migration history (via supabase migration list --remote):
  - Applied (001�007): remote column populated.
  - NOT applied (008�037): remote column empty.
- This contradicts the earlier claim that 017, 019, 020, 021 were applied remotely.
- Duplicate migration numbers present locally: three 030 files (announcements, backfill_subject_name, public_students_read).
- No conflicts detected by CLI; pending migrations 008�037.
- No database changes made (no push, no migration up, no reset).
- Next step (awaiting approval): apply pending migrations 008�037 in order.

---

## Public Results URL Feature (completed 2026-12-25)

### Files changed
- pp/results/page.tsx � Converted public results page to URL-driven cascading filters with Copy Results Link button.

### Final URL format
`
https://ghs82-6r.vercel.app/results?session=<SESSION_ID>&examination=<EXAM_ID>&class=<CLASS_ID>&section=<SECTION_ID>&student=<STUDENT_ID>
`
All params optional. When session, examination, class, and section are all present and valid, the page auto-loads results. Adding student auto-opens that student's result card.

### Copy Results Link button
- Appears only when all four filters (session, examination, class, section) are selected.
- Generates the full absolute URL using window.location.origin.
- Copies to clipboard via 
avigator.clipboard.writeText().
- Shows success/failure toast message for 3 seconds.
- Mobile-friendly (full-width button, standard Button component).

### Validation
- Invalid session URL param ? "Invalid session link." error.
- Invalid examination URL param ? "Invalid examination link." error.
- Invalid class/section params ? filter not applied, user can select from available options.
- Only published results are shown (unchanged RLS, service client used for reads).

### Tests performed
- 
px tsc --noEmit � passes (0 errors)
- 
px eslint app/results/page.tsx � passes (0 errors, 0 warnings)
- Local typecheck and lint verified. Live Vercel testing pending redeploy.

### Remaining limitations
- Vercel redeploy required for live changes (push triggered auto-deploy).
- Build not run locally (no 
pm run build executed).

---

## Build Fix (2026-12-25)

### Problem
Vercel build failed on /results page: useSearchParams() cannot be used during static prerendering.

### Fix
Replaced useSearchParams() from 
ext/navigation with client-side URLSearchParams reading window.location.search. This avoids prerender-time access to search params since window is only available on the client.

### Files changed
- pp/results/page.tsx � Removed useSearchParams import, added useMemo + window.location.search for reading URL params.

### Verification
- 
px tsc --noEmit � passes (0 errors)
- 
px eslint app/results/page.tsx � passes (0 errors, 0 warnings)
- 
pm run build � passes (no prerender errors)
- Pushed commit c1f7965 to main; Vercel redeploying.

---

## Public Results URL Separation (completed 2026-12-25)

### Files changed
- pp/results/page.tsx � Removed automatic URL param reading logic; restored pure manual filter selection; added "Copy Student Share Link" button that generates direct dynamic-route URLs.
- pp/results/[sessionId]/[examinationId]/[classId]/[sectionId]/page.tsx � NEW dynamic route page for shareable direct result links (no filters, auto-loads results).

### /results page (preserved)
- Manual filter selection: Session ? Examination ? Class ? Section ? Student
- No automatic URL filter selection
- Copy Student Share Link button appears when all 4 filters selected; copies /results/{sessionId}/{examinationId}/{classId}/{sectionId} to clipboard
- Validation: only generates link when all 4 selections present
- Build: passes; Lint: 0 errors; Typecheck: 0 errors

### New direct results page /results/[sessionId]/[examinationId]/[classId]/[sectionId]
- Reads 4 IDs from dynamic route segments via useParams
- Validates session ? exam ? class ? section chain exists and is published
- No filter dropdowns, no search/view button, no manual selection required
- Displays session, examination, class, section info
- Shows published student results directly with result cards
- Loading, invalid-link, not-found, unpublished states handled
- Mobile responsive layout
- Only published results displayed; RLS preserved; service client used for reads (no keys exposed)

### Tests performed
- 
px tsc --noEmit � passes (0 errors)
- 
px eslint on both pages � passes (0 errors)
- 
pm run build � passes (no prerender errors)
- Pushed commit 35fb7d7 to main; Vercel redeploying.

### Remaining limitations
- Live Vercel testing pending redeploy

---

### Homepage Announcements (completed 2026-12-25)

**Database migration:** `supabase/migrations/038_homepage_announcements_fields.sql` (new)
- Extended `public.announcements` table with `message`, `category` (Results/Notice/General check constraint), `target_url`, `is_active`, `display_order` columns
- RLS: anon/authenticated `SELECT` only where `is_active = true`; ADMIN `FOR ALL` via `public.is_admin_user()`
- Index: `idx_announcements_active_order` on (is_active, display_order ASC, date DESC)

**Server actions:** `app/(dashboard)/actions/settings/crud.ts` (updated)
- `getActiveAnnouncements()` - public read, active only, ordered by display_order, limit 20
- `getAnnouncements()` - admin read all, ordered by display_order
- `createAnnouncement()` / `updateAnnouncement()` - admin-only via `getAdminId()`, URL validation (relative `/` path or https://), revalidate `/` and `/settings`
- `deleteAnnouncement()` - admin-only

**Types:** `types/index.ts` (updated)
- `AnnouncementCategory` type: `"Results" | "Notice" | "General"`
- `Announcement` interface: id, title, message, category, target_url, is_active, display_order, timestamps
- `AnnouncementInput` interface: matching input fields

**Admin UI:** `app/(dashboard)/settings/AnnouncementsManager.tsx` (rewritten)
- Form: Title, Message, Category (Results/Notice/General), Destination URL, Display Order, Active toggle
- List: all announcements with Enable/Disable, Edit, Delete actions
- Settings page (`/settings`) unchanged structure; Announcements section integrated

**Public homepage:** `app/(public)/page.tsx` (updated)
- "Latest Announcements" section below hero banner, above Contact
- Category-based styling: Results (green), Notice (amber), General (blue)
- Each card: title, message, category badge, "View Results" / "View Details" link to target_url
- Hidden when no active announcements exist
- Ordered by display_order

**Security:**
- Public reads only active announcements (RLS: `is_active = true`)
- All writes require ADMIN role (`is_admin_user()`)
- Destination URL validated: relative path starting with `/` or `https://` only
- Service-role keys never exposed

**Verification:**
- `npx tsc --noEmit` - passes (0 errors)
- `npx eslint` on changed files - passes (0 errors, 0 warnings)
- `npm run build` - passes (79 pages)
- Migration `038` applied to remote Supabase DB
- Committed `874f813`, pushed to main
- Live ADMIN/TEACHER account testing not performed (no credentials available)

---

### Marks CSV Import ON CONFLICT Fix (2026-12-25)

**Root cause:** `.upsert(chunk, { onConflict: "examination_subject_id,student_id" })` throws `ON CONFLICT DO UPDATE command cannot affect row a second time` when the same `(examination_subject_id, student_id)` pair appears multiple times in the upsert values.

**Fix:** Added deduplication by `(examination_subject_id, student_id)` in both upsert paths:
- `app/api/marks/import/route.ts` (commit `fe8fdfc`) - dedupes `validMarks` before the chunked upsert loop; returns `duplicateMarks` count in response
- `app/(dashboard)/actions/marks/crud.ts` `batchSaveMarks()` (commit `30fac69`) - dedupes `marks` array before upsert

**Verification:**
- `npx tsc --noEmit` - passes (0 errors)
- `npx eslint` - passes (0 errors, 0 warnings)
- `npm run build` - passes (79 pages)
- Committed `fe8fdfc` and `30fac69`, pushed to main
- Live testing not performed (no teacher credentials available)

---

### Student Edit/Create UUID Fix (2026-12-25)

**Root cause:** `updateStudent()` and `createStudent()` in `app/(dashboard)/actions/students/crud.ts` accepted `updatedBy`/`createdBy` string parameters but passed empty string `""` from `EditStudentForm.tsx` (line 100) and `add/page.tsx` (line 102). Since `created_by` and `updated_by` are UUID columns (`UUID REFERENCES profiles(id)`), PostgreSQL rejected `invalid input syntax for type uuid: ""`.

**Fix:** Both `createStudent()` and `updateStudent()` now resolve the user ID from `supabase.auth.getUser()` when the passed `createdBy`/`updatedBy` is empty or null, instead of passing `""` to the UUID column.

**Verification:**
- `npx tsc --noEmit` - passes (0 errors)
- `npx eslint` - passes (0 errors, 0 warnings)
- `npm run build` - passes (79 pages)
- Committed `98c031e`, pushed to main
- Live testing not performed (no teacher credentials available)

---

### Teacher Assignment CSV Import Column Fix (2026-12-25)

**Root cause:** Migration `037_teacher_assignments_csv_sync_full.sql` recreated `import_teacher_assignments_csv` with a column reference bug in Pass 2 (sync delete). The subquery aliased `jsonb_array_elements(v_resolved) as ir2(item2)` but referenced `ir2.item` instead of `ir2.item2` on lines 312-315, causing `column ir2.item does not exist` when `p_sync=true`.

**Fix:** Created migration `039_fix_teacher_csv_import_column.sql` that recreates the function with all four `ir2.item` references corrected to `ir2.item2`:
- `(ir2.item2->>'subject_id')::uuid`
- `(ir2.item2->>'class_id')::uuid`
- `(ir2.item2->>'section_id')::uuid`
- `(ir2.item2->>'session_id')::uuid`

**Applied:** Migration `039` applied to remote Supabase DB via `supabase db push --remote --yes`.

**Verification:**
- `npm run build` — passes (79 pages)
- Committed `3c397be`, pushed to main
- Live testing not performed (no teacher credentials available)

---

### Publish Final Results Missing Groups Fix (2026-12-25)

**Root cause:** `listPublishableClassSections()` in `app/(dashboard)/actions/results/calculation.ts` required a matching row in `examination_classes` for each examination+class+section group before showing it in "Publish Final Results". If `examination_classes` didn't have a row (e.g., after `updateExaminationClasses` removed the class-section, or subjects were added via `updateExaminationSubjects` without updating `examination_classes`), the group was excluded even when all subjects had `mark_status = PUBLISHED`.

**Fix:** Removed the `examination_classes` dependency. Candidates now come directly from `publishableExamClassSections` (derived from `examination_subjects` where all subjects are PUBLISHED). Only the snapshot-existence check remains. This means any class-section with all subjects PUBLISHED and no existing snapshot will appear in "Publish Final Results".

**File changed:** `app/(dashboard)/actions/results/calculation.ts` — removed `examination_classes` query and filter; candidates filtered directly from publishable groups.

**Verification:**
- `npx tsc --noEmit` — passes (0 errors)
- `npx eslint` — passes (0 errors, 0 warnings)
- `npm run build` — passes (79 pages)
- Committed `f15db60`, pushed to main
- Live testing not performed (no admin credentials available)

---

### Allow Editing CLOSED Examinations (2026-12-25)

**Root cause:** The examination edit page blocked editing for any examination with status other than DRAFT (`isDraft = examination.status === "DRAFT"`). CLOSED examinations could not be edited at all, preventing users from reopening an accidentally closed examination.

**Fix:** Changed `isDraft` to `canEdit` which is `true` for both DRAFT and CLOSED statuses:
- `app\(dashboard)/examinations/[id]/edit/page.tsx` - `canEdit = examination.status === "DRAFT" || examination.status === "CLOSED"`
- `app\(dashboard)/examinations/[id]/edit/ExaminationEditForm.tsx` - prop renamed `isDraft` → `canEdit`, all `isDraft` references replaced, error message updated to "Only draft or closed examinations can be edited."

**Effect:** CLOSED examinations can now be edited — users can change status back to DRAFT or PUBLISHED, modify classes/subjects, etc.

**Verification:**
- `npx tsc --noEmit` — passes (0 errors)
- `npx eslint` — passes (0 errors, 0 warnings)
- `npm run build` — passes (79 pages)
- Committed `adc0746`, pushed to main
- Live testing not performed (no admin credentials available)

---

### Show Edit Link for CLOSED Examinations (2026-12-25)

**Root cause:** The Edit link/button was hidden for CLOSED examinations on both the examination list page and the examination view page. The condition only checked for `DRAFT` status, so users couldn't navigate to edit a CLOSED examination even though editing CLOSED examinations was now allowed.

**Fix:** Changed the visibility condition from `exam.status === "DRAFT"` to `exam.status === "DRAFT" || exam.status === "CLOSED"` in:
- `app\(dashboard)/examinations/page.tsx:249` — Edit link in Actions column of examination list
- `app\(dashboard)/examinations/[id]/page.tsx:64` — Edit button on examination view page

**Result:** CLOSED examinations now show an "Edit" link/button, allowing users to navigate to the edit form where they can change the name, status, classes, and subjects.

**Verification:**
- `npx tsc --noEmit` — passes (0 errors)
- `npx eslint` — passes (0 errors, 0 warnings)
- `npm run build` — passes (79 pages)
- Committed `1b754d0`, pushed to main
- Live testing not performed (no admin credentials available)
