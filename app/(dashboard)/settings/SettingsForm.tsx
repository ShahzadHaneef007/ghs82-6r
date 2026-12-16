"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateSchoolSettings } from "@/app/(dashboard)/actions/settings/crud";
import type { SchoolSettings, SchoolSettingsInput } from "@/types/index";

export function SettingsForm({ initial }: { initial: SchoolSettings | null }) {
  const [form, setForm] = useState<SchoolSettingsInput>({
    school_name: initial?.school_name ?? "",
    principal_name: initial?.principal_name ?? "",
    address: initial?.address ?? "",
    phone: initial?.phone ?? "",
    email: initial?.email ?? "",
    logo_url: initial?.logo_url ?? "",
    motto: initial?.motto ?? "",
    report_footer: initial?.report_footer ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const set = (key: keyof SchoolSettingsInput) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    const result = await updateSchoolSettings(form);
    setSaving(false);
    if (!result.success) {
      setError(result.error || "Failed to save settings.");
      return;
    }
    setSuccess("Settings saved. New report PDFs will use these values.");
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl space-y-5">
      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}
      {success && (
        <div className="p-4 rounded-md text-sm text-green-800 bg-green-50 border border-green-200">
          {success}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="school_name">School Name *</Label>
        <Input
          id="school_name"
          value={form.school_name}
          onChange={set("school_name")}
          placeholder="e.g. Govt. High School, City"
          maxLength={200}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="principal_name">Principal Name</Label>
        <Input
          id="principal_name"
          value={form.principal_name}
          onChange={set("principal_name")}
          placeholder="Printed as Principal on report cards and class sheets"
          maxLength={120}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="motto">Motto / Tagline</Label>
        <Input
          id="motto"
          value={form.motto}
          onChange={set("motto")}
          placeholder="Printed under the school name on reports"
          maxLength={200}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="address">Address</Label>
        <Textarea
          id="address"
          value={form.address}
          onChange={set("address")}
          placeholder="School address printed on reports"
          maxLength={500}
          rows={2}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="phone">Phone</Label>
          <Input
            id="phone"
            value={form.phone}
            onChange={set("phone")}
            placeholder="School phone number"
            maxLength={40}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            value={form.email}
            onChange={set("email")}
            placeholder="school@example.com"
            maxLength={254}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="logo_url">Logo URL</Label>
        <Input
          id="logo_url"
          value={form.logo_url}
          onChange={set("logo_url")}
          placeholder="https://… (shown on printable report pages)"
          maxLength={2048}
        />
        {form.logo_url.trim() && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={form.logo_url.trim()} alt="School logo preview" className="h-16 object-contain" />
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="report_footer">Report Footer Note</Label>
        <Textarea
          id="report_footer"
          value={form.report_footer}
          onChange={set("report_footer")}
          placeholder="Printed in the footer of report card / class sheet PDFs"
          maxLength={500}
          rows={2}
        />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save Settings"}
        </Button>
        {initial?.updated_at && (
          <p className="text-xs text-muted-foreground">
            Last updated: {new Date(initial.updated_at).toLocaleString()}
          </p>
        )}
      </div>
    </form>
  );
}
