"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createExamination } from "@/app/(dashboard)/actions/examinations/crud";
import { Plus, Trash2, Clock } from "lucide-react";

interface Option {
  value: string;
  label: string;
}

interface SubjectInput {
  subject_id: string;
  subject_name: string;
  maximum_marks: number;
  passing_marks: number;
}

interface SectionOptionExtended {
  value: string;
  label: string;
  class_id: string;
}

interface ClassInput {
  class_id: string;
  class_name: string;
  section_id: string;
  section_name: string;
  subjects: SubjectInput[];
}

const EXAMINATION_TYPES: Option[] = [
  { value: "FIRST_TERM", label: "First Term" },
  { value: "MID_TERM", label: "Mid Term" },
  { value: "SECOND_TERM", label: "Second Term" },
  { value: "FINAL_TERM", label: "Final Term" },
  { value: "MONTHLY_TEST", label: "Monthly Test" },
  { value: "ANNUAL_EXAMINATION", label: "Annual Examination" },
  { value: "OTHER", label: "Other" },
];

async function fetchOptions(endpoint: string): Promise<Option[]> {
  const res = await fetch(endpoint);
  const data = await res.json();
  return data.sessions || data.classes || data.sections || data.subjects || [];
}

export default function AddExaminationPage() {
  const router = useRouter();
  const supabase = typeof window !== "undefined" ? createClient() : null;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [classes, setClasses] = useState<Option[]>([]);
  const [sections, setSections] = useState<SectionOptionExtended[]>([]);
  const [subjects, setSubjects] = useState<Option[]>([]);
  const [sessions, setSessions] = useState<Option[]>([]);

  const [title, setTitle] = useState("");
  const [examinationType, setExaminationType] = useState<"FIRST_TERM" | "MID_TERM" | "SECOND_TERM" | "FINAL_TERM" | "MONTHLY_TEST" | "ANNUAL_EXAMINATION" | "OTHER">("FIRST_TERM");
  const [academicSessionId, setAcademicSessionId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [selectedClasses, setSelectedClasses] = useState<ClassInput[]>([]);

  useEffect(() => {
    let ignore = false;
    async function fetchSections(): Promise<SectionOptionExtended[]> {
      const res = await fetch("/api/examinations/options/sections");
      const data = await res.json();
      return data.sections || [];
    }

    async function loadOptions() {
      const [sRes, cRes, secRes, subRes] = await Promise.all([
        fetchOptions("/api/examinations/options/sessions"),
        fetchOptions("/api/examinations/options/classes"),
        fetchSections(),
        fetchOptions("/api/examinations/options/subjects"),
      ]);
      if (!ignore) {
        setSessions(sRes);
        setClasses(cRes);
        setSections(secRes);
        setSubjects(subRes);
      }
    }
    loadOptions();
    return () => {
      ignore = true;
    };
  }, []);

  async function fetchEffectiveSubjects(
    classIndex: number,
    classId: string,
    sectionId: string,
    sessionId: string,
  ) {
    try {
      const res = await fetch(
        `/api/examinations/options/effective-subjects?class_id=${classId}&section_id=${sectionId}&session_id=${sessionId}`,
      );
      const data = await res.json();
      if (data.subjects && Array.isArray(data.subjects)) {
        const newSubjects = data.subjects.map((s: { subject_id: string; subject_name: string | null }) => ({
          subject_id: s.subject_id,
          subject_name: s.subject_name || "",
          maximum_marks: 0,
          passing_marks: 0,
        }));
        updateClassField(classIndex, "subjects", newSubjects);
      }
    } catch (err) {
      console.error("Failed to fetch effective subjects:", err);
    }
  }

  function addClass() {
    if (selectedClasses.some((c) => c.class_id === "")) return;
    setSelectedClasses([
      ...selectedClasses,
      { class_id: "", class_name: "", section_id: "", section_name: "", subjects: [] },
    ]);
  }

  function removeClass(index: number) {
    setSelectedClasses(selectedClasses.filter((_, i) => i !== index));
  }

  function updateClassField(index: number, field: keyof ClassInput, value: string | number | null | SubjectInput[]) {
    setSelectedClasses((prev) =>
      prev.map((c, i) => (i === index ? { ...c, [field]: value } : c)),
    );
  }

  function addSubject(classIndex: number) {
    setSelectedClasses((prev) =>
      prev.map((c, i) =>
        i === classIndex
          ? {
              ...c,
              subjects: [
                ...c.subjects,
                { subject_id: "", subject_name: "", maximum_marks: 0, passing_marks: 0 },
              ],
            }
          : c,
      ),
    );
  }

  function removeSubject(classIndex: number, subjectIndex: number) {
    setSelectedClasses((prev) =>
      prev.map((c, i) =>
        i === classIndex
          ? {
              ...c,
              subjects: c.subjects.filter((_, j) => j !== subjectIndex),
            }
          : c,
      ),
    );
  }

  function updateSubjectField(
    classIndex: number,
    subjectIndex: number,
    field: keyof SubjectInput,
    value: string | number,
  ) {
    setSelectedClasses((prev) =>
      prev.map((c, i) => {
        if (i !== classIndex) return c;
        return {
          ...c,
          subjects: c.subjects.map((s, j) =>
            j === subjectIndex ? { ...s, [field]: value } : s,
          ),
        };
      }),
    );
  }

  async function handleSubmit() {
    setError("");

    if (!title.trim()) {
      setError("Please enter an examination title.");
      return;
    }
    if (!academicSessionId) {
      setError("Please select an academic session.");
      return;
    }
    if (!startDate || !endDate) {
      setError("Please select start and end dates.");
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      setError("End date must be after start date.");
      return;
    }
    if (selectedClasses.length === 0) {
      setError("Please select at least one class.");
      return;
    }

    // Validate all classes have class_id selected
    for (const cls of selectedClasses) {
      if (!cls.class_id) {
        setError("Please select a class for all entries.");
        return;
      }
    }

    // Build subjects array
    const subjectsArray: Array<{
      class_id: string;
      section_id: string;
      subject_id: string;
      maximum_marks: number;
      passing_marks: number;
    }> = [];

    for (const cls of selectedClasses) {
      if (!cls.section_id) {
        setError(`Please select a section for class ${cls.class_name || "this class"}.`);
        return;
      }
      if (cls.subjects.length === 0) {
        setError(`Please add at least one subject for class ${cls.class_name}.`);
        return;
      }
      for (const subj of cls.subjects) {
        if (!subj.subject_id) {
          setError("Please select a subject for all entries.");
          return;
        }
        if (subj.maximum_marks <= 0) {
          setError("Maximum marks must be greater than zero.");
          return;
        }
        if (subj.passing_marks > subj.maximum_marks) {
          setError("Passing marks cannot exceed maximum marks.");
          return;
        }
        subjectsArray.push({
          class_id: cls.class_id,
          section_id: cls.section_id,
          subject_id: subj.subject_id,
          maximum_marks: subj.maximum_marks,
          passing_marks: subj.passing_marks,
        });
      }
    }

    setLoading(true);

    try {
      if (!supabase) {
        setError("Supabase is not configured.");
        return;
      }

      const user = (await supabase.auth.getUser()).data.user;
      const createdBy = user?.id || "";

      const result = await createExamination(
        {
          title,
          examination_type: examinationType,
          academic_session_id: academicSessionId,
          start_date: startDate,
          end_date: endDate,
          classes: selectedClasses.map((c) => ({
            class_id: c.class_id,
            section_id: c.section_id,
          })),
          subjects: subjectsArray,
        },
        createdBy,
      );

      if (!result.success) {
        setError(result.error || "Failed to create examination.");
        return;
      }

      router.push(`/examinations/${result.examinationId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create examination.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Re-fetch effective subjects when academic session changes
    selectedClasses.forEach((cls, index) => {
      if (cls.class_id && cls.section_id && academicSessionId) {
        fetchEffectiveSubjects(index, cls.class_id, cls.section_id, academicSessionId);
      }
    });
  }, [academicSessionId]);

  const totalSubjects = selectedClasses.reduce((sum, c) => sum + c.subjects.length, 0);

  return (
    <div className="max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle>Create Examination</CardTitle>
          <CardDescription>
            Set up a new examination with classes, sections, and subjects.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {error && (
            <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="title">Examination Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. First Term Examination"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="examination_type">Examination Type</Label>
              <Select
                value={examinationType}
                onValueChange={(val) => setExaminationType(val as "FIRST_TERM" | "MID_TERM" | "SECOND_TERM" | "FINAL_TERM" | "MONTHLY_TEST" | "ANNUAL_EXAMINATION" | "OTHER")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {EXAMINATION_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="academic_session_id">Academic Session</Label>
              <Select
                value={academicSessionId}
                onValueChange={(val) => setAcademicSessionId(val)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select session" />
                </SelectTrigger>
                <SelectContent>
                  {sessions.map((s) => (
                    <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="start_date">Start Date</Label>
              <Input
                id="start_date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="end_date">End Date</Label>
              <Input
                id="end_date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Participating Classes &amp; Subjects</Label>
            <p className="text-xs text-muted-foreground">
              Select classes and assign subjects with maximum and passing marks.
            </p>
          </div>

          {selectedClasses.map((cls, classIndex) => (
            <Card key={classIndex} className="border border-input p-4">
              <CardHeader className="flex items-center justify-between pb-2">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  <span className="font-medium">Class {classIndex + 1}</span>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => removeClass(classIndex)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor={`class_${classIndex}`}>Class</Label>
                    <Select
                      value={cls.class_id}
                      onValueChange={(val) => {
                        updateClassField(classIndex, "class_id", val);
                        updateClassField(classIndex, "section_id", "");
                        updateClassField(classIndex, "section_name", "");
                        updateClassField(classIndex, "subjects", []);
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select class" />
                      </SelectTrigger>
                      <SelectContent>
                        {classes.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`section_${classIndex}`}>Section</Label>
                    <Select
                      value={cls.section_id}
                      onValueChange={(val) => {
                        updateClassField(classIndex, "section_id", val);
                        const sectionOpt = sections.find((s) => s.value === val);
                        updateClassField(
                          classIndex,
                          "section_name",
                          sectionOpt?.label || "",
                        );
                        // Auto-load effective subjects for this class-section
                        if (cls.class_id && val && academicSessionId) {
                          fetchEffectiveSubjects(classIndex, cls.class_id, val, academicSessionId);
                        }
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select section" />
                      </SelectTrigger>
                      <SelectContent>
                        {sections
                          .filter((s) => s.class_id === cls.class_id)
                          .map((s) => (
                            <SelectItem key={s.value} value={s.value}>
                              {s.label}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-end">
                    <Button
                      onClick={() => addSubject(classIndex)}
                      variant="outline"
                      size="sm"
                    >
                      <Plus className="h-4 w-4 mr-2" /> Add Subject
                    </Button>
                  </div>
                </div>

                {cls.subjects.map((subj, subjIndex) => (
                  <div
                    key={subjIndex}
                    className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end border-t border-border pt-3"
                  >
                    <div className="space-y-2">
                      <Label>Subject</Label>
                      <Select
                        value={subj.subject_id}
                        onValueChange={(val) => {
                          updateSubjectField(classIndex, subjIndex, "subject_id", val);
                          const subjectOpt = subjects.find((s) => s.value === val);
                          updateSubjectField(
                            classIndex,
                            subjIndex,
                            "subject_name",
                            subjectOpt?.label || "",
                          );
                        }}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select subject" />
                        </SelectTrigger>
                        <SelectContent>
                          {subjects.map((s) => (
                            <SelectItem key={s.value} value={s.value}>
                              {s.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Maximum Marks</Label>
                      <Input
                        type="number"
                        value={String(subj.maximum_marks)}
                        onChange={(e) =>
                          updateSubjectField(
                            classIndex,
                            subjIndex,
                            "maximum_marks",
                            parseInt(e.target.value) || 0,
                          )
                        }
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Passing Marks</Label>
                      <Input
                        type="number"
                        value={String(subj.passing_marks)}
                        onChange={(e) =>
                          updateSubjectField(
                            classIndex,
                            subjIndex,
                            "passing_marks",
                            parseInt(e.target.value) || 0,
                          )
                        }
                        required
                      />
                    </div>
                    <div className="flex items-end">
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => removeSubject(classIndex, subjIndex)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}

          <Button onClick={addClass} variant="outline" size="sm">
            <Plus className="h-4 w-4 mr-2" /> Add Another Class
          </Button>
        </CardContent>
        <CardFooter>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className="w-full"
          >
            {loading ? "Creating..." : "Create Examination"}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
        </CardFooter>
      </Card>
      <div className="mt-4 text-xs text-muted-foreground">
        {selectedClasses.length} class(es), {totalSubjects} subject(s) configured
      </div>
    </div>
  );
}
