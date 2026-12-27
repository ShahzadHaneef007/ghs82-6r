"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  listExaminationSubjectsForApproval,
  approveMarks,
  returnMarks,
  publishMarks,
  unpublishMarks,
  getMarksWorkflowStatus,
} from "@/app/(dashboard)/actions/marks/crud";
import {
  listPublishableClassSections,
  getPublishedSnapshots,
  publishCalculationResults,
  type PublishableClassSection,
} from "@/app/(dashboard)/actions/results/calculation";

interface ApprovalSubject {
  id: string;
  examination_id: string;
  examination_title: string;
  examination_type: string;
  academic_session_id: string;
  session_name: string | null;
  class_id: string;
  class_name: string | null;
  section_id: string | null;
  section_name: string | null;
  subject_id: string;
  subject_name: string | null;
  maximum_marks: number;
  passing_marks: number;
  mark_status: string;
  submitted_by: string | null;
  submitted_by_name: string | null;
  submitted_at: string | null;
  totalStudents: number;
  marksEntered: number;
  marksPending: number;
}

interface FilterOptions {
  sessions: Array<{ id: string; name: string }>;
  classes: Array<{ id: string; name: string }>;
  sections: Array<{ id: string; name: string; class_id: string }>;
  examinations: Array<{ id: string; title: string; academic_session_id: string }>;
  examinationClasses: Array<{ examination_id: string; class_id: string }>;
}

async function getFilterOptions(): Promise<FilterOptions> {
  const supabase = createClient();
  if (!supabase) {
    return { sessions: [], classes: [], sections: [], examinations: [], examinationClasses: [] };
  }

  const [sessionsRes, classesRes, sectionsRes, examsRes, examClassesRes] = await Promise.all([
    supabase.from("academic_sessions").select("id, name").eq("archived", false).order("name"),
    supabase.from("classes").select("id, name").eq("archived", false).order("name"),
    supabase.from("sections").select("id, name, class_id").eq("archived", false).order("name"),
    supabase.from("examinations").select("id, title, academic_session_id").order("title"),
    supabase.from("examination_classes").select("examination_id, class_id"),
  ]);

  return {
    sessions: ((sessionsRes.data || []) as Array<{ id: string; name: string }>),
    classes: ((classesRes.data || []) as Array<{ id: string; name: string }>),
    sections: ((sectionsRes.data || []) as Array<{ id: string; name: string; class_id: string }>),
    examinations: ((examsRes.data || []) as Array<{ id: string; title: string; academic_session_id: string }>),
    examinationClasses: ((examClassesRes.data || []) as Array<{ examination_id: string; class_id: string }>),
  };
}

