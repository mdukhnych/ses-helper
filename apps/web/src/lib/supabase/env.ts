export interface SupabasePublicEnv {
  url: string;
  publishableKey: string;
}

/**
 * Повертає публічні параметри Supabase або null, якщо .env.local ще не заповнено.
 */
export function getSupabasePublicEnv(): SupabasePublicEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) {
    return null;
  }

  return { url, publishableKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicEnv() !== null;
}

/**
 * Повертає серверний Secret Key Supabase (лише на сервері, ніколи не в браузері).
 */
export function getSupabaseSecretKey(): string | null {
  if (typeof window !== "undefined") {
    throw new Error("SUPABASE_SECRET_KEY не може використовуватись у браузері.");
  }

  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  return secretKey || null;
}

export function isSupabaseAdminConfigured(): boolean {
  return isSupabaseConfigured() && getSupabaseSecretKey() !== null;
}

export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return (configured || "http://localhost:3000").replace(/\/+$/, "");
}
