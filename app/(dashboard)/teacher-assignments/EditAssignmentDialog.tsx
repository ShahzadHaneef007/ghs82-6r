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
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { updateTeacherAssignment } from "@/app/(dashboard)/actions/teachers/updateTeacherAssignment";
import type { TeacherAssignmentRow } from "@/app/(dashboard)/actions/teachers/listTeacherAssignments";
import type { AssignmentOptions, Option } from "./assignment-types";

interface EditAssignmentDialogProps {
  assignment: TeacherAssignmentRow;
  options: AssignmentOptions;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function EditAssignmentDialog({
  assignment,
  options,
  open,
  onClose,
  onSaved,
}: EditAssignmentDialogProps) {
  const [teacherId, setTeacherId] = useState(assignment.teacher_id || "");
  const [classId, setClassId] = useState(assignment.class_id || "");
  const [sectionId, setSectionId] = useState(
    assignment.section_id &&
      options.sections.some(
        (s) => s.value === assignment.section_id && s.class_id === assignment.class_id
      )
      ? assignment.section_id
      : ""
  );
  const [subjectId, setSubjectId] = useState(
    assignment.subject_id &&
      options.classSubjects.some(
        (cs) =>
          cs.class_id === assignment.class_id &&
          cs.academic_session_id === assignment.academic_session_id &&
          cs.subject_id === assignment.subject_id
      )
      ? assignment.subject_id
      : ""
  );
  const [sessionId, setSessionId] = useState(
    assignment.academic_session_id || ""
  );
  const [loading, setLoading] = useState(false);
  const [reason, setReason] = useState("Edited");
  const [error, setError] = useState("");

  const sectionsForClass = options.sections.filter(
    (s) => s.class_id === classId
  );

  const validSubjectIds = new Set(
    options.classSubjects
      .filter(
        (cs) =>
          cs.class_id === classId && cs.academic_session_id === sessionId
      )
      .map((cs) => cs.subject_id)
  );

  const subjectOptions = options.subjects.filter((s) =>
    validSubjectIds.has(s.value)
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!teacherId || !classId || !sectionId || !subjectId || !sessionId) {
      setError("Please fill in all required fields.");
      return;
    }

    setLoading(true);

    const result = await updateTeacherAssignment({
      id: assignment.id,
      teacher_id: teacherId,
      class_id: classId,
      section_id: sectionId || null,
      subject_id: subjectId,
      academic_session_id: sessionId,
      reason: reason || undefined,
    });

    setLoading(false);

    if (!result.success) {
      setError(result.error || "Failed to update assignment.");
      return;
    }

    toast.success("Assignment updated.");
    onSaved();
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Assignment</DialogTitle>
          <DialogDescription>
            Update the teacher, class, section, subject, and academic session
            for this assignment.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
              {error}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="edit_teacher_id">Teacher</Label>
            <Select value={teacherId} onValueChange={setTeacherId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select teacher" />
              </SelectTrigger>
              <SelectContent>
                {options.teachers.length > 0 ? (
                  options.teachers.map((t: Option) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))
                ) : (
                  <SelectItem disabled value="">
                    No active teachers
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit_class_id">Class</Label>
            <Select
              value={classId}
              onValueChange={(v) => {
                setClassId(v);
                setSectionId("");
                setSubjectId("");
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select class" />
              </SelectTrigger>
              <SelectContent>
                {options.classes.length > 0 ? (
                  options.classes.map((c: Option) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))
                ) : (
                  <SelectItem disabled value="">
                    No classes available
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit_section_id">Section</Label>
            <Select
              value={sectionId}
              onValueChange={setSectionId}
              disabled={!classId}
            >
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
                  <SelectItem disabled value="">
                    No sections for this class
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit_subject_id">Subject</Label>
            <Select
              value={subjectId}
              onValueChange={setSubjectId}
              disabled={!classId || !sessionId}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select subject" />
              </SelectTrigger>
              <SelectContent>
                {subjectOptions.length > 0 ? (
                  subjectOptions.map((s: Option) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))
                ) : (
                  <SelectItem disabled value="">
                    No subjects for this class and session
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit_session_id">Academic Session</Label>
            <Select
              value={sessionId}
              onValueChange={(v) => {
                setSessionId(v);
                const newValid = new Set(
                  options.classSubjects
                    .filter(
                      (cs) =>
                        cs.class_id === classId &&
                        cs.academic_session_id === v
                    )
                    .map((cs) => cs.subject_id)
                );
                if (!newValid.has(subjectId)) {
                  setSubjectId("");
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select academic session" />
              </SelectTrigger>
              <SelectContent>
                {options.sessions.length > 0 ? (
                  options.sessions.map((x: Option) => (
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
          <div className="space-y-2">
            <Label htmlFor="edit_reason">Change reason</Label>
            <Input
              id="edit_reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
