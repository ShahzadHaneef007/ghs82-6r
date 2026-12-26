import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseRegisterCsv } from "@/app/(dashboard)/actions/students/csv/registerImport";

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const preview = await parseRegisterCsv(buffer);
    if (!preview.success) {
      return NextResponse.json({ error: preview.error }, { status: 400 });
    }

    // Validate that class/section/session references exist; report any that will be auto-created.
    const supabase = createClient();
    const missingClasses = new Set<string>();
    const missingSections = new Set<string>();
    const missingSessions = new Set<string>();

    if (supabase) {
      const classNames = new Set(preview.rows.map((r) => r.data.class).filter(Boolean) as string[]);
      const sessionNames = new Set(preview.rows.map((r) => r.data.academic_session).filter(Boolean) as string[]);

      const { data: classes } = await supabase.from("classes").select("name").eq("archived", false);
      const existingClasses = new Set((classes || []).map((c) => String(c.name)));
      classNames.forEach((n) => { if (!existingClasses.has(n)) missingClasses.add(n); });

      const { data: sessions } = await supabase.from("academic_sessions").select("name").eq("archived", false);
      const existingSessions = new Set((sessions || []).map((s) => String(s.name)));
      sessionNames.forEach((n) => { if (!existingSessions.has(n)) missingSessions.add(n); });

      // Sections are per-class; resolve against the class that will exist.
      const classPairs = new Set(preview.rows.map((r) => `${r.data.class}\u0000${r.data.section}`).filter(Boolean));
      if (classPairs.size > 0) {
        const { data: sections } = await supabase.from("sections").select("name, class_id, classes!sections_class_id_fkey(name)").eq("archived", false);
        const existingSectionKeys = new Set(
          (sections || []).map((s) => {
            const cls = Array.isArray((s as { classes?: unknown }).classes) ? (s as { classes: { name?: string }[] }).classes[0] : (s as { classes?: { name?: string } }).classes;
            return `${(cls as { name?: string })?.name}\u0000${s.name}`;
          }),
        );
        classPairs.forEach((pair) => {
          const [cls, sec] = pair.split("\u0000");
          if (!existingSectionKeys.has(`${cls}\u0000${sec}`)) missingSections.add(`${cls} / ${sec}`);
        });
      }
    }

    return NextResponse.json({
      success: true,
      rows: preview.rows,
      totalRows: preview.totalRows,
      validRows: preview.validRows,
      invalidRows: preview.invalidRows,
      missingClasses: Array.from(missingClasses),
      missingSections: Array.from(missingSections),
      missingSessions: Array.from(missingSessions),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to preview CSV." },
      { status: 500 }
    );
  }
}
