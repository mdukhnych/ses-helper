export interface SupabasePublicEnv {
  url: string;
  publishableKey: string;
}

/**
 * Повертає публічні параметри Supabase або null, якщо .env.local ще не заповнено.
 * Дозволяє порожньому каркасу запускатись і збиратись до підключення проєкту Supabase.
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
