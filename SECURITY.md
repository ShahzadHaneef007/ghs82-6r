# Security - School Management System

## Authentication

- Supabase Auth is used for user authentication (email/password)
- Session management handled by Supabase SSR cookies
- Session cookies are HttpOnly and secure in production
- Middleware (`middleware.ts`) protects all dashboard routes
- Unauthenticated users are redirected to `/login`
- Auth routes redirect authenticated users to `/dashboard`

## Authorization

Two roles exist: `ADMIN` and `TEACHER`

### Admin Permissions
- Full access to all data and features
- Can manage teachers, students, classes, subjects, sessions
- Can view all reports and audit logs
- Can manage system settings and SIS integration
- Can create, edit, activate/deactivate teacher accounts (server-side only)
- Can assign teachers to classes, sections, and subjects

### Teacher Permissions
- Can only view and modify data for their assigned classes, sections, and subjects
- Can mark attendance for assigned classes
- Can enter marks for assigned subjects and classes
- Can view their own profile and assignments
- Cannot create admin accounts or change roles
- Cannot grant themselves or others assignments
- Cannot access unassigned classes or subjects

### Account Creation Security
- Teacher accounts are created exclusively via server-side actions using the Supabase service-role key
- The browser can never set a user's role; new teacher accounts are always created with role `TEACHER`
- Role changes are restricted server-side; teachers cannot change their own role
- Teacher account activation/deactivation is admin-only

## Row Level Security (RLS)

RLS is enabled on **all** tables containing school data. Policies enforce:

| Table | Admin Access | Teacher Access |
|-------|-------------|----------------|
| `profiles` | Full | Own profile only |
| `academic_sessions` | Full | Read-only |
| `classes` | Full | Read-only |
| `sections` | Full | Read-only |
| `subjects` | Full | Read-only |
| `class_subjects` | Full | Read-only |
| `students` | Full | Read for assigned classes |
| `teacher_assignments` | Full | Read own assignments only |
| `attendance` | Full | Read/mark for assigned classes |
| `examinations` | Full | Read for assigned classes |
| `examination_classes` | Full | Read for assigned classes |
| `examination_subjects` | Full | Read for assigned classes |
| `marks` | Full | Read/write for assigned subjects |
| `attendance_audit` | Full | Read for assigned classes |
| `attendance_correction_rules` | Full | Read-only |
| `sis_devices` | Full | Read active devices |
| `sis_sync_logs` | Full | Read sync logs |

All RLS policies check `auth.uid()` against `profiles.role = 'ADMIN'` or teacher assignment relationships.

## API Security

- Supabase service-role key is never exposed to client-side code
- Service role key is only used in server-side operations (`createServiceClient()`)
- Client-side code never receives or uses the service role key
- All SIS API routes require device authentication via `X-Device-ID` and `X-API-Key` headers
- API keys are stored as SHA-256 hashes (device_id as salt), never in plain text
- SIS device registration validates API key length (minimum 16 characters)
- Sync report endpoint validates device_id matches authenticated device

## Input Validation

- Server-side validation for all inputs in server actions
- API routes validate required parameters and return 400 for missing fields
- Database constraints enforce data integrity:
  - `obtained_marks >= 0` (marks table)
  - `maximum_marks > 0` (examination_subjects table)
  - `passing_marks <= maximum_marks` (examination_subjects table)
  - `end_date >= start_date` (examinations table)
  - `status IN ('PRESENT', 'ABSENT', 'LEAVE')` (attendance table)
  - `role IN ('ADMIN', 'TEACHER')` (profiles table)
  - `gender IN ('MALE', 'FEMALE', 'OTHER')` (students table)
  - Unique constraints prevent duplicate records

## SQL Injection Prevention

- All database queries use Supabase client library (parameterized queries)
- No raw SQL string concatenation with user input
- Supabase PostgREST API automatically parameterizes all queries

## Sensitive Environment Variables

| Variable | Exposure | Location |
|----------|----------|----------|
| `NEXT_PUBLIC_SUPABASE_URL` | Public (client-safe) | `.env.local`, Cloudflare Pages |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (client-safe) | `.env.local`, Cloudflare Pages |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret (server-only)** | `.env.local` (gitignored), Cloudflare Pages secrets |

The service role key bypasses RLS and must never be committed to version control or exposed to the browser.

## Service-Role Key Usage

`createServiceClient()` is used only in:
- `lib/supabase/server.ts` - server-side helper
- `app/api/health/route.ts` - connectivity health check
- `app/api/sis/*` - SIS integration API routes (with device auth)
- `lib/auth/sis/device-auth.ts` - device authentication

## Unauthorized API Access Prevention

- SIS API routes (`/api/sis/*`) require device authentication
- Dashboard server actions (`app/(dashboard)/actions/*`) use `createClient()` which respects RLS
- API routes under `/api/` are partially protected by middleware (except `/api/sync`, `/api/health`)
- All SIS routes independently validate device credentials before processing

## Teacher Access to Unassigned Classes/Subjects

- RLS policies on `attendance`, `marks`, `examinations`, `examination_subjects` all join through `teacher_assignments`
- Teachers can only access data where they have a matching assignment for the class, subject, and session
- Attempting to access unassigned data returns empty results (RLS filters), not errors
- Server actions do not bypass RLS - they use `createClient()` (anon key)

## Data Protection

- All data modifications are audited via `audit_logs` and `attendance_audit` tables
- Historical academic records are preserved (archive instead of delete)
- Blank marks are distinguished from zero marks (`obtained_marks` can be NULL)
- Absence is distinguishable from zero marks (`is_absent` boolean)
- Obtained marks cannot exceed maximum marks (database CHECK constraint + server validation)

## SIS Integration Security

- Secure API endpoints for Android app data retrieval
- Sync statuses: PENDING, SUCCESS, FAILED, SKIPPED
- Failed sync attempts are logged and viewable by admins
- Data retrieval does not imply successful SIS entry
- Device can be deactivated by admin at any time

## Security Checklist

- [ ] RLS enabled on all tables
- [ ] Service role key set as secret (not `NEXT_PUBLIC_*`)
- [ ] No hardcoded credentials in source code
- [ ] Server-side validation on all inputs
- [ ] Database constraints for data integrity
- [ ] Audit trails for modifications
- [ ] SIS API routes require device authentication
- [ ] Teacher access restricted by RLS to assigned classes/subjects
- [ ] Middleware protects all dashboard routes
- [ ] `.env.local` is in `.gitignore`
