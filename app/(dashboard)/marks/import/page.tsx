import { redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import {
  resolveMarksCsvSubjectScope,
  type MarksCsvSubjectScope,
} from "@/lib/marks/marksCsvContext";
import MarksCsvImporter from "./MarksCsvImporter";

export default async function MarksImportPage({
  searchParams,
}: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const raw = params?.examinationSubjectId;
  const examinationSubjectId =
    typeof raw === "string" && raw ? raw : null;

  let scope: MarksCsvSubjectScope | null = null;
  let scopeError: string | null = null;

  if (examinationSubjectId) {
    const supabase = createClient();
    if (!supabase) {
      scopeError = "Supabase is not configured.";
    } else {
      const resolved = await resolveMarksCsvSubjectScope({
        supabase,
        examinationSubjectId,
      });
      if (resolved.ok) scope = resolved.scope;
      else scopeError = resolved.error;
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Import Marks from CSV</h1>
        <p className="text-muted-foreground">
          Upload one CSV per examination, class, and section. Preview first; the
          import only writes valid marks.
        </p>
      </div>

      {scopeError && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <p className="text-sm text-destructive">{scopeError}</p>
            <Link href="/examinations/my">
              <Button variant="outline" size="sm">
                Back to My Examinations
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {!scopeError && (
        <MarksCsvImporter
          examinationSubjectId={examinationSubjectId ?? undefined}
          scope={scope}
          templateHref={
            examinationSubjectId
              ? `/api/marks/import/template?examinationSubjectId=${encodeURIComponent(
                  examinationSubjectId,
                )}`
              : undefined
          }
        />
      )}
    </div>
  );
}