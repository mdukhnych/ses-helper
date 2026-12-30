import type * as XLSX from "xlsx";
import {
  normalizeNetworkNpsRowIdentity,
  type NetworkNpsRowKind,
  type RatingStoreRef,
} from "@ses-helper/shared";

export type NetworkExcelReportKind = "nps" | "loyalty" | "combined";

export interface DetectedReportPeriod {
  periodMonth: string; // YYYY-MM
  snapshotDate: string; // YYYY-MM-DD
  label: string;
  isMonthlySummary: boolean;
}

export interface ParsedNetworkSingleRow {
  rowKind: NetworkNpsRowKind;
  canonicalKey: string;
  rawName: string;
  displayName: string;
  regionName: string;
  excelRowNumber: number; // 1-based Excel row index
  totalChecks: number | null;
  loyaltyChecks: number | null;
  totalReviews: number | null;
  promotersCount: number | null;
  passivesCount: number | null;
  detractorsCount: number | null;
  npsPercentFallback: number | null;
  loyaltySharePercentFallback: number | null;
  responseSharePercentFallback: number | null;
}

export interface ParsedNetworkWorkbookResult {
  fileName: string;
  sheetName: string;
  kind: NetworkExcelReportKind;
  detectedPeriod: DetectedReportPeriod | null;
  rows: ParsedNetworkSingleRow[];
  warnings: string[];
}

export interface MergedNetworkImportRow {
  rowKind: NetworkNpsRowKind;
  canonicalKey: string;
  storeName: string;
  regionName: string;
  storeId: string | null;
  matchSource: "alias" | "auto" | "manual" | null;
  totalChecks: number | null;
  loyaltyChecks: number | null;
  promotersCount: number | null;
  passivesCount: number | null;
  detractorsCount: number | null;
  npsPercent: number | null;
  loyaltySharePercent: number | null;
  responseSharePercent: number | null;
  hasNpsSource: boolean;
  hasLoyaltySource: boolean;
  loyaltyChecksMismatch: boolean;
  sortOrder: number;
}

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\u00a0/g, " ")
    .replace(/[’'`]/g, "")
    .replace(/\s+/g, " ");
}

function readCellNumeric(cell: XLSX.CellObject | undefined): number | null {
  if (!cell) return null;
  if (typeof cell.v === "number" && Number.isFinite(cell.v)) {
    return cell.v;
  }
  const str = String(cell.v ?? cell.w ?? "")
    .trim()
    .replace(/\u00a0/g, "")
    .replace(/\s+/g, "")
    .replace(/%/g, "")
    .replace(/,/g, ".");
  if (!str) return null;
  const num = Number(str);
  return Number.isFinite(num) ? num : null;
}

function readCellInt(cell: XLSX.CellObject | undefined): number | null {
  const num = readCellNumeric(cell);
  if (num === null) return null;
  const rounded = Math.round(num);
  return rounded >= 0 ? rounded : null;
}

function readCellPercent(cell: XLSX.CellObject | undefined): number | null {
  if (!cell) return null;
  const rawNum = readCellNumeric(cell);
  if (rawNum === null) return null;
  const fmt = typeof cell.z === "string" ? cell.z : "";
  const formatted = typeof cell.w === "string" ? cell.w : "";
  // В Excel відсотки зберігаються як 0.9474 із форматом 0.00%
  if (
    (fmt.includes("%") || formatted.includes("%")) &&
    rawNum >= -1.5 &&
    rawNum <= 1.5
  ) {
    return Math.round(rawNum * 10000) / 100;
  }
  return Math.round(rawNum * 100) / 100;
}

function readCellString(cell: XLSX.CellObject | undefined): string {
  if (!cell) return "";
  if (typeof cell.w === "string" && cell.w.trim().length > 0) {
    return cell.w.trim();
  }
  if (cell.v === null || cell.v === undefined) return "";
  return String(cell.v).trim();
}

function getLastDayOfMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (year < 2020 || year > 2100 || month < 1 || month > 12 || day < 1) {
    return false;
  }
  return day <= getLastDayOfMonth(year, month);
}

