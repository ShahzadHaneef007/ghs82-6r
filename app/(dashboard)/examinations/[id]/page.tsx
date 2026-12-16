import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { getExaminationById } from "@/app/(dashboard)/actions/examinations/crud";
import { getAdminId } from "@/lib/auth/check-admin";
import { ExaminationStatusActions } from "./ExaminationStatusActions";

export default async function ExaminationViewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { examination, error } = await getExaminationById(id);
  const adminId = await getAdminId();
  const isAdmin = adminId !== null;

  if (error || !examination) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Examination</h1>
          <Link href="/examinations">
            <Button variant="outline">Back to List</Button>
          </Link>
        </div>
        <Card>
          <CardContent>
            {error || "Examination not found."}
          </CardContent>
        </Card>
      </div>
    );
  }

  const statusColors: Record<string, string> = {
    DRAFT: "border-amber-100 text-amber-800 bg-amber-100",
    PUBLISHED: "border-green-100 text-green-800 bg-green-100",
    CLOSED: "border-red-100 text-red-800 bg-red-100",
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{examination.title}</h1>
          <p className="text-muted-foreground">
            {examination.examination_type.replace(/_/g, " ")} •
            {examination.session_name || "No session"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/examinations">
            <Button variant="outline">Back to List</Button>
          </Link>
          {isAdmin && examination.status === "DRAFT" && (
            <Link href={`/examinations/${examination.id}/edit`}>
              <Button>Edit</Button>
            </Link>
          )}
          {isAdmin && (
            <ExaminationStatusActions
              examinationId={examination.id}
              status={examination.status}
            />
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Status</CardTitle>
            <CardDescription>{examination.status}</CardDescription>
          </CardHeader>
          <CardContent>
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusColors[examination.status]}`}>
              {examination.status}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Type</CardTitle>
            <CardDescription>
              {examination.examination_type.replace(/_/g, " ")}
            </CardDescription>
          </CardHeader>
          <CardContent>{examination.start_date} to {examination.end_date}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Classes</CardTitle>
            <CardDescription>
              {examination.classes.length} participating
            </CardDescription>
          </CardHeader>
          <CardContent>
            {examination.classes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No classes assigned</p>
            ) : (
              <ul className="text-sm space-y-1">
                {examination.classes.map((c) => (
                  <li key={c.id}>
                    {c.class_name}{c.section_name ? ` - ${c.section_name}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Subjects</CardTitle>
            <CardDescription>
              {examination.subjects.length} subject entries
            </CardDescription>
          </CardHeader>
          <CardContent>
            {examination.subjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">No subjects assigned</p>
            ) : (
              <ul className="text-sm space-y-1">
                {examination.subjects.map((s) => (
                  <li key={s.id}>
                    {s.subject_name} ({s.class_name}) - Max: {s.maximum_marks}, Pass: {s.passing_marks}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-muted-foreground">Title</p>
              <p className="font-medium">{examination.title}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Session</p>
              <p className="font-medium">{examination.session_name || "-"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Start Date</p>
              <p className="font-medium">{examination.start_date}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">End Date</p>
              <p className="font-medium">{examination.end_date}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Created By</p>
              <p className="font-medium">{examination.created_by || "-"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Created At</p>
              <p className="font-medium">{examination.created_at}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Updated At</p>
              <p className="font-medium">{examination.updated_at}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
