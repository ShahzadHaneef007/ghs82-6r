"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { createClassSubject } from "@/app/(dashboard)/actions/class-subjects/crud";
import { toast } from "sonner";

interface Option {
  value: string;
  label: string;
}

interface SectionOption {
  value: string;
  label: string;
  class_id: string;
}

interface CreateClassSubjectFormProps {
  classes: Option[];
  subjects: Option[];
  sessions: Option[];
  sections: SectionOption[];
}

export function CreateClassSubjectForm({ classes, subjects, sessions, sections }: CreateClassSubjectFormProps) {
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const filteredSections = sections.filter((s) => s.class_id === classId);

  function validate(): string | null {
    if (!classId) return "Please select a class.";
    if (!subjectId) return "Please select a subject.";
    if (!sessionId) return "Please select an academic session.";
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setLoading(true);
    const result = await createClassSubject({
      class_id: classId,
      subject_id: subjectId,
      academic_session_id: sessionId,
      section_id: sectionId || null,
    });
    setLoading(false);
    if (!result.success) {
      setError(result.error || "Failed to create assignment.");
      toast.error(result.error || "Failed to create assignment.");
      return;
    }
    toast.success("Class subject assigned.");
    setClassId("");
    setSubjectId("");
    setSessionId("");
    setSectionId("");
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
        <Label htmlFor="class_id">Class</Label>
        <select
          id="class_id"
          className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring w-full"
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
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
        <Label htmlFor="section_id">Section (optional)</Label>
        <select
          id="section_id"
          className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring w-full"
          value={sectionId}
          onChange={(e) => setSectionId(e.target.value)}
          disabled={loading || !classId}
        >
          <option value="">All sections (class-wide)</option>
          {filteredSections.map((s) => (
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
          className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring w-full"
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
        <Label htmlFor="session_id">Academic Session</Label>
        <select
          id="session_id"
          className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring w-full"
          value={sessionId}
          onChange={(e) => setSessionId(e.target.value)}
          disabled={loading}
        >
          <option value="">Select an academic session</option>
          {sessions.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Saving..." : "Create Assignment"}
      </Button>
    </form>
  );
}
