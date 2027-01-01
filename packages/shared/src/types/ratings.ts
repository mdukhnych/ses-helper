/**
 * Спільні типи та утиліти для розділу «Інформація» → «Рейтинги магазину» (`/info/ratings`).
 */

import { getKyivTodayIsoDate } from './promos';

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

export type SalaryTier = 'dm' | 'senior' | 'seller';

export const SALARY_TIERS: readonly SalaryTier[] = [
  'dm',
  'senior',
  'seller',
] as const;

export const SALARY_TIER_LABELS: Record<SalaryTier, string> = {
  dm: 'Директор магазину (ДМ)',
  senior: 'Старший продавець (С)',
  seller: 'Продавець (П)',
};

export const SALARY_TIER_SHORT_LABELS: Record<SalaryTier, string> = {
  dm: 'ДМ',
  senior: 'С',
  seller: 'П',
};

export interface SalaryKpiMultiplierConfig {
  /** Верхня стеля виконання, % (за замовч. 110% → макс. коеф. 1,1). */
  maxCapPercent: number;
  /** Нижня межа пропорційного діапазону, % (за замовч. 90% → 90..110% = точний %). */
  midFloorPercent: number;
  /** Межа середнього ступеня, % (за замовч. 80% → 80..89,99% = midTierMultiplier). */
  lowFloorPercent: number;
  /** Коефіцієнт при виконанні від lowFloorPercent до midFloorPercent (за замовч. 0,9). */
  midTierMultiplier: number;
  /** Коефіцієнт при виконанні нижче lowFloorPercent (за замовч. 0,8). */
  lowTierMultiplier: number;
}

export interface SalaryConfig {
  /** Фіксовані ставки (брутто, грн) до податків. */
  baseSalaries: Record<SalaryTier, number>;
  /** Бонус % від продажів по категоріях для ДМ (ключ = categoryId). */
  dmCategoryRates: Record<string, number>;
  /** Бонус % від продажів по категоріях для продавців С/П (ключ = categoryId). */
  sellerCategoryRates: Record<string, number>;
  /** Відсоток оплати каналу Бопіс від базової ставки категорії для продавців (за замовч. 50%). */
  sellerBopisMultiplierPercent: number;
  /** Відсоток оплати каналу Бопіс від базової ставки категорії для ДМ (за замовч. 100%). */
  dmBopisMultiplierPercent: number;
  /** Податкове утримання, % (за замовч. 23%, тобто чистими = × 0,77). */
  taxPercent: number;
  /** Шкала коефіцієнта виконання плану K(pct). */
  kpiMultiplier: SalaryKpiMultiplierConfig;
}

export const DEFAULT_SALARY_CONFIG: SalaryConfig = {
  baseSalaries: {
    dm: 25000,
    senior: 19000,
    seller: 14000,
  },
  dmCategoryRates: {},
  sellerCategoryRates: {},
  sellerBopisMultiplierPercent: 50,
  dmBopisMultiplierPercent: 100,
  taxPercent: 23,
  kpiMultiplier: {
    maxCapPercent: 110,
    midFloorPercent: 90,
    lowFloorPercent: 80,
    midTierMultiplier: 0.9,
    lowTierMultiplier: 0.8,
  },
};

export interface OverallRatingConfig {
  /** Вага загального виконання плану (Оборот), % (за замовч. 35). */
  totalPlanWeight: number;
  /** Ваги планових категорій (`categoryId -> %`; за замовч. 15% для Основного товару, Аксесуарів і Послуг). */
  categoryWeights: Record<string, number>;
  /** Вага NPS, % (за замовч. 10). */
  npsWeight: number;
  /** Вага Долі ПЛ, % (за замовч. 5). */
  loyaltyWeight: number;
  /** Вага Проникнення (відгуків), % (за замовч. 5). */
  responseWeight: number;
  /** Верхня стеля балу по кожному окремому показнику (за замовч. 120). */
  maxComponentScore: number;
}

export const DEFAULT_OVERALL_RATING_CONFIG: OverallRatingConfig = {
  totalPlanWeight: 35,
  categoryWeights: {},
  npsWeight: 10,
  loyaltyWeight: 5,
  responseWeight: 5,
  maxComponentScore: 120,
};

export interface StoreRatingsSettings {
  colleagueVisibility: StoreRatingsVisibility;
  npsThresholds: NpsThresholds;
  /** Збережені ручні прив'язки ключів магазинів із Excel-звітів до UUID у store_profiles. */
  storeReportAliases: Record<string, string>;
  /** Налаштування ставок, відсотків бонусів, Бопіс та податку для розрахунку ЗП. */
  salaryConfig: SalaryConfig;
  /** Налаштування ваг для колонки «Загальний рейтинг магазину». */
  overallRatingConfig: OverallRatingConfig;
  /** Закриті та заархівовані місяці (`YYYY-MM`, лише для перегляду в «Історії»). */
  closedMonths: string[];
}

export const DEFAULT_STORE_RATINGS_SETTINGS: StoreRatingsSettings = {
  colleagueVisibility: 'none',
  npsThresholds: DEFAULT_NPS_THRESHOLDS,
  storeReportAliases: {},
  salaryConfig: DEFAULT_SALARY_CONFIG,
  overallRatingConfig: DEFAULT_OVERALL_RATING_CONFIG,
  closedMonths: [],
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

  const parseCategoryRatesMap = (
    rawMap: unknown
  ): Record<string, number> => {
    const out: Record<string, number> = {};
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
      return out;
    }
    for (const [k, v] of Object.entries(rawMap as Record<string, unknown>)) {
      const cleanKey = k.trim();
      const num = typeof v === 'number' ? v : Number(v);
      if (cleanKey && Number.isFinite(num) && num >= 0 && num <= 100) {
        out[cleanKey] = Math.round(num * 1000) / 1000;
      }
    }
    return out;
  };

  const rawSalary =
    obj.salaryConfig && typeof obj.salaryConfig === 'object'
      ? (obj.salaryConfig as Record<string, unknown>)
      : {};
  const rawBases =
    rawSalary.baseSalaries && typeof rawSalary.baseSalaries === 'object'
      ? (rawSalary.baseSalaries as Record<string, unknown>)
      : {};
  const rawKpi =
    rawSalary.kpiMultiplier && typeof rawSalary.kpiMultiplier === 'object'
      ? (rawSalary.kpiMultiplier as Record<string, unknown>)
      : {};

  const salaryConfig: SalaryConfig = {
    baseSalaries: {
      dm: clampFiniteNumber(
        rawBases.dm,
        DEFAULT_SALARY_CONFIG.baseSalaries.dm,
        0,
        500000
      ),
      senior: clampFiniteNumber(
        rawBases.senior,
        DEFAULT_SALARY_CONFIG.baseSalaries.senior,
        0,
        500000
      ),
      seller: clampFiniteNumber(
        rawBases.seller,
        DEFAULT_SALARY_CONFIG.baseSalaries.seller,
        0,
        500000
      ),
    },
    dmCategoryRates: parseCategoryRatesMap(rawSalary.dmCategoryRates),
    sellerCategoryRates: parseCategoryRatesMap(rawSalary.sellerCategoryRates),
    sellerBopisMultiplierPercent: clampFiniteNumber(
      rawSalary.sellerBopisMultiplierPercent,
      DEFAULT_SALARY_CONFIG.sellerBopisMultiplierPercent,
      0,
      200
    ),
    dmBopisMultiplierPercent: clampFiniteNumber(
      rawSalary.dmBopisMultiplierPercent,
      DEFAULT_SALARY_CONFIG.dmBopisMultiplierPercent,
      0,
      200
    ),
    taxPercent: clampFiniteNumber(
      rawSalary.taxPercent,
      DEFAULT_SALARY_CONFIG.taxPercent,
      0,
      60
    ),
    kpiMultiplier: {
      maxCapPercent: clampFiniteNumber(
        rawKpi.maxCapPercent,
        DEFAULT_SALARY_CONFIG.kpiMultiplier.maxCapPercent,
        100,
        300
      ),
      midFloorPercent: clampFiniteNumber(
        rawKpi.midFloorPercent,
        DEFAULT_SALARY_CONFIG.kpiMultiplier.midFloorPercent,
        0,
        150
      ),
      lowFloorPercent: clampFiniteNumber(
        rawKpi.lowFloorPercent,
        DEFAULT_SALARY_CONFIG.kpiMultiplier.lowFloorPercent,
        0,
        150
      ),
      midTierMultiplier: clampFiniteNumber(
        rawKpi.midTierMultiplier,
        DEFAULT_SALARY_CONFIG.kpiMultiplier.midTierMultiplier,
        0,
        3
      ),
      lowTierMultiplier: clampFiniteNumber(
        rawKpi.lowTierMultiplier,
        DEFAULT_SALARY_CONFIG.kpiMultiplier.lowTierMultiplier,
        0,
        3
      ),
    },
  };

  const rawOverall =
    obj.overallRatingConfig && typeof obj.overallRatingConfig === 'object'
      ? (obj.overallRatingConfig as Record<string, unknown>)
      : {};

  const overallRatingConfig: OverallRatingConfig = {
    totalPlanWeight: clampFiniteNumber(
      rawOverall.totalPlanWeight,
      DEFAULT_OVERALL_RATING_CONFIG.totalPlanWeight,
      0,
      100
    ),
    categoryWeights: parseCategoryRatesMap(rawOverall.categoryWeights),
    npsWeight: clampFiniteNumber(
      rawOverall.npsWeight,
      DEFAULT_OVERALL_RATING_CONFIG.npsWeight,
      0,
      100
    ),
    loyaltyWeight: clampFiniteNumber(
      rawOverall.loyaltyWeight,
      DEFAULT_OVERALL_RATING_CONFIG.loyaltyWeight,
      0,
      100
    ),
    responseWeight: clampFiniteNumber(
      rawOverall.responseWeight,
      DEFAULT_OVERALL_RATING_CONFIG.responseWeight,
      0,
      100
    ),
    maxComponentScore: clampFiniteNumber(
      rawOverall.maxComponentScore,
      DEFAULT_OVERALL_RATING_CONFIG.maxComponentScore,
      100,
      200
    ),
  };

  const closedMonthsSet = new Set<string>();
  if (Array.isArray(obj.closedMonths)) {
    for (const item of obj.closedMonths) {
      if (
        typeof item === 'string' &&
        /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(item.trim())
      ) {
        closedMonthsSet.add(item.trim());
      }
    }
  }
  const closedMonths = Array.from(closedMonthsSet).sort((a, b) =>
    b.localeCompare(a)
  );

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
    salaryConfig,
    overallRatingConfig,
    closedMonths,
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
  /** Кількість відпрацьованих днів у місяці станом на цей зріз (`null` = авто з дня `snapshotDate`). */
  workedDays: number | null;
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
  /** Коефіцієнт зайнятості з профілю (1.0 / 0.75 / 0.5 / 0.25). */
  employmentRate?: number;
  /** Ознака оформлення як парт-таймер із профілю (фіксований K = 1,0). */
  isPartTime?: boolean;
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

/* ============================================================================
 * Модуль «Виконання плану» (категорії, план магазину, розподіл по днях/ставці, факт)
 * ============================================================================ */

export interface RatingPlanCategory {
  id: string;
  name: string;
  defaultSharePercent: number;
  /**
   * Опціональне посилання на батьківську категорію плану (напр. «Смартфони преміум» → «Основний товар»).
   * Якщо задано: категорія не має власної частки плану, вводиться окремо по УТ/Бопіс і оплачується по власній ставці ДЗП,
   * а її продажі автоматично сумуються у виконання плану батьківської категорії (та використовують її коефіцієнт K).
   */
  parentCategoryId: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Повертає активні категорії, відсортовані за `sortOrder`, потім за назвою.
 */
export function sortActivePlanCategories<
  T extends Pick<RatingPlanCategory, 'isActive' | 'sortOrder' | 'name'>,
>(categories: ReadonlyArray<T>): T[] {
  return categories
    .filter((c) => c.isActive)
    .sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'uk')
    );
}

/**
 * Визначає ефективний ID планової (кореневої) категорії для заданої категорії.
 * Якщо `parentCategoryId` посилається на активну кореневу категорію — повертає його, інакше `cat.id`.
 */
export function getEffectivePlanParentId(
  cat: Pick<RatingPlanCategory, 'id' | 'parentCategoryId'>,
  activeCategoryById: ReadonlyMap<
    string,
    Pick<RatingPlanCategory, 'id' | 'parentCategoryId'>
  >
): string {
  const pid = cat.parentCategoryId;
  if (!pid || pid === cat.id) return cat.id;
  const parent = activeCategoryById.get(pid);
  if (!parent) return cat.id;
  // Захист від багаторівневої вкладеності або циклів: приймаємо лише кореневого батька
  if (parent.parentCategoryId && parent.parentCategoryId !== parent.id && activeCategoryById.has(parent.parentCategoryId)) {
    return cat.id;
  }
  return parent.id;
}

/**
 * Повертає лише активні планові (кореневі) категорії, між якими розподіляються 100% часток плану.
 */
export function getActivePlanRootCategories(
  categories: ReadonlyArray<RatingPlanCategory>
): RatingPlanCategory[] {
  const sorted = sortActivePlanCategories(categories);
  const byId = new Map(sorted.map((c) => [c.id, c]));
  return sorted.filter((cat) => getEffectivePlanParentId(cat, byId) === cat.id);
}

/**
 * Повертає мапу `parentCategoryId -> активні підкатегорії` (для підказок і групування).
 */
export function getActiveSubcategoriesByParent(
  categories: ReadonlyArray<RatingPlanCategory>
): Map<string, RatingPlanCategory[]> {
  const sorted = sortActivePlanCategories(categories);
  const byId = new Map(sorted.map((c) => [c.id, c]));
  const map = new Map<string, RatingPlanCategory[]>();
  for (const cat of sorted) {
    const parentId = getEffectivePlanParentId(cat, byId);
    if (parentId !== cat.id) {
      const list = map.get(parentId) ?? [];
      list.push(cat);
      map.set(parentId, list);
    }
  }
  return map;
}

/**
 * Повертає всі активні категорії (кореневі + підкатегорії), згруповані так,
 * щоб підкатегорії йшли одразу після своєї батьківської категорії (зручно для УТ/Бопіс та ДЗП).
 */
export function getOrderedFactCategories(
  categories: ReadonlyArray<RatingPlanCategory>
): RatingPlanCategory[] {
  const roots = getActivePlanRootCategories(categories);
  const subsByParent = getActiveSubcategoriesByParent(categories);
  const result: RatingPlanCategory[] = [];
  for (const root of roots) {
    result.push(root);
    const subs = subsByParent.get(root.id);
    if (subs && subs.length > 0) {
      result.push(...subs);
    }
  }
  return result;
}

