import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

interface SISDeviceRegisterBody {
  device_id: string;
  device_name: string;
  api_key: string;
}

export async function POST(req: Request) {
  try {
    const body: SISDeviceRegisterBody = await req.json();

    if (!body.device_id || !body.device_name || !body.api_key) {
      return NextResponse.json(
        { error: "Missing required fields: device_id, device_name, api_key" },
        { status: 400 },
      );
    }

    if (body.api_key.length < 16) {
      return NextResponse.json(
        { error: "API key must be at least 16 characters." },
        { status: 400 },
      );
    }

    const supabase = createServiceClient();
    if (!supabase) {
      return NextResponse.json({ error: "Server configuration error." }, { status: 500 });
    }

    const { createHash } = await import("crypto");
    const apiKeyHash = createHash("sha256").update(`${body.device_id}:${body.api_key}`).digest("hex");

    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from("sis_devices")
      .upsert(
        {
          device_id: body.device_id,
          device_name: body.device_name,
          api_key_hash: apiKeyHash,
          is_active: true,
          updated_at: now,
        },
        {
          onConflict: "device_id",
        },
      )
      .select("device_id, device_name, is_active, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      device: {
        device_id: data.device_id,
        device_name: data.device_name,
        is_active: data.is_active,
        created_at: data.created_at,
      },
      message: "Device registered successfully. Store your API key securely.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to register device." },
      { status: 500 },
    );
  }
}
