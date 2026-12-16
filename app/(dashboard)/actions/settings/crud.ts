"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAdminId, getCurrentUser } from "@/lib/auth/check-admin";
import { getSchoolInfo } from "@/lib/reports/school-info";
import type {
  ReportSchoolInfo,
  SchoolSettings,
  SchoolSettingsInput,
} from "@/types/index";

const SELECT_COLUMNS =
  "id, school_name, principal_name, address, phone, email, logo_url, motto, report_footer, updated_at";

function normalizeRow(row: Record<string, unknown>): SchoolSettings {
  const str = (v: unknown): string | null =>
    typeof v === "string" && v.trim() !== "" ? v : null;
  return {
    id: String(row.id ?? ""),
    school_name: typeof row.school_name === "string" ? row.school_name : "",
    principal_name: str(row.principal_name),
    address: str(row.address),
    phone: str(row.phone),
    email: str(row.email),
    logo_url: str(row.logo_url),
    motto: str(row.motto),
    report_footer: str(row.report_footer),
    updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
  };
}

export async function getSchoolSettings(): Promise<{
  data: SchoolSettings | null;
  error: string | null;
}> {
  const supabase = createClient();
  if (!supabase) return { data: null, error: "Supabase is not configured." };

  const me = await getCurrentUser();
  if (!me) return { data: null, error: "Authentication required." };

  const { data, error } = await supabase
    .from("school_settings")
    .select(SELECT_COLUMNS)
    .eq("is_singleton", true)
    .maybeSingle();

  if (error) return { data: null, error: error.message };
  if (!data) return { data: null, error: null };
  return { data: normalizeRow(data as Record<string, unknown>), error: null };
}

export async function getReportSchoolInfo(): Promise<ReportSchoolInfo> {
  const fallback = getSchoolInfo();
  const { data } = await getSchoolSettings();
  if (!data) return fallback;
  return {
    name: data.school_name.trim() || fallback.name,
    address: data.address || fallback.address,
    phone: data.phone || fallback.phone,
    email: data.email || fallback.email,
    logoUrl: data.logo_url || fallback.logoUrl,
    principalName: data.principal_name || fallback.principalName || null,
    motto: data.motto || fallback.motto || null,
    footerNote: data.report_footer || fallback.footerNote || null,
  };
}

function cleanField(value: string | null | undefined, max: number): string | null {
  const v = (value ?? "").trim();
  if (v === "") return null;
  return v.slice(0, max);
}

export async function updateSchoolSettings(
  input: SchoolSettingsInput,
): Promise<{ success: boolean; error: string | null; data: SchoolSettings | null }> {
  const supabase = createClient();
  if (!supabase) return { success: false, error: "Supabase is not configured.", data: null };

  const adminId = await getAdminId();
  if (!adminId) return { success: false, error: "Only ADMIN users can update school settings.", data: null };

  const schoolName = (input.school_name ?? "").trim();
  if (!schoolName) return { success: false, error: "School name is required.", data: null };
  if (schoolName.length > 200) return { success: false, error: "School name is too long (max 200 characters).", data: null };

  const email = cleanField(input.email, 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: false, error: "Email address is not valid.", data: null };
  }

  const logoUrl = cleanField(input.logo_url, 2048);
  if (logoUrl && !/^https?:\/\//i.test(logoUrl)) {
    return { success: false, error: "Logo URL must start with http:// or https://.", data: null };
  }

  const payload = {
    school_name: schoolName.slice(0, 200),
    principal_name: cleanField(input.principal_name, 120),
    address: cleanField(input.address, 500),
    phone: cleanField(input.phone, 40),
    email,
    logo_url: logoUrl,
    motto: cleanField(input.motto, 200),
    report_footer: cleanField(input.report_footer, 500),
    updated_at: new Date().toISOString(),
    updated_by: adminId,
  };

  const { data: existing, error: fetchError } = await supabase
    .from("school_settings")
    .select("id")
    .eq("is_singleton", true)
    .maybeSingle();

  if (fetchError) return { success: false, error: fetchError.message, data: null };

  let saved: unknown = null;
  let saveError: string | null = null;

  if (existing?.id) {
    const { data, error } = await supabase
      .from("school_settings")
      .update(payload)
      .eq("id", existing.id)
      .select(SELECT_COLUMNS)
      .single();
    saved = data;
    saveError = error?.message ?? null;
  } else {
    const { data, error } = await supabase
      .from("school_settings")
      .insert({ ...payload, is_singleton: true, created_by: adminId })
      .select(SELECT_COLUMNS)
      .single();
    saved = data;
    saveError = error?.message ?? null;
  }

  if (saveError || !saved) {
    return { success: false, error: saveError || "Failed to save settings.", data: null };
  }

  revalidatePath("/settings");
  return { success: true, error: null, data: normalizeRow(saved as Record<string, unknown>) };
}
