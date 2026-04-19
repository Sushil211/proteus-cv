"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null | undefined;

function getSupabaseBrowserKey() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function isSupabaseAuthEnabled() {
  return process.env.NEXT_PUBLIC_ENABLE_SUPABASE_AUTH === "true";
}

export function isSupabaseConfigured() {
  return Boolean(
    isSupabaseAuthEnabled() && process.env.NEXT_PUBLIC_SUPABASE_URL && getSupabaseBrowserKey(),
  );
}

export function getSupabaseBrowserClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!browserClient) {
    browserClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      getSupabaseBrowserKey()!,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      },
    );
  }
  return browserClient;
}

export async function getAccessToken() {
  const client = getSupabaseBrowserClient();
  if (!client) {
    return null;
  }
  const {
    data: { session },
  } = await client.auth.getSession();
  return session?.access_token ?? null;
}
