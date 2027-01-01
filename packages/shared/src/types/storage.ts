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

export const KNOWLEDGE_FILES_BUCKET = 'knowledge-files';
export const MAX_KNOWLEDGE_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 МБ

export const ALLOWED_MEMO_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export const ALLOWED_PROMO_FILE_MIME_TYPES = [
  ...ALLOWED_MEMO_MIME_TYPES,
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
] as const;

export const MEMO_FILE_INPUT_ACCEPT =
  '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,application/pdf,image/png,image/jpeg,image/webp,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const PROMO_FILE_INPUT_ACCEPT =
  '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xlsx,.xls,.csv,application/pdf,image/png,image/jpeg,image/webp,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv';

const ALLOWED_MEMO_EXTENSIONS = new Set([
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'doc',
  'docx',
]);

const ALLOWED_PROMO_EXTENSIONS = new Set([
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'doc',
  'docx',
  'xlsx',
  'xls',
  'csv',
]);

const EXTENSION_TO_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
};

export function isAllowedMemoMimeType(mimeType: string): boolean {
  return (ALLOWED_MEMO_MIME_TYPES as readonly string[]).includes(
    mimeType.trim().toLowerCase()
  );
}

export function isAllowedPromoFileMimeType(mimeType: string): boolean {
  return (ALLOWED_PROMO_FILE_MIME_TYPES as readonly string[]).includes(
    mimeType.trim().toLowerCase()
  );
}

export function isSpreadsheetFile(mimeType: string, fileName?: string): boolean {
  const normalizedMime = mimeType.trim().toLowerCase();
  if (
    normalizedMime ===
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    normalizedMime === 'application/vnd.ms-excel' ||
    normalizedMime === 'text/csv'
  ) {
    return true;
  }
  if (!fileName) {
    return false;
  }
  const lowerName = fileName.trim().toLowerCase();
  return (
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    lowerName.endsWith('.csv')
  );
}

export function resolveMemoMimeType(fileName: string, rawMimeType: string): string | null {
  const normalizedMime = rawMimeType.trim().toLowerCase();
  if (isAllowedMemoMimeType(normalizedMime)) {
    return normalizedMime;
  }

  const ext = extractSafeFileExtension(fileName);
  if (ext && ext in EXTENSION_TO_MIME) {
    return EXTENSION_TO_MIME[ext];
  }

  return null;
}

export function resolvePromoFileMimeType(
  fileName: string,
  rawMimeType: string
): string | null {
  const normalizedMime = rawMimeType.trim().toLowerCase();
  if (isAllowedPromoFileMimeType(normalizedMime)) {
    return normalizedMime;
  }

  const ext = extractSafePromoFileExtension(fileName);
  if (ext && ext in EXTENSION_TO_MIME) {
    return EXTENSION_TO_MIME[ext];
  }

  return null;
}

export function extractSafeFileExtension(fileName: string): string | null {
  const cleanName = fileName.trim();
  const lastDot = cleanName.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === cleanName.length - 1) {
    return null;
  }
  const ext = cleanName.slice(lastDot + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!ext || !ALLOWED_MEMO_EXTENSIONS.has(ext)) {
    return null;
  }
  return ext;
}

export function extractSafePromoFileExtension(fileName: string): string | null {
  const cleanName = fileName.trim();
  const lastDot = cleanName.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === cleanName.length - 1) {
    return null;
  }
  const ext = cleanName.slice(lastDot + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!ext || !ALLOWED_PROMO_EXTENSIONS.has(ext)) {
    return null;
  }
  return ext;
}

export function buildWarrantyMemoStorageKey(fileName: string, uniqueId: string): string {
  const ext = extractSafeFileExtension(fileName) ?? 'bin';
  const safeId = uniqueId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `warranty-memos/${safeId}.${ext}`;
}

export function buildEktaRegulationStorageKey(fileName: string, uniqueId: string): string {
  const ext = extractSafeFileExtension(fileName) ?? 'bin';
  const safeId = uniqueId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `ekta-regulations/${safeId}.${ext}`;
}

export function buildPromoFileStorageKey(fileName: string, uniqueId: string): string {
  const ext = extractSafePromoFileExtension(fileName) ?? 'bin';
  const safeId = uniqueId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `promos/${safeId}.${ext}`;
}

export function buildPromoTableSourceStorageKey(
  fileName: string,
  uniqueId: string
): string {
  const ext = extractSafePromoFileExtension(fileName) ?? 'bin';
  const safeId = uniqueId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `promo-tables/${safeId}.${ext}`;
}

export function buildInstructionFileStorageKey(
  fileName: string,
  uniqueId: string
): string {
  const ext = extractSafePromoFileExtension(fileName) ?? 'bin';
  const safeId = uniqueId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `instructions/${safeId}.${ext}`;
}

export function buildDocumentFileStorageKey(
  fileName: string,
  uniqueId: string
): string {
  const ext = extractSafePromoFileExtension(fileName) ?? 'bin';
  const safeId = uniqueId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `documents/${safeId}.${ext}`;
}

export function buildMotivationFileStorageKey(
  fileName: string,
  uniqueId: string
): string {
  const ext = extractSafePromoFileExtension(fileName) ?? 'bin';
  const safeId = uniqueId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `motivations/${safeId}.${ext}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 Б';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} Б`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1).replace('.', ',')} КБ`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} МБ`;
}
