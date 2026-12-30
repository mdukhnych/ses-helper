/**
 * Спільні типи та утиліти для розділу «Інформація» → «Рейтинги магазину» (`/info/ratings`).
 */

export type RatingMetricScope = 'store' | 'employee' | 'both';

export const RATING_METRIC_SCOPES: readonly RatingMetricScope[] = [
  'both',
  'store',
  'employee',
] as const;

export const RATING_METRIC_SCOPE_LABELS: Record<RatingMetricScope, string> = {
  both: 'Магазин і працівники',
  store: 'Лише магазин',
  employee: 'Лише працівники',
};

export const RATING_METRIC_UNIT_PRESETS = [
  '%',
  'грн',
  'шт.',
  'бали',
  'місце',
] as const;

export type RatingMotivationStatus = 'achieved' | 'in_progress' | 'not_achieved';

export const RATING_MOTIVATION_STATUSES: readonly RatingMotivationStatus[] = [
  'achieved',
  'in_progress',
  'not_achieved',
] as const;

export const RATING_MOTIVATION_STATUS_LABELS: Record<
  RatingMotivationStatus,
  string
> = {
  achieved: 'Виконано',
  in_progress: 'У процесі',
  not_achieved: 'Не виконано',
};

export type StoreRatingsVisibility = 'none' | 'store' | 'network';

export const STORE_RATINGS_VISIBILITY_OPTIONS: readonly StoreRatingsVisibility[] =
  ['none', 'store', 'network'] as const;

export const STORE_RATINGS_VISIBILITY_LABELS: Record<
  StoreRatingsVisibility,
  string
> = {
  none: 'Вимкнено (лише свій і магазин)',
  store: 'Колеги по магазину',
  network: 'Уся мережа магазинів',
};

export const STORE_RATINGS_VISIBILITY_SHORT_LABELS: Record<
  StoreRatingsVisibility,
  string
> = {
  none: 'Вимкнено',
  store: 'По магазину',
  network: 'Уся мережа',
};

export type NpsResponseShareBase = 'total_checks' | 'loyalty_checks';

export const NPS_RESPONSE_SHARE_BASE_OPTIONS: readonly NpsResponseShareBase[] =
  ['total_checks', 'loyalty_checks'] as const;

export const NPS_RESPONSE_SHARE_BASE_LABELS: Record<
  NpsResponseShareBase,
  string
> = {
  total_checks: 'Від усіх чеків (Відгуки ÷ Усі чеки)',
  loyalty_checks: 'Від чеків із ПЛ (Відгуки ÷ Чеки ПЛ)',
};

export interface NpsThresholds {
  minNpsPercent: number;
  minLoyaltySharePercent: number;
  minResponseSharePercent: number;
  responseShareBase: NpsResponseShareBase;
}

export const DEFAULT_NPS_THRESHOLDS: NpsThresholds = {
  minNpsPercent: 90,
  minLoyaltySharePercent: 90,
  minResponseSharePercent: 20,
  responseShareBase: 'loyalty_checks',
};

export interface StoreRatingsSettings {
  colleagueVisibility: StoreRatingsVisibility;
  npsThresholds: NpsThresholds;
  /** Збережені ручні прив'язки ключів магазинів із Excel-звітів до UUID у store_profiles. */
  storeReportAliases: Record<string, string>;
}

export const DEFAULT_STORE_RATINGS_SETTINGS: StoreRatingsSettings = {
  colleagueVisibility: 'none',
  npsThresholds: DEFAULT_NPS_THRESHOLDS,
  storeReportAliases: {},
};

function clampFiniteNumber(
  raw: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}

