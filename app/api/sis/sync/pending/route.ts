import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { authenticateSISDevice, getSISDeviceCredentials } from "@/lib/auth/sis/device-auth";

export async function GET(req: Request) {
  try {
    const credentials = getSISDeviceCredentials(req.headers);
    const auth = await authenticateSISDevice(credentials.deviceId, credentials.apiKey);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const operationType = searchParams.get("operation_type");
    const sessionId = searchParams.get("session_id");
    const classId = searchParams.get("class_id");
    const sectionId = searchParams.get("section_id");
    const limit = searchParams.get("limit");

    const supabase = createServiceClient();
    if (!supabase) {
      return NextResponse.json({ error: "Server configuration error." }, { status: 500 });
    }

    let query = supabase
      .from("sis_sync_logs")
      .select(
        `
        id,
        device_id,
        operation_type,
        academic_session_id,
        class_id,
        section_id,
        examination_id,
        subject_id,
        record_id,
        sync_status,
        error_message,
        synced_at,
        created_at,
        updated_at
      `,
      )
      .eq("device_id", credentials.deviceId)
      .eq("sync_status", "PENDING")
      .order("created_at", { ascending: true });

    if (operationType) {
      query = query.eq("operation_type", operationType);
    }
    if (sessionId) {
      query = query.eq("academic_session_id", sessionId);
    }
    if (classId) {
      query = query.eq("class_id", classId);
    }
    if (sectionId) {
      query = query.eq("section_id", sectionId);
    }

    const limitNum = limit ? parseInt(limit, 10) : 100;
    query = query.limit(limitNum);

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      device_id: credentials.deviceId,
      total: (data || []).length,
      sync_logs: data || [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to retrieve pending synchronization records." },
      { status: 500 },
    );
  }
}
