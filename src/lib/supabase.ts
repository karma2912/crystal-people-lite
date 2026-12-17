import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getServerEnv } from "@/lib/env";

let client: SupabaseClient | undefined;

/**
 * Server-only Supabase client using the sb_secret_ key. It bypasses RLS, so
 * every query must scope access itself (e.g. by the session user id).
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!client) {
    const { SUPABASE_URL, SUPABASE_SECRET_KEY } = getServerEnv();
    client = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return client;
}
