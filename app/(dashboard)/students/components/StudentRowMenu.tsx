"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Archive, Trash2, RotateCcw, History } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  archiveStudent,
  voidStudent,
  restoreStudent,
  deleteStudent,
  getStudentStatusHistory,
} from "@/app/(dashboard)/actions/students/crud";

export interface StudentRow {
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
  status: "ACTIVE" | "ARCHIVED" | "VOIDED";
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  class_name?: string | null;
  section_name?: string | null;
  session_name?: string | null;
}

const ARCHIVE_REASONS = [
  "Transferred to another school",
  "Family relocation",
  "Financial reasons",
  "Parent/guardian request",
  "Long-term absence / stopped attending school",
  "Other",
];

interface StudentRowMenuProps {
  student: StudentRow;
  menuOpenId: string | null;
  onMenuToggle: (id: string | null) => void;
}

export function StudentRowMenu({ student, menuOpenId, onMenuToggle }: StudentRowMenuProps) {
  const router = useRouter();
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Archive dialog state
  const [leavingDate, setLeavingDate] = useState("");
  const [reason, setReason] = useState(ARCHIVE_REASONS[0]);
  const [remarks, setRemarks] = useState("");
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [archiveSuccess, setArchiveSuccess] = useState(false);

  // Void dialog state
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voidSuccess, setVoidSuccess] = useState(false);

  // Delete dialog state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState(false);

  async function handleArchiveSubmit() {
    setArchiveError(null);
    if (!leavingDate || !reason) {
      setArchiveError("Leaving date and reason are required.");
      return;
    }
    if (reason === "Other" && !remarks.trim()) {
      setArchiveError("Remarks are required when reason is Other.");
      return;
    }
    const result = await archiveStudent(student.id, leavingDate, reason, remarks || null);
    if (!result.success) {
      setArchiveError(result.error || "Failed to archive student.");
      return;
    }
    setArchiveSuccess(true);
    setArchiveOpen(false);
    setLeavingDate("");
    setReason(ARCHIVE_REASONS[0]);
    setRemarks("");
    router.refresh();
  }

  async function handleVoidSubmit() {
    setVoidError(null);
    if (!voidReason.trim()) {
      setVoidError("A void reason is required.");
      return;
    }
    const result = await voidStudent(student.id, voidReason.trim());
    if (!result.success) {
      setVoidError(result.error || "Failed to void student.");
      return;
    }
    setVoidSuccess(true);
    setVoidOpen(false);
    setVoidReason("");
    router.refresh();
  }

  async function handleRestoreConfirm() {
    const result = await restoreStudent(student.id);
    if (!result.success) {
      alert(result.error || "Failed to restore student.");
    } else {
      router.refresh();
    }
  }

  async function handleDeleteSubmit() {
    setDeleteError(null);
    if (!deleteReason.trim()) {
      setDeleteError("A deletion reason is required.");
      return;
    }
    const result = await deleteStudent(student.id, deleteReason.trim());
    if (!result.success) {
      setDeleteError(result.error || "Failed to delete student.");
      return;
    }
    setDeleteSuccess(true);
    setDeleteOpen(false);
    setDeleteReason("");
    router.refresh();
  }

  async function loadHistory() {
    setHistory([]);
    setHistoryError(null);
    const { history, error } = await getStudentStatusHistory(student.id);
    if (error) {
      setHistoryError(error);
      return;
    }
    setHistory(history as Array<Record<string, unknown>>);
  }

  const isActive = student.status === "ACTIVE";
  const isArchived = student.status === "ARCHIVED";
  const isVoided = student.status === "VOIDED";

  return (
    <>
      <DropdownMenu
        open={menuOpenId === student.id}
        onOpenChange={(open) => {
          if (open) {
            onMenuToggle(student.id);
          } else {
            onMenuToggle(null);
          }
        }}
      >
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            aria-label="Student actions"
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onMenuToggle(null)}>
            <Link href={`/students/${student.id}`}>View Student</Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onMenuToggle(null)}>
            <Link href={`/students/${student.id}/edit`}>Edit Student</Link>
          </DropdownMenuItem>
          {isActive && (
            <DropdownMenuItem
              onSelect={() => {
                onMenuToggle(null);
                setArchiveOpen(true);
              }}
            >
              <Archive className="mr-2 h-4 w-4" /> Archive Student
            </DropdownMenuItem>
          )}
          {isActive && (
            <DropdownMenuItem
              onSelect={() => {
                onMenuToggle(null);
                setVoidOpen(true);
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Void Student
            </DropdownMenuItem>
          )}
          {isActive && (
            <DropdownMenuItem
              onSelect={() => {
                onMenuToggle(null);
                setDeleteOpen(true);
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete Student
            </DropdownMenuItem>
          )}
          {isArchived && (
            <DropdownMenuItem
              onSelect={() => {
                onMenuToggle(null);
                setRestoreOpen(true);
              }}
            >
              <RotateCcw className="mr-2 h-4 w-4" /> Restore Student
            </DropdownMenuItem>
          )}
          {(isArchived || isVoided) && (
            <DropdownMenuItem
              onSelect={() => {
                onMenuToggle(null);
                setHistoryOpen(true);
                loadHistory();
              }}
            >
              <History className="mr-2 h-4 w-4" />
              {isArchived ? "View Archive History" : "View Void History"}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Archive dialog */}
      <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive Student</DialogTitle>
            <DialogDescription>
              Enter the leaving date, reason for leaving, and (if Other) additional remarks.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Leaving Date</label>
              <input
                type="date"
                value={leavingDate}
                onChange={(e) => setLeavingDate(e.target.value)}
                className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Reason for Leaving</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
              >
                {ARCHIVE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            {reason === "Other" && (
              <div>
                <label className="text-sm font-medium">Additional Remarks</label>
                <textarea
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
                  placeholder="Explain the reason"
                />
              </div>
            )}
            {archiveError && <p className="text-sm text-red-600">{archiveError}</p>}
            {archiveSuccess && <p className="text-sm text-green-600">Student archived.</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setArchiveOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleArchiveSubmit}>
              Archive
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Void dialog */}
      <Dialog open={voidOpen} onOpenChange={setVoidOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Void Student</DialogTitle>
            <DialogDescription>
              Voiding marks an incorrect student record as invalid without deleting its history.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Void Reason</label>
              <input
                type="text"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
                placeholder="Reason for voiding"
              />
            </div>
            {voidError && <p className="text-sm text-red-600">{voidError}</p>}
            {voidSuccess && <p className="text-sm text-green-600">Student voided.</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVoidOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleVoidSubmit}>
              Void Student
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Restore confirm */}
      <Dialog open={restoreOpen} onOpenChange={setRestoreOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restore Student</DialogTitle>
            <DialogDescription>Restore this archived student to ACTIVE?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRestoreOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                setRestoreOpen(false);
                handleRestoreConfirm();
              }}
            >
              Restore
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete dialog */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Student</DialogTitle>
            <DialogDescription>
              This permanently deletes the student. A deletion record will be kept in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Deletion Reason</label>
              <input
                type="text"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
                placeholder="Reason for deletion"
              />
            </div>
            {deleteError && <p className="text-sm text-red-600">{deleteError}</p>}
            {deleteSuccess && <p className="text-sm text-green-600">Student deleted.</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleDeleteSubmit}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History dialog */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {isArchived ? "Archive History" : "Void History"}
            </DialogTitle>
            <DialogDescription>Status change history for this student.</DialogDescription>
          </DialogHeader>
          <div className="max-h-80 overflow-y-auto">
            {historyError ? (
              <p className="text-sm text-red-600">{historyError}</p>
            ) : history.length === 0 ? (
              <p className="text-sm text-muted-foreground">No history records.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="pb-2">Action</th>
                    <th className="pb-2">Previous</th>
                    <th className="pb-2">New</th>
                    <th className="pb-2">Reason / Remarks</th>
                    <th className="pb-2">Performed At</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((row, idx) => (
                    <tr key={idx} className="border-b">
                      <td className="py-2">{String(row.action_type)}</td>
                      <td className="py-2">{String(row.previous_status)}</td>
                      <td className="py-2">{String(row.new_status)}</td>
                      <td className="py-2">
                        {row.action_reason ? String(row.action_reason) : row.remarks ? String(row.remarks) : "-"}
                      </td>
                      <td className="py-2">{String(row.performed_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHistoryOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
