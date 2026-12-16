import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { getTeacherById } from "@/app/(dashboard)/actions/teachers/getTeacherById";
import { Badge } from "@/components/ui/badge";
import { Clock } from "lucide-react";
import { EditTeacherForm } from "@/app/(dashboard)/teachers/[id]/EditTeacherForm";
import { ResetTeacherPasswordForm } from "@/app/(dashboard)/teachers/[id]/ResetTeacherPasswordForm";
import { getCurrentUser } from "@/lib/auth/check-admin";

async function getTeacher(id: string) {
  const { teacher, error } = await getTeacherById(id);
  if (error) {
    console.error(error);
    return null;
  }
  return teacher;
}

export default async function EditTeacherPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const teacher = await getTeacher(id);
  const me = await getCurrentUser();
  const isAdmin = me?.role === "ADMIN";

  if (!teacher) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Teacher Not Found</h1>
        <Link href="/teachers">
          <Button>Back to teacher list</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Edit Teacher</h1>
          <p className="text-muted-foreground">
            Update teacher details and account status.
          </p>
        </div>
        <Link href="/teachers">
          <Button variant="outline">Back to list</Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Teacher Profile</CardTitle>
          <CardDescription>
            {teacher.email} • {teacher.role}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-semibold">
              {(teacher.full_name || teacher.email)
                .split(" ")
                .map((n) => n[0])
                .join("")
                .toUpperCase()
                .slice(0, 2)}
            </div>
            <div>
              <p className="font-medium">{teacher.full_name || "Unnamed"}</p>
              <p className="text-sm text-muted-foreground">{teacher.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted-foreground mr-2">Phone:</span>
            <span>{teacher.phone || "Not provided"}</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Badge
              variant={teacher.status === "ACTIVE" ? "default" : "secondary"}
            >
              {teacher.status}
            </Badge>
          </div>
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />
            <span>
              Created {new Date(teacher.created_at).toLocaleDateString()}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Edit Details</CardTitle>
          <CardDescription>
            Update the teacher&apos;s name, phone, and account status.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EditTeacherForm initialTeacher={teacher} />
        </CardContent>
      </Card>

      {isAdmin && (
        <ResetTeacherPasswordForm teacherId={teacher.id} teacherEmail={teacher.email} />
      )}
    </div>
  );
}
