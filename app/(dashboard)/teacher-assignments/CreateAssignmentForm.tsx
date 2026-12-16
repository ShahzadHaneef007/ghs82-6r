"use client";

import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { createTeacherAssignment } from "@/app/(dashboard)/actions/teachers/createTeacherAssignment";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { SectionOption } from "./assignment-types";

interface Option {
  value: string;
  label: string;
}

interface CreateAssignmentFormProps {
  teachers: Option[];
  classes: Option[];
  sections: SectionOption[];
  subjects: Option[];
  sessions: Option[];
  requireSubject?: boolean;
}

export function CreateAssignmentForm({
  teachers,
  classes,
  sections,
  subjects,
  sessions,
  requireSubject = true,
}: CreateAssignmentFormProps) {
  const [teacherId, setTeacherId] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const sectionsForClass = sections.filter((s) => s.class_id === classId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (loading) {
      return;
    }

    if (requireSubject) {
      if (!teacherId || !classId || !sectionId || !subjectId || !sessionId) {
        setError("Please fill in all required fields.");
        return;
      }
    } else {
      if (!teacherId || !classId || !sectionId || !sessionId) {
        setError("Please fill in all required fields.");
        return;
      }
    }

    setLoading(true);

    const result = await createTeacherAssignment({
      teacher_id: teacherId,
      class_id: classId,
      section_id: sectionId,
      subject_id: requireSubject ? subjectId : null,
      academic_session_id: sessionId,
    });

    setLoading(false);

    if (!result.success) {
      setError(result.error || "Failed to create assignment.");
      toast.error(result.error || "Failed to create assignment.");
      return;
    }

    toast.success("Assignment created.");
    setTeacherId("");
    setClassId("");
    setSectionId("");
    setSubjectId("");
    setSessionId("");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="teacher_id">Teacher</Label>
        <Select value={teacherId} onValueChange={setTeacherId}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select teacher" />
          </SelectTrigger>
          <SelectContent>
            {teachers.length > 0 ? (
              teachers.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))
            ) : (
              <SelectItem disabled value="">No active teachers</SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="class_id">Class</Label>
        <Select
          value={classId}
          onValueChange={(v) => {
            setClassId(v);
            setSectionId("");
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select class" />
          </SelectTrigger>
          <SelectContent>
            {classes.length > 0 ? (
              classes.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))
            ) : (
              <SelectItem disabled value="">No classes available</SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
            <Label htmlFor="section_id">Section</Label>
            <Select value={sectionId} onValueChange={setSectionId}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select section" />
          </SelectTrigger>
            <SelectContent>
                {sectionsForClass.length > 0 ? (
                  sectionsForClass.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))
            ) : (
              <SelectItem disabled value="">No sections for this class</SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>
      {requireSubject && (
        <div className="space-y-2">
          <Label htmlFor="subject_id">Subject</Label>
          <Select value={subjectId} onValueChange={setSubjectId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select subject" />
            </SelectTrigger>
            <SelectContent>
              {subjects.length > 0 ? (
                subjects.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))
              ) : (
                <SelectItem disabled value="">No subjects available</SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="session_id">Academic Session</Label>
        <Select value={sessionId} onValueChange={setSessionId}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select academic session" />
          </SelectTrigger>
          <SelectContent>
            {sessions.length > 0 ? (
              sessions.map((x) => (
                <SelectItem key={x.value} value={x.value}>
                  {x.label}
                </SelectItem>
              ))
            ) : (
              <SelectItem disabled value="">
                No sessions available
              </SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Creating...
          </>
        ) : (
          "Create Assignment"
        )}
      </Button>
    </form>
  );
}
