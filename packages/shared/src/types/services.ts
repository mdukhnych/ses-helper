import type { StoredFileMeta } from "./storage";

export type WarrantyPricingType = "percent" | "price_list";

/**
 * Типи розділу «Сервіси SES» (зокрема «Гарантійний захист SES»).
 */
export interface WarrantyProtection {
  id: string;
  name: string;
  pricingType: WarrantyPricingType;
  /** Відсоток від вартості пристрою (напр. 12 або 12.5); `null` для типу `price_list`. */
  percent: number | null;
  description: string;
  term: string | null;
  claimsLimit: string | null;
  memoFile: StoredFileMeta | null;
  priceListRowCount: number;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WarrantyPriceListMeta {
  warrantyId: string;
  sourceFileName: string;
  sheetName: string;
  columns: string[];
  rowCount: number;
  updatedAt: string;
}

export interface WarrantyPriceListRow {
  id: string;
  warrantyId: string;
  rowIndex: number;
  cells: string[];
  searchText: string;
}

export type WarrantyViewLayout = "list" | "grid";
export type WarrantyGridColumns = 2 | 3 | 4;

export const WARRANTY_GRID_COLUMNS: readonly WarrantyGridColumns[] = [
  2, 3, 4,
] as const;

export interface WarrantyViewSettings {
  layout: WarrantyViewLayout;
  columns: WarrantyGridColumns;
}

export const DEFAULT_WARRANTY_VIEW_SETTINGS: WarrantyViewSettings = {
  layout: "list",
  columns: 3,
};

export function parseWarrantyViewSettings(
  raw: unknown
): WarrantyViewSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return DEFAULT_WARRANTY_VIEW_SETTINGS;
  }

  const record = raw as Record<string, unknown>;
  const layout: WarrantyViewLayout =
    record.layout === "grid" || record.layout === "list"
      ? record.layout
      : DEFAULT_WARRANTY_VIEW_SETTINGS.layout;

  const rawColumns = Number(record.columns);
  const columns: WarrantyGridColumns =
    rawColumns === 2 || rawColumns === 3 || rawColumns === 4
      ? rawColumns
      : DEFAULT_WARRANTY_VIEW_SETTINGS.columns;

  return { layout, columns };
}

export type WarrantyBookletFormat = "a4" | "a5";

export interface WarrantyBookletHighlight {
  title: string;
  subtitle: string;
}

export interface WarrantyBookletSettings {
  title: string;
  hotline: string;
  qrLabel: string;
  qrUrl: string;
  qrCaption: string;
  defaultFormat: WarrantyBookletFormat;
  autoPack: boolean;
  highlights: [
    WarrantyBookletHighlight,
    WarrantyBookletHighlight,
    WarrantyBookletHighlight,
  ];
}

export const DEFAULT_WARRANTY_BOOKLET_SETTINGS: WarrantyBookletSettings = {
  title: "Гарантійний захист у\nSamsung Experience Store",
  hotline: "Гаряча лінія: 0 800 303 707, 044 495 37 07",
  qrLabel: "Детальна\nінформація:",
  qrUrl: "https://samsungshop.com.ua",
  qrCaption: "samsungshop.com.ua",
  defaultFormat: "a4",
  autoPack: false,
  highlights: [
    {
      title: "+1 рік гарантії\nбезкоштовно",
      subtitle: "Ексклюзивно в Samsung Experience Store",
    },
    {
      title: "Безкоштовна\nдоставка",
      subtitle: "Швидко та зручно",
    },
    {
      title: "Унікальні\nсервіси SES",
      subtitle: "Сервіси для власників Samsung",
    },
  ],
};

function readStringField(
  record: Record<string, unknown>,
  key: string,
  fallback: string
): string {
  const value = record[key];
  return typeof value === "string" ? value : fallback;
}