/** Мережеві частки категорій плану продажів на конкретний місяць (спільні для всіх магазинів). */
export interface RatingMonthlyPlanShares {
  periodMonth: string; // YYYY-MM
  categoryShares: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

export type PlanCategorySharesSource =
  | 'custom'
  | 'monthly'
  | 'inherited_monthly'
  | 'default';

export interface RatingStorePlan {
  id: string;
  storeId: string;
  periodMonth: string; // YYYY-MM
  totalPlanAmount: number;
  /** Порожній об'єкт `{}` означає використання загальномережевих часток категорій. */
  categoryShares: Record<string, number>;
  /** Опціональне перевизначення кількості днів у місяці (`null` = календарна кількість днів). */
  daysInMonth: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface RatingEmployeePlanAllocation {
  id: string;
  storeId: string;
  periodMonth: string; // YYYY-MM
  employeeId: string;
  /** Коефіцієнт зайнятості (1.0 = повна, 0.75, 0.5 = півставки тощо). */
  employmentRate: number;
  /** Кількість робочих днів / змін у місяці. */
  workingDays: number;
  /** Опціональне ручне перевизначення суми плану працівника в грн (за замовчуванням null = авто). */
  manualPlanAmount: number | null;
  /** Тарифна група ЗП (`dm` | `senior` | `seller`); `null` = автовизначення з посади. */
  salaryTier: SalaryTier | null;
  /** Помісячне перевизначення статусу парт-таймера (K = 1,0); `null` = брати з профілю. */
  isPartTime?: boolean | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface RatingPlanActual {
  id: string;
  snapshotId: string;
  /** `null` означає офіційний факт магазину; UUID — особистий факт працівника. */
  employeeId: string | null;
  categoryId: string;
  /** Факт продажів по каналу УТ (грн). */
  actualAmount: number;
  /** Факт продажів по каналу Бопіс (грн); загальний факт = `actualAmount + bopisAmount`. */
  bopisAmount: number;
  createdAt: string;
  updatedAt: string;
}

export const EMPLOYMENT_RATE_PRESETS = [
  { value: 1, label: 'Повна (1,0)' },
  { value: 0.75, label: '0,75 ставки' },
  { value: 0.5, label: 'Півставки (0,5)' },
  { value: 0.25, label: '0,25 ставки' },
] as const;

export type PlanCompletionTone = 'good' | 'warn' | 'bad' | 'none';

/**
 * Кольорова зона виконання плану:
 * - `>= 100%` → `'good'` (зелений)
 * - `90%..99,99%` → `'warn'` (жовтий)
 * - `< 90%` → `'bad'` (червоний)
 */
export function getPlanCompletionTone(
  completionPercent: number | null
): PlanCompletionTone {
  if (completionPercent === null || !Number.isFinite(completionPercent)) {
    return 'none';
  }
  if (completionPercent >= 100) return 'good';
  if (completionPercent >= 90) return 'warn';
  return 'bad';
}

/**
 * Повертає `true` лише для категорій, по яких відстежується фактична частка в обороті
 * («Аксесуари» та «Послуги»). Для «Основного товару», «Смартфонів преміум» тощо частка не виводиться.
 */
export function isTrackedActualShareCategory(name: string): boolean {
  const lower = name
    .trim()
    .toLowerCase()
    .replace(/a/g, 'а')
    .replace(/c/g, 'с');
  return (
    lower.includes('аксесуар') ||
    lower.includes('акс') ||
    /(?:^|\s)асс(?:$|\s)/.test(lower) ||
    lower.includes('послуг') ||
    lower.includes('сервіс') ||
    lower.includes('услуг')
  );
}

/**
 * Кольорова зона фактичної частки категорії в обороті відносно планової частки:
 * застосовується лише до «Аксесуари» та «Послуги» (`Факт частка ÷ Планова частка`
 * за порогом <90% червоний / 90–100% жовтий / >=100% зелений).
 */
export function getActualShareTone(
  actualSharePercent: number | null,
  plannedSharePercent: number | null,
  categoryName?: string
): PlanCompletionTone {
  if (categoryName && !isTrackedActualShareCategory(categoryName)) {
    return 'none';
  }
  if (
    actualSharePercent === null ||
    plannedSharePercent === null ||
    !Number.isFinite(actualSharePercent) ||
    !Number.isFinite(plannedSharePercent) ||
    plannedSharePercent <= 0
  ) {
    return 'none';
  }
  const ratioPercent = (actualSharePercent / plannedSharePercent) * 100;
  return getPlanCompletionTone(ratioPercent);
}

export function formatUahAmount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return `${formatNumericUk(Math.round(value))} грн`;
}

export function parseStorePlanCategoryShares(
  raw: unknown
): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, number> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = key.trim();
    const num = typeof val === 'number' ? val : Number(val);
    if (cleanKey && Number.isFinite(num) && num >= 0 && num <= 100) {
      result[cleanKey] = Math.round(num * 100) / 100;
    }
  }
  return result;
}

/**
 * Повертає мережеві частки категорій (%) для конкретного звітного місяця:
 * 1) Явно задані частки на цей місяць (`monthly`);
 * 2) Інакше найсвіжіші частки попереднього місяця (`inherited_monthly`);
 * 3) Інакше стартові частки за замовчуванням із довідника категорій (`default`).
 */
export function resolveNetworkMonthlyCategoryShares(
  categories: RatingPlanCategory[],
  monthlyPlanShares?: ReadonlyArray<
    Pick<RatingMonthlyPlanShares, 'periodMonth' | 'categoryShares'>
  > | null,
  periodMonth?: string | null
): {
  shares: Record<string, number>;
  source: Exclude<PlanCategorySharesSource, 'custom'>;
  sourceMonth: string | null;
  totalSharePercent: number;
} {
  const active = getActivePlanRootCategories(categories);
  const hasAnyActiveShare = (map: Record<string, number>) =>
    active.some((cat) => Object.prototype.hasOwnProperty.call(map, cat.id));

  let matchedMap: Record<string, number> | null = null;
  let source: Exclude<PlanCategorySharesSource, 'custom'> = 'default';
  let sourceMonth: string | null = null;

  if (monthlyPlanShares && monthlyPlanShares.length > 0 && periodMonth) {
    const exact = monthlyPlanShares.find(
      (m) => m.periodMonth === periodMonth && hasAnyActiveShare(m.categoryShares)
    );
    if (exact) {
      matchedMap = exact.categoryShares;
      source = 'monthly';
      sourceMonth = exact.periodMonth;
    } else {
      const prevCandidates = monthlyPlanShares
        .filter(
          (m) =>
            m.periodMonth < periodMonth && hasAnyActiveShare(m.categoryShares)
        )
        .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth));
      if (prevCandidates[0]) {
        matchedMap = prevCandidates[0].categoryShares;
        source = 'inherited_monthly';
        sourceMonth = prevCandidates[0].periodMonth;
      }
    }
  }

  const shares: Record<string, number> = {};
  let total = 0;

  for (const cat of active) {
    const rawShare = matchedMap
      ? (matchedMap[cat.id] ?? 0)
      : cat.defaultSharePercent;
    const clamped = Math.min(100, Math.max(0, Math.round(rawShare * 100) / 100));
    shares[cat.id] = clamped;
    total += clamped;
  }

  return {
    shares,
    source,
    sourceMonth,
    totalSharePercent: Math.round(total * 100) / 100,
  };
}

/**
 * Повертає ефективні частки категорій (%) для магазину:
 * 1) Індивідуальні частки магазину (`storePlan.categoryShares`), якщо задано;
 * 2) Мережеві частки обраного місяця (`rating_monthly_plan_shares`) або успадковані з попереднього;
 * 3) Стартові частки за замовчуванням із довідника категорій.
 */
export function resolveStoreCategoryShares(
  categories: RatingPlanCategory[],
  storePlan?: Pick<RatingStorePlan, 'categoryShares'> | null,
  monthlyPlanShares?: ReadonlyArray<
    Pick<RatingMonthlyPlanShares, 'periodMonth' | 'categoryShares'>
  > | null,
  periodMonth?: string | null
): {
  shares: Record<string, number>;
  isCustom: boolean;
  source: PlanCategorySharesSource;
  sourceMonth: string | null;
  totalSharePercent: number;
} {
  const active = getActivePlanRootCategories(categories);
  const customMap = storePlan?.categoryShares ?? {};
  const hasCustomOverride = active.some((cat) =>
    Object.prototype.hasOwnProperty.call(customMap, cat.id)
  );

  if (hasCustomOverride) {
    const shares: Record<string, number> = {};
    let total = 0;

    for (const cat of active) {
      const rawShare = customMap[cat.id] ?? 0;
      const clamped = Math.min(
        100,
        Math.max(0, Math.round(rawShare * 100) / 100)
      );
      shares[cat.id] = clamped;
      total += clamped;
    }

    return {
      shares,
      isCustom: true,
      source: 'custom',
      sourceMonth: null,
      totalSharePercent: Math.round(total * 100) / 100,
    };
  }

  const network = resolveNetworkMonthlyCategoryShares(
    categories,
    monthlyPlanShares,
    periodMonth
  );
  return {
    shares: network.shares,
    isCustom: false,
    source: network.source,
    sourceMonth: network.sourceMonth,
    totalSharePercent: network.totalSharePercent,
  };
}

export interface StorePlanMonthWeightAggregate {
  storeId: string;
  periodMonth: string;
  /** Сумарна вага (`робочі дні × ставка`) усіх працівників магазину з авторозрахунком. */
  totalAutoWeight: number;
  /** Сума ручних планів (`manual_plan_amount`) усіх працівників магазину. */
  totalManualPlanAmount: number;
}

export interface StoreSnapshotActualsAggregate {
  snapshotId: string;
  categoryId: string;
  utAmount: number;
  bopisAmount: number;
}

export interface ComputedEmployeePlanTarget {
  employeeId: string;
  employmentRate: number;
  workingDays: number;
  weight: number;
  sharePercent: number;
  targetAmount: number;
  isManual: boolean;
}

/**
 * Пропорційно розподіляє місячний план магазину між працівниками
 * за формулою `Вага = Робочі дні × Коефіцієнт зайнятості`
 * (з підтримкою опціонального ручного перевизначення `manualPlanAmount`
 * та агрегованої ваги магазину, коли колеги приховані RLS).
 */
export function computeEmployeePlanTargets(input: {
  storeTotalPlan: number;
  employeeIds: string[];
  allocations: Array<
    Pick<
      RatingEmployeePlanAllocation,
      'employeeId' | 'employmentRate' | 'workingDays' | 'manualPlanAmount'
    >
  >;
  defaultRateByEmployeeId?: ReadonlyMap<string, number>;
  storeWeightAggregate?: Pick<
    StorePlanMonthWeightAggregate,
    'totalAutoWeight' | 'totalManualPlanAmount'
  > | null;
}): Map<string, ComputedEmployeePlanTarget> {
  const allocByEmp = new Map(input.allocations.map((a) => [a.employeeId, a]));
  const allEmpIds = Array.from(
    new Set([
      ...input.employeeIds,
      ...input.allocations.map((a) => a.employeeId),
    ])
  );

  const storeTotal = Math.max(0, Number(input.storeTotalPlan) || 0);
  let manualSum = 0;
  let totalWeight = 0;

  const prelim = allEmpIds.map((empId) => {
    const alloc = allocByEmp.get(empId);
    const defaultRate = input.defaultRateByEmployeeId?.get(empId);
    const fallbackRate =
      defaultRate !== undefined &&
      Number.isFinite(defaultRate) &&
      defaultRate > 0 &&
      defaultRate <= 2
        ? defaultRate
        : 1;
    const employmentRate = alloc
      ? Math.max(0, Math.min(2, Number(alloc.employmentRate) || 0))
      : fallbackRate;
    const workingDays = alloc
      ? Math.max(0, Math.min(31, Number(alloc.workingDays) || 0))
      : 0;
    const manualPlanAmount =
      alloc &&
      alloc.manualPlanAmount !== null &&
      Number.isFinite(alloc.manualPlanAmount) &&
      alloc.manualPlanAmount >= 0
        ? Math.round(alloc.manualPlanAmount)
        : null;

    const weight = Math.round(workingDays * employmentRate * 100) / 100;
    if (manualPlanAmount !== null) {
      manualSum += manualPlanAmount;
    } else {
      totalWeight += weight;
    }

    return {
      employeeId: empId,
      employmentRate,
      workingDays,
      weight,
      manualPlanAmount,
    };
  });

  const effectiveManualSum =
    input.storeWeightAggregate &&
    input.storeWeightAggregate.totalManualPlanAmount > manualSum
      ? input.storeWeightAggregate.totalManualPlanAmount
      : manualSum;
  const effectiveTotalWeight =
    input.storeWeightAggregate &&
    input.storeWeightAggregate.totalAutoWeight > totalWeight
      ? input.storeWeightAggregate.totalAutoWeight
      : totalWeight;

  const remainingForAuto = Math.max(0, storeTotal - effectiveManualSum);
  const result = new Map<string, ComputedEmployeePlanTarget>();

  for (const item of prelim) {
    const isManual = item.manualPlanAmount !== null;
    const targetAmount = isManual
      ? item.manualPlanAmount!
      : effectiveTotalWeight > 0 && item.weight > 0
        ? Math.round((remainingForAuto * item.weight) / effectiveTotalWeight)
        : 0;

    const sharePercent =
      storeTotal > 0
        ? Math.round((targetAmount / storeTotal) * 10000) / 100
        : 0;

    result.set(item.employeeId, {
      employeeId: item.employeeId,
      employmentRate: item.employmentRate,
      workingDays: item.workingDays,
      weight: item.weight,
      sharePercent,
      targetAmount,
      isManual,
    });
  }

  return result;
}

export interface ComputedSalesPlanCategoryItem {
  categoryId: string;
  name: string;
  /** Назви підкатегорій оплати, чиї продажі автоматично просумовано в цю категорію плану. */
  includedSubcategoryNames: string[];
  sharePercent: number;
  planAmount: number | null;
  actualAmount: number | null;
  completionPercent: number | null;
  remainingAmount: number | null;
  actualSharePercent: number | null;
  actualShareTone: PlanCompletionTone;
  tone: PlanCompletionTone;
}

export interface ComputedSalesPlanSummary {
  totalPlanAmount: number | null;
  totalActualAmount: number | null;
  totalCompletionPercent: number | null;
  totalRemainingAmount: number | null;
  totalSharePercent: number;
  tone: PlanCompletionTone;
  hasPlan: boolean;
  hasActuals: boolean;
  hasAnyData: boolean;
  categories: ComputedSalesPlanCategoryItem[];
}

