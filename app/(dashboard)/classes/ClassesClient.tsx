"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArchiveClassForm } from "@/app/(dashboard)/classes/ArchiveClassForm";
import { createClass } from "@/app/(dashboard)/actions/classes/crud";
import { createSection } from "@/app/(dashboard)/actions/sections/crud";
import { updateClass } from "@/app/(dashboard)/actions/classes/crud";
import { updateSection } from "@/app/(dashboard)/actions/sections/crud";
import { archiveSection } from "@/app/(dashboard)/actions/sections/crud";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { useState } from "react";

interface ClassRow {
  id: string;
  name: string;
  sort_order: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

interface SectionRow {
  id: string;
  class_id: string;
  name: string;
  sort_order: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
  class_name?: string | null;
}

export function ClassesClient({
  classes,
  sections,
}: {
  classes: ClassRow[];
  sections: SectionRow[];
}) {
  const sectionsByClass = new Map<string, SectionRow[]>();
  (sections || []).forEach((s) => {
    const list = sectionsByClass.get(s.class_id) || [];
    list.push(s);
    sectionsByClass.set(s.class_id, list);
  });

  const [newClassName, setNewClassName] = useState("");
  const [newSectionName, setNewSectionName] = useState("");
  const [newSectionClassId, setNewSectionClassId] = useState("");
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [classEditName, setClassEditName] = useState("");
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [sectionEditName, setSectionEditName] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault();
    if (!newClassName.trim()) return;

    setLoading(true);
    const result = await createClass({ name: newClassName.trim(), sort_order: 0 });
    setLoading(false);

    if (!result.success) {
      toast.error(result.error || "Failed to create class.");
      return;
    }

    setNewClassName("");
    toast.success("Class created.");
    window.location.reload();
  }

  async function handleCreateSection(e: React.FormEvent) {
    e.preventDefault();
    if (!newSectionName.trim() || !newSectionClassId) return;

    setLoading(true);
    const result = await createSection({
      class_id: newSectionClassId,
      name: newSectionName.trim(),
      sort_order: 0,
    });
    setLoading(false);

    if (!result.success) {
      toast.error(result.error || "Failed to create section.");
      return;
    }

    setNewSectionName("");
    setNewSectionClassId("");
    toast.success("Section created.");
    window.location.reload();
  }

  async function handleRenameClass(e: React.FormEvent) {
    e.preventDefault();
    if (!editingClassId || !classEditName.trim()) return;

    setLoading(true);
    const result = await updateClass({ id: editingClassId, name: classEditName.trim() });
    setLoading(false);

    if (!result.success) {
      toast.error(result.error || "Failed to rename class.");
      return;
    }

    setEditingClassId(null);
    setClassEditName("");
    toast.success("Class renamed.");
    window.location.reload();
  }

  async function handleRenameSection(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSectionId || !sectionEditName.trim()) return;

    setLoading(true);
    const result = await updateSection({
      id: editingSectionId,
      name: sectionEditName.trim(),
    });
    setLoading(false);

    if (!result.success) {
      toast.error(result.error || "Failed to rename section.");
      return;
    }

