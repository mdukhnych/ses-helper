import type * as XLSXType from "xlsx";
import {
  formatMotivationMetricNumber,
  formatNumericUk,
  matchEmployeeProfileId,
  normalizeNetworkNpsRowIdentity,
  type MotivationAudience,
  type MotivationBoardColumn,
  type MotivationColumnFormat,
  type RatingEmployeeRef,
  type RatingStoreRef,
} from "@ses-helper/shared";

export type MotivationImportColRole =
  | "store"
  | "employee"
  | "rank"
  | "reward"
  | "primary"
  | "metric"
  | "ignore";

export interface ParsedMotivationCell {
  rawText: string;
  displayText: string;
  numericValue: number | null;
  isPercent: boolean;
  isMoney: boolean;
}

export interface ParsedMotivationRawColumn {
  colIndex: number; // 0-based Excel column index inside the sheet
  localIndex: number; // 0-based index inside this table block
  header: string;
  detectedRole: MotivationImportColRole;
  detectedFormat: MotivationColumnFormat;
  nonEmptyCount: number;
}

export interface ParsedMotivationRawRow {
  excelRowNumber: number; // 1-based Excel row
  cells: ParsedMotivationCell[];
}

export interface ParsedMotivationBlock {
  blockId: string;
  sheetName: string;
  programName: string;
  title: string;
  audience: MotivationAudience;
  headerRowNumber: number; // 1-based
  columns: ParsedMotivationRawColumn[];
  rows: ParsedMotivationRawRow[];
  detectedPrizePlacesCount: number | null;
  hasExplicitRankColumn: boolean;
}

export interface ParsedMotivationWorkbookResult {
  fileName: string;
  programName: string;
  detectedPeriodMonth: string | null;
  detectedSnapshotDate: string | null;
  blocks: ParsedMotivationBlock[];
  warnings: string[];
}

export interface BuiltMotivationImportEntry {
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
}

export interface BuiltMotivationImportBoard {
  programName: string;
  title: string;
  audience: MotivationAudience;
  columns: MotivationBoardColumn[];
  prizePlacesCount: number | null;
  sourceFileName: string;
  entries: BuiltMotivationImportEntry[];
  matchedStoresCount: number;
  matchedEmployeesCount: number;
}

const MONTH_NAME_PATTERNS: Array<{ month: string; regex: RegExp }> = [
  { month: "01", regex: /(?:^|[\s.,\-_/])(?:січен[ья]?|січ|январ[ья]?|янв|jan(?:uary)?)(?:$|[\s.,\-_/])/i },
  { month: "02", regex: /(?:^|[\s.,\-_/])(?:лют(?:ий|ого)?|феврал[ья]?|фев|feb(?:ruary)?)(?:$|[\s.,\-_/])/i },
  { month: "03", regex: /(?:^|[\s.,\-_/])(?:берез(?:ень|ня)?|бер|март[а]?|мар|mar(?:ch)?)(?:$|[\s.,\-_/])/i },
  { month: "04", regex: /(?:^|[\s.,\-_/])(?:квіт(?:ень|ня)?|кві|апрел[ья]?|апр|apr(?:il)?)(?:$|[\s.,\-_/])/i },
  { month: "05", regex: /(?:^|[\s.,\-_/])(?:трав(?:ень|ня)?|тра|ма[йя]|may)(?:$|[\s.,\-_/])/i },
  { month: "06", regex: /(?:^|[\s.,\-_/])(?:черв(?:ень|ня)?|чер|июн[ья]?|jun(?:e)?)(?:$|[\s.,\-_/])/i },
  { month: "07", regex: /(?:^|[\s.,\-_/])(?:лип(?:ень|ня)?|лип|июл[ья]?|jul(?:y)?)(?:$|[\s.,\-_/])/i },
  { month: "08", regex: /(?:^|[\s.,\-_/])(?:серп(?:ень|ня)?|сер|август[а]?|авг|aug(?:ust)?)(?:$|[\s.,\-_/])/i },
  { month: "09", regex: /(?:^|[\s.,\-_/])(?:верес(?:ень|ня)?|вер|сентябр[ья]?|сен|sep(?:tember)?)(?:$|[\s.,\-_/])/i },
  { month: "10", regex: /(?:^|[\s.,\-_/])(?:жовт(?:ень|ня)?|жов|октябр[ья]?|окт|oct(?:ober)?)(?:$|[\s.,\-_/])/i },
  { month: "11", regex: /(?:^|[\s.,\-_/])(?:листопад[а]?|лис|ноябр[ья]?|ноя|nov(?:ember)?)(?:$|[\s.,\-_/])/i },
  { month: "12", regex: /(?:^|[\s.,\-_/])(?:груд(?:ень|ня|еня)?|гру|декабр[ья]?|дек|dec(?:ember)?)(?:$|[\s.,\-_/])/i },
];

const SUMMARY_ROW_REGEX =
  /^(?:всього|усього|разом|ітого|итого|итог|сума|підсумок|total|protoria|проторія|мережа|середн[єе]|avg|average)(?:$|[\s,.:;()\-/])/i;

const DM_TITLE_PATTERN =
  /(?:^|[\s,._\-/(])(?:дм|dm|директор\S*|керівник\S*)(?:$|[\s,._\-/)])/i;

