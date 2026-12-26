import { createClient } from "@supabase/supabase-js";
import type { Database } from "@ses-helper/shared";
import { getSupabasePublicEnv, getSupabaseSecretKey } from "./env";

/**
 * Серверний адміністративний клієнт Supabase (з SUPABASE_SECRET_KEY).
 * Використовується ВИКЛЮЧНО у захищених Server Actions після перевірки `requireAdmin()`.
 * Ніколи не імпортуйте цей файл у Client Components.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createAdminClient дозволено викликати лише на сервері.");
  }

  const publicEnv = getSupabasePublicEnv();
  const secretKey = getSupabaseSecretKey();

  if (!publicEnv || !secretKey) {
    throw new Error(
      "Не налаштовано SUPABASE_SECRET_KEY у apps/web/.env.local (Project Settings -> API Keys -> Secret keys)."
    );
  }

  return createClient<Database>(publicEnv.url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
