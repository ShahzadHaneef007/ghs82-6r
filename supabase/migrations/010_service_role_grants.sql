-- Migration: 010_service_role_grants
-- Grant the service role full DML on all public application tables.
-- Server-side code uses the service-role client (e.g. creating Auth users
-- and their profile rows), so it needs table privileges on the app tables.

DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
  END LOOP;
END $$;
