# Database Schema

## Overview

This document describes the database schema for the School Management System. All tables are hosted in Supabase PostgreSQL with Row Level Security (RLS) enabled.

## Tables

### profiles

Stores user profile information separate from authentication credentials.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, references auth.users | User ID |
| email | TEXT | NOT NULL | User email |
| full_name | TEXT | | Full name |
| role | TEXT | NOT NULL, CHECK (role IN ('ADMIN', 'TEACHER')) | User role |
| status | TEXT | NOT NULL, CHECK (status IN ('ACTIVE', 'INACTIVE')), DEFAULT 'ACTIVE' | Account status |
| phone | TEXT | | Phone number |
| avatar_url | TEXT | | Profile picture URL |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update timestamp |

### academic_sessions

Represents school years or academic terms.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Session ID |
| name | TEXT | NOT NULL | Session name (e.g., "2024-2025") |
| start_date | DATE | NOT NULL | Session start date |
| end_date | DATE | NOT NULL | Session end date |
| is_active | BOOLEAN | DEFAULT false | Whether session is active |
| archived | BOOLEAN | DEFAULT false | Whether session is archived |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update timestamp |

CHECK: start_date <= end_date

### classes

Represents school classes (e.g., Grade 1, Grade 2).

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Class ID |
| name | TEXT | NOT NULL | Class name (e.g., "Grade 5") |
| sort_order | INTEGER | DEFAULT 0 | Display order |
| archived | BOOLEAN | DEFAULT false | Whether class is archived |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update timestamp |

### sections

Represents sections within a class (e.g., Section A, Section B).

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Section ID |
| class_id | UUID | FK, references classes.id | Parent class |
| name | TEXT | NOT NULL | Section name (e.g., "A") |
| sort_order | INTEGER | DEFAULT 0 | Display order within class |
| archived | BOOLEAN | DEFAULT false | Whether section is archived |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update timestamp |

UNIQUE: (class_id, name)

### subjects

Represents academic subjects.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Subject ID |
| name | TEXT | NOT NULL | Subject name (e.g., "Mathematics") |
| code | TEXT | NOT NULL, UNIQUE | Subject code (e.g., "MATH") |
| archived | BOOLEAN | DEFAULT false | Whether subject is archived |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update timestamp |

### class_subjects

Links subjects to classes for a specific academic session.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Assignment ID |
| class_id | UUID | FK, references classes.id | Assigned class |
| subject_id | UUID | FK, references subjects.id | Assigned subject |
| academic_session_id | UUID | FK, references academic_sessions.id | Session |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |

UNIQUE: (class_id, subject_id, academic_session_id)

### students

Stores student records with permanent UUID and session-wise roll numbers.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Permanent student ID |
| admission_number | TEXT | NOT NULL, UNIQUE | Permanent admission number |
| roll_number | TEXT | | Roll number (may change per session) |
| first_name | TEXT | NOT NULL | First name |
| last_name | TEXT | NOT NULL | Last name |
| father_name | TEXT | | Father's name |
| date_of_birth | DATE | | Date of birth |
| gender | TEXT | CHECK (gender IN ('MALE', 'FEMALE', 'OTHER')) | Gender |
| sis_student_id | TEXT | | Punjab School SIS student ID |
| phone | TEXT | | Contact phone |
| address | TEXT | | Address |
| class_id | UUID | FK, references classes.id | Current class |
| section_id | UUID | FK, references sections.id | Current section |
| academic_session_id | UUID | FK, references academic_sessions.id | Current session |
| is_active | BOOLEAN | DEFAULT true | Whether student is active |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| created_by | UUID | references profiles.id | Who created |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update timestamp |
| updated_by | UUID | references profiles.id | Who updated |

### teacher_assignments

Links teachers to classes, sections, and subjects they teach.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Assignment ID |
| teacher_id | UUID | FK, references profiles.id | Teacher |
| class_id | UUID | FK, references classes.id | Assigned class |
| section_id | UUID | FK, references sections.id | Assigned section |
| subject_id | UUID | FK, references subjects.id | Assigned subject |
| academic_session_id | UUID | FK, references academic_sessions.id | Session |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| created_by | UUID | references profiles.id | Who created |

### attendance

