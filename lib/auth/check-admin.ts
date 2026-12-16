import { createClient } from "@/lib/supabase/server";

export interface CurrentUser {
  id: string;
  role: "ADMIN" | "TEACHER";
  full_name: string | null;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = createClient();
  if (!supabase) return null;
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name")
    .eq("id", authData.user.id)
    .single();
  if (!profile || !profile.role) return null;
  return {
    id: authData.user.id,
    role: profile.role as "ADMIN" | "TEACHER",
    full_name: profile.full_name || null,
  };
}

export async function getAdminId(): Promise<string | null> {
  const supabase = createClient();
  if (!supabase) return null;
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authData.user.id)
    .single();
  if (!profile || profile.role !== "ADMIN") return null;
  return authData.user.id;
}
