"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ResultCard } from "./result-card";
import type { PublicStudentResult } from "@/app/(dashboard)/actions/results/public";

export function StudentResultModal({
  student,
  schoolName,
  onClose,
}: {
  student: PublicStudentResult;
  schoolName: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Result for ${student.student_name || "student"}`}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex min-h-full items-start justify-center p-4">
        <div className="w-full max-w-2xl">
          <div className="sticky top-0 z-10 flex justify-end pb-2 pt-2">
            <Button
              variant="outline"
              onClick={onClose}
              className="bg-white shadow-sm dark:bg-gray-800"
            >
              ← Back to student list
            </Button>
          </div>
          <ResultCard student={student} schoolName={schoolName} />
        </div>
      </div>
    </div>
  );
}