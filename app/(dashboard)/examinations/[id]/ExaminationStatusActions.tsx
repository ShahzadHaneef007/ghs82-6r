"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  publishExamination,
  closeExamination,
} from "@/app/(dashboard)/actions/examinations/crud";

interface ExaminationStatusActionsProps {
  examinationId: string;
  status: string;
}

export function ExaminationStatusActions({
  examinationId,
  status,
}: ExaminationStatusActionsProps) {
  const router = useRouter();

  return (
    <>
      {status === "DRAFT" && (
        <Button
          onClick={async () => {
            const result = await publishExamination(examinationId);
            if (!result.success) {
              alert(result.error || "Failed to publish examination.");
              return;
            }
            router.refresh();
          }}
        >
          Publish
        </Button>
      )}
      {status === "PUBLISHED" && (
        <Button
          variant="destructive"
          onClick={async () => {
            const result = await closeExamination(examinationId);
            if (!result.success) {
              alert(result.error || "Failed to close examination.");
              return;
            }
            router.refresh();
          }}
        >
          Close
        </Button>
      )}
    </>
  );
}
