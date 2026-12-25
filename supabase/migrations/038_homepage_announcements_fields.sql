-- Migration: 038_homepage_announcements_fields
-- Extend announcements table with homepage-specific fields:
-- message, category (Results/Notice/General), target_url, is_active, display_order.
-- RLS: public reads active announcements only; ADMIN manages all.

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS message text;

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS category text
    CHECK (category IN ('Results', 'Notice', 'General'));

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS target_url text;

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_announcements_active_order
  ON public.announcements (is_active, display_order ASC, date DESC);

DROP POLICY IF EXISTS "Anyone can read published announcements" ON public.announcements;
CREATE POLICY "Anyone can read active announcements"
  ON public.announcements FOR SELECT
  USING (is_active = true);

DROP POLICY IF EXISTS "Admins can manage announcements" ON public.announcements;
CREATE POLICY "Admins can manage announcements"
  ON public.announcements FOR ALL
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

GRANT SELECT ON public.announcements TO anon;
GRANT SELECT ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;
