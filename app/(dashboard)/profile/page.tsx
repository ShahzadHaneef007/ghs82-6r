import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Phone, Building2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ChangePasswordForm } from "./ChangePasswordForm";

interface TeacherProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  status: string;
  phone: string | null;
  created_at: string;
}

interface Assignment {
  id: string;
  class_name: string | null;
  section_name: string | null;
  subject_name: string | null;
  academic_session_name?: string | null;
  created_at: string;
}

async function getCurrentUserProfile() {
  const supabase = createClient();

  if (!supabase) {
    return {
      profile: null,
      assignments: [],
      error: "Supabase is not configured. Please set up your environment variables.",
    };
  }

  try {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return { profile: null, assignments: [], error: "Not authenticated" };
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, email, full_name, role, status, phone, created_at")
      .eq("id", user.id)
      .single();

    if (profileError) {
      return { profile: null, assignments: [], error: profileError.message };
    }

    const { data: assignments, error: assignError } = await supabase
      .from("teacher_assignments")
      .select(
        `
      id, created_at,
      classes!teacher_assignments_class_id_fkey (name),
      sections!teacher_assignments_section_id_fkey (name),
      subjects!teacher_assignments_subject_id_fkey (name),
      academic_sessions!teacher_assignments_academic_session_id_fkey (name)
    `
      )
      .eq("teacher_id", user.id)
      .order("created_at", { ascending: false });

    interface ProfileAssignmentRow {
      id: string;
      created_at: string;
      classes?: { name: string | null } | null;
      sections?: { name: string | null } | null;
      subjects?: { name: string | null } | null;
    academic_sessions?: { name: string | null } | null;
    }

    const formattedAssignments: Assignment[] = (
      (assignments as ProfileAssignmentRow[] | null) || []
    ).map((a) => ({
      id: a.id,
      class_name: a.classes?.name || null,
      section_name: a.sections?.name || null,
      subject_name: a.subjects?.name || null,
      academic_session_name: a.academic_sessions?.name || null,
      created_at: a.created_at,
    }));

    return {
      profile: profile as TeacherProfile,
      assignments: formattedAssignments,
      error: assignError?.message || null,
    };
  } catch {
    return {
      profile: null,
      assignments: [],
      error: "Unable to load profile.",
    };
  }
}

export default async function ProfilePage() {
  const { profile, assignments, error } = await getCurrentUserProfile();

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Profile</h1>
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="text-muted-foreground">Profile not found.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">My Profile</h1>
          <p className="text-muted-foreground">
            View your account details and assigned classes.
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              {profile.full_name || "Unnamed"}
            </CardTitle>
            <CardDescription className="text-sm">
              {profile.email}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-12 w-12 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold text-lg">
              {(profile.full_name || profile.email)
                .split(" ")
                .map((n) => n[0])
                .join("")
                .toUpperCase()
                .slice(0, 2)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Role</CardTitle>
            <CardDescription className="text-sm">{profile.role}</CardDescription>
          </CardHeader>
          <CardContent>
            <Badge
              variant={profile.status === "ACTIVE" ? "default" : "secondary"}
            >
              {profile.status}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Phone</CardTitle>
            <CardDescription className="text-sm">
              {profile.phone || "Not provided"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Phone className="h-4 w-4" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Assignments</CardTitle>
            <CardDescription className="text-sm">
              {assignments.length}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Building2 className="h-4 w-4" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>My Assignments</CardTitle>
          <CardDescription>
            Classes, sections, and subjects assigned to you.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Class</TableHead>
                  <TableHead>Section</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead className="text-center">Assigned</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.length > 0 ? (
                  assignments.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">
                        {a.class_name || "-"}
                      </TableCell>
                      <TableCell>{a.section_name || "-"}</TableCell>
                      <TableCell>{a.subject_name || "-"}</TableCell>
                      <TableCell className="text-center text-muted-foreground text-sm">
                        {new Date(a.created_at).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground py-4">
                      No assignments yet. Contact your admin to be assigned.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <ChangePasswordForm />
    </div>
  );
}
