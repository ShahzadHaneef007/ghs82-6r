import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = createServiceClient();

    // A lightweight connectivity check that does not expose credentials.
    const { error } = await supabase.from("_health_check").select("id").limit(1);

    // If the table doesn't exist, Supabase still responds (PGRST116), which
    // confirms the service client can reach the database.
    if (error && !error.message.includes("PGRST116")) {
      return NextResponse.json(
        { status: "error", message: "Supabase connection failed" },
        { status: 502 }
      );
    }

    return NextResponse.json({ status: "ok", message: "Supabase reachable" });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Supabase connection failed" },
      { status: 502 }
    );
  }
}