export default function ApprovalDashboardPage() {
  const searchParams = useSearchParams();
  const sessionFilter = searchParams.get("session") || "";
  const classFilter = searchParams.get("class") || "";
  const sectionFilter = searchParams.get("section") || "";
  const examinationFilter = searchParams.get("examination") || "";
  const statusFilter = searchParams.get("status") || "";

  const [options, setOptions] = useState<FilterOptions>({
    sessions: [],
    classes: [],
    sections: [],
    examinations: [],
    examinationClasses: [],
  });
  const [subjects, setSubjects] = useState<ApprovalSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [returnDialogId, setReturnDialogId] = useState<string | null>(null);
  const [returnDialogTitle, setReturnDialogTitle] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [approveDialogId, setApproveDialogId] = useState<string | null>(null);
  const [publishDialogId, setPublishDialogId] = useState<string | null>(null);
  const [unpublishDialogId, setUnpublishDialogId] = useState<string | null>(null);
  const [unpublishDialogTitle, setUnpublishDialogTitle] = useState("");
  const [unpublishReason, setUnpublishReason] = useState("");
  const [historyDialogId, setHistoryDialogId] = useState<string | null>(null);
  const [historyDialogTitle, setHistoryDialogTitle] = useState("");
  const [history, setHistory] = useState<Array<{
    from_status: string | null;
    to_status: string;
    changed_by_name: string | null;
    change_reason: string | null;
    changed_at: string;
  }>>([]);
  const [processing, setProcessing] = useState<Set<string>>(new Set());
  const [publishableGroups, setPublishableGroups] = useState<PublishableClassSection[]>([]);
  const [publishedSnapshots, setPublishedSnapshots] = useState<Array<{
    examination_id: string;
    class_id: string;
    section_id: string;
    examination_title?: string;
    class_name?: string;
    section_name?: string;
  }>>([]);
  const [finalPublishGroup, setFinalPublishGroup] = useState<PublishableClassSection | null>(null);

  // Check admin role via server
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    let ignore = false;
    async function checkAdmin() {
      const supabase = createClient();
      if (!supabase) { if (!ignore) setIsAdmin(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { if (!ignore) setIsAdmin(false); return; }
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      if (!ignore) setIsAdmin(profile?.role === "ADMIN");
    }
    checkAdmin();
    return () => { ignore = true; };
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let ignore = false;
    async function load() {
      try {
        const opts = await getFilterOptions();
        if (!ignore) setOptions(opts);

        const { subjects: subjData, error: err } = await listExaminationSubjectsForApproval({
          sessionId: sessionFilter || undefined,
          classId: classFilter || undefined,
          sectionId: sectionFilter || undefined,
          examinationId: examinationFilter || undefined,
          markStatus: statusFilter || undefined,
        });
        if (!ignore) {
          if (err) {
            setError(err);
            setSubjects([]);
          } else {
            setSubjects(subjData || []);
          }
        }

        const { groups: pubGroups, error: pubErr } = await listPublishableClassSections();
        if (!ignore) {
          if (pubErr) {
            setError(pubErr);
          } else {
            setPublishableGroups(pubGroups || []);
          }
        }
        const { snapshots: snaps } = await getPublishedSnapshots({});
        if (!ignore) {
          setPublishedSnapshots(snaps || []);
        }
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Failed to load approval data.");
          setSubjects([]);
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => { ignore = true; };
  }, [sessionFilter, classFilter, sectionFilter, examinationFilter, statusFilter, isAdmin]);

  useEffect(() => {
    if (!historyDialogId) return;
    let ignore = false;
    async function loadHistory() {
      const subjectId = historyDialogId as string;
      const { history: histData, error } = await getMarksWorkflowStatus({ examinationSubjectId: subjectId });
      if (!ignore) {
        if (error) {
          toast.error(error);
        } else {
          setHistory(histData || []);
        }
      }
    }
    loadHistory();
    return () => { ignore = true; };
  }, [historyDialogId]);

  const statusColor = (status: string) => {
    switch (status) {
      case "DRAFT": return "bg-amber-50 text-amber-800 border-amber-200";
      case "SUBMITTED": return "bg-blue-50 text-blue-800 border-blue-200";
      case "RETURNED": return "bg-orange-50 text-orange-800 border-orange-200";
      case "APPROVED": return "bg-green-50 text-green-800 border-green-200";
      case "PUBLISHED": return "bg-purple-50 text-purple-800 border-purple-200";
      default: return "bg-muted text-muted-foreground border-border";
    }
  };

  const queryString = () => {
    return new URLSearchParams({
      session: sessionFilter, class: classFilter, section: sectionFilter, examination: examinationFilter, status: statusFilter,
    }).toString();
  };

  const navigate = (path: string) => {
    window.location.href = path;
  };

  const handleApprove = (id: string) => {
    setApproveDialogId(id);
  };

  const handleReturn = (id: string, title: string) => {
    setReturnDialogId(id);
    setReturnDialogTitle(title);
    setReturnReason("");
  };

  const handlePublish = (id: string) => {
    setPublishDialogId(id);
  };

  const handleConfirmApprove = async () => {
    if (!approveDialogId) return;
    setProcessing((prev) => new Set([...prev, approveDialogId]));
    try {
      const result = await approveMarks({ examinationSubjectId: approveDialogId, approvedBy: "" });
      if (result.success) {
        toast.success("Marks approved.");
        setApproveDialogId(null);
        navigate(window.location.pathname + "?" + queryString());
      } else {
        toast.error(result.error || "Failed to approve marks.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve marks.");
    } finally {
      setProcessing((prev) => { const next = new Set(prev); next.delete(approveDialogId); return next; });
    }
  };

  const handleConfirmReturn = async () => {
    if (!returnDialogId) return;
    if (!returnReason.trim()) {
      toast.error("A correction reason is required.");
      return;
    }
    setProcessing((prev) => new Set([...prev, returnDialogId]));
    try {
      const result = await returnMarks({
        examinationSubjectId: returnDialogId,
        reason: returnReason.trim(),
        returnedBy: "",
      });
      if (result.success) {
        toast.success("Marks returned to teacher.");
        setReturnDialogId(null);
        setReturnReason("");
        navigate(window.location.pathname + "?" + queryString());
      } else {
        toast.error(result.error || "Failed to return marks.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to return marks.");
    } finally {
      setProcessing((prev) => { const next = new Set(prev); next.delete(returnDialogId); return next; });
    }
  };

  const handleConfirmPublish = async () => {
    if (!publishDialogId) return;
    setProcessing((prev) => new Set([...prev, publishDialogId]));
    try {
      const result = await publishMarks({ examinationSubjectId: publishDialogId, publishedBy: "" });
      if (result.success) {
        toast.success("Results published.");
        setPublishDialogId(null);
        navigate(window.location.pathname + "?" + queryString());
      } else {
        toast.error(result.error || "Failed to publish results.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to publish results.");
    } finally {
      setProcessing((prev) => { const next = new Set(prev); next.delete(publishDialogId); return next; });
    }
  };

  const handleUnpublish = (id: string, title: string) => {
    setUnpublishDialogId(id);
    setUnpublishDialogTitle(title);
    setUnpublishReason("");
  };

  const handleConfirmUnpublish = async () => {
    if (!unpublishDialogId) return;
    if (!unpublishReason.trim()) {
      toast.error("A correction reason is required.");
      return;
    }
    setProcessing((prev) => new Set([...prev, unpublishDialogId]));
    try {
      const result = await unpublishMarks({
        examinationSubjectId: unpublishDialogId,
        reason: unpublishReason.trim(),
        unpublishedBy: "",
      });
      if (result.success) {
        toast.success("Marks unpublished and returned to teacher.");
        setUnpublishDialogId(null);
        setUnpublishReason("");
        navigate(window.location.pathname + "?" + queryString());
      } else {
        toast.error(result.error || "Failed to unpublish marks.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to unpublish marks.");
    } finally {
      setProcessing((prev) => { const next = new Set(prev); next.delete(unpublishDialogId); return next; });
    }
  };

  const handleConfirmPublishFinal = async () => {
    if (!finalPublishGroup) return;
    const key = `final:${finalPublishGroup.examination_id}:${finalPublishGroup.class_id}:${finalPublishGroup.section_id}`;
    setProcessing((prev) => new Set([...prev, key]));
    try {
      const result = await publishCalculationResults({
        examination_id: finalPublishGroup.examination_id,
        class_id: finalPublishGroup.class_id,
        section_id: finalPublishGroup.section_id,
        academic_session_id: finalPublishGroup.academic_session_id,
      });
      if (result.success) {
        toast.success("Final results published. Snapshot created.");
        setFinalPublishGroup(null);
        navigate(window.location.pathname + "?" + queryString());
      } else {
        toast.error(result.error || "Failed to publish final results.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to publish final results.");
    } finally {
      setProcessing((prev) => { const next = new Set(prev); next.delete(key); return next; });
    }
  };

  if (isAdmin === null) {
    return (
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Marks Approval</h1>
        </div>
        <div className="flex items-center justify-center p-8">
          <p className="text-sm text-muted-foreground">Loading approval data...</p>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Marks Approval</h1>
        </div>
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          Access restricted to administrators.
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Marks Approval</h1>
        </div>
        <div className="flex items-center justify-center p-8">
          <p className="text-sm text-muted-foreground">Loading approval data...</p>
        </div>
      </div>
    );
  }

  const filteredSections = options.sections.filter(
    (s) => !classFilter || s.class_id === classFilter,
  );

  // Cascade: examinations filtered by selected session
  const filteredExaminations = options.examinations.filter(
    (e) => !sessionFilter || e.academic_session_id === sessionFilter,
  );

  // Cascade: classes filtered by selected session (classes that have an
  // examination in that session) and by examination selection
  const sessionClassIds = new Set(
    options.examinationClasses
      .filter((ec) =>
        !sessionFilter ||
        options.examinations.some(
          (e) => e.id === ec.examination_id && e.academic_session_id === sessionFilter,
        ),
      )
      .map((ec) => ec.class_id),
  );
  const filteredClasses = options.classes.filter(
    (c) => sessionClassIds.size === 0 || sessionClassIds.has(c.id),
  );

  // Sort subjects by status priority (needs review first)
  const statusPriority: Record<string, number> = {
    SUBMITTED: 0,
    RETURNED: 1,
    APPROVED: 2,
    PUBLISHED: 3,
    DRAFT: 4,
  };
  const sortedSubjects = [...subjects].sort((a, b) => {
    const sa = statusPriority[a.mark_status] ?? 99;
    const sb = statusPriority[b.mark_status] ?? 99;
    if (sa !== sb) return sa - sb;
    // secondary sort: examination title, class, section, subject
    const cmp = (x: string | null, y: string | null) =>
      (x || "").localeCompare(y || "");
    if (a.examination_title !== b.examination_title)
      return cmp(a.examination_title, b.examination_title);
    if (a.class_name !== b.class_name) return cmp(a.class_name, b.class_name);
    if (a.section_name !== b.section_name) return cmp(a.section_name, b.section_name);
    return cmp(a.subject_name, b.subject_name);
  });

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Marks Approval Dashboard</h1>
          <p className="text-muted-foreground">
            Review, return, approve, and publish examination marks.
          </p>
        </div>
        <Link href="/examinations">
          <Button variant="outline">Back to Examinations</Button>
        </Link>
      </div>

      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}

      <form method="get" action="/examinations/approval" className="flex flex-col lg:flex-row gap-3 w-full lg:w-auto max-w-4xl">
        <div className="space-y-2">
          <Label htmlFor="session">Session</Label>
          <select id="session" name="session" defaultValue={sessionFilter} className="border-input bg-background rounded-md px-3 py-2 text-sm w-full">
            <option value="">All Sessions</option>
            {options.sessions.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="class">Class</Label>
          <select id="class" name="class" defaultValue={classFilter} className="border-input bg-background rounded-md px-3 py-2 text-sm w-full">
            <option value="">All Classes</option>
            {filteredClasses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="section">Section</Label>
          <select id="section" name="section" defaultValue={sectionFilter} className="border-input bg-background rounded-md px-3 py-2 text-sm w-full">
            <option value="">All Sections</option>
            {filteredSections.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="examination">Examination</Label>
          <select id="examination" name="examination" defaultValue={examinationFilter} className="border-input bg-background rounded-md px-3 py-2 text-sm w-full">
            <option value="">All Examinations</option>
            {filteredExaminations.map((e) => (
              <option key={e.id} value={e.id}>{e.title}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="status">Mark Status</Label>
          <select id="status" name="status" defaultValue={statusFilter} className="border-input bg-background rounded-md px-3 py-2 text-sm w-full">
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="RETURNED">Returned</option>
            <option value="APPROVED">Approved</option>
            <option value="PUBLISHED">Published</option>
          </select>
        </div>
        <Button type="submit">Filter</Button>
        <Button type="button" variant="outline" onClick={() => {
          navigate("/examinations/approval");
        }}>Clear</Button>
      </form>

      {publishableGroups.filter(
        (g) =>
          (!sessionFilter || g.academic_session_id === sessionFilter) &&
          (!classFilter || g.class_id === classFilter) &&
          (!sectionFilter || g.section_id === sectionFilter) &&
          (!examinationFilter || g.examination_id === examinationFilter),
      ).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Publish Final Results</CardTitle>
            <CardDescription>
              All subjects are published. Publishing creates the final result snapshot (totals, grades, ranks) for the class-section.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {publishableGroups
                .filter(
                  (g) =>
                    (!sessionFilter || g.academic_session_id === sessionFilter) &&
                    (!classFilter || g.class_id === classFilter) &&
                    (!sectionFilter || g.section_id === sectionFilter) &&
                    (!examinationFilter || g.examination_id === examinationFilter),
                )
                .map((g) => {
                  const key = `final:${g.examination_id}:${g.class_id}:${g.section_id}`;
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between rounded-md border border-border p-3"
                    >
                      <div className="text-sm">
                        <span className="font-medium">{g.examination_title || "Examination"}</span>
                        <span className="text-muted-foreground">
                          {" "}• {g.class_name || "-"} • {g.section_name || "-"} • {g.subject_count} subject(s)
                        </span>
                      </div>
                      <Button
                        size="sm"
                        disabled={processing.has(key)}
                        onClick={() => setFinalPublishGroup(g)}
                      >
                        {processing.has(key) ? "Publishing..." : "Publish Final Results"}
                      </Button>
                    </div>
                  );
                })}
            </div>
          </CardContent>
        </Card>
      )}

      {publishedSnapshots.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Published Final Results (Unpublish)</CardTitle>
            <CardDescription>
              Delete a final result snapshot to re-publish with updated calculations.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {publishedSnapshots.map((s) => (
              <div key={`${s.examination_id}:${s.class_id}:${s.section_id}`} className="flex items-center justify-between border rounded p-2">
                <span className="text-sm">
                  {s.examination_title || s.examination_id} • {s.class_name || s.class_id} • {s.section_name || s.section_id}
                </span>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={async () => {
                    if (!confirm("Unpublish final results for this class-section?")) return;
                    const key = `${s.examination_id}:${s.class_id}:${s.section_id}`;
                    setProcessing((prev) => new Set([...prev, key]));
                    const { unpublishFinalResults } = await import("@/app/(dashboard)/actions/results/calculation");
                    const res = await unpublishFinalResults({
                      examination_id: s.examination_id,
                      class_id: s.class_id,
                      section_id: s.section_id,
                    });
                    setProcessing((prev) => { const n = new Set(prev); n.delete(key); return n; });
                    if (res.success) {
                      toast.success("Unpublished.");
                      window.location.reload();
                    } else {
                      toast.error(res.error || "Unpublish failed.");
                    }
                  }}
                  disabled={processing.has(`${s.examination_id}:${s.class_id}:${s.section_id}`)}
                >
                  Unpublish
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Subjects Requiring Review</CardTitle>
          <CardDescription>
            {sortedSubjects.length} subject(s) found
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sortedSubjects.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              <p>No examination subjects match the current filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-24">Examination</TableHead>
                    <TableHead className="w-16">Session</TableHead>
                    <TableHead>Class • Section • Subject</TableHead>
                    <TableHead className="w-20">Max Marks</TableHead>
                    <TableHead className="w-20">Status</TableHead>
                    <TableHead className="w-24">Progress</TableHead>
                    <TableHead className="w-20">Submitted</TableHead>
                    <TableHead className="w-24">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedSubjects.map((s) => (
                    <TableRow key={s.id} className="border-b border-border">
                      <TableCell className="font-medium">{s.examination_title}</TableCell>
                      <TableCell>{s.session_name || "-"}</TableCell>
                      <TableCell>
                        <div className="text-sm">{s.class_name || "-"}</div>
                        <div className="text-xs text-muted-foreground">{s.section_name || "-"}</div>
                        <div className="text-xs text-muted-foreground">{s.subject_name || "-"}</div>
                      </TableCell>
                      <TableCell className="text-right">{s.maximum_marks}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={statusColor(s.mark_status)}>
                          {s.mark_status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className="text-sm font-medium">{s.marksEntered}/{s.totalStudents}</span>
                        <br />
                        <span className="text-[10px] text-muted-foreground block">
                          {s.totalStudents > 0 ? Math.round((s.marksEntered / s.totalStudents) * 100) : 0}%
                        </span>
                      </TableCell>
                      <TableCell>
                        {s.submitted_at ? (
                          <>
                            <div className="text-sm">{new Date(s.submitted_at).toLocaleDateString()}</div>
                            <div className="text-xs text-muted-foreground">{s.submitted_by_name || "-"}</div>
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                       <TableCell>
                         <div className="flex items-center gap-1 flex-wrap">
                           <Link href={`/marks/entry/${s.id}?from=approval`}>
                             <Button size="sm" variant="outline">
                               View Marks
                             </Button>
                           </Link>
                            {s.mark_status === "SUBMITTED" && (
                             <>
                               <Button
                                 size="sm"
                                 onClick={async () => {
                                   setProcessing((prev) => new Set([...prev, s.id]));
                                   try {
                                     const approveRes = await approveMarks({ examinationSubjectId: s.id, approvedBy: "" });
                                     if (!approveRes.success) { toast.error(approveRes.error || "Approve failed."); return; }
                                     const publishRes = await publishMarks({ examinationSubjectId: s.id, publishedBy: "" });
                                     if (publishRes.success) { toast.success("Approved and published."); window.location.reload(); }
                                     else { toast.error(publishRes.error || "Publish failed."); }
                                   } catch (err) {
                                     toast.error(err instanceof Error ? err.message : "Failed.");
                                   } finally {
                                     setProcessing((prev) => { const n = new Set(prev); n.delete(s.id); return n; });
                                   }
                                 }}
                                 disabled={processing.has(s.id)}
                                 className={processing.has(s.id) ? "opacity-50" : ""}
                               >
                                 {processing.has(s.id) ? "Processing..." : "Approve & Publish"}
                               </Button>
                               <Button
                                 size="sm"
                                 variant="outline"
                                 onClick={() => handleReturn(s.id, s.examination_title + ' &bull; ' + s.subject_name)}
                                 disabled={processing.has(s.id)}
                                 className={processing.has(s.id) ? "opacity-50" : ""}
                               >
                                 Return
                               </Button>
                             </>
                           )}
                           {s.mark_status === "RETURNED" && (
                             <>
                               <span className="text-xs text-muted-foreground">
                                 Awaiting teacher correction
                               </span>
                               <Button
                                 size="sm"
                                 variant="destructive"
                                 onClick={async () => {
                                   if (!confirm("Delete this examination subject and its marks?")) return;
                                   setProcessing((prev) => new Set(prev).add(s.id));
                                   const { deleteExaminationSubject } = await import("@/app/(dashboard)/actions/examinations/crud");
                                   const res = await deleteExaminationSubject(s.id);
                                   setProcessing((prev) => { const n = new Set(prev); n.delete(s.id); return n; });
                                   if (res.success) {
                                     toast.success("Deleted.");
                                     window.location.reload();
                                   } else {
                                     toast.error(res.error || "Delete failed.");
                                   }
                                 }}
                                 disabled={processing.has(s.id)}
                               >
                                 Delete
                               </Button>
                             </>
                           )}
                          {s.mark_status === "APPROVED" && (
                            <Button
                              size="sm"
                              onClick={() => handlePublish(s.id)}
                              disabled={processing.has(s.id)}
                                className={processing.has(s.id) ? "opacity-50" : ""}
                            >
                              Publish
                            </Button>
                          )}
                          {s.mark_status === "PUBLISHED" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handleUnpublish(
                                  s.id,
                                  s.examination_title + " &bull; " + s.subject_name,
                                )
                              }
                              disabled={processing.has(s.id)}
                              className={processing.has(s.id) ? "opacity-50" : ""}
                            >
                              Unpublish
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setHistoryDialogId(s.id);
                              setHistoryDialogTitle(s.examination_title + ' &bull; ' + s.subject_name);
                            }}
                          >
                            History
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Return Dialog */}
      <Dialog open={returnDialogId !== null} onOpenChange={(open) => { if (!open) setReturnDialogId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Return Marks for Correction</DialogTitle>
            <DialogDescription>Return &ldquo;{returnDialogTitle}&rdquo; to the teacher. A correction reason is required.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Label>Correction Reason</Label>
            <Textarea
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Explain what needs to be corrected..."
              className="min-h-[100px]"
            />
          </div>
          <DialogFooter>
            <Button onClick={() => setReturnDialogId(null)}>Cancel</Button>
            <Button onClick={handleConfirmReturn} disabled={!returnReason.trim() || processing.has(returnDialogId || "")}>
              {processing.has(returnDialogId || "") ? "Returning..." : "Return Marks"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Approve Dialog */}
      <Dialog open={approveDialogId !== null} onOpenChange={(open) => { if (!open) setApproveDialogId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Marks</DialogTitle>
            <DialogDescription>Approve the submitted marks for this examination subject.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setApproveDialogId(null)}>Cancel</Button>
            <Button onClick={handleConfirmApprove} disabled={processing.has(approveDialogId || "")} className="bg-green-600 hover:bg-green-700">
              {processing.has(approveDialogId || "") ? "Approving..." : "Approve Marks"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Publish Dialog */}
      <Dialog open={publishDialogId !== null} onOpenChange={(open) => { if (!open) setPublishDialogId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publish Results</DialogTitle>
            <DialogDescription>Publish the approved results. Published results are visible to students and parents.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setPublishDialogId(null)}>Cancel</Button>
            <Button onClick={handleConfirmPublish} disabled={processing.has(publishDialogId || "")} className="bg-purple-600 hover:bg-purple-700">
              {processing.has(publishDialogId || "") ? "Publishing..." : "Publish Results"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unpublish Marks Dialog */}
      <Dialog open={unpublishDialogId !== null} onOpenChange={(open) => { if (!open) setUnpublishDialogId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Unpublish Marks</DialogTitle>
            <DialogDescription>
              Unpublish &ldquo;{unpublishDialogTitle}&rdquo; and return it to the teacher for correction.
              A correction reason is required. This will also remove any published final result snapshot for this class-section, so final results must be republished after correction.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="unpublish-reason">Correction Reason</Label>
            <Textarea
              id="unpublish-reason"
              value={unpublishReason}
              onChange={(e) => setUnpublishReason(e.target.value)}
              placeholder="Explain why the marks are being unpublished..."
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button onClick={() => { setUnpublishDialogId(null); setUnpublishReason(""); }}>Cancel</Button>
            <Button onClick={handleConfirmUnpublish} disabled={!unpublishReason.trim() || processing.has(unpublishDialogId || "")} className="bg-orange-600 hover:bg-orange-700">
              {processing.has(unpublishDialogId || "") ? "Unpublishing..." : "Unpublish Marks"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={finalPublishGroup !== null} onOpenChange={(open) => { if (!open) setFinalPublishGroup(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publish Final Results</DialogTitle>
            <DialogDescription>
              Create the final immutable result snapshot for {finalPublishGroup?.examination_title || "this examination"} • {finalPublishGroup?.class_name || "-"} • {finalPublishGroup?.section_name || "-"}.
              Totals, grades, and ranks are calculated on the server. This cannot be undone silently.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setFinalPublishGroup(null)}>Cancel</Button>
            <Button
              onClick={handleConfirmPublishFinal}
              disabled={finalPublishGroup ? processing.has(`final:${finalPublishGroup.examination_id}:${finalPublishGroup.class_id}:${finalPublishGroup.section_id}`) : true}
              className="bg-purple-600 hover:bg-purple-700"
            >
              {finalPublishGroup && processing.has(`final:${finalPublishGroup.examination_id}:${finalPublishGroup.class_id}:${finalPublishGroup.section_id}`) ? "Publishing..." : "Publish Final Results"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History Dialog */}
      <Dialog open={historyDialogId !== null} onOpenChange={(open) => { if (!open) setHistoryDialogId(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Workflow History</DialogTitle>
            <DialogDescription>{historyDialogTitle}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 max-h-64 overflow-y-auto">
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">No workflow history available.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>From</TableHead>
                    <TableHead>To</TableHead>
                    <TableHead>Changed By</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.map((h) => (
                    <TableRow key={h.changed_at + h.to_status} className="border-b border-border">
                      <TableCell className="text-xs">{h.from_status || "-"}</TableCell>
                      <TableCell className="text-xs font-medium">{h.to_status}</TableCell>
                      <TableCell className="text-xs">{h.changed_by_name || "-"}</TableCell>
                      <TableCell className="text-xs">{h.change_reason || "-"}</TableCell>
                      <TableCell className="text-xs">{new Date(h.changed_at).toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
          <DialogFooter>
            <Button onClick={() => setHistoryDialogId(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