/**
 * Витягує період із назви файлу на кшталт `01.12.2026-27.12.2026_НПС.xlsx` або `2026-12-27_КЛ.xlsx`.
 */
export function extractPeriodFromFileName(
  fileName: string
): DetectedReportPeriod | null {
  // Діапазон DD.MM.YYYY - DD.MM.YYYY
  const rangeMatch =
    /(\d{2})[.-](\d{2})[.-](20\d{2})\s*[-–—_]\s*(\d{2})[.-](\d{2})[.-](20\d{2})/.exec(
      fileName
    );
  if (rangeMatch) {
    const startDay = Number(rangeMatch[1]);
    const startMonth = Number(rangeMatch[2]);
    const startYear = Number(rangeMatch[3]);
    const endDay = Number(rangeMatch[4]);
    const endMonth = Number(rangeMatch[5]);
    const endYear = Number(rangeMatch[6]);

    if (
      isValidYmd(startYear, startMonth, startDay) &&
      isValidYmd(endYear, endMonth, endDay)
    ) {
      const lastDay = getLastDayOfMonth(endYear, endMonth);
      const isMonthlySummary =
        startDay === 1 &&
        startMonth === endMonth &&
        startYear === endYear &&
        endDay === lastDay;

      return {
        periodMonth: `${endYear}-${pad2(endMonth)}`,
        snapshotDate: `${endYear}-${pad2(endMonth)}-${pad2(endDay)}`,
        label: isMonthlySummary
          ? "Підсумок місяця"
          : `Зріз ${pad2(startDay)}.${pad2(startMonth)}–${pad2(endDay)}.${pad2(endMonth)}`,
        isMonthlySummary,
      };
    }
  }

  // Одинарна дата DD.MM.YYYY
  const singleDmy = /(\d{2})\.(\d{2})\.(20\d{2})/.exec(fileName);
  if (singleDmy) {
    const day = Number(singleDmy[1]);
    const month = Number(singleDmy[2]);
    const year = Number(singleDmy[3]);
    if (isValidYmd(year, month, day)) {
      const lastDay = getLastDayOfMonth(year, month);
      const isMonthlySummary = day === lastDay;
      return {
        periodMonth: `${year}-${pad2(month)}`,
        snapshotDate: `${year}-${pad2(month)}-${pad2(day)}`,
        label: isMonthlySummary
          ? "Підсумок місяця"
          : `Зріз ${pad2(day)}.${pad2(month)}`,
        isMonthlySummary,
      };
    }
  }

  // Одинарна дата YYYY-MM-DD
  const singleIso = /(20\d{2})-(\d{2})-(\d{2})/.exec(fileName);
  if (singleIso) {
    const year = Number(singleIso[1]);
    const month = Number(singleIso[2]);
    const day = Number(singleIso[3]);
    if (isValidYmd(year, month, day)) {
      const lastDay = getLastDayOfMonth(year, month);
      const isMonthlySummary = day === lastDay;
      return {
        periodMonth: `${year}-${pad2(month)}`,
        snapshotDate: `${year}-${pad2(month)}-${pad2(day)}`,
        label: isMonthlySummary
          ? "Підсумок місяця"
          : `Зріз ${pad2(day)}.${pad2(month)}`,
        isMonthlySummary,
      };
    }
  }

  return null;
}

interface DetectedColumns {
  headerRowIdx: number; // 0-based
  nameCol: number;
  totalChecksCol: number;
  loyaltyChecksCol: number;
  loyaltyPercentCol: number;
  totalReviewsCol: number;
  promotersCol: number;
  passivesCol: number;
  detractorsCol: number;
  npsPercentCol: number;
  responsePercentCol: number;
  kind: NetworkExcelReportKind;
}

