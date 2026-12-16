"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StudentRowMenu } from "./StudentRowMenu";

interface StudentRow {
  id: string;
  admission_number: string;
  roll_number: string | null;
  first_name: string;
  last_name: string;
  father_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  sis_student_id: string | null;
  phone: string | null;
  address: string | null;
  class_id: string | null;
  section_id: string | null;
  academic_session_id: string | null;
  status: "ACTIVE" | "ARCHIVED" | "VOIDED";
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  class_name?: string | null;
  section_name?: string | null;
  session_name?: string | null;
}

interface StudentTableProps {
  students: StudentRow[];
  total: number;
  page: number;
  pageSize: number;
  currentParams: URLSearchParams;
}

export function StudentTable({
  students,
  total,
  page,
  pageSize,
  currentParams,
}: StudentTableProps & { currentParams: URLSearchParams }) {
  const router = useRouter();
  const [openMenuStudentId, setOpenMenuStudentId] = useState<string | null>(null);

  const totalPages = Math.ceil(total / pageSize);

  function buildPageUrl(newPage: number) {
    const params = new URLSearchParams(currentParams.toString());
    params.set("page", newPage.toString());
    return `/students?${params.toString()}`;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="pb-2">Admission No.</th>
            <th className="pb-2">Roll No.</th>
            <th className="pb-2">Name</th>
            <th className="pb-2">Father Name</th>
            <th className="pb-2">Class</th>
            <th className="pb-2">Section</th>
            <th className="pb-2">Session</th>
            <th className="pb-2 text-center">Status</th>
            <th className="pb-2 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {students.length > 0 ? (
            students.map((student) => (
              <tr key={student.id} className="border-b">
                <td className="py-2 font-medium">{student.admission_number}</td>
                <td className="py-2">{student.roll_number || "-"}</td>
                <td className="py-2 font-medium">
                  <Link href={`/students/${student.id}`} className="text-primary hover:underline">
                    {student.first_name} {student.last_name}
                  </Link>
                </td>
                <td className="py-2">{student.father_name || "-"}</td>
                <td className="py-2">{student.class_name || "-"}</td>
                <td className="py-2">{student.section_name || "-"}</td>
                <td className="py-2">{student.session_name || "-"}</td>
                <td className="py-2 text-center">
                  <Badge variant={student.status === "ACTIVE" ? "default" : "secondary"}>
                    {student.status}
                  </Badge>
                </td>
                <td className="py-2 text-right">
                  <StudentRowMenu
                    student={student}
                    menuOpenId={openMenuStudentId}
                    onMenuToggle={setOpenMenuStudentId}
                  />
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={9} className="text-center text-muted-foreground py-4">
                No students found.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {total > 0 && (
        <div className="flex items-center justify-between pt-4">
          <div className="text-sm text-muted-foreground">
            Showing {((page - 1) * pageSize) + 1} to {Math.min(page * pageSize, total)} of {total}
          </div>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => router.push(buildPageUrl(page - 1))}
            >
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => router.push(buildPageUrl(page + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
