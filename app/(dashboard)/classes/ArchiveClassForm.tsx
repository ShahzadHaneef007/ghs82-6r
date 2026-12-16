"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { archiveClass } from "@/app/(dashboard)/actions/classes/crud";
import { toast } from "sonner";

interface ArchiveClassFormProps {
  class: {
    id: string;
    name: string;
    archived: boolean;
  };
}

export function ArchiveClassForm({ class: cls }: ArchiveClassFormProps) {
  const [loading, setLoading] = useState(false);

  async function handleArchive(archived: boolean) {
    setLoading(true);
    const result = await archiveClass(cls.id, archived);
    setLoading(false);

    if (!result.success) {
      toast.error(result.error || "Failed to update class.");
      return;
    }
    toast.success(`Class ${archived ? "archived" : "restored"}.`);
  }

  return (
    <Button
      variant={cls.archived ? "secondary" : "destructive"}
      size="sm"
      onClick={() => handleArchive(!cls.archived)}
      disabled={loading}
    >
      {cls.archived ? "Restore" : "Archive"}
    </Button>
  );
}
