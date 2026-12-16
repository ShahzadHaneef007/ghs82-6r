-- Migration: 006_sis_integration
-- Creates sis_devices and sis_sync_logs tables for Android SIS integration.

-- ============================================
-- sis_devices
-- ============================================
CREATE TABLE IF NOT EXISTS sis_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL UNIQUE,
  device_name TEXT NOT NULL,
  api_key_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- sis_sync_logs
-- ============================================
CREATE TABLE IF NOT EXISTS sis_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL REFERENCES sis_devices(device_id) ON DELETE CASCADE,
  operation_type TEXT NOT NULL CHECK (operation_type IN ('ATTENDANCE', 'RESULT')),
  academic_session_id UUID NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  section_id UUID REFERENCES sections(id) ON DELETE SET NULL,
  examination_id UUID REFERENCES examinations(id) ON DELETE SET NULL,
  subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
  record_id UUID NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (sync_status IN ('PENDING', 'SUCCESS', 'FAILED', 'SKIPPED')),
  error_message TEXT,
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- Enable Row Level Security
-- ============================================
ALTER TABLE sis_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE sis_sync_logs ENABLE ROW LEVEL SECURITY;

-- ============================================
-- sis_devices RLS policies
-- ============================================

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to sis_devices" ON sis_devices;
CREATE POLICY "Admins full access to sis_devices"
  ON sis_devices
  FOR ALL
  USING (public.is_admin_user());

-- Teachers can read active devices (for reference)
DROP POLICY IF EXISTS "Teachers read sis_devices" ON sis_devices;
CREATE POLICY "Teachers read sis_devices"
  ON sis_devices
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'TEACHER' AND p.status = 'ACTIVE'
    )
  );

-- ============================================
-- sis_sync_logs RLS policies
-- ============================================

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to sis_sync_logs" ON sis_sync_logs;
CREATE POLICY "Admins full access to sis_sync_logs"
  ON sis_sync_logs
  FOR ALL
  USING (public.is_admin_user());

-- Teachers can read sync logs
DROP POLICY IF EXISTS "Teachers read sis_sync_logs" ON sis_sync_logs;
CREATE POLICY "Teachers read sis_sync_logs"
  ON sis_sync_logs
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'TEACHER' AND p.status = 'ACTIVE'
    )
  );

-- ============================================
-- Indexes
-- ============================================
CREATE INDEX IF NOT EXISTS idx_sis_sync_logs_device_id ON sis_sync_logs(device_id);
CREATE INDEX IF NOT EXISTS idx_sis_sync_logs_operation_type ON sis_sync_logs(operation_type);
CREATE INDEX IF NOT EXISTS idx_sis_sync_logs_sync_status ON sis_sync_logs(sync_status);
CREATE INDEX IF NOT EXISTS idx_sis_sync_logs_session_class_section ON sis_sync_logs(academic_session_id, class_id, section_id);
CREATE INDEX IF NOT EXISTS idx_sis_sync_logs_record ON sis_sync_logs(record_id);
CREATE INDEX IF NOT EXISTS idx_sis_devices_active ON sis_devices(is_active);
