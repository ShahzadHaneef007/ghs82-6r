## Read-only verification queries for Supabase SQL Editor
-- Run these to inspect remote state (no changes):

-- 1. List all public tables
SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name;

-- 2. Check migration history
SELECT * FROM supabase_migrations.schema_migrations ORDER BY version;

-- 3. Check examinations table exists
SELECT to_regclass('public.examinations');

-- 4. Count rows in key tables
SELECT 'examinations' AS t, count(*) FROM public.examinations
UNION ALL SELECT 'academic_sessions', count(*) FROM public.academic_sessions
UNION ALL SELECT 'classes', count(*) FROM public.classes
UNION ALL SELECT 'students', count(*) FROM public.students
UNION ALL SELECT 'examination_result_snapshot', count(*) FROM public.examination_result_snapshot;
