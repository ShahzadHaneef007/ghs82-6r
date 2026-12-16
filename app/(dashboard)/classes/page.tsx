import { listClasses } from "@/app/(dashboard)/actions/classes/crud";
import { listSections } from "@/app/(dashboard)/actions/sections/crud";
import { ClassesClient } from "./ClassesClient";
import { requireAdmin } from "@/lib/auth/require-admin";

interface ClassRow {
  id: string;
  name: string;
  sort_order: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

interface SectionRow {
  id: string;
  class_id: string;
  name: string;
  sort_order: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
  class_name?: string | null;
}

async function getClassesData(): Promise<{
  classes: ClassRow[];
  sections: SectionRow[];
  error: string | null;
}> {
  const { classes: cls, error: clsError } = await listClasses();
  const { sections: secs } = await listSections();

  if (clsError) {
    return { classes: [], sections: [], error: clsError };
  }

  return { classes: cls || [], sections: secs || [], error: null };
}

export default async function ClassesPage() {
  await requireAdmin();
  const { classes, sections, error } = await getClassesData();

  if (error) {
    return (
      <div className="p-6">
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      </div>
    );
  }

  return <ClassesClient classes={classes} sections={sections} />;
}
