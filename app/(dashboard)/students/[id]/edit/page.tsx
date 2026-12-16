import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { EditStudentForm } from "./EditStudentForm";
import { createClient } from "@/lib/supabase/server";

interface Option {
  value: string;
  label: string;
}

interface SectionOption {
  value: string;
  label: string;
  class_id: string;
}

async function getOptions(): Promise<{ classes: Option[]; sections: SectionOption[]; sessions: Option[] }> {
  const supabase = createClient();
  if (!supabase) return { classes: [], sections: [], sessions: [] };

  const [c, s, ss] = await Promise.allSettled([
    supabase.from("classes").select("id, name").eq("archived", false).order("name"),
    supabase.from("sections").select("id, name, class_id").eq("archived", false).order("name"),
    supabase.from("academic_sessions").select("id, name").eq("archived", false).order("name"),
  ]);

  const map = (res: PromiseSettledResult<{ data?: { id: string; name: string }[] | null } | null>): Option[] => {
    if (res?.status === "fulfilled" && res.value?.data) {
      return res.value.data.map((row: { id: string; name: string }) => ({ value: row.id, label: row.name }));
    }
    return [];
  };

  const mapSections = (res: PromiseSettledResult<{ data?: { id: string; name: string; class_id: string }[] | null } | null>): SectionOption[] => {
    if (res?.status === "fulfilled" && res.value?.data) {
      return res.value.data.map((row: { id: string; name: string; class_id: string }) => ({ value: row.id, label: row.name, class_id: row.class_id }));
    }
    return [];
  };

  return {
    classes: map(c),
    sections: mapSections(s),
    sessions: map(ss),
  };
}

export default async function EditStudentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createClient();
  if (!supabase) {
    return (
      <div className="max-w-2xl">
        <Card>
          <CardHeader>
            <CardTitle>Error</CardTitle>
          </CardHeader>
          <CardContent>Supabase is not configured.</CardContent>
          <CardFooter>
            <Button asChild>
              <Link href="/students">Back to Students</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const { data, error } = await supabase
    .from("students")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !data) {
    return (
      <div className="max-w-2xl">
        <Card>
          <CardHeader>
            <CardTitle>Student Not Found</CardTitle>
          </CardHeader>
          <CardContent>{error?.message || "The requested student does not exist."}</CardContent>
          <CardFooter>
            <Button asChild>
              <Link href="/students">Back to Students</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const options = await getOptions();

  const student = {
    id: data.id,
    admission_number: data.admission_number,
    roll_number: data.roll_number,
    first_name: data.first_name,
    last_name: data.last_name,
    father_name: data.father_name,
    date_of_birth: data.date_of_birth,
    gender: data.gender,
    sis_student_id: data.sis_student_id,
    phone: data.phone,
    address: data.address,
    class_id: data.class_id,
    section_id: data.section_id,
    academic_session_id: data.academic_session_id,
  };

  return (
    <div className="max-w-2xl">
      <EditStudentForm
        student={student}
        classes={options.classes}
        sections={options.sections}
        sessions={options.sessions}
      />
    </div>
  );
}
