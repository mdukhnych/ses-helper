import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  SupabaseStorageProvider,
  type Database,
  type StorageProvider,
  type StorageProviderType,
} from "@ses-helper/shared";

export interface SupabaseMobileEnv {
  url: string;
  publishableKey: string;
}

export function getSupabaseMobileEnv(): SupabaseMobileEnv | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) {
    return null;
  }

  return { url, publishableKey };
}

export function isSupabaseMobileConfigured(): boolean {
  return getSupabaseMobileEnv() !== null;
}

export function getActiveMobileStorageProviderType(): StorageProviderType {
  const configured = process.env.EXPO_PUBLIC_STORAGE_PROVIDER?.trim().toLowerCase();
  return configured === "r2" ? "r2" : "supabase";
}

let cachedClient: SupabaseClient<Database> | null = null;

/**
 * Ледача ініціалізація Supabase клієнта для Android/React Native.
 * Дозволяє запускати порожній каркас до заповнення apps/mobile/.env.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (cachedClient) {
    return cachedClient;
  }

  const env = getSupabaseMobileEnv();
  if (!env) {
    throw new Error(
      "Supabase не налаштовано: заповніть EXPO_PUBLIC_SUPABASE_URL та EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY у apps/mobile/.env"
    );
  }

  cachedClient = createClient<Database>(env.url, env.publishableKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  return cachedClient;
}

export function createMobileStorageProvider(): StorageProvider {
  return new SupabaseStorageProvider(getSupabaseClient());
}