export function parseStoreRatingsSettings(raw: unknown): StoreRatingsSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_STORE_RATINGS_SETTINGS;
  }
  const obj = raw as Record<string, unknown>;
  const candidate = obj.colleagueVisibility;
  const colleagueVisibility: StoreRatingsVisibility =
    candidate === 'store' || candidate === 'network' || candidate === 'none'
      ? candidate
      : 'none';

  const rawThresholds =
    obj.npsThresholds && typeof obj.npsThresholds === 'object'
      ? (obj.npsThresholds as Record<string, unknown>)
      : {};

  const responseShareBase: NpsResponseShareBase =
    rawThresholds.responseShareBase === 'total_checks'
      ? 'total_checks'
      : 'loyalty_checks';

  const storeReportAliases: Record<string, string> = {};
  if (obj.storeReportAliases && typeof obj.storeReportAliases === 'object') {
    for (const [key, value] of Object.entries(
      obj.storeReportAliases as Record<string, unknown>
    )) {
      const cleanKey = key.trim();
      if (
        cleanKey.length > 0 &&
        typeof value === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          value.trim()
        )
      ) {
        storeReportAliases[cleanKey] = value.trim();
      }
    }
  }

  return {
    colleagueVisibility,
    npsThresholds: {
      minNpsPercent: clampFiniteNumber(
        rawThresholds.minNpsPercent,
        DEFAULT_NPS_THRESHOLDS.minNpsPercent,
        -100,
        100
      ),
      minLoyaltySharePercent: clampFiniteNumber(
        rawThresholds.minLoyaltySharePercent,
        DEFAULT_NPS_THRESHOLDS.minLoyaltySharePercent,
        0,
        100
      ),
      minResponseSharePercent: clampFiniteNumber(
        rawThresholds.minResponseSharePercent,
        DEFAULT_NPS_THRESHOLDS.minResponseSharePercent,
        0,
        100
      ),
      responseShareBase,
    },
    storeReportAliases,
  };
}

export interface RatingNpsEntry {
  id: string;
  snapshotId: string;
  /** `null` означає NPS магазину; UUID — особистий NPS працівника. */
  employeeId: string | null;
  totalChecks: number | null;
  loyaltyChecks: number | null;
  /** Хороші оцінки (9–10). */
  promotersCount: number | null;
  /** Нейтральні оцінки (7–8). */
  passivesCount: number | null;
  /** Погані оцінки (0–6). */
  detractorsCount: number | null;
  /** Опціональне ручне значення NPS у % (якщо задано — має пріоритет над авторозрахунком). */
  npsPercent: number | null;
  /** Опціональне ручне значення долі чеків із ПЛ у %. */
  loyaltySharePercent: number | null;
  /** Опціональне ручне значення долі відгуків у %. */
  responseSharePercent: number | null;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export type NetworkNpsRowKind = 'store' | 'region' | 'network';

export interface RatingNetworkNpsEntry {
  id: string;
  periodMonth: string; // YYYY-MM
  snapshotDate: string; // YYYY-MM-DD
  label: string;
  isMonthlySummary: boolean;
  rowKind: NetworkNpsRowKind;
  canonicalKey: string;
  storeName: string;
  regionName: string;
  storeId: string | null;
  totalChecks: number | null;
  loyaltyChecks: number | null;
  promotersCount: number | null;
  passivesCount: number | null;
  detractorsCount: number | null;
  npsPercent: number | null;
  loyaltySharePercent: number | null;
  responseSharePercent: number | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

const CITY_NAME_ALIASES: Record<string, string> = {
  'і-франківськ': 'івано-франківськ',
  'ів-франківськ': 'івано-франківськ',
  'и-франковск': 'івано-франківськ',
  'ивано-франковск': 'івано-франківськ',
  'івано-франківськ': 'івано-франківськ',
  киев: 'київ',
  київ: 'київ',
  львов: 'львів',
  львів: 'львів',
  одесса: 'одеса',
  одеса: 'одеса',
  харьков: 'харків',
  харків: 'харків',
  днепр: 'дніпро',
  дніпро: 'дніпро',
  винница: 'вінниця',
  вінниця: 'вінниця',
  ровно: 'рівне',
  рівне: 'рівне',
  чернигов: 'чернігів',
  чернігів: 'чернігів',
  черновцы: 'чернівці',
  чернівці: 'чернівці',
  запорожье: 'запоріжжя',
  запоріжжя: 'запоріжжя',
  хмельницкий: 'хмельницький',
  хмельницький: 'хмельницький',
  тернополь: 'тернопіль',
  тернопіль: 'тернопіль',
  луцк: 'луцьк',
  луцьк: 'луцьк',
  житомир: 'житомир',
  полтава: 'полтава',
  сумы: 'суми',
  суми: 'суми',
  черкассы: 'черкаси',
  черкаси: 'черкаси',
  николаев: 'миколаїв',
  миколаїв: 'миколаїв',
  ужгород: 'ужгород',
  кропивницкий: 'кропивницький',
  кропивницький: 'кропивницький',
};

function normalizeCityToken(rawCity: string): string {
  const clean = rawCity
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, '')
    .trim();
  return CITY_NAME_ALIASES[clean] ?? clean;
}

function normalizeSlugToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/[^a-zа-яіїєґ0-9]+/gi, ' ')
    .trim()
    .replace(/\s+/g, '-');
}

