import type * as XLSXType from "xlsx";
import type { RatingPlanCategory } from "@ses-helper/shared";

export type SalesPlanImportMode = "plan" | "actuals" | "mixed";

export type PlanColRole =
  | "ignore"
  | "store"
  | "plan_total"
  | `share:${string}`
  | `actual:${string}`;

export interface ParsedPlanCell {
  text: string;
  money: number | null;
  percent: number | null;
  isPercent: boolean;
  isFormula: boolean;
}

export interface ParsedPlanColumnMeta {
  index: number;
  rawHeader: string;
  parentHeader: string;
  displayHeader: string;
  percentRatio: number;
  moneyRatio: number;
  textRatio: number;
  formulaRatio: number;
  isMergedChild: boolean;
}

export interface ParsedPlanRow {
  rowIndex: number;
  cells: ParsedPlanCell[];
  isSummaryRow: boolean;
}

export interface ParsedPlanSheet {
  name: string;
  columns: ParsedPlanColumnMeta[];
  rows: ParsedPlanRow[];
  detectedPeriodMonth: string | null;
  detectedMode: SalesPlanImportMode;
  summaryRowsCount: number;
}

const SUMMARY_ROW_PATTERN =
  /^(?:план|бюджет|всього|усього|разом|ітого|итого|итог|сума|підсумок|total|protoria|проторія|мережа|регіон|регион)(?:$|[\s,.:;()\-/])/i;

const MONTH_NAME_PATTERNS: Array<{ month: string; regex: RegExp }> = [
  { month: "01", regex: /(?:^|[\s.,\-/])(?:січен[ья]?|січ|январ[ья]?|янв|jan(?:uary)?)(?:$|[\s.,\-/])/i },
  { month: "02", regex: /(?:^|[\s.,\-/])(?:лют(?:ий|ого)?|феврал[ья]?|фев|feb(?:ruary)?)(?:$|[\s.,\-/])/i },
  { month: "03", regex: /(?:^|[\s.,\-/])(?:берез(?:ень|ня)?|бер|март[а]?|мар|mar(?:ch)?)(?:$|[\s.,\-/])/i },
  { month: "04", regex: /(?:^|[\s.,\-/])(?:квіт(?:ень|ня)?|кві|апрел[ья]?|апр|apr(?:il)?)(?:$|[\s.,\-/])/i },
  { month: "05", regex: /(?:^|[\s.,\-/])(?:трав(?:ень|ня)?|тра|ма[йя]|may)(?:$|[\s.,\-/])/i },
  { month: "06", regex: /(?:^|[\s.,\-/])(?:черв(?:ень|ня)?|чер|июн[ья]?|jun(?:e)?)(?:$|[\s.,\-/])/i },
  { month: "07", regex: /(?:^|[\s.,\-/])(?:лип(?:ень|ня)?|лип|июл[ья]?|jul(?:y)?)(?:$|[\s.,\-/])/i },
  { month: "08", regex: /(?:^|[\s.,\-/])(?:серп(?:ень|ня)?|сер|август[а]?|авг|aug(?:ust)?)(?:$|[\s.,\-/])/i },
  { month: "09", regex: /(?:^|[\s.,\-/])(?:верес(?:ень|ня)?|вер|сентябр[ья]?|сен|sep(?:tember)?)(?:$|[\s.,\-/])/i },
  { month: "10", regex: /(?:^|[\s.,\-/])(?:жовт(?:ень|ня)?|жов|октябр[ья]?|окт|oct(?:ober)?)(?:$|[\s.,\-/])/i },
  { month: "11", regex: /(?:^|[\s.,\-/])(?:листопад[а]?|лис|ноябр[ья]?|ноя|nov(?:ember)?)(?:$|[\s.,\-/])/i },
  { month: "12", regex: /(?:^|[\s.,\-/])(?:груд(?:ень|ня)?|гру|декабр[ья]?|дек|dec(?:ember)?)(?:$|[\s.,\-/])/i },
];