function isDmNamedContext(
  sheetName: string,
  title: string,
  headers: string[]
): boolean {
  if (DM_TITLE_PATTERN.test(sheetName) || DM_TITLE_PATTERN.test(title)) {
    return true;
  }
  return headers.some((h) => DM_TITLE_PATTERN.test(h));
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\u00a0/g, " ")
    .replace(/[’'`ʼ"]/g, "")
    .replace(/\s+/g, " ");
}

function cleanDisplayHeader(value: string): string {
  return value
    .replace(/\r?\n+/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isPureNumericToken(text: string): boolean {
  const cleaned = text.replace(/\u00a0/g, "").replace(/\s+/g, "").trim();
  if (!cleaned) return false;
  return /^[+-]?\d+(?:[.,]\d+)?%?$/.test(cleaned);
}

/**
 * Витягує чисту назву мотиваційної програми з імені Excel-файлу
 * (напр. `Битва_Гільдій,_1-27_Груденя_2026.xlsx` → `Битва Гільдій`).
 */
export function extractProgramNameFromFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.(?:xlsx|xls|csv|ods)$/i, "");
  let cleaned = withoutExt.replace(/_/g, " ").replace(/\s+/g, " ").trim();

  // Прибираємо діапазони дат і рік наприкінці або на початку
  cleaned = cleaned
    .replace(/\b\d{1,2}\.\d{1,2}(?:\.\d{2,4})?\s*[-–—]\s*\d{1,2}\.\d{1,2}(?:\.\d{2,4})?\b/g, " ")
    .replace(
      /\b\d{1,2}\s*[-–—]\s*\d{1,2}\s+(?:січ\S*|лют\S*|берез\S*|квіт\S*|трав\S*|черв\S*|лип\S*|серп\S*|верес\S*|жовт\S*|листоп\S*|груд\S*|янв\S*|фев\S*|мар\S*|апр\S*|ма[йя]\S*|июн\S*|июл\S*|авг\S*|сен\S*|окт\S*|ноя\S*|дек\S*)(?:\s+\d{4})?\b/gi,
      " "
    )
    .replace(/\b20\d{2}\b/g, " ")
    .replace(/[\s,.\-–—]+$/g, "")
    .replace(/^[\s,.\-–—]+/g, "")
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned || withoutExt.trim() || "Додаткова мотивація";
}

function detectPeriodFromFileName(fileName: string): {
  periodMonth: string | null;
  snapshotDate: string | null;
} {
  const normalized = fileName.replace(/_/g, " ");

  // 1) Повна дата або діапазон з роком: 01.12.2026-27.12.2026
  const fullRange = normalized.match(
    /(\d{1,2})\.(\d{1,2})\.(20\d{2})\s*[-–—]\s*(\d{1,2})\.(\d{1,2})\.(20\d{2})/
  );
  if (fullRange) {
    const day = fullRange[4].padStart(2, "0");
    const month = fullRange[5].padStart(2, "0");
    const year = fullRange[6];
    return {
      periodMonth: `${year}-${month}`,
      snapshotDate: `${year}-${month}-${day}`,
    };
  }

  // 2) Текстовий місяць + рік: 1-27 Груденя 2026
  const yearMatch = normalized.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    const year = yearMatch[1];
    for (const item of MONTH_NAME_PATTERNS) {
      if (item.regex.test(normalized)) {
        const dayRange = normalized.match(/\b\d{1,2}\s*[-–—]\s*(\d{1,2})\b/);
        const day = dayRange ? dayRange[1].padStart(2, "0") : null;
        return {
          periodMonth: `${year}-${item.month}`,
          snapshotDate: day ? `${year}-${item.month}-${day}` : null,
        };
      }
    }
  }

  return { periodMonth: null, snapshotDate: null };
}

function readCell(
  ws: XLSXType.WorkSheet,
  XLSX: typeof XLSXType,
  row: number,
  col: number
): XLSXType.CellObject | undefined {
  return ws[XLSX.utils.encode_cell({ r: row, c: col })] as
    | XLSXType.CellObject
    | undefined;
}

function getMergeValueAt(
  ws: XLSXType.WorkSheet,
  XLSX: typeof XLSXType,
  row: number,
  col: number
): string {
  const direct = readCell(ws, XLSX, row, col);
  if (direct && direct.v !== undefined && direct.v !== null) {
    const txt = cleanDisplayHeader(String(direct.w ?? direct.v));
    if (txt) return txt;
  }
  const merges = ws["!merges"] ?? [];
  for (const m of merges) {
    if (row >= m.s.r && row <= m.e.r && col >= m.s.c && col <= m.e.c) {
      const origin = readCell(ws, XLSX, m.s.r, m.s.c);
      if (origin && origin.v !== undefined && origin.v !== null) {
        return cleanDisplayHeader(String(origin.w ?? origin.v));
      }
    }
  }
  return "";
}

