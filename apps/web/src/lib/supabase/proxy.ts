import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@ses-helper/shared";
import { getSupabasePublicEnv } from "./env";

/**
 * Оновлює Auth-сесію Supabase на сервері (Next.js 16 Proxy).
 * Використовує `getClaims()` для криптографічної перевірки JWT-підпису
 * і передає cache-headers, щоб CDN не кешував приватні сесії.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const env = getSupabasePublicEnv();
  if (!env) {
    // Поки .env.local не налаштований, пропускаємо перевірку сесії в порожньому каркасі.
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
        Object.entries(headers).forEach(([key, value]) => {
          supabaseResponse.headers.set(key, value);
        });
      },
    },
  });

  // Важливо не вставляти зайву логіку між createServerClient і getClaims().
  await supabase.auth.getClaims();

  return supabaseResponse;
}
