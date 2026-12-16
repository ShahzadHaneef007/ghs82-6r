"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { deleteClassSubject } from "@/app/(dashboard)/actions/class-subjects/crud";
import { toast } from "sonner";

function DeleteClassSubjectForm({ id }: { id: string }) {
  const [loading, setLoading] = useState(false);

  async function handleDelete() {
    if (!window.confirm("Delete this class subject assignment?")) return;
    setLoading(true);
    const result = await deleteClassSubject(id);
    setLoading(false);

    if (!result.success) {
      toast.error(result.error || "Failed to delete assignment.");
      return;
    }
    toast.success("Assignment deleted.");
  }

  return (
    <Button
      variant="destructive"
      size="sm"
      onClick={handleDelete}
      disabled={loading}
    >
      Delete
    </Button>
  );
}

export { DeleteClassSubjectForm };
