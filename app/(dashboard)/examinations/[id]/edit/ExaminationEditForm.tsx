"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";
import { updateExamination, updateExaminationClasses, updateExaminationSubjects } from "@/app/(dashboard)/actions/examinations/crud";
import ExaminationCsvActions from "../ExaminationCsvActions";

interface Option {
  value: string;
  label: string;
}

interface SubjectInput {
  subject_id: string;
  section_id: string;
  subject_name: string;
  maximum_marks: number;
  passing_marks: number;
}

interface SectionExtended {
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

interface ExaminationEditFormProps {
  examination: {
    id: string;
    title: string;
    examination_type: string;
    academic_session_id: string;
    start_date: string | null;
    end_date: string | null;
    status: "DRAFT" | "PUBLISHED" | "CLOSED";
    classes: Array<{
      class_id: string;
      class_name?: string | null;
      section_id: string;
      section_name?: string | null;
    }>;
    subjects: Array<{
      class_id: string;
      section_id: string;
      subject_id: string;
      subject_name?: string | null;
      maximum_marks: number;
      passing_marks: number;
    }>;
  };
  canEdit: boolean;
  sessions: Option[];
  classes: Option[];
  sections: SectionExtended[];
  subjects: Option[];
}

export default function ExaminationEditForm({
  examination,
  canEdit,
  sessions,
  classes: classesOptions,
  sections,
  subjects,
}: ExaminationEditFormProps) {
  const router = useRouter();
  const [error, setError] = useState("");

  const [title, setTitle] = useState(examination.title);
  const [examinationType, setExaminationType] = useState<"FIRST_TERM" | "MID_TERM" | "SECOND_TERM" | "FINAL_TERM" | "MONTHLY_TEST" | "ANNUAL_EXAMINATION" | "OTHER">(examination.examination_type as "FIRST_TERM" | "MID_TERM" | "SECOND_TERM" | "FINAL_TERM" | "MONTHLY_TEST" | "ANNUAL_EXAMINATION" | "OTHER");
  const [academicSessionId, setAcademicSessionId] = useState(examination.academic_session_id);
  const [startDate, setStartDate] = useState(examination.start_date || "");
  const [endDate, setEndDate] = useState(examination.end_date || "");
  const [status, setStatus] = useState(examination.status);

  const [selectedClasses, setSelectedClasses] = useState<ClassInput[]>(
    examination.classes.map((c) => ({
      class_id: c.class_id,
      class_name: c.class_name || "",
      section_id: c.section_id,
      section_name: c.section_name || "",
      subjects: examination.subjects
        .filter((s) => s.class_id === c.class_id && s.section_id === c.section_id)
        .map((s) => ({
          subject_id: s.subject_id,
          section_id: s.section_id,
          subject_name: s.subject_name || "",
          maximum_marks: s.maximum_marks,
          passing_marks: s.passing_marks,
        })),
    })),
  );

  function updateClassField(index: number, field: keyof ClassInput, value: string | number | null | SubjectInput[]) {
    if (!canEdit) return;
    setSelectedClasses((prev) =>
      prev.map((c, i) => (i === index ? { ...c, [field]: value } : c)),
    );
  }

  function addSubject(classIndex: number) {
    if (!canEdit) return;
    setSelectedClasses((prev) =>
      prev.map((c, i) =>
        i === classIndex
          ? {
              ...c,
              subjects: [
                ...c.subjects,
                {
                  subject_id: "",
                  section_id: c.section_id,
                  subject_name: "",
                  maximum_marks: 0,
                  passing_marks: 0,
                },
              ],
            }
          : c,
      ),
    );
  }

  function removeSubject(classIndex: number, subjectIndex: number) {
    if (!canEdit) return;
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
    if (!canEdit) return;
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

  async function handleSave() {
    setError("");
    if (!canEdit) {
      setError("Only draft or closed examinations can be edited.");
      return;
    }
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

    try {
      const result = await updateExamination(
        {
          id: examination.id,
          title,
          examination_type: examinationType,
          academic_session_id: academicSessionId,
          start_date: startDate,
          end_date: endDate,
          status,
        },
       );


      if (!result.success) {
        setError(result.error || "Failed to update examination.");
        return;
      }

      const classesResult = await updateExaminationClasses({
        examination_id: examination.id,
        classes: selectedClasses.map((c) => ({
          class_id: c.class_id,
          section_id: c.section_id,
        })),
      });

      if (!classesResult.success) {
        setError(classesResult.error || "Failed to update classes.");
        return;
      }

      const subjectsArray: Array<{
        class_id: string;
        section_id: string;
        subject_id: string;
        maximum_marks: number;
        passing_marks: number;
      }> = [];

      for (const cls of selectedClasses) {
        for (const subj of cls.subjects) {
          subjectsArray.push({
            class_id: cls.class_id,
            section_id: cls.section_id,
            subject_id: subj.subject_id,
            maximum_marks: subj.maximum_marks,
            passing_marks: subj.passing_marks,
          });
        }
      }

      const subjectsResult = await updateExaminationSubjects({
        examination_id: examination.id,
        subjects: subjectsArray,
      });

      if (!subjectsResult.success) {
        setError(subjectsResult.error || "Failed to update subjects.");
        return;
      }

      router.push(`/examinations/${examination.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update examination.");
    }
  }

  return (
    <>
      <div className="space-y-6">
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
            disabled={!canEdit}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="examination_type">Examination Type</Label>
          <Select
            value={examinationType}
            onValueChange={(val) => setExaminationType(val as "FIRST_TERM" | "MID_TERM" | "SECOND_TERM" | "FINAL_TERM" | "MONTHLY_TEST" | "ANNUAL_EXAMINATION" | "OTHER")}
            disabled={!canEdit}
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
            disabled={!canEdit}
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
            disabled={!canEdit}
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
            disabled={!canEdit}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="status">Status</Label>
          <Select
            value={status as "DRAFT" | "PUBLISHED" | "CLOSED"}
            onValueChange={(val) => setStatus(val as "DRAFT" | "PUBLISHED" | "CLOSED")}
            disabled={!canEdit}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="DRAFT">Draft</SelectItem>
              <SelectItem value="PUBLISHED">Published</SelectItem>
              <SelectItem value="CLOSED">Closed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {canEdit && (
        <ExaminationCsvActions
          examinationId={examination.id}
          examinationTitle={examination.title}
          canExport
          canImport
          exportMode="full"
          redirectAfterImport
        />
      )}

      {canEdit && (
        <>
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
                  <span className="font-medium">Class {classIndex + 1}</span>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setSelectedClasses(selectedClasses.filter((_, i) => i !== classIndex));
                  }}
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
                        const classSections = sections.filter(
                          (section) => section.class_id === val,
                        );
                        const nextSection =
                          classSections.find(
                            (section) => section.value === cls.section_id,
                          ) || classSections[0];

                        if (!nextSection) {
                          updateClassField(classIndex, "class_id", val);
                          updateClassField(classIndex, "section_id", "");
                          updateClassField(classIndex, "section_name", "");
                          updateClassField(classIndex, "subjects", []);
                          return;
                        }

                        updateClassField(classIndex, "class_id", val);
                        updateClassField(classIndex, "section_id", nextSection.value);
                        updateClassField(
                          classIndex,
                          "section_name",
                          nextSection.label,
                        );
                        updateClassField(
                          classIndex,
                          "subjects",
                          examination.subjects
                            .filter(
                              (subject) =>
                                subject.class_id === val &&
                                subject.section_id === nextSection.value,
                            )
                            .map((subject) => ({
                              subject_id: subject.subject_id,
                              section_id: subject.section_id,
                              subject_name: subject.subject_name || "",
                              maximum_marks: subject.maximum_marks,
                              passing_marks: subject.passing_marks,
                            })),
                        );
                      }}
                      disabled={!canEdit}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select class" />
                      </SelectTrigger>
                      <SelectContent>
                        {classesOptions.map((c) => (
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
                        updateClassField(
                          classIndex,
                          "subjects",
                          examination.subjects
                            .filter(
                              (s) =>
                                s.class_id === cls.class_id &&
                                s.section_id === val,
                            )
                            .map((s) => ({
                              subject_id: s.subject_id,
                              section_id: s.section_id,
                              subject_name: s.subject_name || "",
                              maximum_marks: s.maximum_marks,
                              passing_marks: s.passing_marks,
                            })),
                        );
                      }}
                      disabled={!canEdit}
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
                      disabled={!canEdit}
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
                        disabled={!canEdit}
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
                        disabled={!canEdit}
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
                        disabled={!canEdit}
                        required
                      />
                    </div>
                    <div className="flex items-end">
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => removeSubject(classIndex, subjIndex)}
                        disabled={!canEdit}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}

          <Button
            onClick={() =>
              setSelectedClasses([
                ...selectedClasses,
                { class_id: "", class_name: "", section_id: "", section_name: "", subjects: [] },
              ])
            }
            variant="outline"
            size="sm"
            disabled={!canEdit}
          >
            <Plus className="h-4 w-4 mr-2" /> Add Another Class
          </Button>
        </>
      )}
    </div>
    <div className="flex items-center justify-between pt-4">
      <Button type="button" variant="outline" onClick={() => router.back()}>
        Cancel
      </Button>
      <Button
        type="button"
        onClick={handleSave}
        disabled={!canEdit}
        className="ml-auto"
      >
        {canEdit ? "Save Changes" : "View Only"}
      </Button>
    </div>
    </>
  );
}