export function parseWarrantyBookletSettings(
  raw: unknown
): WarrantyBookletSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return DEFAULT_WARRANTY_BOOKLET_SETTINGS;
  }

  const record = raw as Record<string, unknown>;
  const rawHighlights = Array.isArray(record.highlights)
    ? record.highlights
    : null;

  const highlights = [0, 1, 2].map((index) => {
    const fallback = DEFAULT_WARRANTY_BOOKLET_SETTINGS.highlights[index];
    const entry = rawHighlights?.[index];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return fallback;
    }
    const item = entry as Record<string, unknown>;
    return {
      title: readStringField(item, "title", fallback.title),
      subtitle: readStringField(item, "subtitle", fallback.subtitle),
    };
  }) as WarrantyBookletSettings["highlights"];

  return {
    title: readStringField(
      record,
      "title",
      DEFAULT_WARRANTY_BOOKLET_SETTINGS.title
    ),
    hotline: readStringField(
      record,
      "hotline",
      DEFAULT_WARRANTY_BOOKLET_SETTINGS.hotline
    ),
    qrLabel: readStringField(
      record,
      "qrLabel",
      DEFAULT_WARRANTY_BOOKLET_SETTINGS.qrLabel
    ),
    qrUrl: readStringField(
      record,
      "qrUrl",
      DEFAULT_WARRANTY_BOOKLET_SETTINGS.qrUrl
    ),
    qrCaption: readStringField(
      record,
      "qrCaption",
      DEFAULT_WARRANTY_BOOKLET_SETTINGS.qrCaption
    ),
    defaultFormat:
      record.defaultFormat === "a5" || record.defaultFormat === "a4"
        ? record.defaultFormat
        : DEFAULT_WARRANTY_BOOKLET_SETTINGS.defaultFormat,
    autoPack:
      typeof record.autoPack === "boolean"
        ? record.autoPack
        : DEFAULT_WARRANTY_BOOKLET_SETTINGS.autoPack,
    highlights,
  };
}

/**
 * Типи розділу «Сервіси SES» → «Налаштування смартфонів» (`/services/setup`).
 */
export interface SetupPackage {
  id: string;
  name: string;
  priceLabel: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SetupTask {
  id: string;
  title: string;
  instructions: string;
  packageIds: string[];
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SmartphoneSetupSettings {
  tableTitle: string;
}

export const DEFAULT_SMARTPHONE_SETUP_SETTINGS: SmartphoneSetupSettings = {
  tableTitle: "SMART SERVICE ANDROID",
};

export function parseSmartphoneSetupSettings(
  raw: unknown
): SmartphoneSetupSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return DEFAULT_SMARTPHONE_SETUP_SETTINGS;
  }

  const record = raw as Record<string, unknown>;
  const tableTitle =
    typeof record.tableTitle === "string" && record.tableTitle.trim().length > 0
      ? record.tableTitle.trim()
      : DEFAULT_SMARTPHONE_SETUP_SETTINGS.tableTitle;

  return { tableTitle };
}

export type SetupPdfFormat = "a4" | "a5";
export type SetupPdfOrientation = "landscape" | "portrait";

export interface SetupPdfOptions {
  format: SetupPdfFormat;
  orientation: SetupPdfOrientation;
  includeInstructions: boolean;
  includeEmptyInstructions: boolean;
}

export const DEFAULT_SETUP_PDF_OPTIONS: SetupPdfOptions = {
  format: "a4",
  orientation: "landscape",
  includeInstructions: false,
  includeEmptyInstructions: true,
};

/**
 * Типи розділу «Сервіси SES» → «ЕКТА сервіс» (`/services/ekta`).
 */
export interface EktaService {
  id: string;
  groupId: string;
  productCode: string;
  name: string;
  price: number;
  regulationFile: StoredFileMeta | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EktaServiceGroup {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  services: EktaService[];
  createdAt: string;
  updatedAt: string;
}

export type EktaPdfFormat = "a4" | "a5";
export type EktaPdfOrientation = "landscape" | "portrait";

export interface EktaPdfOptions {
  format: EktaPdfFormat;
  orientation: EktaPdfOrientation;
  /** `"all"` — усі активні групи, або `id` конкретної активної групи. */
  groupId: string;
}

export const DEFAULT_EKTA_PDF_OPTIONS: EktaPdfOptions = {
  format: "a4",
  orientation: "portrait",
  groupId: "all",
};
