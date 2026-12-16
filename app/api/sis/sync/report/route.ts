import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { authenticateSISDevice, getSISDeviceCredentials } from "@/lib/auth/sis/device-auth";

interface SISSyncReportBody {
  device_id: string;
  operation_type: "ATTENDANCE" | "RESULT";
  academic_session_id: string;
  class_id: string;
  section_id?: string | null;
  examination_id?: string | null;
  subject_id?: string | null;
  record_id: string;
  sync_status: "PENDING" | "SUCCESS" | "FAILED" | "SKIPPED";
  error_message?: string | null;
}

export async function POST(req: Request) {
  try {
    const credentials = getSISDeviceCredentials(req.headers);
    const auth = await authenticateSISDevice(credentials.deviceId, credentials.apiKey);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: 401 });
    }

    const body: SISSyncReportBody = await req.json();

    // Validate required fields
    if (
      !body.device_id ||
      !body.operation_type ||
      !body.academic_session_id ||
      !body.class_id ||
      !body.record_id ||
      !body.sync_status
    ) {
      return NextResponse.json(
        { error: "Missing required fields." },
        { status: 400 },
      );
    }

    // Ensure the device_id in the body matches the authenticated device
    if (body.device_id !== credentials.deviceId) {
      return NextResponse.json(
        { error: "Device ID mismatch." },
        { status: 403 },
      );
    }

    const supabase = createServiceClient();
    if (!supabase) {
      return NextResponse.json({ error: "Server configuration error." }, { status: 500 });
    }

    const now = new Date().toISOString();
    const syncedAt =
      body.sync_status === "SUCCESS" || body.sync_status === "FAILED" ? now : null;

    const { data, error } = await supabase
      .from("sis_sync_logs")
      .upsert(
        {
          device_id: body.device_id,
          operation_type: body.operation_type,
          academic_session_id: body.academic_session_id,
          class_id: body.class_id,
          section_id: body.section_id || null,
          examination_id: body.examination_id || null,
          subject_id: body.subject_id || null,
          record_id: body.record_id,
          sync_status: body.sync_status,
          error_message: body.error_message || null,
          synced_at: syncedAt,
          updated_at: now,
        },
        {
          onConflict: "device_id, operation_type, record_id",
        },
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      sync_log: {
        id: data.id,
        record_id: data.record_id,
        sync_status: data.sync_status,
        synced_at: data.synced_at,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to report synchronization result." },
      { status: 500 },
    );
  }
}