function getCellAddress(rowIdx0: number, colIdx0: number): string {
  let colName = "";
  let n = colIdx0 + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    colName = String.fromCharCode(65 + rem) + colName;
    n = Math.floor((n - 1) / 26);
  }
  return `${colName}${rowIdx0 + 1}`;
}

function parseSheetRange(
  sheet: XLSX.WorkSheet
): { sRow: number; eRow: number; sCol: number; eCol: number } | null {
  const ref = sheet["!ref"];
  if (!ref) return null;
  const match = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i.exec(ref);
  if (!match) return null;

  const colToIndex = (letters: string): number => {
    let idx = 0;
    const upper = letters.toUpperCase();
    for (let i = 0; i < upper.length; i++) {
      idx = idx * 26 + (upper.charCodeAt(i) - 64);
    }
    return idx - 1;
  };

  return {
    sCol: colToIndex(match[1]),
    sRow: Number(match[2]) - 1,
    eCol: colToIndex(match[3]),
    eRow: Number(match[4]) - 1,
  };
}

function detectSheetColumns(sheet: XLSX.WorkSheet): DetectedColumns | null {
  const bounds = parseSheetRange(sheet);
  if (!bounds) return null;

  const maxScanRow = Math.min(bounds.eRow, bounds.sRow + 6);
  const maxScanCol = Math.min(bounds.eCol, bounds.sCol + 20);

  for (let r = bounds.sRow; r <= maxScanRow; r++) {
    let nameCol = -1;
    let totalChecksCol = -1;
    let loyaltyChecksCol = -1;
    let loyaltyPercentCol = -1;
    let totalReviewsCol = -1;
    let promotersCol = -1;
    let passivesCol = -1;
    let detractorsCol = -1;
    let npsPercentCol = -1;
    let responsePercentCol = -1;

    for (let c = bounds.sCol; c <= maxScanCol; c++) {
      const cell = sheet[getCellAddress(r, c)] as XLSX.CellObject | undefined;
      const h = normalizeHeader(cell?.v ?? cell?.w ?? "");
      if (!h) continue;

      if (
        nameCol === -1 &&
        (h === "магазин" ||
          h === "торгова точка" ||
          h === "точка" ||
          h === "підрозділ" ||
          h === "склад")
      ) {
        nameCol = c;
        continue;
      }

      if (
        totalChecksCol === -1 &&
        (h.includes("всі чеки") ||
          h.includes("усі чеки") ||
          h.includes("все чеки") ||
          h.includes("чеків всього") ||
          h === "чеки")
      ) {
        totalChecksCol = c;
        continue;
      }

      if (
        loyaltyChecksCol === -1 &&
        (h.includes("чеки з кл") ||
          h.includes("чеки з пл") ||
          h.includes("чеків з кл") ||
          h.includes("чеків з пл") ||
          h.includes("чеки кл") ||
          h.includes("чеки пл") ||
          (h.includes("чек") && (h.includes("кл") || h.includes("пл") || h.includes("бонус"))))
      ) {
        loyaltyChecksCol = c;
        continue;
      }

      if (
        loyaltyPercentCol === -1 &&
        (h === "кл" ||
          h === "пл" ||
          h === "% кл" ||
          h === "% пл" ||
          h.includes("доля кл") ||
          h.includes("доля пл") ||
          h.includes("частка пл"))
      ) {
        loyaltyPercentCol = c;
        continue;
      }

      if (
        totalReviewsCol === -1 &&
        (h.includes("всі оцінки") ||
          h.includes("усі оцінки") ||
          h.includes("все оценки") ||
          h.includes("кількість оцінок") ||
          h.includes("всі відгуки") ||
          h.includes("усі відгуки"))
      ) {
        totalReviewsCol = c;
        continue;
      }

      if (
        promotersCol === -1 &&
        (h.includes("10-9") ||
          h.includes("9-10") ||
          h.includes("10–9") ||
          h.includes("9–10") ||
          h.includes("хорош") ||
          h.includes("промоутер"))
      ) {
        promotersCol = c;
        continue;
      }

      if (
        passivesCol === -1 &&
        (h.includes("8-7") ||
          h.includes("7-8") ||
          h.includes("8–7") ||
          h.includes("7–8") ||
          h.includes("нейтрал"))
      ) {
        passivesCol = c;
        continue;
      }

      if (
        detractorsCol === -1 &&
        (h.includes("0-6") ||
          h.includes("6-0") ||
          h.includes("0–6") ||
          h.includes("поган") ||
          h.includes("детрактор") ||
          h.includes("негатив"))
      ) {
        detractorsCol = c;
        continue;
      }

      if (
        npsPercentCol === -1 &&
        (h === "нпс" || h === "nps" || h === "нпс %" || h === "nps %")
      ) {
        npsPercentCol = c;
        continue;
      }

      if (
        responsePercentCol === -1 &&
        (h.includes("проникнення") ||
          h.includes("проникновение") ||
          h.includes("доля відгук") ||
          h.includes("частка відгук"))
      ) {
        responsePercentCol = c;
        continue;
      }
    }

    const hasNpsSignature =
      (totalReviewsCol !== -1 || promotersCol !== -1) &&
      (promotersCol !== -1 ||
        detractorsCol !== -1 ||
        npsPercentCol !== -1 ||
        responsePercentCol !== -1);

    const hasLoyaltySignature =
      totalChecksCol !== -1 && loyaltyChecksCol !== -1;

    if (!hasNpsSignature && !hasLoyaltySignature) {
      continue;
    }

    // У реальних звітах колонка A з назвами магазинів має порожній заголовок
    if (nameCol === -1) {
      nameCol = bounds.sCol;
    }

    const kind: NetworkExcelReportKind =
      hasNpsSignature && hasLoyaltySignature
        ? "combined"
        : hasNpsSignature
          ? "nps"
          : "loyalty";

    return {
      headerRowIdx: r,
      nameCol,
      totalChecksCol,
      loyaltyChecksCol,
      loyaltyPercentCol,
      totalReviewsCol,
      promotersCol,
      passivesCol,
      detractorsCol,
      npsPercentCol,
      responsePercentCol,
      kind,
    };
  }

  return null;
}

