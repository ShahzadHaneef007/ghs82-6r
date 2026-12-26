import { getCurrentUser } from "@/lib/auth/check-admin";
import Link from "next/link";
import { StudentRegisterImport } from "./StudentRegisterImport";
import { TeacherAssignmentsImport } from "./TeacherAssignmentsImport";
import { ExaminationSubjectsImport } from "./ExaminationSubjectsImport";
import { listExaminations } from "@/app/(dashboard)/actions/examinations/crud";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function CsvManagementPage() {
  const me = await getCurrentUser();

  if (!me || me.role !== "ADMIN") {
    return (
      <div className="space-y-6 p-6">
        <div>
          <h1 className="text-2xl font-bold">CSV Data Management</h1>
          <p className="text-muted-foreground">
            Centralized CSV import/export for administrators.
          </p>
        </div>
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          Access restricted to administrators.
        </div>
      </div>
    );
  }

  const drafts = await listExaminations({ status: "DRAFT" });
  const draftExams = (drafts.examinations || []).map((exam) => ({
    id: exam.id,
    title: exam.title,
    session_name: exam.session_name ?? null,
  }));

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">CSV Data Management</h1>
        <p className="text-muted-foreground">
          Centralized import/export for students, teacher assignments, examination
          subjects, and examination marks. Each section below provides template
          downloads, data exports, and links to the existing import tools.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Student Register */}
        <Card>
          <CardHeader>
            <CardTitle>Student Register</CardTitle>
            <CardDescription>
              Import/export student master data including admission number, roll
              number, name, class, section, session, status, and per-student
              subject exceptions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <a href="/csv-templates/students_register.csv" download>
                  Download Sample CSV
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href="/api/students/template">Download Blank Template</a>
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <StudentRegisterImport />
              <Button variant="outline" size="sm" asChild>
                <a href="/api/students/export-csv">Export Students (CSV)</a>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Import: upload <code>students_register.csv</code>, preview rows,
              validate admission number uniqueness, class/section/session, and
              subject assignments (+ ADD / - EXCLUDE), then confirm for ADMIN
              before importing. Shows inserted/updated/skipped/failed summary.
              Export: download the complete register including
              <code> subject_assignments</code> per student.
            </p>
          </CardContent>
        </Card>

        {/* Teacher & Assignment Register */}
        <Card>
          <CardHeader>
            <CardTitle>Teacher &amp; Assignment Register</CardTitle>
            <CardDescription>
              Import/export teacher subject assignments and attendance
              assignments. Leave the subject column empty for attendance
              assignments.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <a href="/csv-templates/teacher_assignments_register.csv" download>
                  Download Sample CSV
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href="/api/teacher-assignments/template">
                  Download Blank Template
                </a>
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <TeacherAssignmentsImport />
              <Button variant="outline" size="sm" asChild>
                <a href="/api/teacher-assignments/export">Export Existing Data (CSV)</a>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Import: upload the register CSV, preview rows, then confirm for ADMIN.
              Leave subject empty for attendance assignments (one teacher per
              class-section-session); a subject creates a teaching assignment.
              Auto-creates missing classes, sections, and subjects.
              Export: downloads all current teacher/attendance assignments.
            </p>
          </CardContent>
        </Card>

        {/* Examination Subjects Register */}
        <Card>
          <CardHeader>
            <CardTitle>Examination Subjects Register</CardTitle>
            <CardDescription>
              Import/export examination subject configuration including class,
              section, subject, maximum marks, and passing marks. Only DRAFT
              examinations can be updated.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <a
                  href="/csv-templates/examination_subjects_register.csv"
                  download
                >
                  Download Sample CSV
                </a>
              </Button>
              <ExaminationSubjectsImport examinations={draftExams} />
            </div>
            <p className="text-xs text-muted-foreground">
              Select a DRAFT examination on the Examinations page to access
              per-examination CSV import (preview, validation, ADMIN confirm) and
              export. Only DRAFT examinations can be updated; marks must pass
              maximum/passing validation.
            </p>
          </CardContent>
        </Card>

        {/* Examination Marks Register */}
        <Card>
          <CardHeader>
            <CardTitle>Examination Marks Register</CardTitle>
            <CardDescription>
              Import/export examination marks including student identification
              (admission/roll number), obtained marks, and absent status. Blank
              marks mean pending.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <a href="/csv-templates/examination_marks_register.csv" download>
                  Download Sample CSV
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href="/api/marks/export">Export Existing Marks (CSV)</a>
              </Button>
              <Button size="sm" asChild>
                <Link href="/marks/import">Import Examination Marks</Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Import via the Marks Import page (preview + ADMIN confirm, blocks
              APPROVED/PUBLISHED subjects, preserves absent vs pending vs zero).
              Export downloads all stored marks with admission/roll number,
              maximum/passing marks, obtained marks, and absent status.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