function parseCell(cell: XLSXType.CellObject | undefined): ParsedMotivationCell {
  if (!cell || cell.v === undefined || cell.v === null) {
    return {
      rawText: "",
      displayText: "",
      numericValue: null,
      isPercent: false,
      isMoney: false,
    };
  }

  const formatStr = typeof cell.z === "string" ? cell.z : "";
  const formattedW = typeof cell.w === "string" ? cell.w.trim() : "";

  if (typeof cell.v === "number" && Number.isFinite(cell.v)) {
    const isPercent = formatStr.includes("%") || formattedW.includes("%");
    if (isPercent) {
      const pct = Math.round(cell.v * 100 * 10000) / 10000;
      const displayVal = Math.round(pct * 100) / 100;
      return {
        rawText: formattedW || String(pct),
        displayText: `${formatNumericUk(displayVal)}%`,
        numericValue: pct,
        isPercent: true,
        isMoney: false,
      };
    }

    const hasThousandsFmt =
      formatStr.includes("#,##0") ||
      formatStr.includes("# ##0") ||
      formatStr.includes("₴") ||
      formatStr.toLowerCase().includes("грн");
    const isMoney = hasThousandsFmt && Math.abs(cell.v) >= 100;
    const rounded =
      Math.abs(cell.v - Math.round(cell.v)) < 1e-6
        ? Math.round(cell.v)
        : Math.round(cell.v * 100) / 100;

    return {
      rawText: formattedW || String(cell.v),
      displayText: formatNumericUk(rounded),
      numericValue: Math.round(cell.v * 10000) / 10000,
      isPercent: false,
      isMoney,
    };
  }

  const rawText = String(cell.v ?? formattedW)
    .replace(/\r?\n+/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!rawText) {
    return {
      rawText: "",
      displayText: "",
      numericValue: null,
      isPercent: false,
      isMoney: false,
    };
  }

  // Текстові відсотки на кшталт "87,84%" або "-6.77%"
  const pctMatch = rawText.match(/^([+-]?\d+(?:[.,]\d+)?)\s*%$/);
  if (pctMatch) {
    const num = Number(pctMatch[1].replace(",", "."));
    if (Number.isFinite(num)) {
      return {
        rawText,
        displayText: `${formatNumericUk(Math.round(num * 100) / 100)}%`,
        numericValue: Math.round(num * 10000) / 10000,
        isPercent: true,
        isMoney: false,
      };
    }
  }

  // Текстові числа з пробілами / комами (напр. "758 954" або "1,234.50")
  const compactNum = rawText
    .replace(/\s+/g, "")
    .replace(/грн\.?$/i, "")
    .replace(/₴/g, "");
  const isMoneyText = /грн|₴/i.test(rawText);
  let parsedNumber: number | null = null;
  if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(compactNum)) {
    const n = Number(compactNum.replace(/,/g, ""));
    if (Number.isFinite(n)) parsedNumber = n;
  } else if (/^[+-]?\d+(?:[.,]\d+)?$/.test(compactNum)) {
    const n = Number(compactNum.replace(",", "."));
    if (Number.isFinite(n)) parsedNumber = n;
  }

  if (parsedNumber !== null) {
    const rounded =
      Math.abs(parsedNumber - Math.round(parsedNumber)) < 1e-6
        ? Math.round(parsedNumber)
        : Math.round(parsedNumber * 100) / 100;
    return {
      rawText,
      displayText: formatNumericUk(rounded),
      numericValue: Math.round(parsedNumber * 10000) / 10000,
      isPercent: false,
      isMoney: isMoneyText || Math.abs(parsedNumber) >= 1000,
    };
  }

  return {
    rawText,
    displayText: rawText,
    numericValue: null,
    isPercent: false,
    isMoney: false,
  };
}