/**
 * Розбирає завантажений `XLSX.WorkBook` (NPS, КЛ/ПЛ або комбінований звіт по мережі).
 */
export function parseNetworkWorkbook(
  workbook: XLSX.WorkBook,
  fileName: string
): ParsedNetworkWorkbookResult {
  const warnings: string[] = [];

  let chosenSheetName: string | null = null;
  let chosenSheet: XLSX.WorkSheet | null = null;
  let cols: DetectedColumns | null = null;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const detected = detectSheetColumns(sheet);
    if (detected) {
      chosenSheetName = sheetName;
      chosenSheet = sheet;
      cols = detected;
      break;
    }
  }

  if (!chosenSheet || !chosenSheetName || !cols) {
    throw new Error(
      `У файлі «${fileName}» не знайдено зведеного аркуша НПС або КЛ (очікуються колонки «Всі оцінки / Оцінки 10-9» або «Всі чеки / Чеки з кл»).`
    );
  }

  const bounds = parseSheetRange(chosenSheet);
  if (!bounds) {
    throw new Error(`Аркуш «${chosenSheetName}» порожній.`);
  }

  const rows: ParsedNetworkSingleRow[] = [];
  const regionRowRanges: Array<{
    regionName: string;
    startRow1: number;
    endRow1: number;
  }> = [];

  for (let r = cols.headerRowIdx + 1; r <= bounds.eRow; r++) {
    const nameCell = chosenSheet[getCellAddress(r, cols.nameCol)] as
      | XLSX.CellObject
      | undefined;
    const rawName = readCellString(nameCell);
    if (!rawName) continue;

    const totalChecks =
      cols.totalChecksCol !== -1
        ? readCellInt(
            chosenSheet[getCellAddress(r, cols.totalChecksCol)] as
              | XLSX.CellObject
              | undefined
          )
        : null;
    const loyaltyChecks =
      cols.loyaltyChecksCol !== -1
        ? readCellInt(
            chosenSheet[getCellAddress(r, cols.loyaltyChecksCol)] as
              | XLSX.CellObject
              | undefined
          )
        : null;
    const totalReviews =
      cols.totalReviewsCol !== -1
        ? readCellInt(
            chosenSheet[getCellAddress(r, cols.totalReviewsCol)] as
              | XLSX.CellObject
              | undefined
          )
        : null;
    const promotersRaw =
      cols.promotersCol !== -1
        ? readCellInt(
            chosenSheet[getCellAddress(r, cols.promotersCol)] as
              | XLSX.CellObject
              | undefined
          )
        : null;
    const passivesRaw =
      cols.passivesCol !== -1
        ? readCellInt(
            chosenSheet[getCellAddress(r, cols.passivesCol)] as
              | XLSX.CellObject
              | undefined
          )
        : null;
    const detractorsRaw =
      cols.detractorsCol !== -1
        ? readCellInt(
            chosenSheet[getCellAddress(r, cols.detractorsCol)] as
              | XLSX.CellObject
              | undefined
          )
        : null;

    const npsPercentRaw =
      cols.npsPercentCol !== -1
        ? readCellPercent(
            chosenSheet[getCellAddress(r, cols.npsPercentCol)] as
              | XLSX.CellObject
              | undefined
          )
        : null;
    const loyaltyPercentRaw =
      cols.loyaltyPercentCol !== -1
        ? readCellPercent(
            chosenSheet[getCellAddress(r, cols.loyaltyPercentCol)] as
              | XLSX.CellObject
              | undefined
          )
        : null;
    const responsePercentRaw =
      cols.responsePercentCol !== -1
        ? readCellPercent(
            chosenSheet[getCellAddress(r, cols.responsePercentCol)] as
              | XLSX.CellObject
              | undefined
          )
        : null;

    const hasAnyMetric =
      totalChecks !== null ||
      loyaltyChecks !== null ||
      totalReviews !== null ||
      promotersRaw !== null ||
      passivesRaw !== null ||
      detractorsRaw !== null ||
      npsPercentRaw !== null ||
      loyaltyPercentRaw !== null;

    if (!hasAnyMetric) continue;

    // Якщо в звіті НПС є «Всі оцінки», порожня клітинка в «Оцінки 0-6» означає 0
    const hasNpsCounts =
      totalReviews !== null ||
      promotersRaw !== null ||
      detractorsRaw !== null ||
      passivesRaw !== null;

    const promotersCount = hasNpsCounts ? (promotersRaw ?? 0) : null;
    const detractorsCount = hasNpsCounts ? (detractorsRaw ?? 0) : null;
    let passivesCount: number | null = null;
    if (hasNpsCounts) {
      if (passivesRaw !== null) {
        passivesCount = passivesRaw;
      } else if (totalReviews !== null) {
        passivesCount = Math.max(
          0,
          totalReviews - (promotersCount ?? 0) - (detractorsCount ?? 0)
        );
      } else {
        passivesCount = 0;
      }
    }

    const identity = normalizeNetworkNpsRowIdentity(rawName);
    const excelRowNumber = r + 1;

    // Визначаємо діапазон рядків магазинів регіону з Excel-формули `=SUM(B2:B12)`
    if (identity.rowKind === "region") {
      const candidateCols = [
        cols.totalReviewsCol,
        cols.totalChecksCol,
        cols.loyaltyChecksCol,
        cols.promotersCol,
      ].filter((idx) => idx >= 0);

      for (const colIdx of candidateCols) {
        const cell = chosenSheet[getCellAddress(r, colIdx)] as
          | XLSX.CellObject
          | undefined;
        const formula = typeof cell?.f === "string" ? cell.f : "";
        const sumMatch = /SUM\(\$?[A-Z]+\$?(\d+):\$?[A-Z]+\$?(\d+)\)/i.exec(
          formula
        );
        if (sumMatch) {
          const startRow1 = Number(sumMatch[1]);
          const endRow1 = Number(sumMatch[2]);
          if (startRow1 > 0 && endRow1 >= startRow1) {
            regionRowRanges.push({
              regionName: identity.displayName,
              startRow1,
              endRow1,
            });
            break;
          }
        }
      }
    }

    rows.push({
      rowKind: identity.rowKind,
      canonicalKey: identity.canonicalKey,
      rawName,
      displayName: identity.displayName,
      regionName: "",
      excelRowNumber,
      totalChecks,
      loyaltyChecks,
      totalReviews,
      promotersCount,
      passivesCount,
      detractorsCount,
      // Зберігаємо % як ручний фолбек лише якщо немає сирих лічильників
      npsPercentFallback: hasNpsCounts ? null : npsPercentRaw,
      loyaltySharePercentFallback:
        totalChecks !== null && loyaltyChecks !== null
          ? null
          : loyaltyPercentRaw,
      responseSharePercentFallback:
        hasNpsCounts && loyaltyChecks !== null ? null : responsePercentRaw,
    });
  }

  // Присвоюємо регіони магазинам за формулами SUM(...)
  if (regionRowRanges.length > 0) {
    for (const row of rows) {
      if (row.rowKind !== "store") continue;
      const matchedRegion = regionRowRanges.find(
        (range) =>
          row.excelRowNumber >= range.startRow1 &&
          row.excelRowNumber <= range.endRow1
      );
      if (matchedRegion) {
        row.regionName = matchedRegion.regionName;
      }
    }
  }

  if (rows.length === 0) {
    warnings.push("Не знайдено жодного рядка з даними.");
  }

  return {
    fileName,
    sheetName: chosenSheetName,
    kind: cols.kind,
    detectedPeriod: extractPeriodFromFileName(fileName),
    rows,
    warnings,
  };
}