export function normalizePlanHeaderText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/\s+/g, " ");
}

/** Приводить схожі латинські літери до кирилиці для надійного пошуку скорочень («ACC» -> «асс», «OT» -> «от»). */
function toCyrillicLookalikes(value: string): string {
  return value
    .replace(/a/g, "а")
    .replace(/c/g, "с")
    .replace(/e/g, "е")
    .replace(/i/g, "і")
    .replace(/o/g, "о")
    .replace(/p/g, "р")
    .replace(/t/g, "т")
    .replace(/x/g, "х");
}

function hasWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[\\s,.:;()\\-/])${escaped}(?:$|[\\s,.:;()\\-/])`, "i").test(
    text
  );
}

/**
 * Коректно розпізнає грошовий рядок як у форматі з пробілами («4 100 000»),
 * так і в англійському Excel-форматі з комами-тисячами («4,100,000», «204,024»)
 * або з десятковою комою («1234,50»).
 */
export function parseFlexibleMoneyString(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes("%")) return null;

  const stripped = trimmed
    .replace(/\u00a0/g, "")
    .replace(/грн\.?/gi, "")
    .replace(/₴/g, "")
    .replace(/\s+/g, "");

  if (!stripped || /^[-–—]+$/.test(stripped)) return null;

  let normalized = stripped;

  // Англійський роздільник тисяч комою: «4,100,000» або «204,024» або «1,234.56»
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(normalized)) {
    normalized = normalized.replace(/,/g, "");
  }
  // Європейський роздільник тисяч крапкою: «4.100.000» або «4.100.000,50»
  else if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  }
  // Десяткова кома: «1234,5» або «1234,50»
  else if (/^\d+,\d{1,2}$/.test(normalized)) {
    normalized = normalized.replace(",", ".");
  } else {
    // Інші випадки з комами (напр. 12,345,678)
    const commaCount = (normalized.match(/,/g) ?? []).length;
    if (commaCount > 1) {
      normalized = normalized.replace(/,/g, "");
    } else {
      normalized = normalized.replace(",", ".");
    }
  }

  const num = Number(normalized);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function parseFlexiblePercentString(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const cleaned = trimmed
    .replace(/\u00a0/g, "")
    .replace(/%/g, "")
    .replace(/\s+/g, "")
    .replace(",", ".");
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  return Math.round(num * 100) / 100;
}

export function isPlanSummaryRowLabel(rawName: string): boolean {
  const clean = rawName.replace(/\s+/g, " ").trim();
  if (!clean) return false;
  return SUMMARY_ROW_PATTERN.test(clean);
}

export function detectPeriodMonthFromText(text: string): string | null {
  const clean = text.trim();
  if (!clean) return null;

  // 1. ISO YYYY-MM
  const isoMatch = /\b(20\d{2})-(0[1-9]|1[0-2])\b/.exec(clean);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;

  // 2. MM.YYYY або MM/YYYY
  const dotMatch = /\b(0[1-9]|1[0-2])[./](20\d{2})\b/.exec(clean);
  if (dotMatch) return `${dotMatch[2]}-${dotMatch[1]}`;

  // 3. Назва місяця + рік («План січень 2027», «січ 27», «Jan-27»)
  let detectedMonth: string | null = null;
  for (const item of MONTH_NAME_PATTERNS) {
    if (item.regex.test(clean)) {
      detectedMonth = item.month;
      break;
    }
  }
  if (!detectedMonth) return null;

  const fullYearMatch = /\b(20\d{2})\b/.exec(clean);
  if (fullYearMatch) {
    return `${fullYearMatch[1]}-${detectedMonth}`;
  }

  const shortYearMatch = /(?:[\s.\-/']|^)(\d{2})$/.exec(clean);
  if (shortYearMatch) {
    return `20${shortYearMatch[1]}-${detectedMonth}`;
  }

  return null;
}

function readCellObject(
  XLSX: typeof XLSXType,
  ws: XLSXType.WorkSheet,
  r: number,
  c: number
): { cell: XLSXType.CellObject | undefined; parsed: ParsedPlanCell } {
  const addr = XLSX.utils.encode_cell({ r, c });
  const cell = ws[addr] as XLSXType.CellObject | undefined;

  if (!cell || cell.v === undefined || cell.v === null || cell.t === "z") {
    return {
      cell,
      parsed: {
        text: "",
        money: null,
        percent: null,
        isPercent: false,
        isFormula: false,
      },
    };
  }

  const formatted =
    typeof cell.w === "string" && cell.w.trim().length > 0
      ? cell.w.trim()
      : String(cell.v).trim();
  const numFmt = typeof cell.z === "string" ? cell.z : "";
  const isFormula = typeof cell.f === "string" && cell.f.length > 0;

  if (cell.t === "n" && typeof cell.v === "number" && Number.isFinite(cell.v)) {
    const looksPercent = numFmt.includes("%") || formatted.endsWith("%");
    if (looksPercent) {
      const pct =
        Math.abs(cell.v) <= 1.5
          ? Math.round(cell.v * 10000) / 100
          : Math.round(cell.v * 100) / 100;
      return {
        cell,
        parsed: {
          text: formatted,
          money: null,
          percent: pct >= 0 && pct <= 100 ? pct : null,
          isPercent: true,
          isFormula,
        },
      };
    }

    return {
      cell,
      parsed: {
        text: formatted,
        money: cell.v >= 0 ? Math.round(cell.v * 100) / 100 : null,
        percent: null,
        isPercent: false,
        isFormula,
      },
    };
  }

  // Текстова комірка (CSV або текстове форматування в Excel)
  if (formatted.endsWith("%")) {
    const pct = parseFlexiblePercentString(formatted);
    return {
      cell,
      parsed: {
        text: formatted,
        money: null,
        percent: pct,
        isPercent: pct !== null,
        isFormula,
      },
    };
  }

  const money = parseFlexibleMoneyString(formatted);
  return {
    cell,
    parsed: {
      text: formatted,
      money,
      percent: null,
      isPercent: false,
      isFormula,
    },
  };
}

export function matchPlanCategoryFromHeader(
  rawHeader: string,
  categories: RatingPlanCategory[]
): RatingPlanCategory | null {
  const h = normalizePlanHeaderText(rawHeader);
  if (!h) return null;
  const hCyr = toCyrillicLookalikes(h);

  // 1. Точний або підрядковий збіг по повній назві категорії
  for (const cat of categories) {
    const catNorm = normalizePlanHeaderText(cat.name);
    if (!catNorm) continue;
    if (h === catNorm || h.includes(catNorm) || hCyr.includes(catNorm)) {
      return cat;
    }
  }

  // 2. Поширені скорочення українських мереж (Преміум / Флагман спершу, далі ОТ, АСС, Послуги)
  for (const cat of categories) {
    const catNorm = normalizePlanHeaderText(cat.name);
    if (
      catNorm.includes("преміум") ||
      catNorm.includes("премиум") ||
      catNorm.includes("premium") ||
      catNorm.includes("флагман") ||
      catNorm.includes("flagship")
    ) {
      if (
        h.includes("преміум") ||
        h.includes("премиум") ||
        h.includes("premium") ||
        h.includes("флагман") ||
        h.includes("flagship") ||
        hCyr.includes("преміум") ||
        hCyr.includes("премиум") ||
        hasWord(hCyr, "прем") ||
        hasWord(hCyr, "прем.")
      ) {
        return cat;
      }
    }
  }

  for (const cat of categories) {
    const catNorm = normalizePlanHeaderText(cat.name);
    if (catNorm.includes("основн") || catNorm.includes("товар")) {
      if (
        hCyr.includes("основн") ||
        hCyr.includes("товар") ||
        hasWord(hCyr, "от") ||
        hasWord(hCyr, "осн") ||
        hasWord(hCyr, "осн.")
      ) {
        return cat;
      }
    }
    if (catNorm.includes("аксесуар") || catNorm.includes("акс")) {
      if (
        hCyr.includes("аксесуар") ||
        hCyr.includes("акс") ||
        hasWord(hCyr, "асс")
      ) {
        return cat;
      }
    }
    if (catNorm.includes("послуг") || catNorm.includes("сервіс")) {
      if (
        hCyr.includes("послуг") ||
        hCyr.includes("сервіс") ||
        hCyr.includes("услуг") ||
        hasWord(hCyr, "посл") ||
        hasWord(hCyr, "посл.")
      ) {
        return cat;
      }
    }
  }

  return null;
}

function isLikelySubheaderRow(cells: ParsedPlanCell[]): boolean {
  const nonEmpty = cells.filter((c) => c.text.length > 0);
  if (nonEmpty.length === 0) return false;
  // Якщо в рядку є великі суми (> 1000) — це точно рядок даних, не підзаголовок
  if (nonEmpty.some((c) => c.money !== null && c.money >= 1000)) return false;
  // Якщо в першій колонці назва магазину (містить цифру + місто) — це рядок даних
  const firstText = cells[0]?.text ?? "";
  if (firstText && /[а-яіїєґa-z]+-\d+/i.test(firstText)) return false;

  const subLabels = nonEmpty.filter((c) =>
    /^(%|частк|доля|грн|сума|план|факт|продаж|шт|магазин)/i.test(c.text.trim())
  );
  return subLabels.length >= Math.max(2, Math.ceil(nonEmpty.length * 0.6));
}

export function detectSalesPlanColumnRoles(
  columns: ParsedPlanColumnMeta[],
  categories: RatingPlanCategory[],
  mode: SalesPlanImportMode
): PlanColRole[] {
  const activeCats = categories.filter((c) => c.isActive);
  let hasStore = false;
  let hasPlan = false;
  const usedShareCats = new Set<string>();
  const usedActualCats = new Set<string>();

  // 1. Знаходимо колонку «Магазин»
  const roles: PlanColRole[] = columns.map(() => "ignore");

  for (const col of columns) {
    const h = normalizePlanHeaderText(col.rawHeader || col.parentHeader);
    if (
      h.includes("магазин") ||
      h.includes("точк") ||
      h.includes("склад") ||
      h.includes("підрозділ")
    ) {
      roles[col.index] = "store";
      hasStore = true;
      break;
    }
  }
  if (!hasStore && columns.length > 0 && columns[0].textRatio >= 0.4) {
    roles[0] = "store";
    hasStore = true;
  }

  // 2. Знаходимо колонку «Загальний план (грн)» (для режимів plan та mixed)
  if (mode === "plan" || mode === "mixed") {
    for (const col of columns) {
      if (roles[col.index] !== "ignore") continue;
      if (col.percentRatio >= 0.4) continue;
      const h = normalizePlanHeaderText(col.rawHeader || col.parentHeader);
      const matchedCat = matchPlanCategoryFromHeader(h, activeCats);
      if (matchedCat) continue;

      if (
        h.includes("загальний план") ||
        h.includes("план") ||
        h.includes("бюджет") ||
        (col.index === 1 && !h && col.moneyRatio >= 0.5)
      ) {
        roles[col.index] = "plan_total";
        hasPlan = true;
        break;
      }
    }
    // Fallback: якщо заголовок B1 — просто дата («січ-27»), але колонка без категорії і з великими сумами
    if (!hasPlan) {
      for (const col of columns) {
        if (roles[col.index] !== "ignore") continue;
        if (col.percentRatio >= 0.4 || col.moneyRatio < 0.5) continue;
        const h = normalizePlanHeaderText(col.rawHeader || col.parentHeader);
        if (matchPlanCategoryFromHeader(h, activeCats)) continue;
        if (detectPeriodMonthFromText(col.rawHeader)) {
          roles[col.index] = "plan_total";
          hasPlan = true;
          break;
        }
      }
    }
  }

  // 3. Колонки категорій: частка % (лише планові кореневі категорії) vs сума (план або факт)
  const rootPlanCats = activeCats.filter((c) => !c.parentCategoryId);
  for (const col of columns) {
    if (roles[col.index] !== "ignore") continue;
    const combinedHeader = [col.parentHeader, col.rawHeader]
      .filter(Boolean)
      .join(" ");
    const hNorm = normalizePlanHeaderText(combinedHeader);
    const isPercentColumn =
      col.percentRatio >= 0.5 ||
      (col.moneyRatio < 0.2 && (hNorm.includes("%") || hNorm.includes("частк")));

    if (isPercentColumn) {
      const matchedShareCat = matchPlanCategoryFromHeader(
        combinedHeader,
        rootPlanCats.length > 0 ? rootPlanCats : activeCats
      );
      if (
        matchedShareCat &&
        (mode === "plan" || mode === "mixed") &&
        !usedShareCats.has(matchedShareCat.id)
      ) {
        roles[col.index] = `share:${matchedShareCat.id}`;
        usedShareCats.add(matchedShareCat.id);
      }
      continue;
    }

    const matchedCat = matchPlanCategoryFromHeader(combinedHeader, activeCats);
    if (!matchedCat) continue;

    // Грошова колонка категорії
    if (mode === "plan") {
      // У файлі плану грошові колонки під категорією (напр. D2 = C2*B2) — це розрахунковий план, не факт!
      roles[col.index] = "ignore";
    } else if (mode === "actuals") {
      if (!usedActualCats.has(matchedCat.id)) {
        roles[col.index] = `actual:${matchedCat.id}`;
        usedActualCats.add(matchedCat.id);
      }
    } else {
      // Режим mixed: беремо у факт, якщо заголовок вказує на факт або колонка не є парою до share-колонки того ж merge
      const explicitlyFact =
        hNorm.includes("факт") ||
        hNorm.includes("продан") ||
        hNorm.includes("реаліз");
      const explicitlyPlan =
        hNorm.includes("план") ||
        (col.isMergedChild && usedShareCats.has(matchedCat.id));

      if (explicitlyFact || !explicitlyPlan) {
        if (!usedActualCats.has(matchedCat.id)) {
          roles[col.index] = `actual:${matchedCat.id}`;
          usedActualCats.add(matchedCat.id);
        }
      }
    }
  }

  return roles;
}

export function parseSalesPlanWorkbook(
  XLSX: typeof XLSXType,
  workbook: XLSXType.WorkBook,
  categories: RatingPlanCategory[]
): ParsedPlanSheet[] {
  const activeCats = categories.filter((c) => c.isActive);
  const result: ParsedPlanSheet[] = [];

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    if (!ws || !ws["!ref"]) continue;

    const range = XLSX.utils.decode_range(ws["!ref"]);
    const totalRows = range.e.r - range.s.r + 1;
    const totalCols = range.e.c - range.s.c + 1;
    if (totalRows < 2 || totalCols < 2) continue;

    // Карта об'єднань комірок (r,c -> origin)
    const mergeOriginMap = new Map<
      string,
      { r: number; c: number; isHorizontalChild: boolean }
    >();
    const horizontalMergeRows = new Set<number>();
    for (const m of ws["!merges"] ?? []) {
      if (m.e.c > m.s.c) {
        horizontalMergeRows.add(m.s.r);
      }
      for (let r = m.s.r; r <= m.e.r; r++) {
        for (let c = m.s.c; c <= m.e.c; c++) {
          if (r === m.s.r && c === m.s.c) continue;
          mergeOriginMap.set(`${r}:${c}`, {
            r: m.s.r,
            c: m.s.c,
            isHorizontalChild: r === m.s.r && c > m.s.c,
          });
        }
      }
    }

    // Зчитуємо матрицю комірок (обмежуємо розумно до 500 рядків / 40 колонок)
    const maxR = Math.min(range.e.r, range.s.r + 500);
    const maxC = Math.min(range.e.c, range.s.c + 40);

    const grid: ParsedPlanCell[][] = [];
    const rawCellsGrid: Array<Array<XLSXType.CellObject | undefined>> = [];
    const rowIndices: number[] = [];

    for (let r = range.s.r; r <= maxR; r++) {
      const rowCells: ParsedPlanCell[] = [];
      const rawRow: Array<XLSXType.CellObject | undefined> = [];
      let hasAnyText = false;
      for (let c = range.s.c; c <= maxC; c++) {
        const { cell, parsed } = readCellObject(XLSX, ws, r, c);
        if (parsed.text.length > 0) hasAnyText = true;
        rowCells.push(parsed);
        rawRow.push(cell);
      }
      if (hasAnyText) {
        grid.push(rowCells);
        rawCellsGrid.push(rawRow);
        rowIndices.push(r);
      }
    }

    if (grid.length < 2) continue;

    // Визначаємо рядок заголовків серед перших 5 непорожніх рядків
    let headerIdx = 0;
    let bestScore = -Infinity;
    const scanLimit = Math.min(5, grid.length - 1);

    for (let i = 0; i < scanLimit; i++) {
      const sheetRowNum = rowIndices[i];
      let score = 0;
      const firstCellText = grid[i][0]?.text ?? "";
      if (firstCellText && /[а-яіїєґa-z]+-\d+/i.test(firstCellText)) {
        score -= 6;
      }
      if (horizontalMergeRows.has(sheetRowNum)) {
        score += 3;
      }
      for (const cell of grid[i]) {
        const h = normalizePlanHeaderText(cell.text);
        if (!h) continue;
        if (
          h.includes("план") ||
          h.includes("факт") ||
          h.includes("магазин") ||
          matchPlanCategoryFromHeader(h, activeCats)
        ) {
          score += 3;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        headerIdx = i;
      }
    }

    const headerSheetRow = rowIndices[headerIdx];
    const hasSubheader =
      headerIdx + 1 < grid.length - 1 &&
      isLikelySubheaderRow(grid[headerIdx + 1]);
    const dataStartIdx = headerIdx + (hasSubheader ? 2 : 1);

    // Визначаємо місяць із заголовків або рядків вище заголовка (плюс Excel-дати)
    let detectedPeriodMonth: string | null = null;
    for (let i = 0; i <= headerIdx && !detectedPeriodMonth; i++) {
      for (let c = 0; c < grid[i].length; c++) {
        const fromText = detectPeriodMonthFromText(grid[i][c].text);
        if (fromText) {
          detectedPeriodMonth = fromText;
          break;
        }
        const rawCell = rawCellsGrid[i][c];
        if (
          rawCell &&
          rawCell.t === "n" &&
          typeof rawCell.v === "number" &&
          rawCell.v > 35000 &&
          rawCell.v < 65000 &&
          typeof rawCell.z === "string" &&
          /[ym]/i.test(rawCell.z)
        ) {
          const parsedDate = XLSX.SSF.parse_date_code(rawCell.v);
          if (parsedDate && parsedDate.y >= 2020 && parsedDate.m >= 1 && parsedDate.m <= 12) {
            detectedPeriodMonth = `${parsedDate.y}-${String(parsedDate.m).padStart(2, "0")}`;
            break;
          }
        }
      }
    }

    // Дані рядків
    const rawDataRows = grid.slice(dataStartIdx);
    if (rawDataRows.length === 0) continue;

    // Визначаємо потенційну колонку магазину для фільтрації підсумкових рядків (зазвичай 0)
    const rows: ParsedPlanRow[] = rawDataRows.map((cells, idx) => {
      const firstLabel = cells[0]?.text ?? "";
      return {
        rowIndex: idx,
        cells,
        isSummaryRow: isPlanSummaryRowLabel(firstLabel),
      };
    });

    const sampleRows = rows
      .filter((r) => !r.isSummaryRow)
      .slice(0, 20);
    const statRows = sampleRows.length > 0 ? sampleRows : rows.slice(0, 20);

    // Будуємо метадані колонок із урахуванням об'єднаних заголовків
    const colCount = grid[headerIdx].length;
    const columns: ParsedPlanColumnMeta[] = [];

    for (let cIdx = 0; cIdx < colCount; cIdx++) {
      const sheetColNum = range.s.c + cIdx;
      const directHeader = grid[headerIdx][cIdx]?.text ?? "";
      const subHeader = hasSubheader ? (grid[headerIdx + 1][cIdx]?.text ?? "") : "";
      const mergeOrigin = mergeOriginMap.get(`${headerSheetRow}:${sheetColNum}`);

      let parentHeader = directHeader;
      let isMergedChild = false;
      if (mergeOrigin && mergeOrigin.isHorizontalChild) {
        const originColIdx = mergeOrigin.c - range.s.c;
        parentHeader = grid[headerIdx][originColIdx]?.text ?? directHeader;
        isMergedChild = true;
      }

      const rawHeader =
        [directHeader, subHeader].filter(Boolean).join(" ").trim() ||
        parentHeader;

      let nonEmptyCount = 0;
      let pctCount = 0;
      let moneyCount = 0;
      let textCount = 0;
      let formulaCount = 0;

      for (const row of statRows) {
        const cell = row.cells[cIdx];
        if (!cell || !cell.text) continue;
        nonEmptyCount += 1;
        if (cell.isPercent) pctCount += 1;
        else if (cell.money !== null) moneyCount += 1;
        else textCount += 1;
        if (cell.isFormula) formulaCount += 1;
      }

      const percentRatio = nonEmptyCount > 0 ? pctCount / nonEmptyCount : 0;
      const moneyRatio = nonEmptyCount > 0 ? moneyCount / nonEmptyCount : 0;
      const textRatio = nonEmptyCount > 0 ? textCount / nonEmptyCount : 0;
      const formulaRatio = nonEmptyCount > 0 ? formulaCount / nonEmptyCount : 0;

      // Зрозуміла назва колонки для інтерфейсу (напр. «Послуги (%)» vs «Послуги (сума)»)
      let displayHeader = rawHeader;
      if (!displayHeader) {
        displayHeader = cIdx === 0 ? "Магазин" : `Колонка ${cIdx + 1}`;
      } else if (
        parentHeader &&
        (isMergedChild || horizontalMergeRows.has(headerSheetRow))
      ) {
        if (percentRatio >= 0.5 && !displayHeader.includes("%")) {
          displayHeader = `${parentHeader} (%)`;
        } else if (
          isMergedChild &&
          moneyRatio >= 0.5 &&
          !subHeader
        ) {
          displayHeader = `${parentHeader} (сума)`;
        }
      }

      columns.push({
        index: cIdx,
        rawHeader,
        parentHeader,
        displayHeader,
        percentRatio,
        moneyRatio,
        textRatio,
        formulaRatio,
        isMergedChild,
      });
    }

    // Автовизначення режиму файлу (План і частки vs Факт vs Змішаний)
    const headerTexts = columns.map((c) =>
      normalizePlanHeaderText(`${c.parentHeader} ${c.rawHeader}`)
    );
    const hasFactHeader = headerTexts.some(
      (h) => h.includes("факт") || h.includes("продан") || h.includes("реаліз")
    );
    const hasPlanHeader = headerTexts.some(
      (h) => h.includes("план") || h.includes("бюджет")
    );
    const hasCategoryPercentCol = columns.some(
      (c) =>
        c.percentRatio >= 0.5 &&
        matchPlanCategoryFromHeader(
          `${c.parentHeader} ${c.rawHeader}`,
          activeCats
        ) !== null
    );

    let detectedMode: SalesPlanImportMode = "plan";
    if (hasFactHeader && (hasPlanHeader || hasCategoryPercentCol)) {
      detectedMode = "mixed";
    } else if (hasFactHeader && !hasPlanHeader && !hasCategoryPercentCol) {
      detectedMode = "actuals";
    } else {
      detectedMode = "plan";
    }

    result.push({
      name: sheetName,
      columns,
      rows,
      detectedPeriodMonth,
      detectedMode,
      summaryRowsCount: rows.filter((r) => r.isSummaryRow).length,
    });
  }

  return result;
}

/**
 * Витягує мережеві помісячні частки категорій (%) з колонок `share:<catId>`,
 * а також визначає індивідуальні відхилення по рядках (якщо в якогось магазину `%` інший).
 */
export function extractPlanSharesFromSheet(
  sheet: ParsedPlanSheet,
  colRoles: PlanColRole[]
): {
  networkShares: Record<string, number>;
  hasShareColumns: boolean;
  totalSharePercent: number;
  rowCustomShares: Map<number, Record<string, number>>;
} {
  const shareCols: Array<{ colIndex: number; categoryId: string }> = [];
  colRoles.forEach((role, idx) => {
    if (role.startsWith("share:")) {
      shareCols.push({ colIndex: idx, categoryId: role.slice("share:".length) });
    }
  });

  if (shareCols.length === 0) {
    return {
      networkShares: {},
      hasShareColumns: false,
      totalSharePercent: 0,
      rowCustomShares: new Map(),
    };
  }

  const dataRows = sheet.rows.filter((r) => !r.isSummaryRow);
  const networkShares: Record<string, number> = {};

  for (const { colIndex, categoryId } of shareCols) {
    const counts = new Map<number, number>();
    for (const row of dataRows) {
      const cell = row.cells[colIndex];
      const pct =
        cell?.percent !== null && cell?.percent !== undefined
          ? cell.percent
          : cell?.money !== null &&
              cell?.money !== undefined &&
              cell.money >= 0 &&
              cell.money <= 100
            ? Math.round(cell.money * 100) / 100
            : null;
      if (pct === null) continue;
      const rounded = Math.round(pct * 100) / 100;
      counts.set(rounded, (counts.get(rounded) ?? 0) + 1);
    }

    let bestVal: number | null = null;
    let bestCount = -1;
    for (const [val, count] of counts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestVal = val;
      }
    }
    if (bestVal !== null) {
      networkShares[categoryId] = bestVal;
    }
  }

  // Перевіряємо, чи має якийсь окремий рядок суттєво інші частки (> 0.05%)
  const rowCustomShares = new Map<number, Record<string, number>>();
  for (const row of dataRows) {
    const rowMap: Record<string, number> = {};
    let differs = false;
    for (const { colIndex, categoryId } of shareCols) {
      const cell = row.cells[colIndex];
      const pct =
        cell?.percent !== null && cell?.percent !== undefined
          ? cell.percent
          : cell?.money !== null &&
              cell?.money !== undefined &&
              cell.money >= 0 &&
              cell.money <= 100
            ? Math.round(cell.money * 100) / 100
            : null;
      if (pct === null) continue;
      const rounded = Math.round(pct * 100) / 100;
      rowMap[categoryId] = rounded;
      const netVal = networkShares[categoryId];
      if (netVal !== undefined && Math.abs(rounded - netVal) > 0.05) {
        differs = true;
      }
    }
    if (differs) {
      rowCustomShares.set(row.rowIndex, rowMap);
    }
  }

  const totalSharePercent =
    Math.round(
      Object.values(networkShares).reduce((acc, v) => acc + v, 0) * 100
    ) / 100;

  return {
    networkShares,
    hasShareColumns: Object.keys(networkShares).length > 0,
    totalSharePercent,
    rowCustomShares,
  };
}
