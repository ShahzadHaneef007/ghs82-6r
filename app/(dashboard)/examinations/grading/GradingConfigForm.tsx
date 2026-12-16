"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { createGradingConfig } from "@/app/(dashboard)/actions/results/calculation";

interface BoundaryRow {
  grade: string;
  min_percentage: string;
  max_percentage: string;
  grade_point: string;
  is_pass: boolean;
}

const EMPTY_ROW: BoundaryRow = {
  grade: "",
  min_percentage: "",
  max_percentage: "",
  grade_point: "",
  is_pass: true,
};

export function GradingConfigForm() {
  const router = useRouter();
  const [name, setName] = useState("Standard Grading");
  const [version, setVersion] = useState("1");
  const [isActive, setIsActive] = useState(true);
  const [rows, setRows] = useState<BoundaryRow[]>([{ ...EMPTY_ROW }]);
  const [saving, setSaving] = useState(false);

  function updateRow(index: number, field: keyof BoundaryRow, value: string | boolean) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Configuration name is required.");
      return;
    }

    const boundaries = [];
    for (const row of rows) {
      const min = Number(row.min_percentage);
      const max = Number(row.max_percentage);
      if (!row.grade.trim() || Number.isNaN(min) || Number.isNaN(max)) {
        toast.error("Every grade row needs a grade label and numeric min/max percentages.");
        return;
      }
      boundaries.push({
        grade: row.grade.trim(),
        min_percentage: min,
        max_percentage: max,
        grade_point: row.grade_point.trim() === "" ? null : Number(row.grade_point),
        is_pass: row.is_pass,
      });
    }

    setSaving(true);
    try {
      const result = await createGradingConfig({
        name: name.trim(),
        version: Number(version) || 1,
        is_active: isActive,
        grade_boundaries: boundaries,
      });
      if (result.success) {
        toast.success("Grading configuration created.");
        setRows([{ ...EMPTY_ROW }]);
        router.refresh();
      } else {
        toast.error(result.error || "Failed to create grading configuration.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create grading configuration.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-2">
          <Label htmlFor="config-name">Configuration Name</Label>
          <Input
            id="config-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Standard Grading"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="config-version">Version</Label>
          <Input
            id="config-version"
            type="number"
            min={1}
            value={version}
            onChange={(e) => setVersion(e.target.value)}
          />
        </div>
        <div className="flex items-end gap-2 pb-2">
          <input
            id="config-active"
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-input accent-primary"
          />
          <Label htmlFor="config-active">Make active (deactivates the current active configuration)</Label>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Grade Boundaries</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRows((prev) => [...prev, { ...EMPTY_ROW }])}
          >
            Add Grade
          </Button>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Grade</TableHead>
              <TableHead>Min %</TableHead>
              <TableHead>Max %</TableHead>
              <TableHead>Grade Point</TableHead>
              <TableHead>Pass</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow key={index}>
                <TableCell>
                  <Input
                    value={row.grade}
                    onChange={(e) => updateRow(index, "grade", e.target.value)}
                    placeholder="A+"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    step="0.01"
                    value={row.min_percentage}
                    onChange={(e) => updateRow(index, "min_percentage", e.target.value)}
                    placeholder="80"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    step="0.01"
                    value={row.max_percentage}
                    onChange={(e) => updateRow(index, "max_percentage", e.target.value)}
                    placeholder="100"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    step="0.01"
                    value={row.grade_point}
                    onChange={(e) => updateRow(index, "grade_point", e.target.value)}
                    placeholder="4.0"
                  />
                </TableCell>
                <TableCell>
                  <input
                    type="checkbox"
                    checked={row.is_pass}
                    onChange={(e) => updateRow(index, "is_pass", e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary"
                  />
                </TableCell>
                <TableCell>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={rows.length === 1}
                    onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
                  >
                    Remove
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="text-xs text-muted-foreground">
          Ranges must not overlap (e.g. A+ 90–100, A 80–89.99). Published snapshots keep the grades calculated at publication time.
        </p>
      </div>

      <Button type="submit" disabled={saving} size="lg">
        {saving ? "Saving..." : "Create Grading Configuration"}
      </Button>
    </form>
  );
}
