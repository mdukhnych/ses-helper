import type {
  SignedUrlOptions,
  UploadFileInput,
  UploadFileResult,
} from '../types/storage';
import type { StorageProvider } from './provider';

/**
 * Структурний інтерфейс клієнта Supabase Storage, сумісний із `@supabase/supabase-js`
 * без жорсткої прив'язки пакету `@ses-helper/shared` до конкретної копії SDK.
 */
export interface SupabaseStorageBucketLike {
  upload(
    path: string,
    fileBody: Blob | ArrayBuffer | Uint8Array,
    fileOptions?: { contentType?: string; upsert?: boolean }
  ): Promise<{ data: { path: string } | null; error: { message: string } | null }>;

  createSignedUrl(
    path: string,
    expiresIn: number,
    options?: { download?: string | boolean }
  ): Promise<{
    data: { signedUrl: string } | null;
    error: { message: string } | null;
  }>;

  getPublicUrl(path: string): { data: { publicUrl: string } };

  remove(
    paths: string[]
  ): Promise<{ data: unknown; error: { message: string } | null }>;
}

export interface SupabaseStorageClientLike {
  storage: {
    from(bucketId: string): SupabaseStorageBucketLike;
  };
}

export class SupabaseStorageProvider implements StorageProvider {
  readonly type = 'supabase' as const;

  constructor(private readonly client: SupabaseStorageClientLike) {}

  async upload(input: UploadFileInput): Promise<UploadFileResult> {
    const { data, error } = await this.client.storage
      .from(input.bucket)
      .upload(input.key, input.body, {
        contentType: input.contentType,
        upsert: input.upsert ?? false,
      });

    if (error || !data) {
      throw new Error(
        `SupabaseStorageProvider.upload failed: ${error?.message ?? 'Unknown error'}`
      );
    }

    return {
      provider: this.type,
      bucket: input.bucket,
      key: data.path,
    };
  }

  async getSignedUrl(
    bucket: string,
    key: string,
    options?: SignedUrlOptions
  ): Promise<string> {
    const expiresIn = options?.expiresInSeconds ?? 3600;
    const signedUrlOptions =
      options?.downloadFileName !== undefined
        ? { download: options.downloadFileName }
        : undefined;
    const { data, error } = await this.client.storage
      .from(bucket)
      .createSignedUrl(key, expiresIn, signedUrlOptions);

    if (error || !data?.signedUrl) {
      throw new Error(
        `SupabaseStorageProvider.getSignedUrl failed: ${error?.message ?? 'Unknown error'}`
      );
    }

    return data.signedUrl;
  }

  getPublicUrl(bucket: string, key: string): string {
    const { data } = this.client.storage.from(bucket).getPublicUrl(key);
    return data.publicUrl;
  }

  async delete(bucket: string, key: string): Promise<void> {
    const { error } = await this.client.storage.from(bucket).remove([key]);

    if (error) {
      throw new Error(
        `SupabaseStorageProvider.delete failed: ${error.message}`
      );
    }
  }
}