export function computeSalesPlanSummary(input: {
  totalPlanAmount: number | null;
  categories: RatingPlanCategory[];
  categoryShares: Record<string, number>;
  actualsByCategory: Map<string, number>;
  /** Для закритих архівних місяців приховує пізніше додані категорії з нульовою часткою та нульовим фактом. */
  hideZeroCategories?: boolean;
}): ComputedSalesPlanSummary {
  const allActiveCategories = sortActivePlanCategories(input.categories);
  const activeById = new Map(allActiveCategories.map((c) => [c.id, c]));
  const rootPlanCategories = getActivePlanRootCategories(input.categories);
  const subsByParent = getActiveSubcategoriesByParent(input.categories);

  // Сумуємо продажі підкатегорій (напр. «Смартфони преміум») у їх батьківську категорію плану («Основний товар»)
  const rolledActuals = new Map<string, number>();
  const rolledHasActual = new Set<string>();
  for (const cat of allActiveCategories) {
    const val = input.actualsByCategory.get(cat.id);
    if (val !== undefined && Number.isFinite(val)) {
      const targetId = getEffectivePlanParentId(cat, activeById);
      rolledActuals.set(targetId, (rolledActuals.get(targetId) ?? 0) + val);
      rolledHasActual.add(targetId);
    }
  }

  const filteredActive = input.hideZeroCategories
    ? rootPlanCategories.filter((cat) => {
        const share = Number(input.categoryShares[cat.id] ?? 0) || 0;
        const actual = rolledActuals.get(cat.id) ?? 0;
        return share > 0 || actual > 0;
      })
    : rootPlanCategories;
  const activeCategories =
    filteredActive.length > 0 ? filteredActive : rootPlanCategories;

  const totalPlanAmount =
    input.totalPlanAmount !== null &&
    Number.isFinite(input.totalPlanAmount) &&
    input.totalPlanAmount > 0
      ? Math.round(input.totalPlanAmount)
      : null;

  const hasPlan = totalPlanAmount !== null;

  let actualSum = 0;
  let hasActuals = false;
  for (const cat of activeCategories) {
    if (rolledHasActual.has(cat.id)) {
      const val = rolledActuals.get(cat.id) ?? 0;
      actualSum += val;
      hasActuals = true;
    }
  }
  const totalActualAmount = hasActuals ? Math.round(actualSum) : null;

  let totalSharePercent = 0;
  const categories: ComputedSalesPlanCategoryItem[] = activeCategories.map(
    (cat) => {
      const sharePercent = Math.min(
        100,
        Math.max(
          0,
          Number(input.categoryShares[cat.id] ?? cat.defaultSharePercent) || 0
        )
      );
      totalSharePercent += sharePercent;

      const planAmount =
        totalPlanAmount !== null
          ? Math.round(totalPlanAmount * (sharePercent / 100))
          : null;
      const actualAmount = rolledHasActual.has(cat.id)
        ? Math.round(rolledActuals.get(cat.id) ?? 0)
        : null;

      const completionPercent =
        planAmount !== null && planAmount > 0 && actualAmount !== null
          ? Math.round((actualAmount / planAmount) * 10000) / 100
          : null;

      const remainingAmount =
        planAmount !== null && actualAmount !== null
          ? Math.round(planAmount - actualAmount)
          : null;

      const actualSharePercent =
        totalActualAmount !== null &&
        totalActualAmount > 0 &&
        actualAmount !== null
          ? Math.round((actualAmount / totalActualAmount) * 10000) / 100
          : null;

      const subs = (subsByParent.get(cat.id) ?? []).filter((sub) => {
        if (!input.hideZeroCategories) return true;
        return (input.actualsByCategory.get(sub.id) ?? 0) > 0;
      });

      return {
        categoryId: cat.id,
        name: cat.name,
        includedSubcategoryNames: subs.map((s) => s.name),
        sharePercent: Math.round(sharePercent * 100) / 100,
        planAmount,
        actualAmount,
        completionPercent,
        remainingAmount,
        actualSharePercent,
        actualShareTone: getActualShareTone(
          actualSharePercent,
          sharePercent,
          cat.name
        ),
        tone: getPlanCompletionTone(completionPercent),
      };
    }
  );

  const totalCompletionPercent =
    totalPlanAmount !== null &&
    totalPlanAmount > 0 &&
    totalActualAmount !== null
      ? Math.round((totalActualAmount / totalPlanAmount) * 10000) / 100
      : null;

  const totalRemainingAmount =
    totalPlanAmount !== null && totalActualAmount !== null
      ? Math.round(totalPlanAmount - totalActualAmount)
      : null;

  return {
    totalPlanAmount,
    totalActualAmount,
    totalCompletionPercent,
    totalRemainingAmount,
    totalSharePercent: Math.round(totalSharePercent * 100) / 100,
    tone: getPlanCompletionTone(totalCompletionPercent),
    hasPlan,
    hasActuals,
    hasAnyData: hasPlan || hasActuals,
    categories,
  };
}

/* ============================================================================
 * Денний план (100% / 110%), прогноз виконання, канали УТ + Бопіс та ЗП
 * ============================================================================ */

export function inferSalaryTierFromPosition(
  positionName: string | null | undefined
): SalaryTier {
  const lower = String(positionName ?? '').trim().toLowerCase();
  if (
    lower.includes('директор') ||
    lower.includes('керівник') ||
    lower === 'дм' ||
    lower.includes(' дм') ||
    lower.startsWith('дм ')
  ) {
    return 'dm';
  }
  if (lower.includes('старш')) {
    return 'senior';
  }
  return 'seller';
}

export function getDefaultCategoryBonusRate(
  categoryName: string,
  role: 'dm' | 'seller'
): number {
  const lower = categoryName.trim().toLowerCase();
  if (
    lower.includes('преміум') ||
    lower.includes('премиум') ||
    lower.includes('premium') ||
    lower.includes('флагман') ||
    lower.includes('flagship')
  ) {
    return role === 'dm' ? 0.15 : 0.3;
  }
  if (lower.includes('основн') || lower.includes('товар')) {
    return role === 'dm' ? 0.15 : 0.4;
  }
  if (lower.includes('аксесуар') || lower.includes('акс') || lower.includes('асс')) {
    return role === 'dm' ? 2.0 : 5.0;
  }
  if (lower.includes('послуг') || lower.includes('сервіс')) {
    return role === 'dm' ? 4.5 : 20.0;
  }
  return 0;
}

export function resolveCategoryBonusRate(
  category: Pick<RatingPlanCategory, 'id' | 'name'>,
  config: SalaryConfig,
  role: 'dm' | 'seller'
): number {
  const map = role === 'dm' ? config.dmCategoryRates : config.sellerCategoryRates;
  if (
    Object.prototype.hasOwnProperty.call(map, category.id) &&
    Number.isFinite(map[category.id])
  ) {
    return map[category.id];
  }
  return getDefaultCategoryBonusRate(category.name, role);
}

/**
 * Повертає коефіцієнт K(completionPercent) за шкалою виконання плану:
 * - > 110% → 1.1
 * - 90%..110% → точний відсоток (0.90..1.10)
 * - 80%..89.99% → 0.9
 * - < 80% → 0.8
 */
export function computeSalaryKpiMultiplier(
  completionPercent: number | null,
  config: SalaryConfig
): number {
  const {
    maxCapPercent,
    midFloorPercent,
    lowFloorPercent,
    midTierMultiplier,
    lowTierMultiplier,
  } = config.kpiMultiplier;

  if (completionPercent === null || !Number.isFinite(completionPercent)) {
    return lowTierMultiplier;
  }
  if (completionPercent > maxCapPercent) {
    return maxCapPercent / 100;
  }
  if (completionPercent >= midFloorPercent) {
    return completionPercent / 100;
  }
  if (completionPercent >= lowFloorPercent) {
    return midTierMultiplier;
  }
  return lowTierMultiplier;
}

export function getCalendarDaysInMonth(periodMonth: string): number {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(periodMonth.trim());
  if (!match) return 30;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export interface AutoMonthDaysProgress {
  daysInMonth: number;
  workedDays: number;
  remainingDays: number;
}

/**
 * Автоматично визначає календарну кількість днів у робочому місяці,
 * повних відпрацьованих днів (на ранок сьогодні = `сьогодні - 1`, бо показники
 * вносяться зранку до початку робочого дня) та залишок днів:
 * - Закритий або минулий місяць: `workedDays = daysInMonth`, `remainingDays = 0`.
 * - Поточний відкритий місяць (напр., 15 січня): `workedDays = 14`, `remainingDays = 17` (1 січня: `0` і `31`).
 * - Майбутній місяць: `workedDays = 0`, `remainingDays = daysInMonth`.
 */
export function computeAutoMonthDays(input: {
  periodMonth: string;
  todayIsoDate?: string;
  isClosed?: boolean;
  daysInMonthOverride?: number | null;
}): AutoMonthDaysProgress {
  const periodMonth = input.periodMonth.trim();
  const daysInMonth =
    input.daysInMonthOverride &&
    input.daysInMonthOverride >= 1 &&
    input.daysInMonthOverride <= 31
      ? Math.round(input.daysInMonthOverride)
      : getCalendarDaysInMonth(periodMonth);

  const todayIso =
    input.todayIsoDate && /^\d{4}-\d{2}-\d{2}$/.test(input.todayIsoDate.trim())
      ? input.todayIsoDate.trim()
      : getKyivTodayIsoDate();
  const todayMonth = todayIso.slice(0, 7);
  const todayDay = Number(todayIso.slice(8, 10));

  if (input.isClosed || periodMonth < todayMonth) {
    return { daysInMonth, workedDays: daysInMonth, remainingDays: 0 };
  }
  if (periodMonth > todayMonth) {
    return { daysInMonth, workedDays: 0, remainingDays: daysInMonth };
  }

  const workedDays = Math.max(
    0,
    Math.min(daysInMonth, Number.isFinite(todayDay) ? todayDay - 1 : 0)
  );
  return {
    daysInMonth,
    workedDays,
    remainingDays: Math.max(0, daysInMonth - workedDays),
  };
}

/**
 * Повертає наступний рекомендований відкритий робочий місяць (`YYYY-MM`),
 * починаючи від поточного місяця за Києвом (якщо він уже закритий — бере наступний).
 */
export function getNextSuggestedOpenMonth(
  closedMonths: readonly string[],
  todayIsoDate?: string
): string {
  const closedSet = new Set(closedMonths);
  const baseIso =
    todayIsoDate && /^\d{4}-\d{2}-\d{2}$/.test(todayIsoDate.trim())
      ? todayIsoDate.trim()
      : getKyivTodayIsoDate();
  let year = Number(baseIso.slice(0, 4));
  let month = Number(baseIso.slice(5, 7));

  for (let i = 0; i < 24; i += 1) {
    const candidate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
    if (!closedSet.has(candidate)) {
      return candidate;
    }
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }

  return baseIso.slice(0, 7);
}

export type StorePlanActualsSource = 'store' | 'employees_sum' | 'mixed' | 'none';

export interface ResolvedStorePlanActuals {
  utByCategory: Map<string, number>;
  bopisByCategory: Map<string, number>;
  totalByCategory: Map<string, number>;
  source: StorePlanActualsSource;
  hasAnyActual: boolean;
}

/**
 * Повертає фактичні продажі (УТ, Бопіс, разом) по категоріях для магазину:
 * якщо для категорії адмін вніс окремий офіційний факт магазину (`employeeId === null`) —
 * використовується він; інакше автоматично сумується факт усіх працівників (`employeeId !== null`).
 */
export function resolveStorePlanActualsByCategory(
  snapshotActuals: ReadonlyArray<
    Pick<RatingPlanActual, 'employeeId' | 'categoryId' | 'actualAmount' | 'bopisAmount'>
  >,
  categories: ReadonlyArray<Pick<RatingPlanCategory, 'id' | 'isActive'>>,
  storeAggregatedActuals?: ReadonlyArray<
    Pick<StoreSnapshotActualsAggregate, 'categoryId' | 'utAmount' | 'bopisAmount'>
  > | null
): ResolvedStorePlanActuals {
  const activeCatIds = categories.filter((c) => c.isActive).map((c) => c.id);

  const storeRowByCat = new Map<string, { ut: number; bopis: number }>();
  const empSumByCat = new Map<string, { ut: number; bopis: number; count: number }>();
  const aggByCat = new Map<string, { ut: number; bopis: number }>();

  for (const agg of storeAggregatedActuals ?? []) {
    aggByCat.set(agg.categoryId, {
      ut: Math.max(0, Number(agg.utAmount) || 0),
      bopis: Math.max(0, Number(agg.bopisAmount) || 0),
    });
  }

  for (const row of snapshotActuals) {
    const ut = Math.max(0, Number(row.actualAmount) || 0);
    const bopis = Math.max(0, Number(row.bopisAmount) || 0);

    if (row.employeeId === null) {
      storeRowByCat.set(row.categoryId, { ut, bopis });
    } else {
      const prev = empSumByCat.get(row.categoryId) ?? { ut: 0, bopis: 0, count: 0 };
      prev.ut += ut;
      prev.bopis += bopis;
      prev.count += 1;
      empSumByCat.set(row.categoryId, prev);
    }
  }

  const utByCategory = new Map<string, number>();
  const bopisByCategory = new Map<string, number>();
  const totalByCategory = new Map<string, number>();

  let usedStoreCount = 0;
  let usedEmpSumCount = 0;

  for (const catId of activeCatIds) {
    const official = storeRowByCat.get(catId);
    const serverAgg = aggByCat.get(catId);
    const empSum = empSumByCat.get(catId);

    if (official) {
      utByCategory.set(catId, Math.round(official.ut * 100) / 100);
      bopisByCategory.set(catId, Math.round(official.bopis * 100) / 100);
      totalByCategory.set(
        catId,
        Math.round((official.ut + official.bopis) * 100) / 100
      );
      usedStoreCount += 1;
    } else if (serverAgg) {
      utByCategory.set(catId, Math.round(serverAgg.ut * 100) / 100);
      bopisByCategory.set(catId, Math.round(serverAgg.bopis * 100) / 100);
      totalByCategory.set(
        catId,
        Math.round((serverAgg.ut + serverAgg.bopis) * 100) / 100
      );
      usedEmpSumCount += 1;
    } else if (empSum && empSum.count > 0) {
      utByCategory.set(catId, Math.round(empSum.ut * 100) / 100);
      bopisByCategory.set(catId, Math.round(empSum.bopis * 100) / 100);
      totalByCategory.set(
        catId,
        Math.round((empSum.ut + empSum.bopis) * 100) / 100
      );
      usedEmpSumCount += 1;
    }
  }

  let source: StorePlanActualsSource = 'none';
  if (usedStoreCount > 0 && usedEmpSumCount > 0) source = 'mixed';
  else if (usedStoreCount > 0) source = 'store';
  else if (usedEmpSumCount > 0) source = 'employees_sum';

  return {
    utByCategory,
    bopisByCategory,
    totalByCategory,
    source,
    hasAnyActual: usedStoreCount > 0 || usedEmpSumCount > 0,
  };
}

/**
 * Повертає мапу сумарного факту (`УТ + Бопіс`) працівника по категоріях.
 */
export function buildEmployeePlanActualsTotalMap(
  snapshotActuals: ReadonlyArray<
    Pick<RatingPlanActual, 'employeeId' | 'categoryId' | 'actualAmount' | 'bopisAmount'>
  >,
  employeeId: string
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of snapshotActuals) {
    if (row.employeeId === employeeId) {
      const total =
        Math.max(0, Number(row.actualAmount) || 0) +
        Math.max(0, Number(row.bopisAmount) || 0);
      map.set(row.categoryId, Math.round(total * 100) / 100);
    }
  }
  return map;
}

