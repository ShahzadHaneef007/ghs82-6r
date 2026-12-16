import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { authenticateSISDevice, getSISDeviceCredentials } from "@/lib/auth/sis/device-auth";

interface SISClassOption {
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

    const supabase = createServiceClient();
    if (!supabase) {
      return NextResponse.json({ error: "Server configuration error." }, { status: 500 });
    }

    const { data, error } = await supabase
      .from("classes")
      .select("id, name")
      .eq("archived", false)
      .order("name");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const classes: SISClassOption[] = ((data || []) as { id: string; name: string }[]).map(
      (c) => ({ value: c.id, label: c.name }),
    );

    return NextResponse.json({ device_id: credentials.deviceId, classes });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to retrieve classes." },
      { status: 500 },
    );
  }
}
