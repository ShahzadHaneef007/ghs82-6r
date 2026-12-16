"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { createSubject } from "@/app/(dashboard)/actions/subjects/crud";
import { toast } from "sonner";

export default function AddSubjectPage() {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Please enter a subject name.");
      return;
    }
    if (!code.trim()) {
      setError("Please enter a subject code.");
      return;
    }

    setLoading(true);

    const result = await createSubject({
      name,
      code: code.toUpperCase(),
    });

    setLoading(false);

    if (!result.success) {
      setError(result.error || "Failed to create subject.");
      toast.error(result.error || "Failed to create subject.");
      return;
    }

    toast.success("Subject created.");
    router.push("/subjects");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Add Subject</h1>
          <p className="text-muted-foreground">
            Create a new academic subject.
          </p>
        </div>
        <Link href="/subjects">
          <Button variant="outline">Back to list</Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New Subject</CardTitle>
          <CardDescription>
            Fill in the subject details.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="mb-4 p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Subject Name</Label>
              <Input
                id="name"
                placeholder="e.g. Mathematics"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={loading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="code">Subject Code</Label>
              <Input
                id="code"
                placeholder="e.g. MATH"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">
                Short unique code for the subject.
              </p>
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating subject...
                </>
              ) : (
                "Create Subject"
              )}
            </Button>
          </form>
        </CardContent>
        <CardFooter>
          <p className="text-sm text-muted-foreground">
            Subjects can be archived instead of deleted to preserve historical
            records.
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