export interface StoreSalesDashboardCategoryCell {
  categoryId: string;
  name: string;
  /** Назви підкатегорій оплати, продажі яких включено в цю планову категорію. */
  includedSubcategoryNames: string[];
  sharePercent: number;
  planAmount: number | null;
  utAmount: number;
  bopisAmount: number;
  totalActualAmount: number;
  hasActual: boolean;
  factCompletionPercent: number | null;
  factTone: PlanCompletionTone;
  forecastCompletionPercent: number | null;
  forecastTone: PlanCompletionTone;
  actualSharePercent: number | null;
  actualShareTone: PlanCompletionTone;
  factBonusGross: number;
  forecastBonusGross: number;
}

/** Роздільний факт продажів (УТ / Бопіс) та розрахований ДЗП по кожній категорії, включно з підкатегоріями оплати. */
export interface StoreSalesDashboardFactCategoryCell {
  categoryId: string;
  name: string;
  parentCategoryId: string | null;
  utAmount: number;
  bopisAmount: number;
  totalActualAmount: number;
  hasActual: boolean;
  bonusRatePercent: number;
  kpiPlanCategoryId: string;
  factBonusGross: number;
  forecastBonusGross: number;
}

export interface StoreSalesDashboardEmployeeRow {
  employeeId: string;
  displayName: string;
  positionName: string | null;
  salaryTier: SalaryTier;
  employmentRate: number;
  /** Чи оформлений як парт-таймер (фіксований коефіцієнт ДЗП K = 1,0). */
  isPartTime: boolean;
  workingDays: number;
  shareOfStorePercent: number;
  isManualPlan: boolean;
  totalPlanAmount: number | null;
  totalUtAmount: number;
  totalBopisAmount: number;
  totalActualAmount: number;
  hasActual: boolean;
  totalFactCompletionPercent: number | null;
  totalFactTone: PlanCompletionTone;
  totalForecastCompletionPercent: number | null;
  totalForecastTone: PlanCompletionTone;
  /** Планові (кореневі) категорії — підкатегорії просумовані у свою батьківську категорію. */
  categories: StoreSalesDashboardCategoryCell[];
  /** Усі активні факт-категорії роздільно (включно з підкатегоріями оплати на кшталт «Смартфони преміум»). */
  factCategories: StoreSalesDashboardFactCategoryCell[];
  baseSalaryGross: number;
  factGrossSalary: number | null;
  factNetSalary: number | null;
  forecastGrossSalary: number | null;
  forecastNetSalary: number | null;
}

export interface StoreSalesDailyTargetItem {
  key: string; // 'total' | categoryId
  name: string;
  plan100Amount: number | null;
  plan110Amount: number | null;
  actualAmount: number;
  dailyTo100: number | null;
  dailyTo110: number | null;
}

export interface ComputedStoreSalesDashboard {
  periodMonth: string;
  daysInMonth: number;
  workedDays: number;
  remainingDays: number;
  actualsSource: StorePlanActualsSource;
  /** Планові (кореневі) категорії для вкладки «План, виконання (%) та ЗП». */
  activeCategories: RatingPlanCategory[];
  /** Усі активні категорії (включно з підкатегоріями оплати) для вкладки «Факт: УТ та Бопіс». */
  factCategories: RatingPlanCategory[];
  dailyTargets: StoreSalesDailyTargetItem[];
  employeeRows: StoreSalesDashboardEmployeeRow[];
  storeRow: {
    totalPlanAmount: number | null;
    totalUtAmount: number;
    totalBopisAmount: number;
    totalActualAmount: number;
    hasActual: boolean;
    totalFactCompletionPercent: number | null;
    totalFactTone: PlanCompletionTone;
    totalForecastCompletionPercent: number | null;
    totalForecastTone: PlanCompletionTone;
    categories: StoreSalesDashboardCategoryCell[];
    factCategories: StoreSalesDashboardFactCategoryCell[];
    dmBaseSalaryGross: number;
    dmFactGrossSalary: number | null;
    dmFactNetSalary: number | null;
    dmForecastGrossSalary: number | null;
    dmForecastNetSalary: number | null;
  };
}

/**
 * Повний розрахунок таблиці плану, факту (УТ + Бопіс), денного плану (100% / 110%),
 * прогнозу виконання та чистої ЗП (факт і прогноз) для продавців і ДМ магазину.
 * Підтримує підкатегорії оплати (`parentCategoryId`): продажі вводяться роздільно й оплачуються
 * за власним % ДЗП, але автоматично сумуються у виконання плану батьківської категорії
 * та використовують її коефіцієнт K.
 */
