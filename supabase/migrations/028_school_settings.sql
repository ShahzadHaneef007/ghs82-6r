-- Migration: 028_school_settings
-- Singleton school settings table (school name, principal name, contact
-- details, motto, logo URL, report footer note) managed from the ADMIN
-- Settings page and consumed by report generation (report cards, class
-- result sheets, attendance report PDFs). Environment variables remain
-- the fallback when no row exists / a field is empty.
-- RLS: any authenticated user may read (teachers need the values for
-- reports); only ADMINs (is_admin_user()) may insert/update/delete.

CREATE TABLE IF NOT EXISTS public.school_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  is_singleton boolean NOT NULL DEFAULT true CHECK (is_singleton = true),
  school_name text NOT NULL DEFAULT '',
  principal_name text,
  address text,
  phone text,
  email text,
  logo_url text,
  motto text,
  report_footer text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id),
  updated_by uuid REFERENCES public.profiles(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_school_settings_singleton
ON public.school_settings (is_singleton)
WHERE is_singleton = true;

ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read school settings" ON public.school_settings;
CREATE POLICY "Authenticated users can read school settings"
ON public.school_settings FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can manage school settings" ON public.school_settings;
CREATE POLICY "Admins can manage school settings"
ON public.school_settings FOR ALL
TO authenticated
USING (public.is_admin_user())
WITH CHECK (public.is_admin_user());

GRANT SELECT ON public.school_settings TO authenticated;
GRANT ALL ON public.school_settings TO authenticated;
GRANT SELECT ON public.school_settings TO service_role;
