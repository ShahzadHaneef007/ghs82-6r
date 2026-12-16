import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { getGradingConfigs } from "@/app/(dashboard)/actions/results/calculation";
import { GradingConfigForm } from "./GradingConfigForm";

export default async function GradingPage() {
  const supabase = createClient();
  if (!supabase) {
    return <div className="p-6 text-destructive">Supabase is not configured.</div>;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return (
      <div className="space-y-6 p-6">
        <h1 className="text-2xl font-bold">Grading Scale</h1>
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          Authentication required.
        </div>
      </div>
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "ADMIN") {
    return (
      <div className="space-y-6 p-6">
        <h1 className="text-2xl font-bold">Grading Scale</h1>
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          Access restricted to administrators.
        </div>
      </div>
    );
  }

  const { configs, error } = await getGradingConfigs();

  const boundariesByConfig = new Map<string, Array<Record<string, unknown>>>();
  if (configs.length > 0) {
    const { data: boundaries } = await supabase
      .from("examination_grade_boundaries")
      .select("grading_config_id, grade, min_percentage, max_percentage, grade_point, is_pass")
      .in("grading_config_id", configs.map((c) => c.id))
      .order("min_percentage", { ascending: false });
    for (const b of boundaries || []) {
      const r = b as Record<string, unknown>;
      const key = String(r.grading_config_id);
      if (!boundariesByConfig.has(key)) boundariesByConfig.set(key, []);
      boundariesByConfig.get(key)!.push(r);
    }
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Grading Scale</h1>
        <p className="text-muted-foreground">
          ADMIN-managed grade boundaries applied when final results are published. Only one configuration can be active.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Existing Configurations</CardTitle>
          <CardDescription>{configs.length} configuration(s)</CardDescription>
        </CardHeader>
        <CardContent>
          {configs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No grading configuration exists yet. Create the first one below — final result publication requires an active configuration.
            </p>
          ) : (
            <div className="space-y-6">
              {configs.map((config) => (
                <div key={config.id} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{config.name}</span>
                    <span className="text-xs text-muted-foreground">v{config.version}</span>
                    {config.is_active ? (
                      <Badge className="bg-green-50 text-green-800 border-green-200">Active</Badge>
                    ) : (
                      <Badge variant="outline">Inactive</Badge>
                    )}
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Grade</TableHead>
                        <TableHead>Min %</TableHead>
                        <TableHead>Max %</TableHead>
                        <TableHead>Grade Point</TableHead>
                        <TableHead>Pass</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(boundariesByConfig.get(config.id) || []).map((b, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-medium">{String(b.grade)}</TableCell>
                          <TableCell>{String(b.min_percentage)}</TableCell>
                          <TableCell>{String(b.max_percentage)}</TableCell>
                          <TableCell>{b.grade_point !== null ? String(b.grade_point) : "-"}</TableCell>
                          <TableCell>{b.is_pass === true ? "Yes" : "No"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Create Configuration</CardTitle>
          <CardDescription>
            Creating an active configuration deactivates the previously active one. Published snapshots are never recalculated.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <GradingConfigForm />
        </CardContent>
      </Card>
    </div>
  );
}