export function computeStoreSalesDashboard(input: {
  periodMonth: string;
  snapshotDate: string;
  /** Поточна дата за Києвом (`YYYY-MM-DD`) для автоматичного підрахунку повних відпрацьованих днів (`сьогодні - 1`). */
  todayIsoDate?: string;
  /** Якщо `true`, місяць закрито в архів (`workedDays = daysInMonth`, `remainingDays = 0`). */
  isClosedMonth?: boolean;
  /** Опціональне явне перевизначення відпрацьованих днів (для тестів / історичної звірки). */
  workedDaysOverride?: number | null;
  storePlan?: Pick<
    RatingStorePlan,
    'totalPlanAmount' | 'categoryShares' | 'daysInMonth'
  > | null;
  categories: RatingPlanCategory[];
  categoryShares: Record<string, number>;
  employees: RatingEmployeeRef[];
  allocations: RatingEmployeePlanAllocation[];
  snapshotActuals: RatingPlanActual[];
  salaryConfig: SalaryConfig;
  storeWeightAggregate?: Pick<
    StorePlanMonthWeightAggregate,
    'totalAutoWeight' | 'totalManualPlanAmount'
  > | null;
  storeAggregatedActuals?: ReadonlyArray<
    Pick<StoreSnapshotActualsAggregate, 'categoryId' | 'utAmount' | 'bopisAmount'>
  > | null;
}): ComputedStoreSalesDashboard {
  const allOrderedFactCategories = getOrderedFactCategories(input.categories);
  const allActiveById = new Map(allOrderedFactCategories.map((c) => [c.id, c]));
  const allRootPlanCategories = getActivePlanRootCategories(input.categories);
  const allSubsByParent = getActiveSubcategoriesByParent(input.categories);

  // Для закритого архівного місяця приховуємо пізніше додані категорії/підкатегорії без факту і без частки
  const catsWithActual = new Set<string>();
  const rootsWithActual = new Set<string>();
  if (input.isClosedMonth) {
    for (const act of input.snapshotActuals) {
      if ((Number(act.actualAmount) || 0) > 0 || (Number(act.bopisAmount) || 0) > 0) {
        catsWithActual.add(act.categoryId);
        const catObj = allActiveById.get(act.categoryId);
        if (catObj) {
          rootsWithActual.add(getEffectivePlanParentId(catObj, allActiveById));
        }
      }
    }
    for (const agg of input.storeAggregatedActuals ?? []) {
      if ((Number(agg.utAmount) || 0) > 0 || (Number(agg.bopisAmount) || 0) > 0) {
        catsWithActual.add(agg.categoryId);
        const catObj = allActiveById.get(agg.categoryId);
        if (catObj) {
          rootsWithActual.add(getEffectivePlanParentId(catObj, allActiveById));
        }
      }
    }
  }

  let activeCategories = allRootPlanCategories;
  if (input.isClosedMonth) {
    const filteredRoots = allRootPlanCategories.filter((cat) => {
      const share = Number(input.categoryShares[cat.id] ?? 0) || 0;
      return share > 0 || rootsWithActual.has(cat.id);
    });
    if (filteredRoots.length > 0) {
      activeCategories = filteredRoots;
    }
  }

  const activeRootIds = new Set(activeCategories.map((c) => c.id));
  const factCategories = allOrderedFactCategories.filter((cat) => {
    const rootId = getEffectivePlanParentId(cat, allActiveById);
    if (!activeRootIds.has(rootId)) return false;
    if (input.isClosedMonth && rootId !== cat.id) {
      // У закритому архіві показуємо підкатегорію лише якщо по ній реально були продажі
      return catsWithActual.has(cat.id);
    }
    return true;
  });

  const factCatIdsSet = new Set(factCategories.map((c) => c.id));
  const visibleSubsByParent = new Map<string, RatingPlanCategory[]>();
  for (const root of activeCategories) {
    const subs = (allSubsByParent.get(root.id) ?? []).filter((sub) =>
      factCatIdsSet.has(sub.id)
    );
    if (subs.length > 0) {
      visibleSubsByParent.set(root.id, subs);
    }
  }

  const autoDays = computeAutoMonthDays({
    periodMonth: input.periodMonth,
    todayIsoDate: input.todayIsoDate,
    isClosed: input.isClosedMonth,
    daysInMonthOverride: input.storePlan?.daysInMonth,
  });

  const daysInMonth = autoDays.daysInMonth;
  const workedDays =
    input.workedDaysOverride !== undefined &&
    input.workedDaysOverride !== null &&
    Number.isFinite(input.workedDaysOverride) &&
    input.workedDaysOverride >= 0 &&
    input.workedDaysOverride <= 31
      ? Math.max(0, Math.min(daysInMonth, Math.round(input.workedDaysOverride)))
      : autoDays.workedDays;
  const remainingDays = Math.max(0, daysInMonth - workedDays);
  const forecastScale = workedDays > 0 ? daysInMonth / workedDays : null;
  const netFactor = Math.max(0, 1 - input.salaryConfig.taxPercent / 100);

  const storeTotalPlan =
    input.storePlan && input.storePlan.totalPlanAmount > 0
      ? Math.round(input.storePlan.totalPlanAmount)
      : null;

  const allocByEmp = new Map(input.allocations.map((a) => [a.employeeId, a]));
  const empById = new Map(input.employees.map((e) => [e.id, e]));

  const empIdsSet = new Set<string>(input.employees.map((e) => e.id));
  for (const a of input.allocations) empIdsSet.add(a.employeeId);
  for (const act of input.snapshotActuals) {
    if (act.employeeId) empIdsSet.add(act.employeeId);
  }
  const allEmpIds = Array.from(empIdsSet);

  const defaultRateByEmployeeId = new Map<string, number>();
  for (const emp of input.employees) {
    if (
      emp.employmentRate !== undefined &&
      Number.isFinite(emp.employmentRate) &&
      emp.employmentRate > 0 &&
      emp.employmentRate <= 2
    ) {
      defaultRateByEmployeeId.set(emp.id, emp.employmentRate);
    }
  }

  const targets = computeEmployeePlanTargets({
    storeTotalPlan: storeTotalPlan ?? 0,
    employeeIds: allEmpIds,
    allocations: input.allocations,
    defaultRateByEmployeeId,
    storeWeightAggregate: input.storeWeightAggregate,
  });

  // Індексуємо факти працівників (УТ і Бопіс) по всіх факт-категоріях
  const empActualsByKey = new Map<string, { ut: number; bopis: number }>();
  for (const act of input.snapshotActuals) {
    if (!act.employeeId) continue;
    empActualsByKey.set(`${act.employeeId}::${act.categoryId}`, {
      ut: Math.max(0, Number(act.actualAmount) || 0),
      bopis: Math.max(0, Number(act.bopisAmount) || 0),
    });
  }

  const employeeRows: StoreSalesDashboardEmployeeRow[] = allEmpIds.map(
    (empId) => {
      const emp = empById.get(empId);
      const alloc = allocByEmp.get(empId);
      const target = targets.get(empId);

      const salaryTier: SalaryTier =
        alloc?.salaryTier ?? inferSalaryTierFromPosition(emp?.positionName);
      const rateRole: 'dm' | 'seller' = salaryTier === 'dm' ? 'dm' : 'seller';
      const bopisMult =
        (rateRole === 'dm'
          ? input.salaryConfig.dmBopisMultiplierPercent
          : input.salaryConfig.sellerBopisMultiplierPercent) / 100;

      const employmentRate =
        target?.employmentRate ?? defaultRateByEmployeeId.get(empId) ?? 1;
      const isPartTime =
        alloc?.isPartTime !== undefined && alloc.isPartTime !== null
          ? Boolean(alloc.isPartTime)
          : Boolean(emp?.isPartTime);
      const workingDays = target?.workingDays ?? 0;
      const empTotalPlan =
        target && target.targetAmount > 0 ? Math.round(target.targetAmount) : null;

      // Крок 1: Збираємо роздільні продажі по кожній факт-категорії та агрегуємо їх на рівень планових (кореневих) категорій
      let totalUt = 0;
      let totalBopis = 0;
      let anyActual = false;

      const rolledByRoot = new Map<
        string,
        { ut: number; bopis: number; hasActual: boolean }
      >();
      const prelimFacts = factCategories.map((cat) => {
        const entry = empActualsByKey.get(`${empId}::${cat.id}`);
        const ut = entry ? Math.round(entry.ut) : 0;
        const bopis = entry ? Math.round(entry.bopis) : 0;
        const total = ut + bopis;
        const hasActual = Boolean(entry);
        if (hasActual) anyActual = true;
        totalUt += ut;
        totalBopis += bopis;

        const rootId = getEffectivePlanParentId(cat, allActiveById);
        const acc = rolledByRoot.get(rootId) ?? {
          ut: 0,
          bopis: 0,
          hasActual: false,
        };
        acc.ut += ut;
        acc.bopis += bopis;
        if (hasActual) acc.hasActual = true;
        rolledByRoot.set(rootId, acc);

        return { cat, rootId, ut, bopis, total, hasActual };
      });

      const totalActual = totalUt + totalBopis;

      // Крок 2: Рахуємо % виконання і коефіцієнти K для кожної планової (кореневої) категорії
      const rootKpiById = new Map<
        string,
        {
          sharePercent: number;
          planAmount: number | null;
          ut: number;
          bopis: number;
          total: number;
          hasActual: boolean;
          factPct: number | null;
          forecastPct: number | null;
          factK: number;
          forecastK: number;
          actualSharePct: number | null;
        }
      >();

      for (const root of activeCategories) {
        const sharePercent = Math.min(
          100,
          Math.max(
            0,
            Number(input.categoryShares[root.id] ?? root.defaultSharePercent) || 0
          )
        );
        const planAmount =
          empTotalPlan !== null
            ? Math.round(empTotalPlan * (sharePercent / 100))
            : null;
        const rolled = rolledByRoot.get(root.id) ?? {
          ut: 0,
          bopis: 0,
          hasActual: false,
        };
        const total = rolled.ut + rolled.bopis;
        const factPct =
          planAmount !== null && planAmount > 0 && anyActual
            ? Math.round((total / planAmount) * 10000) / 100
            : null;
        const forecastPct =
          factPct !== null && forecastScale !== null
            ? Math.round(factPct * forecastScale * 100) / 100
            : null;
        const actualSharePct =
          totalActual > 0
            ? Math.round((total / totalActual) * 10000) / 100
            : null;

        rootKpiById.set(root.id, {
          sharePercent: Math.round(sharePercent * 100) / 100,
          planAmount,
          ut: rolled.ut,
          bopis: rolled.bopis,
          total,
          hasActual: rolled.hasActual,
          factPct,
          forecastPct,
          factK: isPartTime
            ? 1
            : computeSalaryKpiMultiplier(factPct, input.salaryConfig),
          forecastK: isPartTime
            ? 1
            : computeSalaryKpiMultiplier(forecastPct, input.salaryConfig),
          actualSharePct,
        });
      }

      // Крок 3: Рахуємо ДЗП по кожній факт-категорії за її власною ставкою та K її планової категорії
      let factBonusSum = 0;
      let forecastBonusSum = 0;
      const bonusSumByRoot = new Map<string, { fact: number; forecast: number }>();

      const empFactCells: StoreSalesDashboardFactCategoryCell[] = prelimFacts.map(
        (item) => {
          const rootKpi = rootKpiById.get(item.rootId);
          const factK = isPartTime
            ? 1
            : (rootKpi?.factK ??
              computeSalaryKpiMultiplier(null, input.salaryConfig));
          const forecastK = isPartTime
            ? 1
            : (rootKpi?.forecastK ??
              computeSalaryKpiMultiplier(null, input.salaryConfig));

          const bonusRatePercent = resolveCategoryBonusRate(
            item.cat,
            input.salaryConfig,
            rateRole
          );
          const bonusRate = bonusRatePercent / 100;

          // Факт бонус: УТ за 100% ставки + Бопіс за bopisMult, обидва з Факт K батьківської планової категорії
          const factBonus =
            (item.ut + item.bopis * bopisMult) * bonusRate * factK;

          // Прогноз бонус: масштабуємо продажі до повного місяця і множимо на Прогноз K ОДИН раз
          const forecastBonus =
            forecastScale !== null
              ? (item.ut + item.bopis * bopisMult) *
                forecastScale *
                bonusRate *
                forecastK
              : 0;

          factBonusSum += factBonus;
          forecastBonusSum += forecastBonus;

          const acc = bonusSumByRoot.get(item.rootId) ?? { fact: 0, forecast: 0 };
          acc.fact += factBonus;
          acc.forecast += forecastBonus;
          bonusSumByRoot.set(item.rootId, acc);

          return {
            categoryId: item.cat.id,
            name: item.cat.name,
            parentCategoryId:
              item.rootId !== item.cat.id ? item.rootId : null,
            utAmount: item.ut,
            bopisAmount: item.bopis,
            totalActualAmount: item.total,
            hasActual: item.hasActual,
            bonusRatePercent,
            kpiPlanCategoryId: item.rootId,
            factBonusGross: Math.round(factBonus),
            forecastBonusGross: Math.round(forecastBonus),
          };
        }
      );

      // Крок 4: Збираємо підсумкові комірки планових категорій для вкладки «План, виконання (%) та ЗП»
      const categories: StoreSalesDashboardCategoryCell[] = activeCategories.map(
        (root) => {
          const kpi = rootKpiById.get(root.id)!;
          const bonus = bonusSumByRoot.get(root.id) ?? { fact: 0, forecast: 0 };
          return {
            categoryId: root.id,
            name: root.name,
            includedSubcategoryNames: (visibleSubsByParent.get(root.id) ?? []).map(
              (s) => s.name
            ),
            sharePercent: kpi.sharePercent,
            planAmount: kpi.planAmount,
            utAmount: kpi.ut,
            bopisAmount: kpi.bopis,
            totalActualAmount: kpi.total,
            hasActual: kpi.hasActual,
            factCompletionPercent: kpi.factPct,
            factTone: getPlanCompletionTone(kpi.factPct),
            forecastCompletionPercent: kpi.forecastPct,
            forecastTone: getPlanCompletionTone(kpi.forecastPct),
            actualSharePercent: kpi.actualSharePct,
            actualShareTone: getActualShareTone(
              kpi.actualSharePct,
              kpi.sharePercent,
              root.name
            ),
            factBonusGross: Math.round(bonus.fact),
            forecastBonusGross: Math.round(bonus.forecast),
          };
        }
      );

      const totalFactPct =
        empTotalPlan !== null && empTotalPlan > 0 && anyActual
          ? Math.round((totalActual / empTotalPlan) * 10000) / 100
          : null;
      const totalForecastPct =
        totalFactPct !== null && forecastScale !== null
          ? Math.round(totalFactPct * forecastScale * 100) / 100
          : null;

      const baseSalaryGross = Math.round(
        input.salaryConfig.baseSalaries[salaryTier] * employmentRate
      );
      const isParticipating =
        workingDays > 0 || anyActual || Boolean(target?.isManual);

      const factGrossSalary = isParticipating
        ? Math.round(baseSalaryGross + factBonusSum)
        : null;
      const factNetSalary =
        factGrossSalary !== null
          ? Math.round(factGrossSalary * netFactor)
          : null;

      const forecastGrossSalary =
        isParticipating && forecastScale !== null
          ? Math.round(baseSalaryGross + forecastBonusSum)
          : null;
      const forecastNetSalary =
        forecastGrossSalary !== null
          ? Math.round(forecastGrossSalary * netFactor)
          : null;

      return {
        employeeId: empId,
        displayName: emp?.displayName ?? 'Працівник',
        positionName: emp?.positionName ?? null,
        salaryTier,
        employmentRate,
        isPartTime,
        workingDays,
        shareOfStorePercent: target?.sharePercent ?? 0,
        isManualPlan: Boolean(target?.isManual),
        totalPlanAmount: empTotalPlan,
        totalUtAmount: totalUt,
        totalBopisAmount: totalBopis,
        totalActualAmount: totalActual,
        hasActual: anyActual,
        totalFactCompletionPercent: totalFactPct,
        totalFactTone: getPlanCompletionTone(totalFactPct),
        totalForecastCompletionPercent: totalForecastPct,
        totalForecastTone: getPlanCompletionTone(totalForecastPct),
        categories,
        factCategories: empFactCells,
        baseSalaryGross,
        factGrossSalary,
        factNetSalary,
        forecastGrossSalary,
        forecastNetSalary,
      };
    }
  );

  // Розрахунок підсумкового рядка «Магазин» + ЗП ДМ
  const resolvedStoreActuals = resolveStorePlanActualsByCategory(
    input.snapshotActuals,
    factCategories,
    input.storeAggregatedActuals
  );

  let storeUtSum = 0;
  let storeBopisSum = 0;
  const storeRolledByRoot = new Map<
    string,
    { ut: number; bopis: number; hasActual: boolean }
  >();

  const prelimStoreFacts = factCategories.map((cat) => {
    const hasActual = resolvedStoreActuals.totalByCategory.has(cat.id);
    const ut = Math.round(resolvedStoreActuals.utByCategory.get(cat.id) ?? 0);
    const bopis = Math.round(
      resolvedStoreActuals.bopisByCategory.get(cat.id) ?? 0
    );
    const total = ut + bopis;
    storeUtSum += ut;
    storeBopisSum += bopis;

    const rootId = getEffectivePlanParentId(cat, allActiveById);
    const acc = storeRolledByRoot.get(rootId) ?? {
      ut: 0,
      bopis: 0,
      hasActual: false,
    };
    acc.ut += ut;
    acc.bopis += bopis;
    if (hasActual) acc.hasActual = true;
    storeRolledByRoot.set(rootId, acc);

    return { cat, rootId, ut, bopis, total, hasActual };
  });

  const storeTotalActual = storeUtSum + storeBopisSum;
  const dmBopisMult = input.salaryConfig.dmBopisMultiplierPercent / 100;

  const storeRootKpiById = new Map<
    string,
    {
      sharePercent: number;
      planAmount: number | null;
      ut: number;
      bopis: number;
      total: number;
      hasActual: boolean;
      factPct: number | null;
      forecastPct: number | null;
      factK: number;
      forecastK: number;
      actualSharePct: number | null;
    }
  >();

  for (const root of activeCategories) {
    const sharePercent = Math.min(
      100,
      Math.max(
        0,
        Number(input.categoryShares[root.id] ?? root.defaultSharePercent) || 0
      )
    );
    const planAmount =
      storeTotalPlan !== null
        ? Math.round(storeTotalPlan * (sharePercent / 100))
        : null;
    const rolled = storeRolledByRoot.get(root.id) ?? {
      ut: 0,
      bopis: 0,
      hasActual: false,
    };
    const total = rolled.ut + rolled.bopis;
    const factPct =
      planAmount !== null &&
      planAmount > 0 &&
      resolvedStoreActuals.hasAnyActual
        ? Math.round((total / planAmount) * 10000) / 100
        : null;
    const forecastPct =
      factPct !== null && forecastScale !== null
        ? Math.round(factPct * forecastScale * 100) / 100
        : null;
    const actualSharePct =
      storeTotalActual > 0
        ? Math.round((total / storeTotalActual) * 10000) / 100
        : null;

    storeRootKpiById.set(root.id, {
      sharePercent: Math.round(sharePercent * 100) / 100,
      planAmount,
      ut: rolled.ut,
      bopis: rolled.bopis,
      total,
      hasActual: rolled.hasActual,
      factPct,
      forecastPct,
      factK: computeSalaryKpiMultiplier(factPct, input.salaryConfig),
      forecastK: computeSalaryKpiMultiplier(forecastPct, input.salaryConfig),
      actualSharePct,
    });
  }

  let dmFactBonusSum = 0;
  let dmForecastBonusSum = 0;
  const dmBonusByRoot = new Map<string, { fact: number; forecast: number }>();

  const storeFactCells: StoreSalesDashboardFactCategoryCell[] =
    prelimStoreFacts.map((item) => {
      const rootKpi = storeRootKpiById.get(item.rootId);
      const factK =
        rootKpi?.factK ?? computeSalaryKpiMultiplier(null, input.salaryConfig);
      const forecastK =
        rootKpi?.forecastK ??
        computeSalaryKpiMultiplier(null, input.salaryConfig);

      const dmRatePercent = resolveCategoryBonusRate(
        item.cat,
        input.salaryConfig,
        'dm'
      );
      const dmRate = dmRatePercent / 100;

      const factBonus = (item.ut + item.bopis * dmBopisMult) * dmRate * factK;
      const forecastBonus =
        forecastScale !== null
          ? (item.ut + item.bopis * dmBopisMult) *
            forecastScale *
            dmRate *
            forecastK
          : 0;

      dmFactBonusSum += factBonus;
      dmForecastBonusSum += forecastBonus;

      const acc = dmBonusByRoot.get(item.rootId) ?? { fact: 0, forecast: 0 };
      acc.fact += factBonus;
      acc.forecast += forecastBonus;
      dmBonusByRoot.set(item.rootId, acc);

      return {
        categoryId: item.cat.id,
        name: item.cat.name,
        parentCategoryId: item.rootId !== item.cat.id ? item.rootId : null,
        utAmount: item.ut,
        bopisAmount: item.bopis,
        totalActualAmount: item.total,
        hasActual: item.hasActual,
        bonusRatePercent: dmRatePercent,
        kpiPlanCategoryId: item.rootId,
        factBonusGross: Math.round(factBonus),
        forecastBonusGross: Math.round(forecastBonus),
      };
    });

  const storeCategories: StoreSalesDashboardCategoryCell[] = activeCategories.map(
    (root) => {
      const kpi = storeRootKpiById.get(root.id)!;
      const bonus = dmBonusByRoot.get(root.id) ?? { fact: 0, forecast: 0 };
      return {
        categoryId: root.id,
        name: root.name,
        includedSubcategoryNames: (visibleSubsByParent.get(root.id) ?? []).map(
          (s) => s.name
        ),
        sharePercent: kpi.sharePercent,
        planAmount: kpi.planAmount,
        utAmount: kpi.ut,
        bopisAmount: kpi.bopis,
        totalActualAmount: kpi.total,
        hasActual: kpi.hasActual,
        factCompletionPercent: kpi.factPct,
        factTone: getPlanCompletionTone(kpi.factPct),
        forecastCompletionPercent: kpi.forecastPct,
        forecastTone: getPlanCompletionTone(kpi.forecastPct),
        actualSharePercent: kpi.actualSharePct,
        actualShareTone: getActualShareTone(
          kpi.actualSharePct,
          kpi.sharePercent,
          root.name
        ),
        factBonusGross: Math.round(bonus.fact),
        forecastBonusGross: Math.round(bonus.forecast),
      };
    }
  );

  const storeTotalFactPct =
    storeTotalPlan !== null &&
    storeTotalPlan > 0 &&
    resolvedStoreActuals.hasAnyActual
      ? Math.round((storeTotalActual / storeTotalPlan) * 10000) / 100
      : null;
  const storeTotalForecastPct =
    storeTotalFactPct !== null && forecastScale !== null
      ? Math.round(storeTotalFactPct * forecastScale * 100) / 100
      : null;

  const dmBaseGross = Math.round(input.salaryConfig.baseSalaries.dm);
  const hasStoreActivity =
    storeTotalPlan !== null || resolvedStoreActuals.hasAnyActual;
  const dmFactGross = hasStoreActivity
    ? Math.round(dmBaseGross + dmFactBonusSum)
    : null;
  const dmFactNet =
    dmFactGross !== null ? Math.round(dmFactGross * netFactor) : null;
  const dmForecastGross =
    hasStoreActivity && forecastScale !== null
      ? Math.round(dmBaseGross + dmForecastBonusSum)
      : null;
  const dmForecastNet =
    dmForecastGross !== null ? Math.round(dmForecastGross * netFactor) : null;

  // План на день до 100% і до 110% (по планових категоріях)
  const dailyDivisor = remainingDays > 0 ? remainingDays : 1;
  const calcDaily = (plan: number | null, actual: number, mult: number) => {
    if (plan === null || plan <= 0) return null;
    const rem = plan * mult - actual;
    return Math.max(0, Math.round(rem / dailyDivisor));
  };

  const dailyTargets: StoreSalesDailyTargetItem[] = [
    {
      key: 'total',
      name: 'Оборот',
      plan100Amount: storeTotalPlan,
      plan110Amount:
        storeTotalPlan !== null ? Math.round(storeTotalPlan * 1.1) : null,
      actualAmount: storeTotalActual,
      dailyTo100: calcDaily(storeTotalPlan, storeTotalActual, 1),
      dailyTo110: calcDaily(storeTotalPlan, storeTotalActual, 1.1),
    },
    ...storeCategories.map((cat) => ({
      key: cat.categoryId,
      name: cat.name,
      plan100Amount: cat.planAmount,
      plan110Amount:
        cat.planAmount !== null ? Math.round(cat.planAmount * 1.1) : null,
      actualAmount: cat.totalActualAmount,
      dailyTo100: calcDaily(cat.planAmount, cat.totalActualAmount, 1),
      dailyTo110: calcDaily(cat.planAmount, cat.totalActualAmount, 1.1),
    })),
  ];

  return {
    periodMonth: input.periodMonth,
    daysInMonth,
    workedDays,
    remainingDays,
    actualsSource: resolvedStoreActuals.source,
    activeCategories,
    factCategories,
    dailyTargets,
    employeeRows,
    storeRow: {
      totalPlanAmount: storeTotalPlan,
      totalUtAmount: storeUtSum,
      totalBopisAmount: storeBopisSum,
      totalActualAmount: storeTotalActual,
      hasActual: resolvedStoreActuals.hasAnyActual,
      totalFactCompletionPercent: storeTotalFactPct,
      totalFactTone: getPlanCompletionTone(storeTotalFactPct),
      totalForecastCompletionPercent: storeTotalForecastPct,
      totalForecastTone: getPlanCompletionTone(storeTotalForecastPct),
      categories: storeCategories,
      factCategories: storeFactCells,
      dmBaseSalaryGross: dmBaseGross,
      dmFactGrossSalary: dmFactGross,
      dmFactNetSalary: dmFactNet,
      dmForecastGrossSalary: dmForecastGross,
      dmForecastNetSalary: dmForecastNet,
    },
  };
}