/**
 * Асинхронно читає `File` (.xlsx / .xls / .csv) у браузері через SheetJS.
 */
export async function parseNetworkExcelFile(
  file: File
): Promise<ParsedNetworkWorkbookResult> {
  const XLSXLib = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSXLib.read(buffer, { type: "array", cellFormula: true });
  return parseNetworkWorkbook(workbook, file.name);
}

/**
 * Склеює 1 або 2 розібрані файли (НПС + КЛ) у спільний список рядків і
 * автоматично прив'язує підключені магазини з `store_profiles`.
 */
export function mergeNetworkParsedReports(input: {
  npsReport: ParsedNetworkWorkbookResult | null;
  loyaltyReport: ParsedNetworkWorkbookResult | null;
  stores: RatingStoreRef[];
  storeReportAliases: Record<string, string>;
}): MergedNetworkImportRow[] {
  const storeById = new Map(input.stores.map((s) => [s.id, s]));
  const storeByCanonicalKey = new Map<string, RatingStoreRef>();
  for (const store of input.stores) {
    const id = normalizeNetworkNpsRowIdentity(store.storeName);
    if (id.rowKind === "store" && !storeByCanonicalKey.has(id.canonicalKey)) {
      storeByCanonicalKey.set(id.canonicalKey, store);
    }
  }

  const mergedMap = new Map<string, MergedNetworkImportRow>();
  let orderCounter = 0;

  const ensureRow = (src: ParsedNetworkSingleRow): MergedNetworkImportRow => {
    const existing = mergedMap.get(src.canonicalKey);
    if (existing) {
      if (!existing.regionName && src.regionName) {
        existing.regionName = src.regionName;
      }
      return existing;
    }

    let matchedStoreId: string | null = null;
    let matchSource: "alias" | "auto" | "manual" | null = null;

    if (src.rowKind === "store") {
      const aliasedId = input.storeReportAliases[src.canonicalKey];
      if (aliasedId && storeById.has(aliasedId)) {
        matchedStoreId = aliasedId;
        matchSource = "alias";
      } else {
        const autoStore = storeByCanonicalKey.get(src.canonicalKey);
        if (autoStore) {
          matchedStoreId = autoStore.id;
          matchSource = "auto";
        }
      }
    }

    const created: MergedNetworkImportRow = {
      rowKind: src.rowKind,
      canonicalKey: src.canonicalKey,
      storeName: src.displayName,
      regionName: src.regionName,
      storeId: matchedStoreId,
      matchSource,
      totalChecks: null,
      loyaltyChecks: null,
      promotersCount: null,
      passivesCount: null,
      detractorsCount: null,
      npsPercent: null,
      loyaltySharePercent: null,
      responseSharePercent: null,
      hasNpsSource: false,
      hasLoyaltySource: false,
      loyaltyChecksMismatch: false,
      sortOrder: orderCounter++,
    };
    mergedMap.set(src.canonicalKey, created);
    return created;
  };

  if (input.npsReport) {
    for (const src of input.npsReport.rows) {
      const row = ensureRow(src);
      row.hasNpsSource = true;
      if (src.promotersCount !== null) row.promotersCount = src.promotersCount;
      if (src.passivesCount !== null) row.passivesCount = src.passivesCount;
      if (src.detractorsCount !== null)
        row.detractorsCount = src.detractorsCount;
      if (src.loyaltyChecks !== null) row.loyaltyChecks = src.loyaltyChecks;
      if (src.totalChecks !== null) row.totalChecks = src.totalChecks;
      if (src.npsPercentFallback !== null)
        row.npsPercent = src.npsPercentFallback;
      if (src.responseSharePercentFallback !== null)
        row.responseSharePercent = src.responseSharePercentFallback;
      if (src.loyaltySharePercentFallback !== null)
        row.loyaltySharePercent = src.loyaltySharePercentFallback;
    }
  }

  if (input.loyaltyReport) {
    for (const src of input.loyaltyReport.rows) {
      const row = ensureRow(src);
      row.hasLoyaltySource = true;
      if (src.totalChecks !== null) row.totalChecks = src.totalChecks;
      if (src.loyaltyChecks !== null) {
        if (
          row.loyaltyChecks !== null &&
          row.loyaltyChecks !== src.loyaltyChecks
        ) {
          row.loyaltyChecksMismatch = true;
        }
        row.loyaltyChecks = src.loyaltyChecks;
      }
      if (src.loyaltySharePercentFallback !== null) {
        row.loyaltySharePercent = src.loyaltySharePercentFallback;
      }
      // Якщо файл виявився комбінованим
      if (src.promotersCount !== null && row.promotersCount === null) {
        row.hasNpsSource = true;
        row.promotersCount = src.promotersCount;
      }
      if (src.passivesCount !== null && row.passivesCount === null) {
        row.passivesCount = src.passivesCount;
      }
      if (src.detractorsCount !== null && row.detractorsCount === null) {
        row.detractorsCount = src.detractorsCount;
      }
    }
  }

  const kindOrder: Record<NetworkNpsRowKind, number> = {
    store: 0,
    region: 1,
    network: 2,
  };

  return Array.from(mergedMap.values())
    .sort((a, b) => {
      const kDiff = kindOrder[a.rowKind] - kindOrder[b.rowKind];
      if (kDiff !== 0) return kDiff;
      return a.sortOrder - b.sortOrder;
    })
    .map((row, idx) => ({ ...row, sortOrder: idx }));
}
