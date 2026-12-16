"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createStudent } from "@/app/(dashboard)/actions/students/crud";

interface Option {
  value: string;
  label: string;
}

interface SectionOption {
  value: string;
  label: string;
  class_id: string;
}

interface SupabaseResult {
  status: string;
  value?: { data: { id: string; name: string; class_id?: string }[] | null } | null;
}

export default function AddStudentPage() {
  const router = useRouter();
  const supabase = typeof window !== "undefined" ? createClient() : null;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [classes, setClasses] = useState<Option[]>([]);
  const [sections, setSections] = useState<SectionOption[]>([]);
  const [sessions, setSessions] = useState<Option[]>([]);
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");

  async function loadOptions() {
    if (!supabase) return;
    const [c, s, ss] = await Promise.allSettled([
      supabase.from("classes").select("id, name").eq("archived", false).order("name"),
      supabase.from("sections").select("id, name, class_id").eq("archived", false).order("name"),
      supabase.from("academic_sessions").select("id, name").eq("archived", false).order("name"),
    ]);
    const map = (r: SupabaseResult) =>
      r.status === "fulfilled" && r.value?.data
        ? r.value.data.map((x: { id: string; name: string; class_id?: string }) => ({ value: x.id, label: x.name, class_id: x.class_id || "" }))
        : [];
    setClasses(map(c as SupabaseResult));
    setSections(map(s as SupabaseResult));
    setSessions(map(ss as SupabaseResult));
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
    loadOptions();
  }, []);

  async function handleSubmit(formData: FormData) {
    setLoading(true);
    setError("");
    const admission_number = formData.get("admission_number") as string;
    const roll_number = formData.get("roll_number") as string;
    const first_name = formData.get("first_name") as string;
    const last_name = formData.get("last_name") as string;
    const father_name = formData.get("father_name") as string;
    const date_of_birth = formData.get("date_of_birth") as string;
    const gender = formData.get("gender") as string;
    const sis_student_id = formData.get("sis_student_id") as string;
    const phone = formData.get("phone") as string;
    const address = formData.get("address") as string;
    const class_id = formData.get("class_id") as string;
    const section_id = formData.get("section_id") as string;
    const academic_session_id = formData.get("academic_session_id") as string;

    if (!class_id || !section_id) {
      setError("Please select a class and a section belonging to that class.");
      return;
    }

    if (!sections.some((s) => s.value === section_id && s.class_id === class_id)) {
      setError("The selected section does not belong to the selected class.");
      return;
    }

    try {
      if (!supabase) {
        setError("Supabase is not configured.");
        return;
      }
      const user = (await supabase.auth.getUser()).data.user;
      const createdBy = user?.id || "";

      const result = await createStudent(
        {
          admission_number,
          roll_number: roll_number || null,
          first_name,
          last_name,
          father_name: father_name || null,
          date_of_birth: date_of_birth || null,
          gender: (gender as "MALE" | "FEMALE" | "OTHER") || null,
          sis_student_id: sis_student_id || null,
          phone: phone || null,
          address: address || null,
          class_id: class_id || null,
          section_id: section_id || null,
          academic_session_id: academic_session_id || null,
        },
        createdBy
      );

      if (!result.success) {
        setError(result.error || "Failed to create student.");
        return;
      }

      router.push("/students");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create student.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle>Add Student</CardTitle>
          <CardDescription>Create a new student record.</CardDescription>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="mb-4 p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
              {error}
            </div>
          )}
          <form id="student-form" action={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="admission_number">Admission Number</Label>
                <Input id="admission_number" name="admission_number" required defaultValue="" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="roll_number">Roll Number</Label>
                <Input id="roll_number" name="roll_number" defaultValue="" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="first_name">First Name</Label>
                <Input id="first_name" name="first_name" required defaultValue="" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="last_name">Last Name</Label>
                <Input id="last_name" name="last_name" required defaultValue="" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="father_name">Father Name</Label>
                <Input id="father_name" name="father_name" defaultValue="" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="date_of_birth">Date of Birth</Label>
                <Input id="date_of_birth" name="date_of_birth" type="date" defaultValue="" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="gender">Gender</Label>
                <Select defaultValue="" name="gender">
                  <SelectTrigger id="gender" className="w-full">
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MALE">Male</SelectItem>
                    <SelectItem value="FEMALE">Female</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="sis_student_id">SIS Student ID</Label>
                <Input id="sis_student_id" name="sis_student_id" defaultValue="" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" name="phone" type="tel" defaultValue="" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <Textarea id="address" name="address" rows={3} defaultValue="" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="class_id">Class</Label>
                <Select
                  value={classId}
                  onValueChange={(v) => {
                    setClassId(v);
                    setSectionId("");
                  }}
                  name="class_id"
                >
                  <SelectTrigger id="class_id" className="w-full">
                    <SelectValue placeholder="Select class" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="section_id">Section</Label>
                <Select
                  value={sectionId}
                  onValueChange={setSectionId}
                  name="section_id"
                >
                  <SelectTrigger id="section_id" className="w-full">
                    <SelectValue placeholder="Select section" />
                  </SelectTrigger>
                  <SelectContent>
                    {sections.filter((s) => s.class_id === classId).map((s) => (
                      <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="academic_session_id">Academic Session</Label>
                <Select defaultValue="" name="academic_session_id">
                  <SelectTrigger id="academic_session_id" className="w-full">
                    <SelectValue placeholder="Select session" />
                  </SelectTrigger>
                  <SelectContent>
                    {sessions.map((s) => (
                      <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </form>
        </CardContent>
        <CardFooter>
          <Button type="submit" form="student-form" disabled={loading}>
            {loading ? "Creating..." : "Create Student"}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