/* ============================================================================
 * Загальний інтегральний рейтинг магазину (зважений індекс 0..maxCap)
 * ============================================================================ */

export function getDefaultOverallCategoryWeight(categoryName: string): number {
  const lower = categoryName.trim().toLowerCase();
  if (
    lower.includes('основн') ||
    lower.includes('товар') ||
    lower.includes('аксесуар') ||
    lower.includes('акс') ||
    lower.includes('послуг') ||
    lower.includes('сервіс')
  ) {
    return 15;
  }
  return 0;
}

export function resolveOverallCategoryWeight(
  category: Pick<RatingPlanCategory, 'id' | 'name'>,
  config: OverallRatingConfig
): number {
  if (
    Object.prototype.hasOwnProperty.call(config.categoryWeights, category.id) &&
    Number.isFinite(config.categoryWeights[category.id])
  ) {
    return Math.max(0, Math.min(100, config.categoryWeights[category.id]));
  }
  return getDefaultOverallCategoryWeight(category.name);
}

export interface OverallRatingBreakdownItem {
  key: string;
  label: string;
  weight: number;
  rawValuePercent: number | null;
  score: number | null;
}

export interface ComputedOverallStoreRating {
  /** Зважений бал (0..maxCap), або `null` якщо у магазину немає даних виконання плану (Підхід А). */
  score: number | null;
  tone: PlanCompletionTone;
  usedMetricsCount: number;
  totalConfiguredMetricsCount: number;
  usedWeightPercent: number;
  missingPlan: boolean;
  breakdown: OverallRatingBreakdownItem[];
  tooltipText: string;
}

/**
 * Обчислює «Загальний рейтинг магазину» як зважений індекс досягнення цілей (Варіант 1 + Підхід А):
 * - Якщо у магазину немає даних виконання плану (`totalCompletionPercent === null`), повертає `score: null`.
 * - Кожен показник (Оборот, планові категорії, NPS, Доля ПЛ, Проникнення) переводиться у бал
 *   відносно своєї цілі (`100%` плану або поріг NPS/ПЛ/Проникнення = `100` балів, стеля `maxComponentScore`).
 * - Підсумковий бал = зважене середнє по всіх фактично заповнених показниках із вагою `> 0`.
 */
export function computeOverallStoreRating(input: {
  planSummary: ComputedSalesPlanSummary | null;
  planRootCategories: ReadonlyArray<Pick<RatingPlanCategory, 'id' | 'name'>>;
  npsComputed: ComputedNpsMetrics | null;
  npsThresholds: NpsThresholds;
  config: OverallRatingConfig;
}): ComputedOverallStoreRating {
  const maxCap = Math.max(100, Math.min(200, input.config.maxComponentScore || 120));
  const clampScore = (val: number) =>
    Math.round(Math.max(0, Math.min(maxCap, val)) * 10) / 10;

  const breakdown: OverallRatingBreakdownItem[] = [];

  if (input.config.totalPlanWeight > 0) {
    const raw = input.planSummary?.totalCompletionPercent ?? null;
    breakdown.push({
      key: 'plan_total',
      label: 'План (Оборот)',
      weight: input.config.totalPlanWeight,
      rawValuePercent: raw,
      score: raw !== null ? clampScore(raw) : null,
    });
  }

  for (const cat of input.planRootCategories) {
    const w = resolveOverallCategoryWeight(cat, input.config);
    if (w <= 0) continue;
    const catSummary = input.planSummary?.categories.find(
      (c) => c.categoryId === cat.id
    );
    const raw = catSummary?.completionPercent ?? null;
    breakdown.push({
      key: `plan_cat:${cat.id}`,
      label: cat.name,
      weight: w,
      rawValuePercent: raw,
      score: raw !== null ? clampScore(raw) : null,
    });
  }

  if (input.config.npsWeight > 0) {
    const raw = input.npsComputed?.effectiveNpsPercent ?? null;
    const target = input.npsThresholds.minNpsPercent;
    const score =
      raw !== null && target > 0 ? clampScore((raw / target) * 100) : null;
    breakdown.push({
      key: 'nps',
      label: 'NPS',
      weight: input.config.npsWeight,
      rawValuePercent: raw,
      score,
    });
  }

  if (input.config.loyaltyWeight > 0) {
    const raw = input.npsComputed?.effectiveLoyaltySharePercent ?? null;
    const target = input.npsThresholds.minLoyaltySharePercent;
    const score =
      raw !== null && target > 0 ? clampScore((raw / target) * 100) : null;
    breakdown.push({
      key: 'loyalty',
      label: 'Доля ПЛ',
      weight: input.config.loyaltyWeight,
      rawValuePercent: raw,
      score,
    });
  }

  if (input.config.responseWeight > 0) {
    const raw = input.npsComputed?.effectiveResponseSharePercent ?? null;
    const target = input.npsThresholds.minResponseSharePercent;
    const score =
      raw !== null && target > 0 ? clampScore((raw / target) * 100) : null;
    breakdown.push({
      key: 'response',
      label: 'Проникнення',
      weight: input.config.responseWeight,
      rawValuePercent: raw,
      score,
    });
  }

  const totalConfiguredMetricsCount = breakdown.length;

  // Підхід А: без даних виконання плану загальний рейтинг не рахується
  if (
    !input.planSummary ||
    input.planSummary.totalCompletionPercent === null
  ) {
    return {
      score: null,
      tone: 'none',
      usedMetricsCount: 0,
      totalConfiguredMetricsCount,
      usedWeightPercent: 0,
      missingPlan: true,
      breakdown,
      tooltipText:
        'Для розрахунку загального рейтингу потрібні дані виконання плану продажів',
    };
  }

  let weightedSum = 0;
  let usedWeight = 0;
  let usedMetricsCount = 0;

  for (const item of breakdown) {
    if (item.score !== null && item.weight > 0) {
      weightedSum += item.score * item.weight;
      usedWeight += item.weight;
      usedMetricsCount += 1;
    }
  }

  if (usedWeight <= 0) {
    return {
      score: null,
      tone: 'none',
      usedMetricsCount: 0,
      totalConfiguredMetricsCount,
      usedWeightPercent: 0,
      missingPlan: false,
      breakdown,
      tooltipText: 'Задайте ваги показників у «Ваги рейтингу»',
    };
  }

  const finalScore = Math.round((weightedSum / usedWeight) * 10) / 10;
  const lines = breakdown.map((item) =>
    item.score !== null && item.rawValuePercent !== null
      ? `${item.label}: ${formatNumericUk(Math.round(item.rawValuePercent * 10) / 10)}% → ${formatNumericUk(item.score)} б. (вага ${item.weight}%)`
      : `${item.label}: немає даних (вага ${item.weight}%)`
  );
  lines.push(`Разом: ${formatNumericUk(finalScore)} б. (по ${usedMetricsCount} з ${totalConfiguredMetricsCount} пок.)`);

  return {
    score: finalScore,
    tone: getPlanCompletionTone(finalScore),
    usedMetricsCount,
    totalConfiguredMetricsCount,
    usedWeightPercent: Math.round(usedWeight * 100) / 100,
    missingPlan: false,
    breakdown,
    tooltipText: lines.join('\n'),
  };
}

// ============================================================================
// Мережеві додаткові мотивації (динамічні таблиці з Excel-імпортом і ручним веденням)
// ============================================================================

export type MotivationAudience = 'employee' | 'dm' | 'store';

export const MOTIVATION_AUDIENCES: MotivationAudience[] = [
  'employee',
  'dm',
  'store',
];

export const MOTIVATION_AUDIENCE_LABELS: Record<MotivationAudience, string> = {
  employee: 'Продавці (ПК / СПК)',
  dm: 'Директори (ДМ)',
  store: 'Магазини (колектив)',
};

export const MOTIVATION_AUDIENCE_SHORT_LABELS: Record<
  MotivationAudience,
  string
> = {
  employee: 'Продавці',
  dm: 'ДМ',
  store: 'Магазини',
};

export type MotivationColumnFormat = 'percent' | 'money' | 'number' | 'text';

export const MOTIVATION_COLUMN_FORMATS: MotivationColumnFormat[] = [
  'percent',
  'money',
  'number',
  'text',
];

export const MOTIVATION_COLUMN_FORMAT_LABELS: Record<
  MotivationColumnFormat,
  string
> = {
  percent: 'Відсотки (%)',
  money: 'Сума (грн)',
  number: 'Число',
  text: 'Текст',
};

export interface MotivationBoardColumn {
  key: string;
  label: string;
  format: MotivationColumnFormat;
  isPrimary?: boolean;
}