export interface NormalizedNetworkRowIdentity {
  rowKind: NetworkNpsRowKind;
  canonicalKey: string;
  displayName: string;
}

/**
 * Розпізнає тип рядка Excel-звіту (`store` / `region` / `network`) і формує стабільний
 * канонічний ключ для автоматичного склеювання файлів НПС + КЛ та прив'язки до `store_profiles`.
 *
 * Приклади:
 * - «С-Львів-1, ТЦ Форум» -> `store:львів:1`
 * - «Львів-1 ТЦ Форум» -> `store:львів:1`
 * - «Samsung-1 Львів» -> `store:львів:1`
 * - «С-І-Франківськ-2, ТРЦ Велес» -> `store:івано-франківськ:2`
 * - «Регіон Ратушняка » -> `region:ратушняка`
 * - «Protoria» -> `network:protoria`
 */
export function normalizeNetworkNpsRowIdentity(
  rawName: string
): NormalizedNetworkRowIdentity {
  const compact = rawName.replace(/\s+/g, ' ').trim();
  const lower = compact.toLowerCase();

  if (
    /^(protoria|проторія|мережа|всього|усього|разом|ітого|итого|total)$/i.test(
      lower
    )
  ) {
    return {
      rowKind: 'network',
      canonicalKey: `network:${normalizeSlugToken(lower) || 'protoria'}`,
      displayName: compact,
    };
  }

  const regionMatch = /^(?:регіон|регион)\s+(.+)$/i.exec(compact);
  if (regionMatch) {
    const regionRest = regionMatch[1].trim();
    return {
      rowKind: 'region',
      canonicalKey: `region:${normalizeSlugToken(regionRest)}`,
      displayName: `Регіон ${regionRest}`,
    };
  }

  // Акуратно прибираємо технічні префікси типу «С-» або «OLD_» лише для відображення
  const displayName = compact
    .replace(/^old_/i, '')
    .replace(/^[сc][-–—]\s*/i, '')
    .trim();

  // Патерн 1 (формат БД): «Samsung-1 Львів», «SES 2 Київ», «Samsung-2 Івано-Франківськ»
  const dbPattern =
    /^(?:old_)?(?:samsung|самсунг|ses|сес)\s*[-–—#№]?\s*(\d+)\s+([а-яіїєґa-z]+(?:[-–—][а-яіїєґa-z]+)?)/i.exec(
      compact
    );
  if (dbPattern) {
    const num = Number(dbPattern[1]);
    const city = normalizeCityToken(dbPattern[2]);
    return {
      rowKind: 'store',
      canonicalKey: `store:${city}:${num}`,
      displayName,
    };
  }

  // Патерн 2 (формат Excel): «С-Львів-1, ТЦ Форум», «Львів-1 ТЦ Форум», «С-І-Франківськ-2, ТРЦ Велес»
  const excelPattern =
    /^(?:old_)?(?:(?:samsung|самсунг|ses|сес)\s*[-–—]?\s*|[сc][-–—]\s*)?([а-яіїєґa-z]+(?:[-–—][а-яіїєґa-z]+)?)\s*[-–—]\s*(\d+)\b/i.exec(
      compact
    );
  if (excelPattern) {
    const city = normalizeCityToken(excelPattern[1]);
    const num = Number(excelPattern[2]);
    return {
      rowKind: 'store',
      canonicalKey: `store:${city}:${num}`,
      displayName,
    };
  }

  return {
    rowKind: 'store',
    canonicalKey: `store:${normalizeSlugToken(displayName)}`,
    displayName,
  };
}

/**
 * Повертає дату канонічного мережевого зрізу в межах місяця:
 * спершу «Підсумок місяця», інакше найсвіжіша `snapshotDate`.
 */
export function pickCanonicalNetworkSliceDate(
  entries: RatingNetworkNpsEntry[]
): string | null {
  if (entries.length === 0) return null;
  const summaryEntry = entries.find((e) => e.isMonthlySummary);
  if (summaryEntry) return summaryEntry.snapshotDate;
  return [...entries].sort((a, b) =>
    b.snapshotDate.localeCompare(a.snapshotDate)
  )[0].snapshotDate;
}

