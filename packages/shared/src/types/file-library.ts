import type { StoredFileMeta } from './storage';
import { isSpreadsheetFile } from './storage';

/**
 * Категорія табличної бібліотеки файлів (використовується для інструкцій і документів).
 */
export interface FileLibraryCategory {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Запис табличної бібліотеки файлів (`1 запис = 1 файл`).
 */
export interface FileLibraryItem {
  id: string;
  title: string;
  categoryId: string | null;
  categoryName: string | null;
  notes: string;
  file: StoredFileMeta;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FileLibrarySortField = 'title' | 'category' | 'file' | 'updatedAt';
export type FileLibrarySortDirection = 'asc' | 'desc';
export type FileLibraryFileKind = 'pdf' | 'spreadsheet' | 'image' | 'word';

export function getFileLibraryFileCategory(
  mimeType: string,
  originalName: string
): FileLibraryFileKind {
  const normalized = mimeType.trim().toLowerCase();
  if (
    normalized === 'application/pdf' ||
    originalName.toLowerCase().endsWith('.pdf')
  ) {
    return 'pdf';
  }
  if (isSpreadsheetFile(normalized, originalName)) {
    return 'spreadsheet';
  }
  if (normalized.startsWith('image/')) {
    return 'image';
  }
  return 'word';
}

export function getFileLibraryFormatLabel(
  mimeType: string,
  originalName: string
): string {
  const cleanName = originalName.trim();
  const lastDot = cleanName.lastIndexOf('.');
  if (lastDot > 0 && lastDot < cleanName.length - 1) {
    const ext = cleanName.slice(lastDot + 1).toUpperCase();
    if (ext.length <= 5) {
      return ext;
    }
  }
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === 'application/pdf') return 'PDF';
  if (normalized.startsWith('image/')) return 'IMG';
  if (isSpreadsheetFile(normalized, originalName)) return 'XLSX';
  return 'DOC';
}
