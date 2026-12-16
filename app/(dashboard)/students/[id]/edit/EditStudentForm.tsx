"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
import { updateStudent } from "@/app/(dashboard)/actions/students/crud";

interface Option {
  value: string;
  label: string;
}

interface SectionOption {
  value: string;
  label: string;
  class_id: string;
}

interface StudentData {
  id: string;
  admission_number: string;
  roll_number: string | null;
  first_name: string;
  last_name: string;
  father_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  sis_student_id: string | null;
  phone: string | null;
  address: string | null;
  class_id: string | null;
  section_id: string | null;
  academic_session_id: string | null;
}

interface EditStudentFormProps {
  student: StudentData;
  classes: Option[];
  sections: SectionOption[];
  sessions: Option[];
}

export function EditStudentForm({ student, classes, sections, sessions }: EditStudentFormProps) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [classId, setClassId] = useState(student.class_id || "");
  const [sectionId, setSectionId] = useState(student.section_id || "");

  async function handleSubmit(formData: FormData) {
    setSaving(true);
    setError("");

    const id = formData.get("id") as string;

    const class_id = formData.get("class_id") as string | null;
    const section_id = formData.get("section_id") as string | null;

    if (!class_id || !section_id) {
      setError("Please select a class and a section belonging to that class.");
      setSaving(false);
      return;
    }

    if (!sections.some((s) => s.value === section_id && s.class_id === class_id)) {
      setError("The selected section does not belong to the selected class.");
      setSaving(false);
      return;
    }

    const result = await updateStudent(
      {
        id,
        admission_number: formData.get("admission_number") as string || undefined,
        roll_number: formData.get("roll_number") as string || null,
        first_name: formData.get("first_name") as string || undefined,
        last_name: formData.get("last_name") as string || undefined,
        father_name: formData.get("father_name") as string || null,
        date_of_birth: formData.get("date_of_birth") as string || null,
        gender: ((formData.get("gender") as unknown) as "MALE" | "FEMALE" | "OTHER" | null) || null,
        sis_student_id: formData.get("sis_student_id") as string || null,
        phone: formData.get("phone") as string || null,
        address: formData.get("address") as string || null,
        class_id: formData.get("class_id") as string || null,
        section_id: formData.get("section_id") as string || null,
        academic_session_id: formData.get("academic_session_id") as string || null,
      },
      ""
    );

    setSaving(false);
    if (!result.success) {
      setError(result.error || "Failed to update student.");
      return;
    }

    router.push(`/students/${id}`);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Edit Student</CardTitle>
        <CardDescription>Edit student {student.first_name} {student.last_name}</CardDescription>
      </CardHeader>
      <CardContent>
        {error && (
          <div className="mb-4 p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
            {error}
          </div>
        )}
        <form id="student-form" action={handleSubmit} className="space-y-4">
          <input type="hidden" name="id" defaultValue={student.id} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="admission_number">Admission Number</Label>
              <Input id="admission_number" name="admission_number" required defaultValue={student.admission_number} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="roll_number">Roll Number</Label>
              <Input id="roll_number" name="roll_number" defaultValue={student.roll_number || ""} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="first_name">First Name</Label>
              <Input id="first_name" name="first_name" required defaultValue={student.first_name} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="last_name">Last Name</Label>
              <Input id="last_name" name="last_name" required defaultValue={student.last_name} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="father_name">Father Name</Label>
              <Input id="father_name" name="father_name" defaultValue={student.father_name || ""} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="date_of_birth">Date of Birth</Label>
              <Input id="date_of_birth" name="date_of_birth" type="date" defaultValue={student.date_of_birth || ""} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="gender">Gender</Label>
              <Select defaultValue={student.gender ? (student.gender as "MALE" | "FEMALE" | "OTHER") : undefined} name="gender">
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
              <Input id="sis_student_id" name="sis_student_id" defaultValue={student.sis_student_id || ""} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" name="phone" type="tel" defaultValue={student.phone || ""} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="address">Address</Label>
            <Textarea id="address" name="address" rows={3} defaultValue={student.address || ""} />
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
              <Select defaultValue={student.academic_session_id || ""} name="academic_session_id">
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
        <Button type="submit" form="student-form" disabled={saving}>
          {saving ? "Saving..." : "Save Changes"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
      </CardFooter>
    </Card>
  );
}