export interface ComputedNpsMetrics {
  totalResponses: number | null;
  autoNpsPercent: number | null;
  autoLoyaltySharePercent: number | null;
  autoResponseSharePercent: number | null;
  effectiveNpsPercent: number | null;
  effectiveLoyaltySharePercent: number | null;
  effectiveResponseSharePercent: number | null;
  isNpsManual: boolean;
  isLoyaltyShareManual: boolean;
  isResponseShareManual: boolean;
  /** `true` = зелений (>= порогу), `false` = червоний (< порогу), `null` = немає даних. */
  npsPass: boolean | null;
  loyaltyPass: boolean | null;
  responsePass: boolean | null;
  hasAnyData: boolean;
}

export function computeNpsMetrics(
  entry: Pick<
    RatingNpsEntry,
    | 'totalChecks'
    | 'loyaltyChecks'
    | 'promotersCount'
    | 'passivesCount'
    | 'detractorsCount'
    | 'npsPercent'
    | 'loyaltySharePercent'
    | 'responseSharePercent'
  > | null | undefined,
  thresholds: NpsThresholds = DEFAULT_NPS_THRESHOLDS
): ComputedNpsMetrics {
  if (!entry) {
    return {
      totalResponses: null,
      autoNpsPercent: null,
      autoLoyaltySharePercent: null,
      autoResponseSharePercent: null,
      effectiveNpsPercent: null,
      effectiveLoyaltySharePercent: null,
      effectiveResponseSharePercent: null,
      isNpsManual: false,
      isLoyaltyShareManual: false,
      isResponseShareManual: false,
      npsPass: null,
      loyaltyPass: null,
      responsePass: null,
      hasAnyData: false,
    };
  }

  const hasRatings =
    entry.promotersCount !== null ||
    entry.passivesCount !== null ||
    entry.detractorsCount !== null;

  const totalResponses = hasRatings
    ? (entry.promotersCount ?? 0) +
      (entry.passivesCount ?? 0) +
      (entry.detractorsCount ?? 0)
    : null;

  const autoNpsPercent =
    totalResponses !== null && totalResponses > 0
      ? Math.round(
          (((entry.promotersCount ?? 0) - (entry.detractorsCount ?? 0)) /
            totalResponses) *
            10000
        ) / 100
      : null;

  const autoLoyaltySharePercent =
    entry.totalChecks !== null &&
    entry.totalChecks > 0 &&
    entry.loyaltyChecks !== null
      ? Math.round((entry.loyaltyChecks / entry.totalChecks) * 10000) / 100
      : null;

  const responseDenominator =
    thresholds.responseShareBase === 'loyalty_checks'
      ? entry.loyaltyChecks
      : entry.totalChecks;

  const autoResponseSharePercent =
    responseDenominator !== null &&
    responseDenominator > 0 &&
    totalResponses !== null
      ? Math.round((totalResponses / responseDenominator) * 10000) / 100
      : null;

  const isNpsManual = entry.npsPercent !== null;
  const isLoyaltyShareManual = entry.loyaltySharePercent !== null;
  const isResponseShareManual = entry.responseSharePercent !== null;

  const effectiveNpsPercent = isNpsManual ? entry.npsPercent : autoNpsPercent;
  const effectiveLoyaltySharePercent = isLoyaltyShareManual
    ? entry.loyaltySharePercent
    : autoLoyaltySharePercent;
  const effectiveResponseSharePercent = isResponseShareManual
    ? entry.responseSharePercent
    : autoResponseSharePercent;

  const hasAnyData =
    entry.totalChecks !== null ||
    entry.loyaltyChecks !== null ||
    hasRatings ||
    isNpsManual ||
    isLoyaltyShareManual ||
    isResponseShareManual;

  return {
    totalResponses,
    autoNpsPercent,
    autoLoyaltySharePercent,
    autoResponseSharePercent,
    effectiveNpsPercent,
    effectiveLoyaltySharePercent,
    effectiveResponseSharePercent,
    isNpsManual,
    isLoyaltyShareManual,
    isResponseShareManual,
    npsPass:
      effectiveNpsPercent !== null
        ? effectiveNpsPercent >= thresholds.minNpsPercent
        : null,
    loyaltyPass:
      effectiveLoyaltySharePercent !== null
        ? effectiveLoyaltySharePercent >= thresholds.minLoyaltySharePercent
        : null,
    responsePass:
      effectiveResponseSharePercent !== null
        ? effectiveResponseSharePercent >= thresholds.minResponseSharePercent
        : null,
    hasAnyData,
  };
}

