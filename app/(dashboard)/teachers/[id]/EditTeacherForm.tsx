"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { updateTeacher } from "@/app/(dashboard)/actions/teachers/updateTeacher";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface EditTeacherFormProps {
  initialTeacher: {
    id: string;
    email: string;
    full_name: string | null;
    phone: string | null;
    status: "ACTIVE" | "INACTIVE";
  };
}

export function EditTeacherForm({ initialTeacher }: EditTeacherFormProps) {
  const [fullName, setFullName] = useState(initialTeacher.full_name || "");
  const [phone, setPhone] = useState(initialTeacher.phone || "");
  const [status, setStatus] = useState(initialTeacher.status);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!fullName.trim()) {
      setError("Please enter the teacher's full name.");
      return;
    }

    setLoading(true);

    const result = await updateTeacher({
      id: initialTeacher.id,
      full_name: fullName,
      phone: phone || undefined,
    });

    setLoading(false);

    if (!result.success) {
      setError(result.error || "Failed to update teacher.");
      toast.error(result.error || "Failed to update teacher.");
      return;
    }

    toast.success("Teacher details updated.");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="full_name">Full Name</Label>
        <Input
          id="full_name"
          placeholder="Full name"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          disabled={loading}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="phone">Phone Number</Label>
        <Input
          id="phone"
          type="tel"
          placeholder="+92 300 0000000"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          disabled={loading}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="status">Account Status</Label>
        <select
          id="status"
          className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent disabled:cursor-not-allowed disabled:opacity-50 transition-colors focus-visible:ring-offset-0 border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none w-full"
          value={status}
          onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
          disabled={loading}
        >
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
        <p className="text-xs text-muted-foreground">
          Inactive teachers cannot log in.
        </p>
      </div>
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Saving...
          </>
        ) : (
          "Save Changes"
        )}
      </Button>
    </form>
  );
}
