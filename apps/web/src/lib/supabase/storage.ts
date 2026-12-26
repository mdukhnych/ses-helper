import {
  R2StorageProvider,
  SupabaseStorageProvider,
  type StorageProvider,
  type StorageProviderType,
} from "@ses-helper/shared";
import { createClient } from "./client";

export function getActiveStorageProviderType(): StorageProviderType {
  const configured = process.env.NEXT_PUBLIC_STORAGE_PROVIDER?.trim().toLowerCase();
  return configured === "r2" ? "r2" : "supabase";
}

/**
 * Фабрика файлового сховища для Web.
 * Старт: Supabase Storage. При переїзді на Cloudflare R2 перемикається через STORAGE_PROVIDER=r2.
 */
export function createWebStorageProvider(): StorageProvider {
  const activeType = getActiveStorageProviderType();

  if (activeType === "r2") {
    return new R2StorageProvider({
      accountId: "",
      accessKeyId: "",
      secretAccessKey: "",
    });
  }

  return new SupabaseStorageProvider(createClient());
}
