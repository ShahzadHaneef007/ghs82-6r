import { createHash, timingSafeEqual } from "crypto";

/**
 * Extract the bearer token from the Authorization header.
 * Returns the raw token string, or null when missing/malformed.
 */
export function getSISReadToken(headers: Headers): string | null {
  const auth = headers.get("authorization");
  if (!auth || !auth.startsWith("Bearer ")) return null;
  return auth.slice("Bearer ".length).trim();
}

/**
 * Validate the bearer token against the SIS_READ_TOKEN server env var.
 * Never compares against the publishable anon key.
 */
export function validateSISReadToken(token: string | null): boolean {
  const expected = process.env.SIS_READ_TOKEN;
  if (!expected || !token) return false;
  if (expected.length !== token.length) return false;
  return timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(token, "utf8"));
}

/**
 * Build a standardized unauthorized JSON response with no-store caching.
 */
export function unauthorizedResponse(message = "Unauthorized.") {
  return new Response(JSON.stringify({ error: message }), {
    status: 401,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}

/**
 * Build a standardized JSON response with no-store caching.
 */
export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}

/**
 * Wrap a server error so raw database details never reach the tablet.
 */
export function serverErrorResponse(message = "Server configuration error.") {
  return jsonResponse({ error: message }, 500);
}
