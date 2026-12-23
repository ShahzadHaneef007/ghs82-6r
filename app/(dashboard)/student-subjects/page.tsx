"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import {
  getStudentSubjectMatrix,
  saveStudentSubjectMatrix,
  type MatrixStudent,
} from "@/app/(dashboard)/actions/student-subjects/matrix";

interface Session { id: string; name: string; }
interface Class { id: string; name: string; }
interface Section { id: string; name: string; class_id: string; }

export default function StudentSubjectMatrixPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedSession, setSelectedSession] = useState<string>("");
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [selectedSection, setSelectedSection] = useState<string>("");
  const [students, setStudents] = useState<MatrixStudent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [checkboxState, setCheckboxState] = useState<Record<string, Record<string, boolean>>>({});
  const [addedSubjects, setAddedSubjects] = useState<Record<string, string[]>>({});

  // Load filter options
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    (async () => {
      const [s, c, sec] = await Promise.all([
        supabase.from("academic_sessions").select("id, name").eq("archived", false).order("name"),
        supabase.from("classes").select("id, name").eq("archived", false).order("name"),
        supabase.from("sections").select("id, name, class_id").eq("archived", false).order("name"),
      ]);
      setSessions((s.data || []) as Session[]);
      setClasses((c.data || []) as Class[]);
      setSections((sec.data || []) as Section[]);
    })();
  }, []);

  const filteredSections = sections.filter((s) => !selectedClass || s.class_id === selectedClass);

  const loadMatrix = async () => {
    if (!selectedClass || !selectedSession) {
      setStudents([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { students: loaded, error: err } = await getStudentSubjectMatrix({
        classId: selectedClass,
        sectionId: selectedSection || null,
        academicSessionId: selectedSession,
      });
      if (err) setError(err);
      else {
        setStudents(loaded || []);
        // Initialize checkbox state
        const cb: Record<string, Record<string, boolean>> = {};
        const added: Record<string, string[]> = {};
        for (const st of loaded || []) {
          cb[st.id] = {};
          for (const sub of st.subjects) cb[st.id][sub.id] = sub.checked;
          added[st.id] = [];
        }
        setCheckboxState(cb);
        setAddedSubjects(added);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadMatrix();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClass, selectedSection, selectedSession]);

  const toggleCheckbox = (studentId: string, subjectId: string) => {
    setCheckboxState((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        [subjectId]: !prev[studentId]?.[subjectId],
      },
    }));
  };

  const addSubject = (studentId: string, subjectId: string) => {
    setAddedSubjects((prev) => ({
      ...prev,
      [studentId]: [...(prev[studentId] || []), subjectId],
    }));
  };

  const handleSave = async (student: MatrixStudent) => {
    setSavingId(student.id);
    try {
      const checked = checkboxState[student.id] || {};
      const excludedSubjectIds = student.subjects
        .filter((s) => checked[s.id] === false)
        .map((s) => s.id);
      const addedSubjectIds = addedSubjects[student.id] || [];
      const result = await saveStudentSubjectMatrix({
        studentId: student.id,
        academicSessionId: selectedSession,
        excludedSubjectIds,
        addedSubjectIds,
      });
      if (result.success) {
        toast.success(`Saved for ${student.first_name || "student"}.`);
        await loadMatrix();
      } else {
        toast.error(result.error || "Failed to save.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Student Subject Assignments</h1>
          <p className="text-muted-foreground">
            Manage individual student subject assignments. Uncheck a subject to exclude it; use the menu to register additional subjects.
          </p>
        </div>
      </div>

      {/* Cascade filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col lg:flex-row gap-3 w-full lg:w-auto max-w-4xl">
            <div className="space-y-2 flex-1">
              <Label htmlFor="session">Session</Label>
              <select
                id="session"
                value={selectedSession}
                onChange={(e) => { setSelectedSession(e.target.value); setSelectedClass(""); setSelectedSection(""); }}
                className="border-input bg-background rounded-md px-3 py-2 text-sm w-full"
              >
                <option value="">Select session</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2 flex-1">
              <Label htmlFor="class">Class</Label>
              <select
                id="class"
                value={selectedClass}
                onChange={(e) => { setSelectedClass(e.target.value); setSelectedSection(""); }}
                className="border-input bg-background rounded-md px-3 py-2 text-sm w-full"
                disabled={!selectedSession}
              >
                <option value="">Select class</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2 flex-1">
              <Label htmlFor="section">Section</Label>
              <select
                id="section"
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="border-input bg-background rounded-md px-3 py-2 text-sm w-full"
                disabled={!selectedClass}
              >
                <option value="">All sections</option>
                {filteredSections.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}

      {loading && (
        <div className="p-8 text-center text-muted-foreground">Loading students...</div>
      )}

      {!loading && selectedClass && students.length === 0 && (
        <div className="p-8 text-center text-muted-foreground">
          No active students found for this selection.
        </div>
      )}

      {!loading && students.map((student) => {
        const checked = checkboxState[student.id] || {};
        const added = addedSubjects[student.id] || [];
        const availableForMenu = student.availableSubjects.filter(
          (s) => !added.includes(s.id),
        );
        return (
          <Card key={student.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">
                    {student.first_name || ""} {student.last_name || ""}
                  </CardTitle>
                  <CardDescription>
                    Father: {student.father_name || "-"} &nbsp;|&nbsp;
                    Class: {student.class_name || "-"} &nbsp;|&nbsp;
                    Section: {student.section_name || "-"}
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  onClick={() => handleSave(student)}
                  disabled={savingId === student.id}
                >
                  {savingId === student.id ? "Saving..." : "Save"}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-3 items-center">
                {student.subjects.map((sub) => (
                  <label key={sub.id} className="flex items-center gap-1.5 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked[sub.id] !== false}
                      onChange={() => toggleCheckbox(student.id, sub.id)}
                      className="rounded border-gray-300"
                    />
                    <span>{sub.name || sub.id}</span>
                  </label>
                ))}
                {added.map((sid) => {
                  const sub = student.availableSubjects.find((s) => s.id === sid);
                  return (
                    <label key={sid} className="flex items-center gap-1.5 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={true}
                        onChange={() => {
                          setAddedSubjects((prev) => ({
                            ...prev,
                            [student.id]: (prev[student.id] || []).filter((x) => x !== sid),
                          }));
                        }}
                        className="rounded border-gray-300"
                      />
                      <span className="text-green-700">{sub?.name || sid} (new)</span>
                    </label>
                  );
                })}
                {availableForMenu.length > 0 && (
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        addSubject(student.id, e.target.value);
                        e.target.value = "";
                      }
                    }}
                    className="border-input bg-background rounded-md px-2 py-1 text-sm"
                    defaultValue=""
                  >
                    <option value="">+ Register subject</option>
                    {availableForMenu.map((s) => (
                      <option key={s.id} value={s.id}>{s.name || s.id}</option>
                    ))}
                  </select>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
