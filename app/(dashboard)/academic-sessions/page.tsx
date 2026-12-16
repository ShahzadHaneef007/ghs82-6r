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
import { listAcademicSessions } from "@/app/(dashboard)/actions/academic-sessions/crud";
import { ArchiveSessionForm } from "@/app/(dashboard)/academic-sessions/ArchiveSessionForm";
import { requireAdmin } from "@/lib/auth/require-admin";

async function getSessions() {
  const { sessions, error } = await listAcademicSessions();
  if (error) {
    console.error(error);
    return [];
  }
  return sessions;
}

export default async function AcademicSessionsPage() {
  await requireAdmin();
  const sessions = await getSessions();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Academic Sessions</h1>
          <p className="text-muted-foreground">
            Manage school academic years and terms.
          </p>
        </div>
        <Link href="/academic-sessions/add">
          <Button className="flex items-center gap-2">
            Add Session
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Academic Sessions</CardTitle>
          <CardDescription>
            {sessions.length} session(s)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Start Date</TableHead>
                  <TableHead>End Date</TableHead>
                  <TableHead className="text-center">Active</TableHead>
                  <TableHead className="text-center">Archived</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.length > 0 ? (
                  sessions.map((session) => (
                    <TableRow key={session.id}>
                      <TableCell className="font-medium">
                        {session.name}
                      </TableCell>
                      <TableCell className="text-sm">
                        {new Date(session.start_date).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-sm">
                        {new Date(session.end_date).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant={session.is_active ? "default" : "secondary"}
                        >
                          {session.is_active ? "Yes" : "No"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant={session.archived ? "destructive" : "secondary"}
                        >
                          {session.archived ? "Yes" : "No"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <ArchiveSessionForm session={session} />
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-4">
                      No academic sessions found.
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
