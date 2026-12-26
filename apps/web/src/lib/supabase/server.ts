import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@ses-helper/shared";
import { getSupabasePublicEnv } from "./env";

export async function createClient() {
  const env = getSupabasePublicEnv();
  if (!env) {
    throw new Error(
      "Supabase не налаштовано: заповніть NEXT_PUBLIC_SUPABASE_URL та NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY у apps/web/.env.local"
    );
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Виклик із Server Component ігнорується — оновлення сесії виконує src/proxy.ts.
        }
      },
    },
  });
}
