import { getCurrentUser } from "@/lib/auth/check-admin";
import { getSchoolSettings } from "@/app/(dashboard)/actions/settings/crud";
import { SettingsForm } from "./SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const me = await getCurrentUser();

  if (!me || me.role !== "ADMIN") {
    return (
      <div className="space-y-6 p-6">
        <div>
          <h1 className="text-2xl font-bold">Settings</h1>
          <p className="text-muted-foreground">School information used across reports.</p>
        </div>
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          Access restricted to administrators.
        </div>
      </div>
    );
  }

  const { data, error } = await getSchoolSettings();

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">School Settings</h1>
        <p className="text-muted-foreground">
          These values appear on report cards, class result sheets and attendance
          report PDFs. Empty fields fall back to the NEXT_PUBLIC_SCHOOL_* environment
          variables.
        </p>
      </div>
      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}
      <SettingsForm initial={data} />
    </div>
  );
}
