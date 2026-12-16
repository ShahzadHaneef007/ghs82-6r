"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetTeacherPassword } from "@/app/(dashboard)/actions/teachers/resetTeacherPassword";

const PASSWORD_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*";

function generatePassword(length = 14): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => PASSWORD_CHARS[b % PASSWORD_CHARS.length]).join("");
}

export function ResetTeacherPasswordForm({
  teacherId,
  teacherEmail,
}: {
  teacherId: string;
  teacherEmail: string;
}) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function handleGenerate() {
    const generated = generatePassword();
    setNewPassword(generated);
    setConfirmPassword(generated);
    setError("");
    setSuccess("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (newPassword.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (newPassword !== confirmPassword) { setError("Password and confirmation do not match."); return; }

    setSaving(true);
    const result = await resetTeacherPassword(teacherId, newPassword);
    setSaving(false);

    if (!result.success) {
      setError(result.error || "Failed to reset password.");
      return;
    }

    setNewPassword("");
    setConfirmPassword("");
    setSuccess("Password reset. Share the new password with the teacher securely — they can change it anytime from My Profile after login.");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reset Teacher Password</CardTitle>
        <CardDescription>
          Set a new temporary password for {teacherEmail}. The teacher can change it
          later from My Profile after login.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="max-w-md space-y-4">
          {error && (
            <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-md text-sm text-green-800 bg-green-50 border border-green-200">
              {success}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="reset_new_password">New Password</Label>
            <div className="flex gap-2">
              <Input
                id="reset_new_password"
                type="text"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                required
              />
              <Button type="button" variant="outline" onClick={handleGenerate}>
                Generate
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="reset_confirm_password">Confirm New Password</Label>
            <Input
              id="reset_confirm_password"
              type="text"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <Button type="submit" disabled={saving}>
            {saving ? "Resetting…" : "Reset Password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
