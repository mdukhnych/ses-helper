/**
 * Підтримувані провайдери файлового сховища.
 * Старт: 'supabase'. Для міграції важких файлів підготовлено 'r2' (Cloudflare R2).
 */
export type StorageProviderType = 'supabase' | 'r2';

/**
 * Метадані збереженого файлу в БД.
 * Замість жорстких URL зберігаємо provider + bucket + key,
 * щоб безпечно підтримувати паралельну роботу та міграцію між Supabase і R2.
 */
export interface StoredFileMeta {
  id: string;
  storageProvider: StorageProviderType;
  storageBucket: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface UploadFileInput {
  bucket: string;
  key: string;
  body: Blob | ArrayBuffer | Uint8Array;
  contentType: string;
  upsert?: boolean;
}

export interface UploadFileResult {
  provider: StorageProviderType;
  bucket: string;
  key: string;
}

export interface SignedUrlOptions {
  /** Тривалість життя підписаного посилання у секундах (за замовчуванням 3600). */
  expiresInSeconds?: number;
  /** Опціональне ім'я файлу для Content-Disposition (завантаження). */
  downloadFileName?: string;
}
