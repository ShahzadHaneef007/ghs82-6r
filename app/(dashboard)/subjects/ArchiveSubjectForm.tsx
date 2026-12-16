"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { archiveSubject } from "@/app/(dashboard)/actions/subjects/crud";
import { toast } from "sonner";

interface ArchiveSubjectFormProps {
  subject: {
    id: string;
    name: string;
    archived: boolean;
  };
}

export function ArchiveSubjectForm({ subject }: ArchiveSubjectFormProps) {
  const [loading, setLoading] = useState(false);

  async function handleArchive(archived: boolean) {
    setLoading(true);
    const result = await archiveSubject(subject.id, archived);
    setLoading(false);

    if (!result.success) {
      toast.error(result.error || "Failed to update subject.");
      return;
    }
    toast.success(`Subject ${archived ? "archived" : "restored"}.`);
  }

  return (
    <Button
      variant={subject.archived ? "secondary" : "destructive"}
      size="sm"
      onClick={() => handleArchive(!subject.archived)}
      disabled={loading}
    >
      {subject.archived ? "Restore" : "Archive"}
    </Button>
  );
}
