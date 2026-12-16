"use client";

import { useState } from "react";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { createStudentSubjectAssignment } from "@/app/(dashboard)/actions/student-subjects/crud";
import { toast } from "sonner";

interface Option {
  value: string;
  label: string;
  class_id?: string | null;
  section_id?: string | null;
  academic_session_id?: string | null;
}

interface CreateStudentSubjectFormProps {
  students: Option[];
  subjects: Option[];
  sessions: Option[];
  classes: Option[];
  sections: Option[];
}

export function CreateStudentSubjectForm({ students, subjects, sessions, classes, sections }: CreateStudentSubjectFormProps) {
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [assignmentType, setAssignmentType] = useState<"ADD" | "EXCLUDE">("ADD");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const filteredSections = classId
    ? sections.filter((s) => s.class_id === classId)
    : [];
  const filteredStudents = students.filter((s) => {
    if (sessionId && s.academic_session_id !== sessionId) return false;
    if (classId && s.class_id !== classId) return false;
    if (sectionId && s.section_id !== sectionId) return false;
    return true;
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!studentId || !subjectId || !sessionId) {
      setError("Please select student, subject, and session.");
      return;
    }

    setLoading(true);
    const result = await createStudentSubjectAssignment({
      student_id: studentId,
      subject_id: subjectId,
      academic_session_id: sessionId,
      assignment_type: assignmentType,
    });
    setLoading(false);

    if (!result.success) {
      setError(result.error || "Failed to create assignment.");
      toast.error(result.error || "Failed to create assignment.");
      return;
    }

    toast.success("Student subject assignment created.");
    setClassId("");
    setSectionId("");
    setStudentId("");
    setSubjectId("");
    setSessionId("");
    setError("");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="session_id">Academic Session</Label>
        <select
          id="session_id"
          className="border-input bg-background hover:bg-accent/50 border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring w-full"
          value={sessionId}
          onChange={(e) => {
            setSessionId(e.target.value);
            setStudentId("");
          }}
          disabled={loading}
        >
          <option value="">Select a session</option>
          {sessions.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="class_id">Class</Label>
        <select
          id="class_id"
          className="border-input bg-background hover:bg-accent/50 border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring w-full"
          value={classId}
          onChange={(e) => {
            setClassId(e.target.value);
            setSectionId("");
            setStudentId("");
          }}
          disabled={loading}
        >
          <option value="">Select a class</option>
          {classes.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="section_id">Section</Label>
        <select
          id="section_id"
          className="border-input bg-background hover:bg-accent/50 border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring w-full"
          value={sectionId}
          onChange={(e) => {
            setSectionId(e.target.value);
            setStudentId("");
          }}
          disabled={loading || !classId}
        >
          <option value="">Select a section</option>
          {filteredSections.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="student_id">Student</Label>
        <select
          id="student_id"
          className="border-input bg-background hover:bg-accent/50 border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring w-full"
          value={studentId}
          onChange={(e) => setStudentId(e.target.value)}
          disabled={loading || !classId || !sectionId}
        >
          <option value="">Select a student</option>
          {filteredStudents.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="subject_id">Subject</Label>
        <select
          id="subject_id"
          className="border-input bg-background hover:bg-accent/50 border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring w-full"
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          disabled={loading}
        >
          <option value="">Select a subject</option>
          {subjects.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="assignment_type">Assignment Type</Label>
        <select
          id="assignment_type"
          className="border-input bg-background hover:bg-accent/50 border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring w-full"
          value={assignmentType}
          onChange={(e) => setAssignmentType(e.target.value as "ADD" | "EXCLUDE")}
          disabled={loading}
        >
          <option value="ADD">Additional Subject (Add)</option>
          <option value="EXCLUDE">Exclude Class Subject</option>
        </select>
      </div>
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Saving..." : "Create Assignment"}
      </Button>
    </form>
  );
}
