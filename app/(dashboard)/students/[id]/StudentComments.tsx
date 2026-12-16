"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  addStudentComment,
  deleteStudentComment,
} from "@/app/(dashboard)/actions/students/crud";

export interface StudentComment {
  id: string;
  comment: string;
  created_at: string;
  created_by: string | null;
  created_by_name: string | null;
}

interface StudentCommentsProps {
  studentId: string;
  comments: StudentComment[];
}

export function StudentComments({ studentId, comments }: StudentCommentsProps) {
  const router = useRouter();
  const [commentText, setCommentText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleAdd() {
    if (!commentText.trim()) {
      setError("Comment cannot be empty.");
      return;
    }
    setSaving(true);
    setError(null);
    const result = await addStudentComment(studentId, commentText);
    setSaving(false);
    if (!result.success) {
      setError(result.error || "Failed to add comment.");
      return;
    }
    setCommentText("");
    router.refresh();
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this comment?")) return;
    const result = await deleteStudentComment(id);
    if (!result.success) {
      alert(result.error || "Failed to delete comment.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Student Comments</CardTitle>
        </CardHeader>
        <CardContent>
          {comments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No comments yet.</p>
          ) : (
            <ul className="space-y-3">
              {comments.map((comment) => (
                <li key={comment.id} className="border rounded-md p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p>{comment.comment}</p>
                      <p className="text-xs text-muted-foreground">
                        {comment.created_by_name || comment.created_by || "Unknown"}
                        {" • "}
                        {new Date(comment.created_at).toLocaleString()}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => handleDelete(comment.id)}
                      aria-label="Delete comment"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <div className="space-y-2">
        <textarea
          value={commentText}
          onChange={(e) => setCommentText(e.target.value)}
          placeholder="Write a comment about this student..."
          rows={4}
          className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="button" onClick={handleAdd} disabled={saving}>
          Save Comment
        </Button>
      </div>
    </div>
  );
}
