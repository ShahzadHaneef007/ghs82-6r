"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { archiveAcademicSession, setActiveAcademicSession } from "@/app/(dashboard)/actions/academic-sessions/crud";
import { toast } from "sonner";

interface ArchiveSessionFormProps {
  session: {
    id: string;
    name: string;
    is_active: boolean;
    archived: boolean;
  };
}

export function ArchiveSessionForm({ session }: ArchiveSessionFormProps) {
  const [loading, setLoading] = useState<Record<string, boolean>>({});

  const isLoading = (id: string) => !!loading[id];

  async function handleArchive(archived: boolean) {
    setLoading({ ...loading, [session.id]: true });
    const result = await archiveAcademicSession(session.id, archived);
    setLoading({ ...loading, [session.id]: false });

    if (!result.success) {
      toast.error(result.error || "Failed to update session.");
      return;
    }
    toast.success(`Session ${archived ? "archived" : "restored"}.`);
  }

  async function handleSetActive() {
    setLoading({ ...loading, [session.id]: true });
    const result = await setActiveAcademicSession(session.id);
    setLoading({ ...loading, [session.id]: false });

    if (!result.success) {
      toast.error(result.error || "Failed to set active session.");
      return;
    }
    toast.success("Session set as active.");
  }

  return (
    <div className="flex items-center gap-2">
      {session.is_active ? (
        <Button
          variant="outline"
          size="sm"
          onClick={handleSetActive}
          disabled={isLoading(session.id)}
        >
          Active
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          onClick={handleSetActive}
          disabled={isLoading(session.id)}
        >
          Set Active
        </Button>
      )}
      <Button
        variant={session.archived ? "secondary" : "destructive"}
        size="sm"
        onClick={() => handleArchive(!session.archived)}
        disabled={isLoading(session.id)}
      >
        {session.archived ? "Restore" : "Archive"}
      </Button>
    </div>
  );
}
