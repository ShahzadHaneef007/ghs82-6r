import { createServiceClient } from "@/lib/supabase/server";
import { createHash } from "crypto";

interface AuthResult {
  success: boolean;
  deviceId?: string;
  error?: string;
}

/**
 * Hash an API key using SHA-256 with the device_id as salt.
 * This avoids storing raw API keys in the database.
 */
function hashApiKey(apiKey: string, deviceId: string): string {
  return createHash("sha256").update(`${deviceId}:${apiKey}`).digest("hex");
}

/**
 * Authenticate a device request using X-Device-ID and X-API-Key headers.
 * Returns the device_id if authentication succeeds.
 */
export async function authenticateSISDevice(
  deviceId: string | null,
  apiKey: string | null,
): Promise<AuthResult> {
  if (!deviceId || !apiKey) {
    return { success: false, error: "Missing device credentials." };
  }

  const supabase = createServiceClient();
  if (!supabase) {
    return { success: false, error: "Server configuration error." };
  }

  const { data: device, error } = await supabase
    .from("sis_devices")
    .select("device_id, api_key_hash, is_active")
    .eq("device_id", deviceId)
    .single();

  if (error || !device) {
    return { success: false, error: "Device not registered." };
  }

  if (!(device as { is_active: boolean }).is_active) {
    return { success: false, error: "Device is not active." };
  }

  const expectedHash = hashApiKey(apiKey, deviceId);
  const actualHash = (device as { api_key_hash: string }).api_key_hash;

  if (expectedHash !== actualHash) {
    return { success: false, error: "Invalid API key." };
  }

  return { success: true, deviceId };
}

/**
 * Extract device credentials from request headers.
 */
export function getSISDeviceCredentials(headers: Headers): {
  deviceId: string | null;
  apiKey: string | null;
} {
  return {
    deviceId: headers.get("x-device-id"),
    apiKey: headers.get("x-api-key"),
  };
}
