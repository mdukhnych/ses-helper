import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@ses-helper/shared";
import { getSupabasePublicEnv } from "./env";

export function createClient() {
  const env = getSupabasePublicEnv();
  if (!env) {
    throw new Error(
      "Supabase не налаштовано: заповніть NEXT_PUBLIC_SUPABASE_URL та NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY у apps/web/.env.local"
    );
  }

  return createBrowserClient<Database>(env.url, env.publishableKey);
}
