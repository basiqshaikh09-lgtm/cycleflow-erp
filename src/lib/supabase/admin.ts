import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// This client uses the service role key and can bypass RLS entirely.
// NEVER import this file in any "use client" component — server-side only.
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}