import type {
  SignedUrlOptions,
  StorageProviderType,
  UploadFileInput,
  UploadFileResult,
} from '../types/storage';

/**
 * Єдиний контракт для роботи з файлами в SES-helper (Web і Android).
 * Бізнес-логіка та UI звертаються лише до цього інтерфейсу, не прив'язуючись
 * напряму до конкретного SDK (Supabase Storage чи Cloudflare R2).
 */
export interface StorageProvider {
  readonly type: StorageProviderType;

  upload(input: UploadFileInput): Promise<UploadFileResult>;

  getSignedUrl(
    bucket: string,
    key: string,
    options?: SignedUrlOptions
  ): Promise<string>;

  getPublicUrl(bucket: string, key: string): string;

  delete(bucket: string, key: string): Promise<void>;
}
