"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

interface ClassOption {
  class_id: string;
  class_name?: string | null;
  section_id: string;
  section_name?: string | null;
}

interface SubjectOption {
  class_id: string;
  section_id: string;
  subject_name?: string | null;
  maximum_marks: number;
  passing_marks: number;
}

interface FilterOption {
  value: string;
  label: string;
}

export default function ExaminationSubjectsFilter({
  classes,
  subjects,
}: {
  classes: ClassOption[];
  subjects: SubjectOption[];
}) {
  const [classId, setClassId] = useState("all");
  const [sectionId, setSectionId] = useState("all");

  const classOptions = useMemo<FilterOption[]>(() => {
    const names = new Map<string, string>();
    for (const cls of classes) names.set(cls.class_id, cls.class_name || "Class");
    return [
      { value: "all", label: "All classes" },
      ...Array.from(names, ([value, label]) => ({ value, label })),
    ];
  }, [classes]);

  const availableSections = useMemo(
    () => (classId === "all" ? classes : classes.filter((cls) => cls.class_id === classId)),
    [classes, classId],
  );

  const sectionOptions = useMemo<FilterOption[]>(() => {
    const names = new Map<string, string>();
    for (const cls of availableSections) {
      names.set(cls.section_id, cls.section_name || "Section");
    }
    return [
      { value: "all", label: "All sections" },
      ...Array.from(names, ([value, label]) => ({ value, label })),
    ];
  }, [availableSections]);

  const filteredSubjects = useMemo(
    () =>
      subjects.filter(
        (subject) =>
          (classId === "all" || subject.class_id === classId) &&
          (sectionId === "all" || subject.section_id === sectionId),
      ),
    [subjects, classId, sectionId],
  );

  const classNames = useMemo(() => {
    const names = new Map<string, string>();
    for (const cls of classes) names.set(cls.class_id, cls.class_name || "Class");
    return names;
  }, [classes]);

  const sectionNames = useMemo(() => {
    const names = new Map<string, string>();
    for (const cls of classes) names.set(cls.section_id, cls.section_name || "Section");
    return names;
  }, [classes]);

  function handleClassChange(value: string) {
    setClassId(value);
    setSectionId("all");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Subjects</CardTitle>
        <CardDescription>{filteredSubjects.length} subject entries</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="subject-filter-class">Class</Label>
            <select
              id="subject-filter-class"
              value={classId}
              onChange={(event) => handleClassChange(event.target.value)}
              className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {classOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="subject-filter-section">Section</Label>
            <select
              id="subject-filter-section"
              value={sectionId}
              onChange={(event) => setSectionId(event.target.value)}
              className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {sectionOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredSubjects.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No subjects match this class and section.
          </p>
        ) : (
          <ul className="text-sm space-y-1">
            {filteredSubjects.map((subject) => (
              <li key={`${subject.class_id}:${subject.section_id}:${subject.subject_name}`}>
                {subject.subject_name} ({classNames.get(subject.class_id) || "Class"}-
                {sectionNames.get(subject.section_id) || "Section"}) - Max:{" "}
                {subject.maximum_marks}, Pass: {subject.passing_marks}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}