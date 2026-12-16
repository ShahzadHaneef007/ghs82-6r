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
import { listSubjects } from "@/app/(dashboard)/actions/subjects/crud";
import { ArchiveSubjectForm } from "@/app/(dashboard)/subjects/ArchiveSubjectForm";
import { requireAdmin } from "@/lib/auth/require-admin";

async function getSubjects() {
  const { subjects, error } = await listSubjects();
  if (error) {
    console.error(error);
    return [];
  }
  return subjects;
}

export default async function SubjectsPage() {
  await requireAdmin();
  const subjects = await getSubjects();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Subjects</h1>
          <p className="text-muted-foreground">
            Manage academic subjects (e.g., Mathematics, English).
          </p>
        </div>
        <Link href="/subjects/add">
          <Button className="flex items-center gap-2">
            Add Subject
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Subjects</CardTitle>
          <CardDescription>
            {subjects.length} subject(s)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead className="text-center">Archived</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subjects.length > 0 ? (
                  subjects.map((subject) => (
                    <TableRow key={subject.id}>
                      <TableCell className="font-medium">{subject.name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {subject.code}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant={subject.archived ? "destructive" : "secondary"}
                        >
                          {subject.archived ? "Yes" : "No"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <ArchiveSubjectForm subject={subject} />
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground py-4">
                      No subjects found.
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
