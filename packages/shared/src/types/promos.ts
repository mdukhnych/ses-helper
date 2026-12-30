import type { StoredFileMeta } from './storage';

/**
 * Статус акції, обчислений за датами дії (`startsAt` / `endsAt`) відносно поточної дати.
 */
export type PromoStatus = 'active' | 'upcoming' | 'ended';

export type PromoStatusFilter = 'all' | PromoStatus;

export type PromoSortMode = 'ending_soon' | 'newest' | 'title_asc';

export interface PromoCategory {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface PromoItem {
  id: string;
  title: string;
  categoryId: string | null;
  categoryName: string | null;
  /** Дата початку в форматі YYYY-MM-DD або null (діє одразу). */
  startsAt: string | null;
  /** Дата закінчення в форматі YYYY-MM-DD або null (безстрокова). */
  endsAt: string | null;
  description: string;
  isActive: boolean;
  files: StoredFileMeta[];
  createdAt: string;
  updatedAt: string;
}

export const PROMO_STATUS_LABELS: Record<PromoStatus, string> = {
  active: 'Активна',
  upcoming: 'Запланована',
  ended: 'Завершена',
};

export const PROMO_STATUS_FILTER_LABELS: Record<PromoStatusFilter, string> = {
  active: 'Активні',
  upcoming: 'Заплановані',
  ended: 'Завершені',
  all: 'Усі',
};

export const PROMO_SORT_LABELS: Record<PromoSortMode, string> = {
  ending_soon: 'Скоро закінчуються',
  newest: 'Новіші зверху',
  title_asc: 'За алфавітом (А–Я)',
};

export type PromoPdfFormat = 'a4' | 'a5';
export type PromoPdfOrientation = 'portrait' | 'landscape';
export type PromoPdfScope = 'active' | 'filtered';
export type PromoPdfColumns = 1 | 2 | 3;

export const PROMO_PDF_COLUMNS: readonly PromoPdfColumns[] = [1, 2, 3];

export interface PromoPdfOptions {
  format: PromoPdfFormat;
  orientation: PromoPdfOrientation;
  scope: PromoPdfScope;
  /** Кількість колонок на сторінці (за замовчуванням 1). */
  columns: PromoPdfColumns;
  /** Чи вбудовувати прикріплені зображення (фото та скріншоти) всередину карток акцій. */
  includeImages: boolean;
  /** Чи додавати прикріплені Excel/CSV таблиці як нумеровані додатки. */
  includeTables: boolean;
  /** Чи вшивати сторінки прикріплених PDF-файлів як нумеровані додатки. */
  includePdfs: boolean;
  /** Чи проставляти нумерацію сторінок унизу аркушів. */
  includePageNumbers: boolean;
}

export const DEFAULT_PROMO_PDF_OPTIONS: PromoPdfOptions = {
  format: 'a4',
  orientation: 'portrait',
  scope: 'active',
  columns: 1,
  includeImages: false,
  includeTables: false,
  includePdfs: false,
  includePageNumbers: true,
};

/**
 * Повертає поточну дату у форматі YYYY-MM-DD для часового поясу України (`Europe/Kyiv`).
 */
export function getKyivTodayIsoDate(now: Date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Kyiv',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const formatted = formatter.format(now);
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // Фолбек на локальний час, якщо середовище не підтримує IANA timeZone
  }
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseIsoDateToUtcMs(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  return Number.isFinite(ms) ? ms : null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Визначає статус акції відносно переданої дати `todayIso` (YYYY-MM-DD).
 */
export function getPromoStatus(
  promo: Pick<PromoItem, 'startsAt' | 'endsAt'>,
  todayIso: string
): PromoStatus {
  if (promo.endsAt && promo.endsAt < todayIso) {
    return 'ended';
  }
  if (promo.startsAt && promo.startsAt > todayIso) {
    return 'upcoming';
  }
  return 'active';
}

/**
 * Кількість повних днів до завершення акції (`0` — останній день, `< 0` — вже завершена, `null` — безстрокова).
 */
export function getPromoDaysRemaining(
  endsAt: string | null,
  todayIso: string
): number | null {
  if (!endsAt) {
    return null;
  }
  const endMs = parseIsoDateToUtcMs(endsAt);
  const todayMs = parseIsoDateToUtcMs(todayIso);
  if (endMs === null || todayMs === null) {
    return null;
  }
  return Math.round((endMs - todayMs) / MS_PER_DAY);
}

/**
 * Кількість днів до початку запланованої акції (`null`, якщо дата початку не задана або вже минула).
 */
export function getPromoDaysUntilStart(
  startsAt: string | null,
  todayIso: string
): number | null {
  if (!startsAt || startsAt <= todayIso) {
    return null;
  }
  const startMs = parseIsoDateToUtcMs(startsAt);
  const todayMs = parseIsoDateToUtcMs(todayIso);
  if (startMs === null || todayMs === null) {
    return null;
  }
  return Math.round((startMs - todayMs) / MS_PER_DAY);
}

function formatShortUkDate(isoDate: string, includeYear: boolean): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  const [, year, month, day] = match;
  return includeYear ? `${day}.${month}.${year}` : `${day}.${month}`;
}

/**
 * Форматує період дії акції українською (напр. `01.12 – 31.12.2026`, `До 31.12.2026`, `Безстрокова`).
 */
export function formatPromoPeriod(
  startsAt: string | null,
  endsAt: string | null
): string {
  if (!startsAt && !endsAt) {
    return 'Безстрокова';
  }
  if (startsAt && endsAt) {
    if (startsAt === endsAt) {
      return formatShortUkDate(startsAt, true);
    }
    const sameYear = startsAt.slice(0, 4) === endsAt.slice(0, 4);
    return `${formatShortUkDate(startsAt, !sameYear)} – ${formatShortUkDate(endsAt, true)}`;
  }
  if (startsAt) {
    return `З ${formatShortUkDate(startsAt, true)}`;
  }
  return `До ${formatShortUkDate(endsAt!, true)}`;
}

/**
 * Українське відмінювання слова «день» (`1 день`, `2 дні`, `5 днів`).
 */
export function formatDaysUk(days: number): string {
  const abs = Math.abs(Math.trunc(days));
  const mod100 = abs % 100;
  const mod10 = abs % 10;

  if (mod100 >= 11 && mod100 <= 14) {
    return `${abs} днів`;
  }
  if (mod10 === 1) {
    return `${abs} день`;
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return `${abs} дні`;
  }
  return `${abs} днів`;
}

export type PromoTableColor =
  | 'none'
  | 'lime'
  | 'blue'
  | 'red'
  | 'green'
  | 'sky'
  | 'slate'
  | 'emerald'
  | 'pink'
  | 'amber'
  | 'violet';

export const PROMO_TABLE_COLORS: readonly PromoTableColor[] = [
  'none',
  'lime',
  'blue',
  'red',
  'green',
  'sky',
  'slate',
  'emerald',
  'pink',
  'amber',
  'violet',
] as const;

export const PROMO_TABLE_COLOR_LABELS: Record<PromoTableColor, string> = {
  none: 'Без кольору',
  lime: 'Салатовий',
  blue: 'Синій',
  red: 'Червоний',
  green: 'Зелений',
  sky: 'Блакитний',
  slate: 'Сірий',
  emerald: 'Смарагдовий',
  pink: 'Рожевий',
  amber: 'Жовтий',
  violet: 'Фіолетовий',
};

export function normalizePromoTableColor(value: unknown): PromoTableColor {
  if (typeof value !== 'string') {
    return 'none';
  }
  const normalized = value.trim().toLowerCase();
  if ((PROMO_TABLE_COLORS as readonly string[]).includes(normalized)) {
    return normalized as PromoTableColor;
  }
  return 'none';
}

export interface PromoTableColumnStyle {
  headerColor: PromoTableColor;
  bodyColor: PromoTableColor;
}

export function normalizePromoTableColumnStyles(
  raw: unknown,
  columnCount: number
): PromoTableColumnStyle[] {
  const list = Array.isArray(raw) ? raw : [];
  const result: PromoTableColumnStyle[] = [];
  for (let i = 0; i < columnCount; i += 1) {
    const entry = list[i];
    if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>;
      result.push({
        headerColor: normalizePromoTableColor(rec.headerColor),
        bodyColor: normalizePromoTableColor(rec.bodyColor),
      });
    } else {
      result.push({ headerColor: 'none', bodyColor: 'none' });
    }
  }
  return result;
}

/**
 * Аркуш загальної таблиці акцій (`/info/promos/table`).
 */
export interface PromoTableSheet {
  id: string;
  name: string;
  columns: string[];
  columnStyles: PromoTableColumnStyle[];
  rowCount: number;
  sourceFile: StoredFileMeta | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Рядок аркуша загальної таблиці акцій.
 */
export interface PromoTableRow {
  id: string;
  sheetId: string;
  rowIndex: number;
  cells: string[];
  rowColor: PromoTableColor;
}

/**
 * Розпізнана чернетка таблиці (після AI Vision зі скріншота або імпорту Excel/CSV).
 */
export interface ParsedPromoTableDraft {
  suggestedTitle?: string;
  columns: string[];
  columnStyles?: PromoTableColumnStyle[];
  rows: string[][];
  rowColors?: PromoTableColor[];
  notes?: string;
}