export interface RatingMotivationBoard {
  id: string;
  periodMonth: string; // YYYY-MM
  snapshotDate: string; // YYYY-MM-DD
  label: string;
  isMonthlySummary: boolean;
  programName: string;
  title: string;
  audience: MotivationAudience;
  /** Для дощок `dm`: чи бачать продавці місце свого магазину в цій мотивації (за замовч. true). */
  visibleToEmployees: boolean;
  columns: MotivationBoardColumn[];
  prizePlacesCount: number | null;
  prizeCutoffValue: string;
  prizeCutoffNumeric: number | null;
  prizeRewardSummary: string;
  totalParticipants: number;
  sourceFileName: string;
  notes: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface RatingMotivationEntry {
  id: string;
  boardId: string;
  rankPosition: number | null;
  rankLabel: string;
  storeName: string;
  canonicalStoreKey: string;
  storeId: string | null;
  employeeName: string;
  employeeId: string | null;
  primaryValue: string;
  primaryNumeric: number | null;
  cells: Record<string, string>;
  rewardText: string;
  isWinner: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export function parseMotivationBoardColumns(
  raw: unknown
): MotivationBoardColumn[] {
  if (!Array.isArray(raw)) return [];
  const result: MotivationBoardColumn[] = [];
  const seenKeys = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const key =
      typeof obj.key === 'string' && obj.key.trim()
        ? obj.key.trim()
        : `col_${i}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const label =
      typeof obj.label === 'string' && obj.label.trim()
        ? obj.label.trim()
        : `Колонка ${i + 1}`;
    const rawFormat = typeof obj.format === 'string' ? obj.format : 'text';
    const format: MotivationColumnFormat = MOTIVATION_COLUMN_FORMATS.includes(
      rawFormat as MotivationColumnFormat
    )
      ? (rawFormat as MotivationColumnFormat)
      : 'text';
    result.push({
      key,
      label,
      format,
      isPrimary: obj.isPrimary === true,
    });
  }
  return result;
}

export function parseMotivationEntryCells(
  raw: unknown
): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = key.trim();
    if (!cleanKey) continue;
    if (val === null || val === undefined) continue;
    result[cleanKey] = String(val).trim();
  }
  return result;
}

/**
 * Нормалізує ПІБ у масив токенів для надійного зіставлення «Прізвище Ім'я [По батькові]».
 */
export function normalizePersonNameTokens(name: string): string[] {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[’'`ʼ"]/g, '')
    .replace(/ё/g, 'е')
    .replace(/a/g, 'а')
    .replace(/c/g, 'с')
    .replace(/e/g, 'е')
    .replace(/i/g, 'і')
    .replace(/o/g, 'о')
    .replace(/p/g, 'р')
    .replace(/x/g, 'х')
    .replace(/y/g, 'у')
    .replace(/[^а-яіїєґa-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  return cleaned.split(' ').filter(Boolean);
}

const FIRST_NAME_EQUIVALENT_GROUPS: ReadonlyArray<ReadonlyArray<string>> = [
  ['олександр', 'александр'],
  ['олександра', 'александра'],
  ['олексій', 'алексей', 'алєксєй'],
  ['дмитро', 'дмитрій', 'дмитрий'],
  ['сергій', 'сергей'],
  ['євген', 'євгеній', 'евгений', 'евген'],
  ['іван', 'иван'],
  ['андрій', 'андрей'],
  ['микола', 'николай', 'миколай'],
  ['дарія', 'даря', 'дарья'],
  ['наталія', 'наталя', 'наталья'],
  ['юлія', 'юля'],
  ['марія', 'мария'],
  ['анастасія', 'анастасия'],
  ['вікторія', 'виктория'],
  ['катерина', 'екатерина'],
  ['тетяна', 'татьяна'],
  ['ірина', 'ирина'],
  ['олена', 'елена'],
  ['артем', 'артьом'],
  ['кирило', 'кирилл', 'кирил'],
  ['микита', 'никита'],
  ['данило', 'даниил', 'даниїл'],
  ['віталій', 'виталий'],
  ['георгій', 'георгий'],
  ['владислав', 'владіслав'],
  ['вячеслав', 'вячєслав'],
  ['михайло', 'михаил'],
  ['павло', 'павел'],
  ['петро', 'петр'],
  ['юрій', 'юрий'],
];

const FIRST_NAME_CANONICAL_MAP = new Map<string, string>();
for (const group of FIRST_NAME_EQUIVALENT_GROUPS) {
  const canonical = group[0];
  for (const variant of group) {
    FIRST_NAME_CANONICAL_MAP.set(variant, canonical);
  }
}

function canonicalFirstName(token: string): string {
  return FIRST_NAME_CANONICAL_MAP.get(token) ?? token;
}

/**
 * Автоматично знаходить `employee_id` за ПІБ із Excel (напр. «Духнич Микола Олександрович»
 * → «Духнич Микола»), надаючи пріоритет працівникам із відповідного магазину `preferredStoreId`.
 */
export function matchEmployeeProfileId(
  rawEmployeeName: string,
  employees: ReadonlyArray<
    Pick<RatingEmployeeRef, 'id' | 'displayName' | 'storeId'>
  >,
  preferredStoreId?: string | null
): string | null {
  const rawTokens = normalizePersonNameTokens(rawEmployeeName);
  if (rawTokens.length === 0) return null;

  const rawFirstTwo = rawTokens.slice(0, 2);
  const rawKey = rawFirstTwo.join(' ');
  const rawReversed =
    rawFirstTwo.length === 2 ? `${rawFirstTwo[1]} ${rawFirstTwo[0]}` : '';

  const scoreCandidate = (
    emp: Pick<RatingEmployeeRef, 'id' | 'displayName' | 'storeId'>
  ): number => {
    const empTokens = normalizePersonNameTokens(emp.displayName);
    if (empTokens.length === 0) return 0;

    const sameStoreBonus =
      preferredStoreId && emp.storeId === preferredStoreId ? 50 : 0;

    const empFirstTwo = empTokens.slice(0, 2);
    const empKey = empFirstTwo.join(' ');

    // 1. Точний збіг усіх токенів або перших двох токенів («Прізвище Ім'я»)
    if (empKey === rawKey) {
      return 100 + sameStoreBonus;
    }

    // 2. Збіг у зворотному порядку («Ім'я Прізвище»)
    if (rawReversed && empKey === rawReversed) {
      return 95 + sameStoreBonus;
    }

    // 3. Збіг прізвища + еквівалентного імені (укр/рос варіант на кшталт «Дмитро»/«Дмитрій»)
    if (rawFirstTwo.length >= 2 && empFirstTwo.length >= 2) {
      if (
        rawFirstTwo[0] === empFirstTwo[0] &&
        canonicalFirstName(rawFirstTwo[1]) ===
          canonicalFirstName(empFirstTwo[1])
      ) {
        return 85 + sameStoreBonus;
      }
      if (
        rawFirstTwo[1] === empFirstTwo[0] &&
        canonicalFirstName(rawFirstTwo[0]) ===
          canonicalFirstName(empFirstTwo[1])
      ) {
        return 80 + sameStoreBonus;
      }
    }

    // 4. Один токен: лише якщо точно збігається прізвище в межах того ж магазину
    if (
      rawTokens.length === 1 &&
      preferredStoreId &&
      emp.storeId === preferredStoreId &&
      empTokens[0] === rawTokens[0]
    ) {
      return 70;
    }

    return 0;
  };

  let bestId: string | null = null;
  let bestScore = 0;
  let tie = false;

  for (const emp of employees) {
    const score = scoreCandidate(emp);
    if (score <= 0) continue;
    if (score > bestScore) {
      bestScore = score;
      bestId = emp.id;
      tie = false;
    } else if (score === bestScore) {
      tie = true;
    }
  }

  // Якщо є неоднозначний збіг із однаковим балом — не прив'язуємо навмання
  return tie ? null : bestId;
}

export function formatMotivationMetricNumber(
  value: number,
  format: MotivationColumnFormat
): string {
  if (!Number.isFinite(value)) return '—';
  if (format === 'percent') {
    const rounded = Math.round(value * 100) / 100;
    return `${formatNumericUk(rounded)}%`;
  }
  if (format === 'money') {
    return `${formatNumericUk(Math.round(value))} грн`;
  }
  if (format === 'number') {
    const rounded = Math.round(value * 100) / 100;
    return formatNumericUk(rounded);
  }
  return String(value);
}

export interface MotivationPrizeStats {
  totalParticipants: number;
  prizeCutoffValue: string;
  prizeCutoffNumeric: number | null;
  prizeRewardSummary: string;
}

/**
 * Обчислює знеособлену статистику призової зони ТОП-N для дошки мотивації,
 * щоб працівники й магазини бачили поріг призу без доступу до чужих рядків.
 */
export function computeMotivationBoardPrizeStats(
  entries: ReadonlyArray<{
    rankPosition: number | null;
    primaryValue: string;
    primaryNumeric: number | null;
    rewardText: string;
    isWinner: boolean;
  }>,
  prizePlacesCount: number | null
): MotivationPrizeStats {
  const totalParticipants = entries.length;
  const normalizedPrizeCount =
    prizePlacesCount !== null && prizePlacesCount > 0
      ? Math.floor(prizePlacesCount)
      : null;

  // Збираємо унікальний короткий опис нагороди з призерів
  const rewardCounts = new Map<string, number>();
  for (const e of entries) {
    const r = e.rewardText.trim();
    if (!r) continue;
    rewardCounts.set(r, (rewardCounts.get(r) ?? 0) + 1);
  }
  let prizeRewardSummary = '';
  let bestCount = 0;
  for (const [reward, count] of rewardCounts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      prizeRewardSummary = reward;
    }
  }

  // Знаходимо останнє призове місце для порогу (cutoff)
  const winners = entries
    .filter(
      (e) =>
        e.isWinner ||
        (normalizedPrizeCount !== null &&
          e.rankPosition !== null &&
          e.rankPosition <= normalizedPrizeCount)
    )
    .sort((a, b) => {
      if (a.rankPosition !== null && b.rankPosition !== null) {
        return a.rankPosition - b.rankPosition;
      }
      if (a.primaryNumeric !== null && b.primaryNumeric !== null) {
        return b.primaryNumeric - a.primaryNumeric;
      }
      return 0;
    });

  let cutoffEntry: (typeof entries)[number] | null = null;
  if (normalizedPrizeCount !== null) {
    cutoffEntry =
      entries.find((e) => e.rankPosition === normalizedPrizeCount) ??
      winners[winners.length - 1] ??
      null;
  } else if (winners.length > 0) {
    cutoffEntry = winners[winners.length - 1];
  }

  return {
    totalParticipants,
    prizeCutoffValue: cutoffEntry?.primaryValue?.trim() ?? '',
    prizeCutoffNumeric:
      cutoffEntry?.primaryNumeric !== null &&
      cutoffEntry?.primaryNumeric !== undefined &&
      Number.isFinite(cutoffEntry.primaryNumeric)
        ? Math.round(cutoffEntry.primaryNumeric * 10000) / 10000
        : null,
    prizeRewardSummary,
  };
}

export interface ComputedMotivationPrizeHint {
  status: 'winner' | 'chasing' | 'unranked' | 'neutral';
  text: string | null;
  gapFormatted: string | null;
}

/**
 * Формує зрозумілий знеособлений індикатор для працівника або магазину
 * («У призовій зоні» або «До призового ТОП-5 (87,86%) не вистачає 0,02%»).
 */
export function computeMotivationPrizeHint(
  board: Pick<
    RatingMotivationBoard,
    | 'columns'
    | 'prizePlacesCount'
    | 'prizeCutoffValue'
    | 'prizeCutoffNumeric'
    | 'prizeRewardSummary'
  >,
  entry: Pick<
    RatingMotivationEntry,
    'rankPosition' | 'rankLabel' | 'primaryNumeric' | 'rewardText' | 'isWinner'
  >
): ComputedMotivationPrizeHint {
  const isInPrize =
    entry.isWinner ||
    (board.prizePlacesCount !== null &&
      board.prizePlacesCount > 0 &&
      entry.rankPosition !== null &&
      entry.rankPosition <= board.prizePlacesCount);

  if (isInPrize) {
    const reward = entry.rewardText.trim() || board.prizeRewardSummary.trim();
    const topLabel =
      board.prizePlacesCount && board.prizePlacesCount > 0
        ? `У призовому ТОП-${board.prizePlacesCount}`
        : 'У призовій зоні';
    return {
      status: 'winner',
      text: reward ? `${topLabel} · ${reward}` : topLabel,
      gapFormatted: null,
    };
  }

  if (entry.rankPosition === null && entry.rankLabel.trim()) {
    return {
      status: 'unranked',
      text: entry.rankLabel.trim(),
      gapFormatted: null,
    };
  }

  if (
    board.prizePlacesCount !== null &&
    board.prizePlacesCount > 0 &&
    board.prizeCutoffValue.trim()
  ) {
    const primaryCol =
      board.columns.find((c) => c.isPrimary) ??
      board.columns[board.columns.length - 1] ??
      null;
    const format: MotivationColumnFormat = primaryCol?.format ?? 'number';

    if (
      board.prizeCutoffNumeric !== null &&
      entry.primaryNumeric !== null &&
      Number.isFinite(board.prizeCutoffNumeric) &&
      Number.isFinite(entry.primaryNumeric)
    ) {
      const diff = board.prizeCutoffNumeric - entry.primaryNumeric;
      if (diff > 0.0001) {
        const gapFormatted = formatMotivationMetricNumber(diff, format);
        return {
          status: 'chasing',
          gapFormatted,
          text: `До призового ТОП-${board.prizePlacesCount} (${board.prizeCutoffValue}) не вистачає ${gapFormatted}`,
        };
      }
    }

    return {
      status: 'chasing',
      gapFormatted: null,
      text: `Поріг призового ТОП-${board.prizePlacesCount}: ${board.prizeCutoffValue}`,
    };
  }

  return {
    status: 'neutral',
    text: null,
    gapFormatted: null,
  };
}

/**
 * Обирає дату активного зрізу дощок мотивацій для обраного місяця й дати зрізу:
 * точний збіг дати → підсумок місяця (для архіву) → найсвіжіший зріз місяця.
 */
export function pickCanonicalMotivationSliceDate(
  boards: ReadonlyArray<
    Pick<
      RatingMotivationBoard,
      'periodMonth' | 'snapshotDate' | 'isMonthlySummary'
    >
  >,
  periodMonth: string,
  preferredSnapshotDate?: string | null,
  preferSummaryOnly = false
): string | null {
  const inMonth = boards.filter((b) => b.periodMonth === periodMonth);
  if (inMonth.length === 0) return null;

  if (preferSummaryOnly) {
    const summaryDates = Array.from(
      new Set(
        inMonth.filter((b) => b.isMonthlySummary).map((b) => b.snapshotDate)
      )
    ).sort((a, b) => b.localeCompare(a));
    if (summaryDates[0]) return summaryDates[0];
  }

  if (
    preferredSnapshotDate &&
    inMonth.some((b) => b.snapshotDate === preferredSnapshotDate)
  ) {
    return preferredSnapshotDate;
  }

  const dates = Array.from(new Set(inMonth.map((b) => b.snapshotDate))).sort(
    (a, b) => b.localeCompare(a)
  );
  return dates[0] ?? null;
}

// ============================================================================
// Конструктор програм додаткових мотивацій (мережеві та внутрішні магазинні)
// ============================================================================

export type MotivationProgramScope = 'network' | 'store';

export const MOTIVATION_PROGRAM_SCOPES: MotivationProgramScope[] = [
  'network',
  'store',
];

export const MOTIVATION_PROGRAM_SCOPE_LABELS: Record<
  MotivationProgramScope,
  string
> = {
  network: 'Уся мережа',
  store: 'Конкретний магазин',
};

export type MotivationMechanicType =
  | 'per_unit'
  | 'metric_race'
  | 'sales_target';

export const MOTIVATION_MECHANIC_TYPES: MotivationMechanicType[] = [
  'per_unit',
  'metric_race',
  'sales_target',
];

export const MOTIVATION_MECHANIC_LABELS: Record<
  MotivationMechanicType,
  string
> = {
  per_unit: 'Премія за продаж моделей / товарів',
  metric_race: 'Конкурс / поріг за часткою чи показником',
  sales_target: 'Ціль за продаж (штуки або сума)',
};

export const MOTIVATION_MECHANIC_DESCRIPTIONS: Record<
  MotivationMechanicType,
  string
> = {
  per_unit:
    'Перелік моделей зі ставкою премії в грн за кожну продану штуку (напр. A series / S26 National FSM).',
  metric_race:
    'Автоматичний розрахунок із даних магазину (частка Послуг/Аксесуарів, план %, оборот, NPS) або ручний показник: призи за ТОП-місця чи поріг.',
  sales_target:
    'Фіксована премія за виконання цілі (напр. ≥ 10 шт) або ставка грн за кожну продану штуку конкретного товару/сервісу.',
};

export type MotivationTaxMode = 'net' | 'gross';

export const MOTIVATION_TAX_MODES: MotivationTaxMode[] = ['net', 'gross'];

export const MOTIVATION_TAX_MODE_LABELS: Record<MotivationTaxMode, string> = {
  net: 'Після вирахування податків (чистими)',
  gross: 'До вирахування податків (брутто)',
};

export const MOTIVATION_TAX_MODE_SHORT_LABELS: Record<
  MotivationTaxMode,
  string
> = {
  net: 'після податків',
  gross: 'до податків',
};

export type MotivationMetricSource =
  | 'category_share'
  | 'plan_total'
  | 'plan_category'
  | 'sales_total'
  | 'sales_category'
  | 'nps_percent'
  | 'loyalty_share'
  | 'response_share'
  | 'manual';

export const MOTIVATION_METRIC_SOURCES: MotivationMetricSource[] = [
  'category_share',
  'plan_total',
  'plan_category',
  'sales_total',
  'sales_category',
  'nps_percent',
  'loyalty_share',
  'response_share',
  'manual',
];

export const MOTIVATION_METRIC_SOURCE_LABELS: Record<
  MotivationMetricSource,
  string
> = {
  category_share: 'Частка категорії в обороті (%)',
  plan_total: 'Загальне виконання плану (%)',
  plan_category: 'Виконання плану по категорії (%)',
  sales_total: 'Загальний оборот продажів (грн)',
  sales_category: 'Продажі по категорії (грн)',
  nps_percent: 'NPS (%)',
  loyalty_share: 'Доля чеків із ПЛ (%)',
  response_share: 'Проникнення відгуків (%)',
  manual: 'Свій показник (вводиться вручну)',
};

export interface MotivationPerUnitItem {
  key: string;
  modelName: string;
  bonusAmount: number;
  note?: string;
}

export interface MotivationPerUnitConfig {
  items: MotivationPerUnitItem[];
}

export interface MotivationMetricRacePrize {
  place: number;
  bonusAmount: number | null;
  rewardText: string;
}

export interface MotivationMetricRaceConfig {
  metricSource: MotivationMetricSource;
  categoryId: string | null;
  manualUnit: string;
  winMode: 'top_places' | 'threshold';
  thresholdValue: number | null;
  thresholdBonusAmount: number | null;
  thresholdRewardText: string;
  prizes: MotivationMetricRacePrize[];
  minQualificationText: string;
}

export interface MotivationSalesTargetConfig {
  itemName: string;
  unitLabel: string;
  rewardMode: 'fixed_on_target' | 'per_unit_bonus';
  targetValue: number;
  bonusAmount: number;
  rewardText: string;
}

export type MotivationProgramConfig =
  | MotivationPerUnitConfig
  | MotivationMetricRaceConfig
  | MotivationSalesTargetConfig;

export interface RatingMotivationProgram {
  id: string;
  scope: MotivationProgramScope;
  storeId: string | null;
  periodMonth: string; // YYYY-MM
  startsAt: string | null; // YYYY-MM-DD
  endsAt: string | null; // YYYY-MM-DD
  title: string;
  description: string;
  mechanicType: MotivationMechanicType;
  participantTiers: SalaryTier[];
  taxMode: MotivationTaxMode;
  allowEmployeeSelfEntry: boolean;
  config: MotivationProgramConfig;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface RatingMotivationProgramLog {
  id: string;
  programId: string;
  storeId: string;
  employeeId: string | null;
  itemKey: string;
  quantity: number;
  note: string;
  updatedAt: string;
}

export const DEFAULT_MOTIVATION_ITEM_KEY = '__default__';

export function parseMotivationProgramConfig(
  mechanicType: MotivationMechanicType,
  raw: unknown
): MotivationProgramConfig {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  if (mechanicType === 'per_unit') {
    const rawItems = Array.isArray(obj.items) ? obj.items : [];
    const items: MotivationPerUnitItem[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < rawItems.length; i += 1) {
      const it = rawItems[i];
      if (!it || typeof it !== 'object' || Array.isArray(it)) continue;
      const rec = it as Record<string, unknown>;
      const modelName = String(rec.modelName ?? '').trim();
      const bonus = Number(rec.bonusAmount);
      if (!modelName || !Number.isFinite(bonus) || bonus < 0) continue;
      const key =
        typeof rec.key === 'string' && rec.key.trim()
          ? rec.key.trim()
          : `item_${i}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const note = typeof rec.note === 'string' ? rec.note.trim() : '';
      items.push({
        key,
        modelName,
        bonusAmount: Math.round(bonus * 100) / 100,
        ...(note ? { note } : {}),
      });
    }
    return { items };
  }

  if (mechanicType === 'sales_target') {
    const rewardMode =
      obj.rewardMode === 'per_unit_bonus'
        ? 'per_unit_bonus'
        : 'fixed_on_target';
    const targetRaw = Number(obj.targetValue);
    const bonusRaw = Number(obj.bonusAmount);
    return {
      itemName: String(obj.itemName ?? '').trim(),
      unitLabel: String(obj.unitLabel ?? 'шт').trim() || 'шт',
      rewardMode,
      targetValue:
        Number.isFinite(targetRaw) && targetRaw >= 0
          ? Math.round(targetRaw * 100) / 100
          : 0,
      bonusAmount:
        Number.isFinite(bonusRaw) && bonusRaw >= 0
          ? Math.round(bonusRaw * 100) / 100
          : 0,
      rewardText: String(obj.rewardText ?? '').trim(),
    };
  }

  // metric_race
  const rawSource = String(obj.metricSource ?? 'category_share');
  const metricSource: MotivationMetricSource =
    MOTIVATION_METRIC_SOURCES.includes(rawSource as MotivationMetricSource)
      ? (rawSource as MotivationMetricSource)
      : 'category_share';
  const winMode = obj.winMode === 'threshold' ? 'threshold' : 'top_places';
  const rawPrizes = Array.isArray(obj.prizes) ? obj.prizes : [];
  const prizes: MotivationMetricRacePrize[] = [];
  for (let i = 0; i < rawPrizes.length; i += 1) {
    const pr = rawPrizes[i];
    if (!pr || typeof pr !== 'object' || Array.isArray(pr)) continue;
    const rec = pr as Record<string, unknown>;
    const placeNum = Number(rec.place);
    const place =
      Number.isInteger(placeNum) && placeNum >= 1 ? placeNum : i + 1;
    const bonusVal =
      rec.bonusAmount !== null &&
      rec.bonusAmount !== undefined &&
      rec.bonusAmount !== ''
        ? Number(rec.bonusAmount)
        : null;
    prizes.push({
      place,
      bonusAmount:
        bonusVal !== null && Number.isFinite(bonusVal) && bonusVal >= 0
          ? Math.round(bonusVal * 100) / 100
          : null,
      rewardText: String(rec.rewardText ?? '').trim(),
    });
  }
  prizes.sort((a, b) => a.place - b.place);

  const thVal =
    obj.thresholdValue !== null &&
    obj.thresholdValue !== undefined &&
    obj.thresholdValue !== ''
      ? Number(obj.thresholdValue)
      : null;
  const thBonus =
    obj.thresholdBonusAmount !== null &&
    obj.thresholdBonusAmount !== undefined &&
    obj.thresholdBonusAmount !== ''
      ? Number(obj.thresholdBonusAmount)
      : null;

  return {
    metricSource,
    categoryId:
      typeof obj.categoryId === 'string' && obj.categoryId.trim()
        ? obj.categoryId.trim()
        : null,
    manualUnit: String(obj.manualUnit ?? '%').trim() || '%',
    winMode,
    thresholdValue:
      thVal !== null && Number.isFinite(thVal)
        ? Math.round(thVal * 100) / 100
        : null,
    thresholdBonusAmount:
      thBonus !== null && Number.isFinite(thBonus) && thBonus >= 0
        ? Math.round(thBonus * 100) / 100
        : null,
    thresholdRewardText: String(obj.thresholdRewardText ?? '').trim(),
    prizes,
    minQualificationText: String(obj.minQualificationText ?? '').trim(),
  };
}

/**
 * Парсить текстовий список моделей і премій (напр. скопійований із фото/чату/Excel):
 * - `A18 LTE SM-A185 8GB/256GB Black — 126 грн`
 * - `S948B/1TB - 1000`
 * - `S948B/512 -1100`
 * - `A57 5G\t252`
 */
export function parseMotivationPerUnitText(
  rawText: string
): MotivationPerUnitItem[] {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');
  const items: MotivationPerUnitItem[] = [];

  for (const rawLine of lines) {
    const line = rawLine.replace(/\u00a0/g, ' ').trim();
    if (!line) continue;

    let modelPart = '';
    let amountPart = '';

    // 1. Tab або крапка з комою (з Excel)
    if (line.includes('\t') || line.includes(';')) {
      const sep = line.includes('\t') ? '\t' : ';';
      const parts = line
        .split(sep)
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length >= 2) {
        amountPart = parts[parts.length - 1];
        modelPart = parts.slice(0, -1).join(' ');
      }
    }

    // 2. Тире / дефіс / двокрапка перед сумою наприкінці рядка (включно з `S948B/512 -1100`)
    if (!modelPart) {
      const m = line.match(
        /^(.+?)\s*(?:[—–:]|\s-\s*)\s*(\d[\d\s.,]*)\s*(?:грн\.?|₴|uah)?\s*$/i
      );
      if (m) {
        modelPart = m[1].trim();
        amountPart = m[2].trim();
      }
    }

    if (!modelPart || !amountPart) continue;

    const cleanNumStr = amountPart
      .replace(/\s+/g, '')
      .replace(/грн\.?/gi, '')
      .replace(/₴/g, '')
      .replace(/,/g, '.');
    const num = Number(cleanNumStr);
    if (!Number.isFinite(num) || num <= 0) continue;

    // Прибираємо випадкові провідні маркери списку (`•`, `-`, `1.`)
    const cleanModel = modelPart
      .replace(/^(?:[•●▪–—*-]|\d+[.)])\s+/, '')
      .replace(/[\s—–:-]+$/, '')
      .trim();
    if (!cleanModel) continue;

    items.push({
      key: `item_${items.length}`,
      modelName: cleanModel,
      bonusAmount: Math.round(num * 100) / 100,
    });
  }

  return items;
}

export function formatMotivationDateRange(
  startsAt: string | null,
  endsAt: string | null
): string | null {
  const fmt = (iso: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return iso;
    return `${m[3]}.${m[2]}`;
  };
  if (startsAt && endsAt) return `${fmt(startsAt)} – ${fmt(endsAt)}`;
  if (startsAt) return `з ${fmt(startsAt)}`;
  if (endsAt) return `до ${fmt(endsAt)}`;
  return null;
}

export function computeNetBonusEstimate(
  amount: number,
  taxMode: MotivationTaxMode,
  taxPercent: number
): number {
  if (taxMode === 'net') return Math.round(amount * 100) / 100;
  const clampedTax = Math.min(60, Math.max(0, taxPercent || 0));
  return Math.round(amount * (1 - clampedTax / 100) * 100) / 100;
}

export interface PerUnitParticipantBreakdownItem {
  key: string;
  modelName: string;
  bonusAmount: number;
  quantity: number;
  subtotal: number;
}

export interface ComputedPerUnitSummary {
  totalUnits: number;
  totalBonus: number;
  breakdown: PerUnitParticipantBreakdownItem[];
}

export function computePerUnitParticipantSummary(
  config: MotivationPerUnitConfig,
  logs: ReadonlyArray<Pick<RatingMotivationProgramLog, 'itemKey' | 'quantity'>>
): ComputedPerUnitSummary {
  const qtyByKey = new Map<string, number>();
  for (const l of logs) {
    if (l.quantity > 0) {
      qtyByKey.set(l.itemKey, (qtyByKey.get(l.itemKey) ?? 0) + l.quantity);
    }
  }

  let totalUnits = 0;
  let totalBonus = 0;
  const breakdown: PerUnitParticipantBreakdownItem[] = config.items.map(
    (item) => {
      const qty = qtyByKey.get(item.key) ?? 0;
      const subtotal = Math.round(qty * item.bonusAmount * 100) / 100;
      totalUnits += qty;
      totalBonus += subtotal;
      return {
        key: item.key,
        modelName: item.modelName,
        bonusAmount: item.bonusAmount,
        quantity: qty,
        subtotal,
      };
    }
  );

  return {
    totalUnits: Math.round(totalUnits * 100) / 100,
    totalBonus: Math.round(totalBonus * 100) / 100,
    breakdown,
  };
}

export interface ComputedSalesTargetSummary {
  currentValue: number;
  targetValue: number;
  progressPercent: number;
  achieved: boolean;
  remainingToTarget: number;
  earnedBonus: number;
}

export function computeSalesTargetParticipantSummary(
  config: MotivationSalesTargetConfig,
  logs: ReadonlyArray<Pick<RatingMotivationProgramLog, 'itemKey' | 'quantity'>>
): ComputedSalesTargetSummary {
  let currentValue = 0;
  for (const l of logs) {
    if (l.itemKey === DEFAULT_MOTIVATION_ITEM_KEY || logs.length === 1) {
      currentValue += Math.max(0, l.quantity);
    }
  }
  currentValue = Math.round(currentValue * 100) / 100;

  const targetValue = Math.max(0, config.targetValue);
  const progressPercent =
    targetValue > 0
      ? Math.round((currentValue / targetValue) * 1000) / 10
      : currentValue > 0
        ? 100
        : 0;
  const achieved =
    config.rewardMode === 'per_unit_bonus'
      ? currentValue > 0 && (targetValue <= 0 || currentValue >= targetValue)
      : targetValue > 0 && currentValue >= targetValue;
  const remainingToTarget =
    targetValue > 0
      ? Math.max(0, Math.round((targetValue - currentValue) * 100) / 100)
      : 0;

  let earnedBonus = 0;
  if (config.rewardMode === 'per_unit_bonus') {
    if (targetValue <= 0 || currentValue >= targetValue) {
      earnedBonus = Math.round(currentValue * config.bonusAmount * 100) / 100;
    }
  } else if (achieved) {
    earnedBonus = Math.round(config.bonusAmount * 100) / 100;
  }

  return {
    currentValue,
    targetValue,
    progressPercent,
    achieved,
    remainingToTarget,
    earnedBonus,
  };
}

export interface MetricRaceParticipantInput {
  participantId: string; // employeeId or storeId
  displayName: string;
  storeName?: string;
  tier: SalaryTier;
  metricValue: number | null;
}

export interface MetricRaceStandingRow {
  participantId: string;
  displayName: string;
  storeName?: string;
  tier: SalaryTier;
  metricValue: number | null;
  rank: number | null;
  isWinner: boolean;
  earnedBonus: number;
  rewardText: string;
}

export interface ComputedMetricRaceResult {
  rows: MetricRaceStandingRow[];
  cutoffValue: number | null;
  totalParticipants: number;
  unitLabel: string;
}

export function getMetricSourceUnitLabel(
  config: MotivationMetricRaceConfig
): string {
  switch (config.metricSource) {
    case 'sales_total':
    case 'sales_category':
      return 'грн';
    case 'manual':
      return config.manualUnit || '';
    default:
      return '%';
  }
}

export function computeMetricRaceStandings(
  config: MotivationMetricRaceConfig,
  participants: ReadonlyArray<MetricRaceParticipantInput>
): ComputedMetricRaceResult {
  const unitLabel = getMetricSourceUnitLabel(config);
  const sorted = [...participants].sort((a, b) => {
    if (a.metricValue === null && b.metricValue === null) {
      return a.displayName.localeCompare(b.displayName, 'uk');
    }
    if (a.metricValue === null) return 1;
    if (b.metricValue === null) return -1;
    if (Math.abs(b.metricValue - a.metricValue) > 1e-6) {
      return b.metricValue - a.metricValue;
    }
    return a.displayName.localeCompare(b.displayName, 'uk');
  });

  const prizeByPlace = new Map<number, MotivationMetricRacePrize>();
  for (const p of config.prizes) {
    prizeByPlace.set(p.place, p);
  }
  const maxPrizePlace =
    config.prizes.length > 0
      ? Math.max(...config.prizes.map((p) => p.place))
      : 0;

  let currentRank = 0;
  const rows: MetricRaceStandingRow[] = sorted.map((p) => {
    if (p.metricValue === null) {
      return {
        ...p,
        rank: null,
        isWinner: false,
        earnedBonus: 0,
        rewardText: '',
      };
    }

    currentRank += 1;
    let isWinner = false;
    let earnedBonus = 0;
    let rewardText = '';

    if (config.winMode === 'threshold') {
      if (
        config.thresholdValue !== null &&
        p.metricValue >= config.thresholdValue
      ) {
        isWinner = true;
        earnedBonus = config.thresholdBonusAmount ?? 0;
        rewardText = config.thresholdRewardText;
      }
    } else {
      const prize = prizeByPlace.get(currentRank);
      if (prize) {
        isWinner = true;
        earnedBonus = prize.bonusAmount ?? 0;
        rewardText = prize.rewardText;
      }
    }

    return {
      ...p,
      rank: currentRank,
      isWinner,
      earnedBonus,
      rewardText,
    };
  });

  let cutoffValue: number | null = null;
  if (config.winMode === 'threshold') {
    cutoffValue = config.thresholdValue;
  } else if (maxPrizePlace > 0) {
    const cutoffRow =
      rows.find((r) => r.rank === maxPrizePlace) ??
      rows.filter((r) => r.isWinner).slice(-1)[0];
    cutoffValue = cutoffRow?.metricValue ?? null;
  }

  return {
    rows,
    cutoffValue,
    totalParticipants: rows.length,
    unitLabel,
  };
}