Daily attendance records - one per student per date per session.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Attendance ID |
| student_id | UUID | FK, references students.id | Student |
| date | DATE | NOT NULL | Attendance date |
| status | TEXT | NOT NULL, CHECK (status IN ('PRESENT', 'ABSENT', 'LEAVE')) | Attendance status |
| academic_session_id | UUID | FK, references academic_sessions.id | Session |
| marked_by | UUID | FK, references profiles.id | Who marked |
| marked_at | TIMESTAMPTZ | DEFAULT now() | When marked |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update timestamp |
| updated_by | UUID | references profiles.id | Who updated |

### examinations

Examination definitions.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Examination ID |
| name | TEXT | NOT NULL | Exam name (e.g., "Mid-Term") |
| academic_session_id | UUID | FK, references academic_sessions.id | Session |
| start_date | DATE | | Exam start date |
| end_date | DATE | | Exam end date |
| is_published | BOOLEAN | DEFAULT false | Whether results are published |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| created_by | UUID | references profiles.id | Who created |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update timestamp |

### examination_subjects

Subjects included in an examination with maximum marks.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Exam subject ID |
| examination_id | UUID | FK, references examinations.id | Examination |
| subject_id | UUID | FK, references subjects.id | Subject |
| max_marks | INTEGER | NOT NULL, CHECK (max_marks > 0) | Maximum marks |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |

### marks

Student marks for a specific examination and subject.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Marks ID |
| examination_subject_id | UUID | FK, references examination_subjects.id | Exam subject |
| student_id | UUID | FK, references students.id | Student |
| obtained_marks | INTEGER | CHECK (obtained_marks >= 0) | Marks obtained |
| is_absent | BOOLEAN | DEFAULT false | Whether student was absent |
| entered_by | UUID | FK, references profiles.id | Who entered |
| entered_at | TIMESTAMPTZ | DEFAULT now() | When entered |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update timestamp |
| updated_by | UUID | references profiles.id | Who updated |

### audit_logs

Audit trail for all data modifications.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Audit log ID |
| table_name | TEXT | NOT NULL | Affected table |
| record_id | UUID | NOT NULL | Affected record ID |
| action | TEXT | NOT NULL, CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')) | Action type |
| old_data | JSONB | | Previous values |
| new_data | JSONB | | New values |
| changed_by | UUID | FK, references profiles.id | Who made change |
| changed_at | TIMESTAMPTZ | DEFAULT now() | When changed |

### sis_sync_status

Tracks synchronization status with Punjab School SIS.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Sync record ID |
| sync_type | TEXT | NOT NULL, CHECK (sync_type IN ('ATTENDANCE', 'RESULTS')) | Type of data |
| reference_id | UUID | NOT NULL | Reference to attendance/marks record |
| status | TEXT | NOT NULL, CHECK (status IN ('PENDING', 'SUCCESS', 'FAILED', 'SKIPPED')) | Sync status |
| error_message | TEXT | | Error details if failed |
| synced_at | TIMESTAMPTZ | | When synced |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update timestamp |

### marks

Student marks for a specific examination subject.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Marks ID |
| examination_subject_id | UUID | FK, references examination_subjects(id) ON DELETE CASCADE | Exam subject |
| student_id | UUID | FK, references students(id) ON DELETE CASCADE | Student |
| obtained_marks | INTEGER | CHECK (obtained_marks >= 0) | Marks obtained |
| is_absent | BOOLEAN | NOT NULL DEFAULT false | Whether student was absent |
| entered_by | UUID | NOT NULL, FK, references profiles(id) ON DELETE SET NULL | Who entered |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update timestamp |

UNIQUE: (examination_subject_id, student_id)

CHECK: obtained_marks >= 0

## RLS Policies

All tables have Row Level Security enabled. Policies:

- **profiles**: Users can read their own profile; ADMIN can read all
- **academic_sessions, classes, sections, subjects**: ADMIN full access; TEACHER read-only
- **class_subjects**: ADMIN full access; TEACHER read-only
- **students**: ADMIN full access; TEACHER read access to assigned classes
- **teacher_assignments**: ADMIN full access; TEACHER read own assignments
- **attendance**: ADMIN full access; TEACHER can mark for assigned classes
- **examinations**: ADMIN full access; TEACHER read access
- **examination_subjects**: ADMIN full access; TEACHER read access
- **marks**: ADMIN full access; TEACHER can enter for assigned subjects
- **audit_logs**: ADMIN read-only
- **sis_sync_status**: ADMIN full access

## Indexes

Indexes are created on foreign keys and frequently queried columns for performance.

