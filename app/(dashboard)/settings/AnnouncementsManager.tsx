"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncements,
  updateAnnouncement,
} from "@/app/(dashboard)/actions/settings/crud";
import type { Announcement, AnnouncementInput } from "@/types/index";

const ANNOUNCEMENT_TYPES: Announcement["type"][] = [
  "admission",
  "event",
  "meeting",
  "holiday",
  "other",
];

const TYPE_LABELS: Record<Announcement["type"], string> = {
  admission: "Admission",
  event: "Event",
  meeting: "Meeting",
  holiday: "Holiday",
  other: "Other",
};

function formatDate(dateStr: string): string {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AnnouncementsManager({
  initialAnnouncements,
}: {
  initialAnnouncements: Announcement[];
}) {
  const [announcements, setAnnouncements] =
    useState<Announcement[]>(initialAnnouncements);
  const [form, setForm] = useState<AnnouncementInput>({
    title: "",
    excerpt: "",
    content: "",
    date: new Date().toISOString().slice(0, 10),
    type: "other",
    is_published: true,
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const refresh = useCallback(async () => {
    const result = await getAnnouncements();
    if (result.error) {
      setError(result.error);
      return false;
    }
    setAnnouncements(result.data);
    return true;
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm({
      title: "",
      excerpt: "",
      content: "",
      date: new Date().toISOString().slice(0, 10),
      type: "other",
      is_published: true,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    const payload: AnnouncementInput = {
      title: form.title.trim(),
      excerpt: form.excerpt.trim(),
      content: form.content.trim(),
      date: form.date,
      type: form.type,
      is_published: form.is_published,
    };

    const result = editingId
      ? await updateAnnouncement(editingId, payload)
      : await createAnnouncement(payload);

    setSaving(false);
    if (!result.success) {
      setError(result.error ?? "Failed to save announcement.");
      return;
    }
    resetForm();
    setSuccess("Announcement saved.");
    await refresh();
  };

  const handleEdit = (a: Announcement) => {
    setEditingId(a.id);
    setForm({
      title: a.title,
      excerpt: a.excerpt ?? "",
      content: a.content ?? "",
      date: a.date,
      type: a.type,
      is_published: a.is_published,
    });
    setError("");
    setSuccess("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (a: Announcement) => {
    if (!confirm(`Delete announcement "${a.title}"? This cannot be undone.`)) return;
    setSaving(true);
    setError("");
    const result = await deleteAnnouncement(a.id);
    setSaving(false);
    if (!result.success) {
      setError(result.error ?? "Failed to delete announcement.");
      return;
    }
    setSuccess("Announcement deleted.");
    if (editingId === a.id) resetForm();
    await refresh();
  };

  const togglePublish = async (a: Announcement) => {
    setSaving(true);
    setError("");
    const result = await updateAnnouncement(a.id, {
      title: a.title,
      excerpt: a.excerpt ?? "",
      content: a.content ?? "",
      date: a.date,
      type: a.type,
      is_published: !a.is_published,
    });
    setSaving(false);
    if (!result.success) {
      setError(result.error ?? "Failed to update announcement.");
      return;
    }
    await refresh();
  };

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Announcements</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage announcements shown on the public homepage. Choose a date and type
          (Admission, Event, Meeting, Holiday or Other), add a short excerpt and
          an optional full body, then save. Unpublished announcements stay
          hidden from the public site.
        </p>
      </div>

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

      <form onSubmit={handleSubmit} className="space-y-4 p-4 rounded-md border bg-card">
        <h3 className="font-semibold">{editingId ? "Edit Announcement" : "New Announcement"}</h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="ann-title">Title *</Label>
            <Input
              id="ann-title"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              maxLength={200}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="ann-date">Date *</Label>
            <Input
              id="ann-date"
              type="date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="ann-type">Type</Label>
            <select
              id="ann-type"
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs"
              value={form.type}
              onChange={(e) =>
                setForm((f) => ({ ...f, type: e.target.value as Announcement["type"] }))
              }
            >
              {ANNOUNCEMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="ann-excerpt">Short Excerpt</Label>
            <Textarea
              id="ann-excerpt"
              value={form.excerpt}
              onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))}
              maxLength={500}
              rows={2}
              placeholder="One or two sentences shown on the homepage card"
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="ann-content">Full Body</Label>
            <Textarea
              id="ann-content"
              value={form.content}
              onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              maxLength={10000}
              rows={4}
              placeholder="Optional details shown on the announcement page"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.is_published}
            onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))}
          />
          Published (visible on the public homepage)
        </label>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : editingId ? "Update Announcement" : "Create Announcement"}
          </Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={resetForm} disabled={saving}>
              Cancel
            </Button>
          )}
        </div>
      </form>

      <div className="space-y-3">
        <h3 className="font-semibold">All Announcements</h3>
        {announcements.length === 0 ? (
          <p className="text-sm text-muted-foreground">No announcements yet.</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {announcements.map((a) => (
              <li key={a.id} className="flex flex-wrap items-start gap-3 p-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{a.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {TYPE_LABELS[a.type]} · {formatDate(a.date)}
                    </span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        a.is_published
                          ? "bg-green-100 text-green-800"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {a.is_published ? "Published" : "Draft"}
                    </span>
                  </div>
                  {a.excerpt && (
                    <p className="text-sm text-muted-foreground">{a.excerpt}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => togglePublish(a)}
                    disabled={saving}
                  >
                    {a.is_published ? "Unpublish" : "Publish"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleEdit(a)}
                    disabled={saving}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDelete(a)}
                    disabled={saving}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}