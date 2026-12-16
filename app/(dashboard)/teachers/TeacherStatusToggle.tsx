"use client";

import { Clock, User } from "lucide-react";
import { toggleTeacherStatus } from "@/app/(dashboard)/actions/teachers/updateTeacher";
import { useRouter } from "next/navigation";

interface TeacherStatusToggleProps {
  teacherId: string;
  status: string;
}

export function TeacherStatusToggle({ teacherId, status }: TeacherStatusToggleProps) {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        const newStatus: "ACTIVE" | "INACTIVE" = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
        const result = await toggleTeacherStatus(teacherId, newStatus);
        if (!result.success) {
          alert(result.error || "Failed to update status.");
          return;
        }
        router.refresh();
      }}
      className="p-2 rounded hover:bg-accent text-muted-foreground hover:text-accent-foreground"
      title={status === "ACTIVE" ? "Deactivate" : "Activate"}
    >
      {status === "ACTIVE" ? (
        <Clock className="h-4 w-4" />
      ) : (
        <User className="h-4 w-4" />
      )}
    </button>
  );
}
