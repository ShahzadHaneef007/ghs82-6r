import { getCurrentUser } from "@/lib/auth/check-admin";
import Link from "next/link";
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
              <Button variant="outline" size="sm" asChild>
                <a href="/api/students/export-csv">Export Existing Data (CSV)</a>
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" asChild>
                <Link href="/students">Upload / Preview / Import</Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Import via the Students page. Supports custom CSV with archive logic
              for students not in the import file.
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
              <Button variant="outline" size="sm" asChild>
                <a href="/api/teacher-assignments/export">
                  Export Existing Data
                </a>
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" asChild>
                <Link href="/teacher-assignments">Upload / Preview / Import</Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Import via the Teacher Assignments page. Auto-creates missing
              classes, sections, and subjects.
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
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" asChild>
                <Link href="/examinations">Upload / Preview / Import</Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Select an examination from the Examinations page to access the CSV
              import/export card. Template and export are available per
              examination.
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
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" asChild>
                <Link href="/marks/import">Upload / Preview / Import</Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Import via the Marks Import page. Workflow-aware: blocks import on
              APPROVED/PUBLISHED subjects.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
