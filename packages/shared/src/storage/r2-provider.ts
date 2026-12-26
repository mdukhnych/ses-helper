import type {
  SignedUrlOptions,
  UploadFileInput,
  UploadFileResult,
} from '../types/storage';
import type { StorageProvider } from './provider';

export interface R2StorageConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
}

/**
 * Заготовка адаптера для Cloudflare R2 (S3-сумісне сховище з $0 egress і 10 ГБ free).
 * Коли виникне потреба перенести файли з Supabase Storage:
 * 1. Встановити `@aws-sdk/client-s3` та `@aws-sdk/s3-request-presigner` (або `aws4fetch`) на сервері.
 * 2. Реалізувати методи нижче через S3 endpoint `https://<accountId>.r2.cloudflarestorage.com`.
 * 3. Перемкнути `STORAGE_PROVIDER=r2` у змінних середовища.
 */
export class R2StorageProvider implements StorageProvider {
  readonly type = 'r2' as const;

  constructor(private readonly config: R2StorageConfig) {}

  async upload(_input: UploadFileInput): Promise<UploadFileResult> {
    throw new Error(
      'R2StorageProvider.upload ще не активовано. Див. docs/ARCHITECTURE.md (розділ міграції на Cloudflare R2).'
    );
  }

  async getSignedUrl(
    _bucket: string,
    _key: string,
    _options?: SignedUrlOptions
  ): Promise<string> {
    throw new Error(
      'R2StorageProvider.getSignedUrl ще не активовано. Див. docs/ARCHITECTURE.md (розділ міграції на Cloudflare R2).'
    );
  }

  getPublicUrl(bucket: string, key: string): string {
    if (!this.config.publicBaseUrl) {
      throw new Error(
        'R2StorageProvider.getPublicUrl потребує налаштованого publicBaseUrl.'
      );
    }
    const base = this.config.publicBaseUrl.replace(/\/+$/, '');
    const normalizedKey = key.replace(/^\/+/, '');
    return `${base}/${bucket}/${normalizedKey}`;
  }

  async delete(_bucket: string, _key: string): Promise<void> {
    throw new Error(
      'R2StorageProvider.delete ще не активовано. Див. docs/ARCHITECTURE.md (розділ міграції на Cloudflare R2).'
    );
  }
}
