import {
  R2StorageProvider,
  SupabaseStorageProvider,
  type StorageProvider,
  type StorageProviderType,
} from "@ses-helper/shared";
import { createClient } from "./server";
import { getActiveStorageProviderType } from "./storage";

/**
 * Серверна фабрика файлового сховища (Server Actions / Route Handlers).
 * Дозволяє передати `providerOverride`, щоб паралельно обслуговувати
 * файли зі старого (`supabase`) і нового (`r2`) провайдерів під час міграції.
 */
export async function createServerStorageProvider(
  providerOverride?: StorageProviderType
): Promise<StorageProvider> {
  const providerType = providerOverride ?? getActiveStorageProviderType();

  if (providerType === "r2") {
    return new R2StorageProvider({
      accountId: process.env.R2_ACCOUNT_ID ?? "",
      accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
      publicBaseUrl: process.env.R2_PUBLIC_BASE_URL,
    });
  }

  const supabase = await createClient();
  return new SupabaseStorageProvider(supabase);
}
