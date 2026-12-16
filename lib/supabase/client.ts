import { createBrowserClient, isBrowser } from "@supabase/ssr";

export function createClient() {
  if (!isBrowser()) {
    throw new Error("createClient is for browser use only");
  }

  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
