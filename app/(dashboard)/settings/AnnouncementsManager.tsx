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

const ANNOUNCEMENT_CATEGORIES: Announcement["category"][] = [
  "Results",
  "Notice",
  "General",
];

const CATEGORY_LABELS: Record<Announcement["category"], string> = {
  Results: "Results",
  Notice: "Notice",
  General: "General",
};

export function AnnouncementsManager({
  initialAnnouncements,
}: {
  initialAnnouncements: Announcement[];
}) {
  const [announcements, setAnnouncements] =
    useState<Announcement[]>(initialAnnouncements);
  const [form, setForm] = useState<AnnouncementInput>({
    title: "",
    message: "",
    category: "General",
    target_url: "",
    is_active: true,
    display_order: 0,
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
      message: "",
      category: "General",
      target_url: "",
      is_active: true,
      display_order: 0,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    const payload: AnnouncementInput = {
      title: form.title.trim(),
      message: form.message.trim(),
      category: form.category,
      target_url: form.target_url.trim(),
      is_active: form.is_active,
      display_order: form.display_order,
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
      message: a.message ?? "",
      category: a.category,
      target_url: a.target_url ?? "",
      is_active: a.is_active,
      display_order: a.display_order,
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

  const toggleActive = async (a: Announcement) => {
    setSaving(true);
    setError("");
    const result = await updateAnnouncement(a.id, {
      title: a.title,
      message: a.message ?? "",
      category: a.category,
      target_url: a.target_url ?? "",
      is_active: !a.is_active,
      display_order: a.display_order,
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
        <h2 className="text-xl font-bold">Homepage Announcements</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage announcements shown on the public homepage. Enter a title and
          message, pick a category (Results, Notice, or General), set a
          destination URL (a relative path like /results/... or an https://
          link), choose whether it is active, and set its display order.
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

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="ann-message">Message *</Label>
            <Textarea
              id="ann-message"
              value={form.message}
              onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
              maxLength={2000}
              rows={3}
              required
              placeholder="The announcement text shown on the homepage card"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="ann-category">Category</Label>
            <select
              id="ann-category"
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs"
              value={form.category}
              onChange={(e) =>
                setForm((f) => ({ ...f, category: e.target.value as Announcement["category"] }))
              }
            >
              {ANNOUNCEMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="ann-target-url">Destination URL</Label>
            <Input
              id="ann-target-url"
              value={form.target_url}
              onChange={(e) => setForm((f) => ({ ...f, target_url: e.target.value }))}
              placeholder="/results/... or https://example.com"
            />
            <p className="text-xs text-muted-foreground">
              Relative path starting with /, or an https:// link
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="ann-display-order">Display Order</Label>
            <Input
              id="ann-display-order"
              type="number"
              value={String(form.display_order)}
              onChange={(e) =>
                setForm((f) => ({ ...f, display_order: parseInt(e.target.value, 10) || 0 }))
              }
              placeholder="0"
            />
            <p className="text-xs text-muted-foreground">
              Lower numbers appear first on the homepage.
            </p>
          </div>

          <div className="space-y-2 sm:col-span-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              Active (visible on the public homepage)
            </label>
          </div>
        </div>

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
                      {CATEGORY_LABELS[a.category]}
                    </span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        a.is_active
                          ? "bg-green-100 text-green-800"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {a.is_active ? "Active" : "Inactive"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Order #{a.display_order}
                    </span>
                  </div>
                  {a.message && (
                    <p className="text-sm text-muted-foreground">{a.message}</p>
                  )}
                  {a.target_url && (
                    <p className="text-sm text-muted-foreground truncate max-w-xs">
                      → {a.target_url}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => toggleActive(a)}
                    disabled={saving}
                  >
                    {a.is_active ? "Disable" : "Enable"}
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