export interface RatingMetric {
  id: string;
  name: string;
  unit: string;
  scope: RatingMetricScope;
  hasTarget: boolean;
  higherIsBetter: boolean;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RatingSnapshot {
  id: string;
  storeId: string;
  periodMonth: string; // YYYY-MM
  snapshotDate: string; // YYYY-MM-DD
  label: string;
  isMonthlySummary: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface RatingValue {
  id: string;
  snapshotId: string;
  metricId: string;
  /** `null` означає загальний показник магазину; UUID — особистий показник працівника. */
  employeeId: string | null;
  actualValue: number;
  targetValue: number | null;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface RatingMotivation {
  id: string;
  snapshotId: string;
  /** `null` означає мотивацію магазину; UUID — особистий результат працівника. */
  employeeId: string | null;
  title: string;
  progressText: string;
  rewardText: string;
  status: RatingMotivationStatus;
  comment: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/** Мінімальний безпечний довідник магазину (без телефонів, пошти чи адрес). */
export interface RatingStoreRef {
  id: string;
  storeName: string;
}

/** Мінімальний безпечний довідник працівника (без телефонів, пошти, дати народження чи адреси). */
export interface RatingEmployeeRef {
  id: string;
  storeId: string | null;
  displayName: string;
  positionName: string | null;
  isActive: boolean;
}

const UK_MONTHS = [
  'Січень',
  'Лютий',
  'Березень',
  'Квітень',
  'Травень',
  'Червень',
  'Липень',
  'Серпень',
  'Вересень',
  'Жовтень',
  'Листопад',
  'Грудень',
] as const;

/**
 * Детерміновано форматує `YYYY-MM` у «Грудень 2026» (безпечно для SSR-гідратації).
 */
export function formatPeriodMonthUk(periodMonth: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(periodMonth.trim());
  if (!match) return periodMonth;
  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  return `${UK_MONTHS[monthIndex] ?? match[2]} ${year}`;
}

export function getKyivCurrentPeriodMonth(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  return `${year}-${month}`;
}

export function formatNumericUk(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const rounded = Math.round(value * 100) / 100;
  const isInt = Math.abs(rounded - Math.round(rounded)) < 1e-9;
  const abs = Math.abs(rounded);
  const fixed = isInt ? String(Math.round(abs)) : abs.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  const [intPart, decPart] = fixed.split('.');
  const spacedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const sign = rounded < 0 ? '−' : '';
  return decPart ? `${sign}${spacedInt},${decPart}` : `${sign}${spacedInt}`;
}

export function formatRatingValue(
  value: number | null | undefined,
  unit: string
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const formatted = formatNumericUk(value);
  const cleanUnit = unit.trim();
  if (!cleanUnit) return formatted;
  if (cleanUnit === '%') return `${formatted}%`;
  return `${formatted} ${cleanUnit}`;
}

export function formatRatingDelta(delta: number, unit: string): string {
  if (!Number.isFinite(delta)) return '';
  if (Math.abs(delta) < 1e-9) return '0';
  const sign = delta > 0 ? '+' : '−';
  const absFormatted = formatNumericUk(Math.abs(delta));
  const cleanUnit = unit.trim();
  if (!cleanUnit) return `${sign}${absFormatted}`;
  if (cleanUnit === '%') return `${sign}${absFormatted}%`;
  return `${sign}${absFormatted} ${cleanUnit}`;
}

export function calculateTargetCompletionPercent(
  actual: number,
  target: number | null | undefined,
  higherIsBetter: boolean
): number | null {
  if (
    target === null ||
    target === undefined ||
    !Number.isFinite(target) ||
    !Number.isFinite(actual) ||
    target <= 0
  ) {
    return null;
  }
  if (higherIsBetter) {
    return Math.round((actual / target) * 100);
  }
  if (actual <= 0) return 100;
  return Math.round((target / actual) * 100);
}

/**
 * Обирає зріз за замовчуванням у межах місяця:
 * 1) «Підсумок місяця», якщо є;
 * 2) Інакше найсвіжіший зріз за датою (`snapshotDate` DESC, `createdAt` DESC).
 */
export function pickDefaultSnapshotForMonth(
  snapshots: RatingSnapshot[]
): RatingSnapshot | null {
  if (snapshots.length === 0) return null;
  const summary = snapshots.find((s) => s.isMonthlySummary);
  if (summary) return summary;
  return [...snapshots].sort((a, b) => {
    const dateCmp = b.snapshotDate.localeCompare(a.snapshotDate);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt.localeCompare(a.createdAt);
  })[0];
}
