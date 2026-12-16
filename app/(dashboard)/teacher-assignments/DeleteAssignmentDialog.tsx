"use client";

import { useState } from "react";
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
import { deleteTeacherAssignment } from "@/app/(dashboard)/actions/teachers/deleteTeacherAssignment";
import type { TeacherAssignmentRow } from "@/app/(dashboard)/actions/teachers/listTeacherAssignments";

interface DeleteAssignmentDialogProps {
  assignment: TeacherAssignmentRow;
  open: boolean;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteAssignmentDialog({
  assignment,
  open,
  onClose,
  onDeleted,
}: DeleteAssignmentDialogProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    setError("");
    setLoading(true);

    const result = await deleteTeacherAssignment({ id: assignment.id });

    setLoading(false);

    if (!result.success) {
      setError(result.error || "Failed to delete assignment.");
      return;
    }

    toast.success("Assignment deleted.");
    onClose();
    onDeleted();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete Assignment</DialogTitle>
          <DialogDescription>
            Are you sure you want to end the assignment for
            <strong>{assignment.teacher_name || "Unknown teacher"}</strong> to
            <strong>{assignment.class_name || "Unknown class"}</strong> /
            <strong>{assignment.section_name || "Unknown section"}</strong> /
            <strong>{assignment.subject_name || "Unknown subject"}</strong>?
          </DialogDescription>
        </DialogHeader>
        {error && (
          <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
            {error}
          </div>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={loading}
          >
            {loading ? "Ending..." : "End Assignment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
