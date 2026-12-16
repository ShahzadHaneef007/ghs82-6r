import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { authenticateSISDevice, getSISDeviceCredentials } from "@/lib/auth/sis/device-auth";

interface SISExaminationOption {
  value: string;
  label: string;
}

export async function GET(req: Request) {
  try {
    const credentials = getSISDeviceCredentials(req.headers);
    const auth = await authenticateSISDevice(credentials.deviceId, credentials.apiKey);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("session_id");

    const supabase = createServiceClient();
    if (!supabase) {
      return NextResponse.json({ error: "Server configuration error." }, { status: 500 });
    }

    let query = supabase
      .from("examinations")
      .select("id, title, examination_type, status")
      .order("title");

    if (sessionId) {
      query = query.eq("academic_session_id", sessionId);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const examinations: SISExaminationOption[] = ((data || []) as {
      id: string;
      title: string;
    }[]).map((e) => ({ value: e.id, label: e.title }));

    return NextResponse.json({ device_id: credentials.deviceId, examinations });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to retrieve examinations." },
      { status: 500 },
    );
  }
}