    setEditingSectionId(null);
    setSectionEditName("");
    toast.success("Section renamed.");
    window.location.reload();
  }

  const classSections = (clsId: string) => {
    return (sectionsByClass.get(clsId) || []).sort(
      (a, b) => (a.sort_order || 0) - (b.sort_order || 0)
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Classes & Sections</h1>
          <p className="text-muted-foreground">
            Manage school classes and their sections (e.g., Grade 10 → Section A).
          </p>
        </div>
        <Link href="/classes/add">
          <Button className="flex items-center gap-2">
            Add Class
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add New Class</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateClass} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="newClassName">Class Name</Label>
              <Input
                id="newClassName"
                placeholder="e.g. Grade 10"
                required
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                disabled={loading}
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading || !newClassName.trim()}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Class"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Classes</CardTitle>
          <CardDescription>
            {classes.length} class(es)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Class Name</TableHead>
                  <TableHead className="text-center">Sort Order</TableHead>
                  <TableHead className="text-center">Sections</TableHead>
                  <TableHead className="text-center">Archived</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {classes.length > 0 ? (
                  classes.map((cls) => {
                    const clsSections = classSections(cls.id);
                    return (
                      <TableRow key={cls.id}>
                        <TableCell className="font-medium">
                          {editingClassId === cls.id ? (
                            <form onSubmit={handleRenameClass} className="flex gap-2">
                              <Input
                                value={classEditName}
                                onChange={(e) => setClassEditName(e.target.value)}
                                className="w-full text-sm"
                                disabled={loading}
                              />
                              <Button type="submit" size="sm" variant="outline" disabled={loading}>
                                Save
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setEditingClassId(null);
                                  setClassEditName(cls.name);
                                }}
                              >
                                Cancel
                              </Button>
                            </form>
                          ) : (
                            <>{cls.name}</>
                          )}
                        </TableCell>
                        <TableCell className="text-center text-sm">
                          {cls.sort_order}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="secondary">{clsSections.length}</Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={cls.archived ? "destructive" : "secondary"}
                          >
                            {cls.archived ? "Yes" : "No"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant={editingClassId === cls.id ? "secondary" : "outline"}
                              onClick={() => {
                                setEditingClassId(cls.id);
                                setClassEditName(cls.name);
                              }}
                            >
                              Rename
                            </Button>
                            <ArchiveClassForm class={cls} />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-4">
                      No classes found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sections by Class</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateSection} className="space-y-4 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div className="space-y-2">
                <Label htmlFor="newSectionClassId">Class</Label>
                <select
                  id="newSectionClassId"
                  value={newSectionClassId}
                  onChange={(e) => setNewSectionClassId(e.target.value)}
                  className="w-full border border-input rounded-md px-3 py-2 text-sm"
                  disabled={loading}
                >
                  <option value="">Select class</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="newSectionName">Section Name</Label>
                <Input
                  id="newSectionName"
                  placeholder="e.g. A"
                  value={newSectionName}
                  onChange={(e) => setNewSectionName(e.target.value)}
                  disabled={loading}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading || !newSectionName.trim() || !newSectionClassId}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Add Section"
                )}
              </Button>
            </div>
          </form>

          {classes.length === 0 ? (
            <div className="text-center text-muted-foreground py-4">
              Add a class first to create sections.
            </div>
          ) : (
            <>
              {classes.map((cls) => {
                const clsSections = classSections(cls.id);
                return (
                  <div key={cls.id} className="mb-6 border border-border rounded-lg">
                    <CardHeader className="bg-muted/50 px-4 py-3">
                      <CardTitle className="text-sm font-medium">
                        {cls.name}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-4 py-3">
                      {clsSections.length > 0 ? (
                        <div className="space-y-2">
                          {clsSections.map((s) => (
                            <div
                              key={s.id}
                              className="flex items-center gap-3 border-b border-border py-2 last:border-0"
                            >
                              {editingSectionId === s.id ? (
                                <form onSubmit={handleRenameSection} className="flex-1 gap-2">
                                  <Input
                                    value={sectionEditName}
                                    onChange={(e) => setSectionEditName(e.target.value)}
                                    className="w-full text-sm"
                                    disabled={loading}
                                  />
                                  <Button type="submit" size="sm" variant="outline" disabled={loading}>
                                    Save
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      setEditingSectionId(null);
                                      setSectionEditName(s.name);
                                    }}
                                  >
                                    Cancel
                                  </Button>
                                </form>
                              ) : (
                                <span className="flex-1">{s.name}</span>
                              )}
                              <div className="flex items-center gap-1">
                                <Button
                                  size="sm"
                                  variant={editingSectionId === s.id ? "secondary" : "outline"}
                                  onClick={() => {
                                    setEditingSectionId(s.id);
                                    setSectionEditName(s.name);
                                  }}
                                >
                                  Rename
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Archive section "${s.name}"?`
                                      )
                                    ) {
                                      void archiveSection(s.id, true).then((r) => {
                                        if (r.success) {
                                          toast.success("Section archived.");
                                          window.location.reload();
                                        } else {
                                          toast.error(r.error || "Failed to archive section.");
                                        }
                                      });
                                    }
                                  }}
                                >
                                  Archive
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">No sections yet.</p>
                      )}
                      <div className="mt-3 flex items-center gap-2">
                        <Input
                          placeholder="New section name (e.g. B)"
                          value={newSectionName}
                          onChange={(e) => setNewSectionName(e.target.value)}
                          className="flex-1 text-sm"
                          disabled={loading}
                        />
                        <Button
                          size="sm"
                          onClick={() => {
                            setNewSectionClassId(cls.id);
                          }}
                          disabled={loading}
                        >
                          Add Section
                        </Button>
                      </div>
                    </CardContent>
                  </div>
                );
              })}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
