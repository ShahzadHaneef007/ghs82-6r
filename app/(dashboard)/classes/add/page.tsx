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
import { createClass } from "@/app/(dashboard)/actions/classes/crud";
import { toast } from "sonner";

export default function AddClassPage() {
  const [name, setName] = useState("");
  const [sortOrder, setSortOrder] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Please enter a class name.");
      return;
    }

    setLoading(true);

    const result = await createClass({
      name,
      sort_order: sortOrder ? parseInt(sortOrder, 10) : 0,
    });

    setLoading(false);

    if (!result.success) {
      setError(result.error || "Failed to create class.");
      toast.error(result.error || "Failed to create class.");
      return;
    }

    toast.success("Class created.");
    router.push("/classes");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Add Class</h1>
          <p className="text-muted-foreground">
            Create a new school class.
          </p>
        </div>
        <Link href="/classes">
          <Button variant="outline">Back to list</Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New Class</CardTitle>
          <CardDescription>
            Fill in the class details.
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
              <Label htmlFor="name">Class Name</Label>
              <Input
                id="name"
                placeholder="e.g. Grade 5"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={loading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sort_order">Sort Order (optional)</Label>
              <Input
                id="sort_order"
                type="number"
                placeholder="0"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">
                Controls display order of classes.
              </p>
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating class...
                </>
              ) : (
                "Create Class"
              )}
            </Button>
          </form>
        </CardContent>
        <CardFooter>
          <p className="text-sm text-muted-foreground">
            Classes can be archived instead of deleted to preserve historical
            records.
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
