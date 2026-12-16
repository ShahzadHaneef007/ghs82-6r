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
import { listTeachers } from "@/app/(dashboard)/actions/teachers/listTeachers";
import { TeacherStatusToggle } from "./TeacherStatusToggle";
import { Plus, User, Clock } from "lucide-react";
import { requireAdmin } from "@/lib/auth/require-admin";

async function getTeachers() {
  const { teachers, error } = await listTeachers();
  if (error) {
    console.error(error);
    return [];
  }
  return teachers;
}

export default async function TeachersPage() {
  await requireAdmin();
  const teachers = await getTeachers();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Teachers</h1>
          <p className="text-muted-foreground">
            Manage teacher accounts and their status.
          </p>
        </div>
        <Link href="/teachers/add">
          <Button className="flex items-center gap-2">
            <Plus className="h-4 w-4" /> Add Teacher
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Teacher List</CardTitle>
          <CardDescription>
            {teachers.length} teacher(s) registered
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-center">Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teachers.length > 0 ? (
                  teachers.map((teacher) => (
                    <TableRow key={teacher.id}>
                      <TableCell className="font-medium">
                        {teacher.full_name || "Unnamed"}
                      </TableCell>
                      <TableCell>
                        <a href={`mailto:${teacher.email}`} className="text-primary hover:underline">
                          {teacher.email}
                        </a>
                      </TableCell>
                      <TableCell>
                        {teacher.phone || (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant={
                            teacher.status === "ACTIVE" ? "default" : "secondary"
                          }
                        >
                          {teacher.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center text-muted-foreground text-sm">
                        <Clock className="h-3 w-3 mr-1" />
                        {new Date(teacher.created_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/teachers/${teacher.id}`}
                            className="p-2 text-muted-foreground hover:text-primary"
                            title="Edit"
                          >
                            <User className="h-4 w-4" />
                          </Link>
                          <TeacherStatusToggle teacherId={teacher.id} status={teacher.status} />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-4">
                      No teachers found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