function scoreHeaderCellKeyword(text: string): number {
  const h = normalizeHeader(text);
  if (!h) return 0;
  let score = 0;
  if (/(?:^|\s)(?:магазин|тт|точка|філіал|салон)(?:$|\s|[,.:;])/.test(h)) score += 12;
  if (/(?:пк|спк|працівник|продавец|продавець|піб|фіо|співробітник|консультант)/.test(h)) score += 12;
  if (/(?:місце|место|ранг|позиція|позиция|rank|^№$|^#$)/.test(h)) score += 10;
  if (/(?:винагород|нагород|приз|бонус|премі|reward|prize)/.test(h)) score += 10;
  if (/(?:факт|план|прогноз|динамік|приріст|виконанн|загальн|результат|бал|очк|доля|nps|нпс|асс|послуг|осн)/.test(h)) {
    score += 7;
  }
  return score;
}

function findHeaderRow(
  ws: XLSXType.WorkSheet,
  XLSX: typeof XLSXType,
  maxRow: number,
  maxCol: number
): number {
  const scanRows = Math.min(maxRow, 10);
  const scanCols = Math.min(maxCol, 45);
  let bestRow = 0;
  let bestScore = -Infinity;

  for (let r = 0; r <= scanRows; r += 1) {
    let textCount = 0;
    let keywordScore = 0;
    let numericCount = 0;
    const seen = new Set<string>();

    for (let c = 0; c <= scanCols; c += 1) {
      const cell = readCell(ws, XLSX, r, c);
      if (!cell || cell.v === undefined || cell.v === null) continue;
      const txt = cleanDisplayHeader(String(cell.w ?? cell.v));
      if (!txt) continue;

      if (isPureNumericToken(txt)) {
        numericCount += 1;
        continue;
      }

      textCount += 1;
      const key = `${c}:${normalizeHeader(txt)}`;
      if (!seen.has(key)) {
        seen.add(key);
        keywordScore += scoreHeaderCellKeyword(txt);
      }
    }

    if (textCount < 2) continue;
    const totalScore = keywordScore + textCount * 2 - numericCount * 3;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestRow = r;
    }
  }

  return bestRow;
}

function detectColumnFormat(
  header: string,
  cells: ReadonlyArray<ParsedMotivationCell>
): MotivationColumnFormat {
  const nonEmpty = cells.filter((c) => c.rawText !== "");
  if (nonEmpty.length === 0) {
    const h = normalizeHeader(header);
    if (h.includes("%") || h.includes("динамік") || h.includes("прогноз")) {
      return "percent";
    }
    return "text";
  }

  let pctCount = 0;
  let moneyCount = 0;
  let numCount = 0;
  let largeNumCount = 0;

  for (const c of nonEmpty) {
    if (c.isPercent) pctCount += 1;
    if (c.isMoney) moneyCount += 1;
    if (c.numericValue !== null) {
      numCount += 1;
      if (Math.abs(c.numericValue) >= 1000) largeNumCount += 1;
    }
  }

  if (pctCount >= nonEmpty.length * 0.5) return "percent";
  const h = normalizeHeader(header);
  if (
    numCount >= nonEmpty.length * 0.6 &&
    (moneyCount >= numCount * 0.5 ||
      (largeNumCount >= numCount * 0.5 &&
        /(?:план|факт|оборот|виторг|сума|грн|продаж|чек)/.test(h)))
  ) {
    return "money";
  }
  if (numCount >= nonEmpty.length * 0.6) return "number";
  return "text";
}

function detectRolesForBlock(
  headers: string[],
  rows: ReadonlyArray<ParsedMotivationRawRow>
): {
  roles: MotivationImportColRole[];
  formats: MotivationColumnFormat[];
} {
  const colCount = headers.length;
  const roles: MotivationImportColRole[] = new Array(colCount).fill("metric");
  const formats: MotivationColumnFormat[] = [];

  for (let i = 0; i < colCount; i += 1) {
    const colCells = rows.map((r) => r.cells[i]).filter(Boolean);
    formats.push(detectColumnFormat(headers[i], colCells));
  }

  let storeCol = -1;
  let employeeCol = -1;
  let rankCol = -1;
  let rewardCol = -1;

  for (let i = 0; i < colCount; i += 1) {
    const h = normalizeHeader(headers[i]);
    if (
      storeCol === -1 &&
      /(?:^|\s)(?:магазин|тт|точка|філіал|салон)(?:$|\s|[,.:;/])/.test(h)
    ) {
      storeCol = i;
      roles[i] = "store";
      continue;
    }
    if (
      employeeCol === -1 &&
      /(?:^|[\s/])(?:пк|спк|працівник|продавець|продавец|піб|фіо|співробітник|консультант|менеджер|директор|дм)(?:$|[\s/,.:;])/.test(
        h
      )
    ) {
      employeeCol = i;
      roles[i] = "employee";
      continue;
    }
    if (
      rankCol === -1 &&
      /(?:^|\s)(?:місце|место|ранг|позиція|позиция|rank|№|#)(?:$|\s|[,.:;])/.test(h)
    ) {
      rankCol = i;
      roles[i] = "rank";
      continue;
    }
    if (
      rewardCol === -1 &&
      /(?:винагород|нагород|приз|бонус|премі|подарун|reward|prize)/.test(h)
    ) {
      rewardCol = i;
      roles[i] = "reward";
      continue;
    }
  }

  // Фолбек: якщо «Магазин» не знайдено за назвою, перевіряємо першу текстову колонку на схожість з назвами магазинів
  if (storeCol === -1 && colCount >= 2) {
    for (let i = 0; i < Math.min(2, colCount); i += 1) {
      if (roles[i] !== "metric" || formats[i] !== "text") continue;
      const sample = rows.slice(0, 15).map((r) => r.cells[i]?.rawText ?? "");
      const storeHits = sample.filter((s) =>
        /(?:^с-|тц|трц|київ|львів|дніпро|одеса|харків|рівне|луцьк|вінниця)/i.test(s)
      ).length;
      if (storeHits >= Math.max(2, Math.floor(sample.length * 0.4))) {
        storeCol = i;
        roles[i] = "store";
        break;
      }
    }
  }

  // Обираємо головний показник (`primary`) серед усіх metric-колонок
  const metricIndices: number[] = [];
  for (let i = 0; i < colCount; i += 1) {
    if (roles[i] === "metric") metricIndices.push(i);
  }

  if (metricIndices.length === 1) {
    roles[metricIndices[0]] = "primary";
  } else if (metricIndices.length > 1) {
    let bestPrimaryIdx = -1;
    let bestPrimaryScore = -Infinity;

    for (const idx of metricIndices) {
      const h = normalizeHeader(headers[idx]);
      let score = 0;
      if (/(?:загальн|ітого|підсум|разом|total|overall)/.test(h)) score += 40;
      if (/(?:динамік|приріст|ріст|growth|delta)/.test(h)) score += 35;
      if (/(?:результат|рейтинг|бал|очк|score|індекс|kpi)/.test(h)) score += 30;
      if (formats[idx] === "percent") score += 12;
      if (formats[idx] === "number" || formats[idx] === "money") score += 6;
      // Перевага правішим колонкам (зазвичай підсумковий % стоїть останнім перед «Місце»)
      score += idx * 0.5;

      if (score > bestPrimaryScore) {
        bestPrimaryScore = score;
        bestPrimaryIdx = idx;
      }
    }

    if (bestPrimaryIdx !== -1) {
      roles[bestPrimaryIdx] = "primary";
    }
  }

  return { roles, formats };
}

function parseRankValue(cell: ParsedMotivationCell | undefined): {
  rankPosition: number | null;
  rankLabel: string;
} {
  if (!cell || !cell.rawText) {
    return { rankPosition: null, rankLabel: "" };
  }
  if (
    cell.numericValue !== null &&
    Number.isInteger(cell.numericValue) &&
    cell.numericValue >= 1 &&
    cell.numericValue <= 100000
  ) {
    return {
      rankPosition: cell.numericValue,
      rankLabel: String(cell.numericValue),
    };
  }
  const intMatch = cell.rawText.match(/^#?\s*(\d{1,5})$/);
  if (intMatch) {
    const parsed = Number(intMatch[1]);
    if (parsed >= 1) {
      return { rankPosition: parsed, rankLabel: String(parsed) };
    }
  }
  return {
    rankPosition: null,
    rankLabel: cell.rawText,
  };
}

/**
 * Універсальний парсер будь-яких Excel-файлів мотивацій:
 * - підтримує довільну кількість аркушів;
 * - автоматично розділяє кілька паралельних таблиць на одному аркуші (через порожній стовпець);
 * - відкидає службові числові клітинки й сторонні списки за межами шапки таблиці;
 * - зберігає всі довільні метрики без жорсткої прив'язки до конкретної мотивації.
 */
export function parseMotivationWorkbook(
  fileName: string,
  workbook: XLSXType.WorkBook,
  XLSX: typeof XLSXType
): ParsedMotivationWorkbookResult {
  const programName = extractProgramNameFromFileName(fileName);
  const { periodMonth, snapshotDate } = detectPeriodFromFileName(fileName);
  const blocks: ParsedMotivationBlock[] = [];
  const warnings: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    if (!ws || !ws["!ref"]) continue;

    const range = XLSX.utils.decode_range(ws["!ref"]);
    const maxRow = Math.min(range.e.r, 1200);
    const maxCol = Math.min(range.e.c, 50);
    if (maxRow < 1 || maxCol < 1) continue;

    const headerRow = findHeaderRow(ws, XLSX, maxRow, maxCol);

    // Перевіряємо наявність даних під кожною колонкою (для відсікання службових клітинок типу N1=31, O1=27)
    const activeHeaderCols: number[] = [];
    for (let c = range.s.c; c <= maxCol; c += 1) {
      const cell = readCell(ws, XLSX, headerRow, c);
      const headerTxt = cell ? cleanDisplayHeader(String(cell.w ?? cell.v ?? "")) : "";
      if (!headerTxt) continue;

      let dataCount = 0;
      const sampleEnd = Math.min(maxRow, headerRow + 35);
      for (let r = headerRow + 1; r <= sampleEnd; r += 1) {
        const dc = readCell(ws, XLSX, r, c);
        if (dc && dc.v !== undefined && dc.v !== null && String(dc.v).trim() !== "") {
          dataCount += 1;
        }
      }

      // Відкидаємо суто числові службові заголовки (напр. 31 / 27 днів місяця) без даних під ними
      if (isPureNumericToken(headerTxt) && dataCount === 0) {
        continue;
      }

      activeHeaderCols.push(c);
    }

    if (activeHeaderCols.length < 2) continue;

    // Розбиваємо на суміжні горизонтальні блоки (пропуск >= 1 порожньої колонки розділяє таблиці)
    const colSpans: Array<{ cols: number[] }> = [];
    let currentSpan: number[] = [activeHeaderCols[0]];
    for (let i = 1; i < activeHeaderCols.length; i += 1) {
      const prev = activeHeaderCols[i - 1];
      const curr = activeHeaderCols[i];
      if (curr === prev + 1) {
        currentSpan.push(curr);
      } else {
        if (currentSpan.length >= 2) colSpans.push({ cols: currentSpan });
        currentSpan = [curr];
      }
    }
    if (currentSpan.length >= 2) colSpans.push({ cols: currentSpan });

    for (let spanIdx = 0; spanIdx < colSpans.length; spanIdx += 1) {
      const cols = colSpans[spanIdx].cols;
      const headers = cols.map((c) => {
        const cell = readCell(ws, XLSX, headerRow, c);
        return cleanDisplayHeader(String(cell?.w ?? cell?.v ?? ""));
      });

      // Шукаємо заголовок блоку у рядку над шапкою (напр. A1:D1 = "Flagship, %", G1:J1 = "Attachement, %")
      let bannerTitle = "";
      if (headerRow > 0) {
        for (let checkRow = headerRow - 1; checkRow >= 0; checkRow -= 1) {
          for (const c of cols) {
            const val = getMergeValueAt(ws, XLSX, checkRow, c);
            if (val && !isPureNumericToken(val)) {
              bannerTitle = val;
              break;
            }
          }
          if (bannerTitle) break;
        }
      }

      // Витягуємо рядки даних цього блоку
      const rows: ParsedMotivationRawRow[] = [];
      let emptyStreak = 0;
      for (let r = headerRow + 1; r <= maxRow; r += 1) {
        const rowCells = cols.map((c) => parseCell(readCell(ws, XLSX, r, c)));
        const nonEmptyInRow = rowCells.filter((c) => c.rawText !== "").length;
        if (nonEmptyInRow === 0) {
          if (rows.length > 0) {
            emptyStreak += 1;
            if (emptyStreak >= 5) break;
          }
          continue;
        }
        emptyStreak = 0;

        // Пропускаємо рядки-дублікати заголовків або підсумкові рядки без учасника
        const firstText = rowCells[0]?.rawText ?? "";
        const secondText = rowCells[1]?.rawText ?? "";
        if (
          SUMMARY_ROW_REGEX.test(firstText) &&
          (!secondText || isPureNumericToken(secondText))
        ) {
          continue;
        }
        if (
          normalizeHeader(firstText) === normalizeHeader(headers[0]) &&
          normalizeHeader(secondText) === normalizeHeader(headers[1] ?? "")
        ) {
          continue;
        }

        // Рядок має містити принаймні 2 заповнені клітинки (наприклад, назва + показник)
        if (nonEmptyInRow < 2) continue;

        rows.push({
          excelRowNumber: r + 1,
          cells: rowCells,
        });
      }

      if (rows.length === 0) continue;

      const { roles, formats } = detectRolesForBlock(headers, rows);
      const hasEmployeeCol = roles.includes("employee");
      const hasExplicitRankColumn = roles.includes("rank");

      // Формуємо зрозумілу назву таблиці
      const cleanSheet = cleanDisplayHeader(sheetName);
      const title =
        bannerTitle ||
        (colSpans.length > 1
          ? `${cleanSheet} (${spanIdx + 1})`
          : cleanSheet || `Таблиця ${blocks.length + 1}`);

      const dmContext = isDmNamedContext(cleanSheet, title, headers);
      const audience: MotivationAudience = dmContext
        ? "dm"
        : hasEmployeeCol
          ? "employee"
          : "store";

      // Автовизначення кількості призових місць по заповненій колонці «Винагорода»
      const rewardColIdx = roles.indexOf("reward");
      const rankColIdx = roles.indexOf("rank");
      let detectedPrizePlacesCount: number | null = null;
      if (rewardColIdx !== -1) {
        let maxWinnerRank = 0;
        let rewardedRows = 0;
        for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
          const rewardVal = rows[rIdx].cells[rewardColIdx]?.rawText ?? "";
          if (!rewardVal) continue;
          rewardedRows += 1;
          const rk =
            rankColIdx !== -1
              ? parseRankValue(rows[rIdx].cells[rankColIdx]).rankPosition
              : rIdx + 1;
          if (rk !== null && rk > maxWinnerRank) {
            maxWinnerRank = rk;
          }
        }
        if (maxWinnerRank > 0) {
          detectedPrizePlacesCount = maxWinnerRank;
        } else if (rewardedRows > 0) {
          detectedPrizePlacesCount = rewardedRows;
        }
      }

      const rawColumns: ParsedMotivationRawColumn[] = cols.map((colIndex, localIndex) => {
        const nonEmptyCount = rows.filter(
          (r) => (r.cells[localIndex]?.rawText ?? "") !== ""
        ).length;
        return {
          colIndex,
          localIndex,
          header: headers[localIndex] || `Колонка ${localIndex + 1}`,
          detectedRole: roles[localIndex],
          detectedFormat: formats[localIndex],
          nonEmptyCount,
        };
      });

      blocks.push({
        blockId: `${sheetName}::${spanIdx}`,
        sheetName: cleanSheet,
        programName,
        title,
        audience,
        headerRowNumber: headerRow + 1,
        columns: rawColumns,
        rows,
        detectedPrizePlacesCount,
        hasExplicitRankColumn,
      });
    }
  }

  if (blocks.length === 0) {
    warnings.push(
      `У файлі «${fileName}» не вдалося розпізнати жодної таблиці мотивації.`
    );
  }

  return {
    fileName,
    programName,
    detectedPeriodMonth: periodMonth,
    detectedSnapshotDate: snapshotDate,
    blocks,
    warnings,
  };
}

/**
 * Зіставляє рядок магазину з підключеним `store_profiles` (спочатку аліаси адміна,
 * далі канонічне зіставлення `(місто, номер)` і точний збіг назви).
 */
export function matchStoreProfileIdForMotivation(
  rawStoreName: string,
  stores: ReadonlyArray<RatingStoreRef>,
  storeReportAliases: Record<string, string>
): { canonicalKey: string; storeId: string | null } {
  const trimmed = rawStoreName.trim();
  if (!trimmed) {
    return { canonicalKey: "", storeId: null };
  }

  const identity = normalizeNetworkNpsRowIdentity(trimmed);
  const canonicalKey = identity.canonicalKey;

  // 1. Збережені ручні аліаси адміна
  const aliasStoreId = storeReportAliases[canonicalKey];
  if (aliasStoreId && stores.some((s) => s.id === aliasStoreId)) {
    return { canonicalKey, storeId: aliasStoreId };
  }

  // 2. Автоматичне зіставлення за канонічним ключем `(місто, номер)`
  for (const store of stores) {
    const storeIdNorm = normalizeNetworkNpsRowIdentity(store.storeName);
    if (
      storeIdNorm.canonicalKey === canonicalKey ||
      storeIdNorm.canonicalKey === `store:${canonicalKey.replace(/^store:/, "")}`
    ) {
      return { canonicalKey, storeId: store.id };
    }
  }

  // 3. Зіставлення за входженням назви без префіксів «С-» / «Samsung-»
  const normRaw = normalizeHeader(trimmed).replace(/^(?:с|samsung)[-\s]+/i, "");
  for (const store of stores) {
    const normStore = normalizeHeader(store.storeName).replace(
      /^(?:с|samsung)[-\s]+/i,
      ""
    );
    if (normStore && normRaw && (normRaw.includes(normStore) || normStore.includes(normRaw))) {
      return { canonicalKey, storeId: store.id };
    }
  }

  return { canonicalKey, storeId: null };
}

export interface MotivationBlockBuildOptions {
  programName: string;
  title: string;
  audience: MotivationAudience;
  columnRoles: MotivationImportColRole[];
  columnFormats: MotivationColumnFormat[];
  columnLabels: string[];
  prizePlacesCount: number | null;
  sourceFileName: string;
  stores: ReadonlyArray<RatingStoreRef>;
  employees: ReadonlyArray<RatingEmployeeRef>;
  storeReportAliases: Record<string, string>;
  manualEmployeeOverrides?: Record<number, string | null>; // rowIndex -> employeeId
  manualStoreOverrides?: Record<number, string | null>; // rowIndex -> storeId
}

/**
 * Перетворює розпарсений блок і користувацький мапінг колонок у готову до збереження
 * структуру дошки + рядків із авто-прив'язкою магазинів і працівників.
 */
export function buildMotivationBoardFromBlock(
  block: ParsedMotivationBlock,
  options: MotivationBlockBuildOptions
): BuiltMotivationImportBoard {
  const storeColIdx = options.columnRoles.indexOf("store");
  const employeeColIdx = options.columnRoles.indexOf("employee");
  const rankColIdx = options.columnRoles.indexOf("rank");
  const rewardColIdx = options.columnRoles.indexOf("reward");
  let primaryColIdx = options.columnRoles.indexOf("primary");

  // Збираємо динамічні колонки метрик (усі `metric` + `primary` у порядку появи)
  const metricColIndices: number[] = [];
  for (let i = 0; i < options.columnRoles.length; i += 1) {
    const role = options.columnRoles[i];
    if (role === "primary" || role === "metric") {
      metricColIndices.push(i);
    }
  }
  if (primaryColIdx === -1 && metricColIndices.length > 0) {
    primaryColIdx = metricColIndices[metricColIndices.length - 1];
  }

  const columns: MotivationBoardColumn[] = metricColIndices.map((colIdx, idx) => ({
    key: `col_${idx}`,
    label: (options.columnLabels[colIdx] ?? block.columns[colIdx]?.header ?? `Показник ${idx + 1}`).trim(),
    format: options.columnFormats[colIdx] ?? block.columns[colIdx]?.detectedFormat ?? "text",
    isPrimary: colIdx === primaryColIdx,
  }));

  const colIdxToKey = new Map<number, string>();
  metricColIndices.forEach((colIdx, idx) => {
    colIdxToKey.set(colIdx, `col_${idx}`);
  });

  const prizeCutoff =
    options.prizePlacesCount !== null && options.prizePlacesCount > 0
      ? Math.floor(options.prizePlacesCount)
      : null;

  const entries: BuiltMotivationImportEntry[] = [];
  let matchedStoresCount = 0;
  let matchedEmployeesCount = 0;

  for (let rIdx = 0; rIdx < block.rows.length; rIdx += 1) {
    const row = block.rows[rIdx];
    const storeName =
      storeColIdx !== -1 ? (row.cells[storeColIdx]?.rawText ?? "").trim() : "";
    const supportsPersonName =
      options.audience === "employee" || options.audience === "dm";
    const employeeName =
      supportsPersonName && employeeColIdx !== -1
        ? (row.cells[employeeColIdx]?.rawText ?? "").trim()
        : "";

    // Пропускаємо рядки без ідентифікатора учасника
    if (options.audience === "employee" && !employeeName && !storeName) continue;
    if (options.audience === "dm" && !storeName && !employeeName) continue;
    if (options.audience === "store" && !storeName) continue;

    // Зіставлення магазину
    const storeMatch = matchStoreProfileIdForMotivation(
      storeName,
      options.stores,
      options.storeReportAliases
    );
    const manualStore = options.manualStoreOverrides?.[rIdx];
    const storeId =
      manualStore !== undefined ? manualStore : storeMatch.storeId;
    if (storeId) matchedStoresCount += 1;

    // Зіставлення працівника (для `employee` та опціонально для `dm`, якщо є колонка ПІБ директора)
    let employeeId: string | null = null;
    if (supportsPersonName && (employeeName || options.manualEmployeeOverrides?.[rIdx])) {
      const manualEmp = options.manualEmployeeOverrides?.[rIdx];
      employeeId =
        manualEmp !== undefined
          ? manualEmp
          : matchEmployeeProfileId(employeeName, options.employees, storeId);
      if (employeeId) matchedEmployeesCount += 1;
    }

    // Місце (з колонки або автонумерація за порядком рядка, якщо колонки «Місце» немає)
    let rankPosition: number | null;
    let rankLabel: string;
    if (rankColIdx !== -1) {
      const parsedRank = parseRankValue(row.cells[rankColIdx]);
      rankPosition = parsedRank.rankPosition;
      rankLabel = parsedRank.rankLabel;
    } else {
      rankPosition = entries.length + 1;
      rankLabel = String(entries.length + 1);
    }

    // Значення всіх метрик (з урахуванням обраного формату колонки)
    const cells: Record<string, string> = {};
    for (const colIdx of metricColIndices) {
      const key = colIdxToKey.get(colIdx);
      if (!key) continue;
      const cell = row.cells[colIdx];
      const fmt = options.columnFormats[colIdx] ?? "text";
      if (!cell || !cell.rawText) {
        cells[key] = "";
      } else if (cell.numericValue !== null && fmt !== "text") {
        cells[key] =
          fmt === "money"
            ? formatNumericUk(Math.round(cell.numericValue))
            : formatMotivationMetricNumber(cell.numericValue, fmt);
      } else {
        cells[key] = cell.displayText || cell.rawText;
      }
    }

    const primaryCell = primaryColIdx !== -1 ? row.cells[primaryColIdx] : undefined;
    const primaryKey = primaryColIdx !== -1 ? colIdxToKey.get(primaryColIdx) : undefined;
    const primaryValue =
      (primaryKey ? cells[primaryKey] : "") ||
      primaryCell?.displayText ||
      primaryCell?.rawText ||
      "";
    const primaryNumeric = primaryCell?.numericValue ?? null;

    const rewardText =
      rewardColIdx !== -1 ? (row.cells[rewardColIdx]?.rawText ?? "").trim() : "";

    const isWinner =
      Boolean(rewardText) ||
      (prizeCutoff !== null &&
        rankPosition !== null &&
        rankPosition <= prizeCutoff);

    entries.push({
      rankPosition,
      rankLabel,
      storeName,
      canonicalStoreKey: storeMatch.canonicalKey,
      storeId,
      employeeName,
      employeeId,
      primaryValue,
      primaryNumeric,
      cells,
      rewardText,
      isWinner,
      sortOrder: entries.length,
    });
  }

  return {
    programName: options.programName.trim() || block.programName,
    title: options.title.trim() || block.title,
    audience: options.audience,
    columns,
    prizePlacesCount: prizeCutoff,
    sourceFileName: options.sourceFileName,
    entries,
    matchedStoresCount,
    matchedEmployeesCount,
  };
}

export interface ParsedPastedMotivationResult {
  audience: MotivationAudience;
  columns: MotivationBoardColumn[];
  entries: BuiltMotivationImportEntry[];
  hasHeaders: boolean;
}

/**
 * Розбирає текст таблиці, скопійований із Excel / Google Sheets (`Ctrl+C` → `Ctrl+V` у ручний конструктор).
 * Автоматично визначає роздільник (`\t` або `;`), рядок заголовків, ролі колонок,
 * формати чисел і прив'язує підключені магазини та працівників.
 */
export function parsePastedMotivationTsv(
  rawText: string,
  options: {
    audience: MotivationAudience;
    stores: ReadonlyArray<RatingStoreRef>;
    employees: ReadonlyArray<RatingEmployeeRef>;
    storeReportAliases: Record<string, string>;
    prizePlacesCount?: number | null;
  }
): ParsedPastedMotivationResult | null {
  const lines = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== "");

  if (lines.length === 0) return null;

  const hasTabs = lines.some((l) => l.includes("\t"));
  const sep = hasTabs ? "\t" : ";";
  const matrix = lines.map((l) => l.split(sep).map((c) => c.trim()));
  const colCount = Math.max(...matrix.map((r) => r.length));
  if (colCount < 2) return null;

  const padded = matrix.map((r) => {
    const copy = [...r];
    while (copy.length < colCount) copy.push("");
    return copy;
  });

  // Визначаємо, чи перший рядок є шапкою заголовків
  const firstRow = padded[0];
  let firstRowKeywordScore = 0;
  let firstRowNumericCount = 0;
  for (const val of firstRow) {
    firstRowKeywordScore += scoreHeaderCellKeyword(val);
    if (isPureNumericToken(val)) firstRowNumericCount += 1;
  }
  const hasHeaders =
    padded.length >= 2 &&
    (firstRowKeywordScore >= 7 ||
      (firstRowNumericCount === 0 &&
        padded[1].some((v) => isPureNumericToken(v))));

  const headers = hasHeaders
    ? firstRow.map((h, i) => cleanDisplayHeader(h) || `Колонка ${i + 1}`)
    : firstRow.map((_, i) => `Колонка ${i + 1}`);

  const dataRowsRaw = hasHeaders ? padded.slice(1) : padded;
  const parsedRows: ParsedMotivationRawRow[] = dataRowsRaw.map((row, idx) => ({
    excelRowNumber: idx + (hasHeaders ? 2 : 1),
    cells: row.map((text) =>
      parseCell(text ? ({ v: text, w: text, t: "s" } as XLSXType.CellObject) : undefined)
    ),
  }));

  if (parsedRows.length === 0) return null;

  const { roles, formats } = detectRolesForBlock(headers, parsedRows);

  // Якщо заголовків не було — розумний фолбек за обраною аудиторією
  if (!hasHeaders) {
    if (options.audience === "employee" && colCount >= 3) {
      if (!roles.includes("store") && !roles.includes("employee")) {
        roles[0] = "store";
        roles[1] = "employee";
        roles[colCount - 1] = "primary";
      }
    } else if (!roles.includes("store")) {
      roles[0] = "store";
      if (!roles.includes("primary")) {
        roles[colCount - 1] = "primary";
      }
    }
  }

  const syntheticBlock: ParsedMotivationBlock = {
    blockId: "pasted",
    sheetName: "Вставка",
    programName: "",
    title: "",
    audience: options.audience,
    headerRowNumber: hasHeaders ? 1 : 0,
    columns: headers.map((header, idx) => ({
      colIndex: idx,
      localIndex: idx,
      header,
      detectedRole: roles[idx],
      detectedFormat: formats[idx],
      nonEmptyCount: parsedRows.length,
    })),
    rows: parsedRows,
    detectedPrizePlacesCount: options.prizePlacesCount ?? null,
    hasExplicitRankColumn: roles.includes("rank"),
  };

  const built = buildMotivationBoardFromBlock(syntheticBlock, {
    programName: "Вставка",
    title: "Вставка",
    audience: options.audience,
    columnRoles: roles,
    columnFormats: formats,
    columnLabels: headers,
    prizePlacesCount: options.prizePlacesCount ?? null,
    sourceFileName: "",
    stores: options.stores,
    employees: options.employees,
    storeReportAliases: options.storeReportAliases,
  });

  if (built.entries.length === 0) return null;

  return {
    audience: options.audience,
    columns:
      built.columns.length > 0
        ? built.columns
        : [{ key: "col_0", label: "Результат", format: "text", isPrimary: true }],
    entries: built.entries,
    hasHeaders,
  };
}
