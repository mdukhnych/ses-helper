import type {
  Content,
  TableCell,
  TDocumentDefinitions,
} from "pdfmake/interfaces";
import {
  DEFAULT_PROMO_PDF_OPTIONS,
  PROMO_STATUS_LABELS,
  formatPromoPeriod,
  getPromoStatus,
  isSpreadsheetFile,
  type PromoItem,
  type PromoPdfOptions,
  type PromoPdfOrientation,
  type PromoStatus,
  type StoredFileMeta,
} from "@ses-helper/shared";

const SES_BLUE = "#1e3a8a";
const UPCOMING_BLUE = "#2563eb";
const ENDED_SLATE = "#94a3b8";

const HEADER_BG = "#eef2f7";
const CARD_HEADER_BG = "#f8fafc";
const ZEBRA_BG = "#f8fafc";
const BORDER_STRONG = "#cbd5e1";
const BORDER_SOFT = "#e2e8f0";
const TEXT_TITLE = "#0f172a";
const TEXT_BODY = "#1e293b";
const TEXT_MUTED = "#64748b";
const TEXT_SUBTLE = "#94a3b8";

const A4_PORTRAIT_WIDTH = 595.28;
const A4_PORTRAIT_HEIGHT = 841.89;
const A4_PORTRAIT_HALF_HEIGHT = A4_PORTRAIT_HEIGHT / 2;

const A4_LANDSCAPE_WIDTH = 841.89;
const A4_LANDSCAPE_HEIGHT = 595.28;
const A4_LANDSCAPE_HALF_WIDTH = A4_LANDSCAPE_WIDTH / 2;

const MAX_APPENDIX_TABLE_ROWS = 500;
const MAX_UNBREAKABLE_APPENDIX_ROWS = 15;
const MAX_IMAGE_CANVAS_WIDTH = 900;

export interface GeneratedPromosPdf {
  blob: Blob;
  fileName: string;
  sizeBytes: number;
}

interface PdfMakeRuntime {
  addVirtualFileSystem: (vfs: Record<string, string>) => void;
  createPdf: (docDefinition: TDocumentDefinitions) => {
    getBlob: () => Promise<Blob>;
    getBuffer: () => Promise<Uint8Array>;
  };
}

interface PreparedImageAsset {
  fileId: string;
  originalName: string;
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
}

interface ParsedExcelSheet {
  sheetName: string;
  columns: string[];
  rows: string[][];
  totalRows: number;
}

interface PreparedTableAsset {
  fileId: string;
  sheets: ParsedExcelSheet[];
}

interface ExcelAppendixSpec {
  appendixNumber: number;
  promoTitle: string;
  promoPeriod: string;
  sheet: ParsedExcelSheet;
  showSheetName: boolean;
}

interface PdfAppendixSpec {
  appendixNumber: number;
  promoTitle: string;
  promoPeriod: string;
  bytes: Uint8Array;
}

interface PreparedPromoCard {
  promo: PromoItem;
  status: PromoStatus;
  images: PreparedImageAsset[];
  appendixNumbers: number[];
  measuredHeight: number;
}

type PackedPage =
  | {
      type: "masonry";
      columns: PreparedPromoCard[][];
    }
  | {
      type: "overflow";
      card: PreparedPromoCard;
    };

function buildSentinel(id: string): Content {
  return {
    id,
    text: " ",
    fontSize: 0.01,
    lineHeight: 0.01,
  };
}

function parseInlineBoldRuns(text: string): Content {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter((part) => part.length > 0);
  if (parts.length <= 1 && !(text.startsWith("**") && text.endsWith("**"))) {
    return text;
  }

  return parts.map((part) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return {
        text: part.slice(2, -2),
        bold: true,
        color: TEXT_TITLE,
      };
    }
    return {
      text: part,
      color: TEXT_BODY,
    };
  });
}

function buildDescriptionContent(rawText: string): Content[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return [];
  }

  const lines = trimmed.split(/\r?\n/);
  const blocks: Content[] = [];
  let listItems: Content[] = [];
  let numberedItems: { marker: string; content: Content }[] = [];
  let paragraphLines: string[] = [];

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push({
      ul: listItems,
      fontSize: 7.9,
      lineHeight: 1.24,
      color: TEXT_BODY,
      margin: [3, 1, 0, 3.5],
    });
    listItems = [];
  };

  const flushNumbered = () => {
    if (numberedItems.length === 0) return;
    blocks.push({
      stack: numberedItems.map((entry, idx) => ({
        columns: [
          {
            text: `${entry.marker}.`,
            bold: true,
            fontSize: 7.9,
            color: SES_BLUE,
            width: 14,
            alignment: "right" as const,
          },
          {
            text: entry.content,
            fontSize: 7.9,
            lineHeight: 1.24,
            color: TEXT_BODY,
            width: "*",
            margin: [4, 0, 0, 0] as [number, number, number, number],
          },
        ],
        margin: [0, 0, 0, idx === numberedItems.length - 1 ? 0 : 1.8] as [
          number,
          number,
          number,
          number,
        ],
      })),
      margin: [1, 1, 0, 3.5],
    });
    numberedItems = [];
  };

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const runs: Content[] = [];
    paragraphLines.forEach((line, idx) => {
      if (idx > 0) runs.push("\n");
      const parsed = parseInlineBoldRuns(line);
      if (Array.isArray(parsed)) {
        runs.push(...parsed);
      } else {
        runs.push(parsed);
      }
    });

    blocks.push({
      text: runs,
      fontSize: 7.9,
      lineHeight: 1.24,
      color: TEXT_BODY,
      margin: [0, 0, 0, 3.5],
    });
    paragraphLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      flushNumbered();
      flushParagraph();
      continue;
    }

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(line);
    if (headingMatch) {
      flushList();
      flushNumbered();
      flushParagraph();
      blocks.push({
        text: headingMatch[1],
        bold: true,
        fontSize: 8.3,
        color: TEXT_TITLE,
        margin: [0, 2.5, 0, 2],
      });
      continue;
    }

    const numberedMatch = /^(\d+)[.)]\s+(.+)$/.exec(line);
    if (numberedMatch) {
      flushList();
      flushParagraph();
      numberedItems.push({
        marker: numberedMatch[1],
        content: parseInlineBoldRuns(numberedMatch[2]),
      });
      continue;
    }

    const bulletMatch = /^[-•*]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      flushNumbered();
      flushParagraph();
      listItems.push({
        text: parseInlineBoldRuns(bulletMatch[1]),
        margin: [0, 0, 0, 1.5],
      });
      continue;
    }

    flushList();
    flushNumbered();
    paragraphLines.push(line);
  }

  flushList();
  flushNumbered();
  flushParagraph();

  const last = blocks[blocks.length - 1];
  if (
    last &&
    typeof last === "object" &&
    !Array.isArray(last) &&
    "margin" in last &&
    Array.isArray(last.margin) &&
    last.margin.length === 4
  ) {
    last.margin = [last.margin[0], last.margin[1], last.margin[2], 0];
  }

  return blocks;
}

function loadImageElement(blobUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Не вдалося декодувати зображення."));
    img.src = blobUrl;
  });
}

async function fetchImageAsPdfAsset(
  file: StoredFileMeta
): Promise<PreparedImageAsset | null> {
  try {
    const response = await fetch(`/api/files/${file.id}`, {
      method: "GET",
      credentials: "same-origin",
    });
    if (!response.ok) {
      return null;
    }

    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(blobUrl);
      const naturalWidth = img.naturalWidth || 1;
      const naturalHeight = img.naturalHeight || 1;

      const scale =
        naturalWidth > MAX_IMAGE_CANVAS_WIDTH
          ? MAX_IMAGE_CANVAS_WIDTH / naturalWidth
          : 1;
      const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
      const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return null;
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      const usePng =
        file.mimeType === "image/png" &&
        targetWidth * targetHeight <= 900_000;
      const dataUrl = usePng
        ? canvas.toDataURL("image/png")
        : canvas.toDataURL("image/jpeg", 0.88);

      return {
        fileId: file.id,
        originalName: file.originalName,
        dataUrl,
        naturalWidth: targetWidth,
        naturalHeight: targetHeight,
      };
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  } catch {
    return null;
  }
}

function parseSheetMatrix(
  sheetName: string,
  matrix: unknown[][]
): ParsedExcelSheet {
  if (matrix.length === 0) {
    return { sheetName, columns: [], rows: [], totalRows: 0 };
  }

  const headerRow = Array.isArray(matrix[0]) ? matrix[0] : [];
  let maxCols = headerRow.length;
  for (let r = 1; r < matrix.length; r += 1) {
    const row = matrix[r];
    if (Array.isArray(row) && row.length > maxCols) {
      maxCols = row.length;
    }
  }

  let effectiveCols = maxCols;
  while (effectiveCols > 0) {
    const colIdx = effectiveCols - 1;
    const hasHeader = String(headerRow[colIdx] ?? "").trim().length > 0;
    const hasData = matrix.slice(1).some((row) => {
      if (!Array.isArray(row)) return false;
      return String(row[colIdx] ?? "").trim().length > 0;
    });
    if (hasHeader || hasData) break;
    effectiveCols -= 1;
  }

  if (effectiveCols === 0) {
    return { sheetName, columns: [], rows: [], totalRows: 0 };
  }

  const columns: string[] = [];
  for (let c = 0; c < effectiveCols; c += 1) {
    const label = String(headerRow[c] ?? "").trim();
    columns.push(label || `Кол. ${c + 1}`);
  }

  const allRows: string[][] = [];
  for (let r = 1; r < matrix.length; r += 1) {
    const rawRow = Array.isArray(matrix[r]) ? matrix[r] : [];
    const cells: string[] = [];
    let hasValue = false;
    for (let c = 0; c < effectiveCols; c += 1) {
      const val = String(rawRow[c] ?? "").trim();
      if (val) hasValue = true;
      cells.push(val);
    }
    if (hasValue) {
      allRows.push(cells);
    }
  }

  return {
    sheetName,
    columns,
    rows: allRows.slice(0, MAX_APPENDIX_TABLE_ROWS),
    totalRows: allRows.length,
  };
}

async function fetchSpreadsheetAsset(
  file: StoredFileMeta
): Promise<PreparedTableAsset | null> {
  try {
    const [response, XLSX] = await Promise.all([
      fetch(`/api/files/${file.id}`, {
        method: "GET",
        credentials: "same-origin",
      }),
      import("xlsx"),
    ]);
    if (!response.ok) {
      return null;
    }

    const buffer = await response.arrayBuffer();
    const wb = XLSX.read(buffer, { type: "array", raw: false });
    const sheets = wb.SheetNames.map((name) => {
      const ws = wb.Sheets[name];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        raw: false,
        defval: "",
      });
      return parseSheetMatrix(name, matrix);
    }).filter((sheet) => sheet.columns.length > 0 && sheet.rows.length > 0);

    if (sheets.length === 0) {
      return null;
    }

    return {
      fileId: file.id,
      sheets,
    };
  } catch {
    return null;
  }
}

async function fetchPdfBytesAsset(
  file: StoredFileMeta
): Promise<Uint8Array | null> {
  try {
    const response = await fetch(`/api/files/${file.id}`, {
      method: "GET",
      credentials: "same-origin",
    });
    if (!response.ok) {
      return null;
    }
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === 0) {
      return null;
    }
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

function buildDocumentHeader(
  title: string,
  subtitle: string,
  contentWidth: number
): Content {
  return {
    stack: [
      {
        columns: [
          {
            text: title,
            fontSize: 13.5,
            bold: true,
            color: TEXT_TITLE,
            width: "*",
          },
          {
            text: subtitle,
            fontSize: 8.2,
            color: TEXT_MUTED,
            alignment: "right",
            width: "auto",
            margin: [10, 4, 0, 0],
          },
        ],
      },
      {
        canvas: [
          {
            type: "line",
            x1: 0,
            y1: 0,
            x2: contentWidth,
            y2: 0,
            lineWidth: 1.5,
            lineColor: SES_BLUE,
          },
        ],
        margin: [0, 5, 0, 10],
      },
    ],
  };
}

function getCardAccentColor(status: PromoStatus): string {
  if (status === "ended") return ENDED_SLATE;
  if (status === "upcoming") return UPCOMING_BLUE;
  return SES_BLUE;
}

function getCardStatusTag(
  status: PromoStatus
): { label: string; color: string } | null {
  if (status === "upcoming") {
    return {
      label: PROMO_STATUS_LABELS.upcoming.toUpperCase(),
      color: UPCOMING_BLUE,
    };
  }
  if (status === "ended") {
    return {
      label: PROMO_STATUS_LABELS.ended.toUpperCase(),
      color: TEXT_MUTED,
    };
  }
  return null;
}

function formatAppendixReference(numbers: number[]): string {
  const unique = Array.from(new Set(numbers)).sort((a, b) => a - b);
  if (unique.length === 0) return "";
  if (unique.length === 1) {
    return `Див. Додаток ${unique[0]}`;
  }
  return `Див. ${unique.map((n) => `Додаток ${n}`).join(", ")}`;
}

function buildPromoCardContent(
  card: PreparedPromoCard,
  colWidth: number,
  allowBreak: boolean,
  marginBottom: number
): Content {
  const { promo, status } = card;
  const accentColor = getCardAccentColor(status);
  const statusTag = getCardStatusTag(status);
  const periodLabel = formatPromoPeriod(promo.startsAt, promo.endsAt);

  const metaRuns: Content[] = [];
  if (promo.categoryName) {
    metaRuns.push({
      text: promo.categoryName.toUpperCase(),
      bold: true,
      fontSize: 6.8,
      color: SES_BLUE,
    });
  }
  if (statusTag) {
    if (metaRuns.length > 0) {
      metaRuns.push({ text: " · ", fontSize: 6.8, color: TEXT_SUBTLE });
    }
    metaRuns.push({
      text: statusTag.label,
      bold: true,
      fontSize: 6.8,
      color: statusTag.color,
    });
  }

  const headerStack: Content[] = [
    {
      columns: [
        {
          text:
            metaRuns.length > 0
              ? metaRuns
              : [{ text: "АКЦІЯ", bold: true, fontSize: 6.8, color: SES_BLUE }],
          width: "*",
        },
        {
          text: periodLabel,
          bold: true,
          fontSize: 7.1,
          color: TEXT_MUTED,
          alignment: "right",
          width: "auto",
          margin: [6, 0, 0, 0],
        },
      ],
      margin: [0, 0, 0, 3],
    },
    {
      text: promo.title,
      bold: true,
      fontSize: 9.4,
      lineHeight: 1.18,
      color: TEXT_TITLE,
    },
  ];

  const bodyStack: Content[] = [];
  const descBlocks = buildDescriptionContent(promo.description);
  if (descBlocks.length > 0) {
    bodyStack.push(...descBlocks);
  }

  // Вбудовані зображення (фото та скріншоти, коли ввімкнено галочку «Зображення»)
  if (card.images.length > 0) {
    const innerWidth = Math.max(80, colWidth - 18);
    const maxImgHeight = colWidth > 420 ? 250 : 195;
    card.images.forEach((imgAsset, idx) => {
      const scale = Math.min(
        innerWidth / imgAsset.naturalWidth,
        maxImgHeight / imgAsset.naturalHeight,
        1
      );
      const drawWidth = Math.max(30, Math.round(imgAsset.naturalWidth * scale));
      const drawHeight = Math.max(
        20,
        Math.round(imgAsset.naturalHeight * scale)
      );

      bodyStack.push({
        image: imgAsset.dataUrl,
        width: drawWidth,
        height: drawHeight,
        alignment: "center",
        margin: [0, idx === 0 && descBlocks.length > 0 ? 5 : 3, 0, 0],
      });
    });
  }

  // Посилання на пронумеровані додатки (Excel-таблиці та/або PDF-документи)
  const appendixRef = formatAppendixReference(card.appendixNumbers);
  if (appendixRef) {
    bodyStack.push({
      text: appendixRef,
      bold: true,
      fontSize: 7.4,
      color: SES_BLUE,
      margin: [0, bodyStack.length > 0 ? 5 : 0, 0, 0],
    });
  }

  const rows: TableCell[][] = [
    [
      {
        stack: headerStack,
        fillColor: CARD_HEADER_BG,
        margin: [8, 6, 8, 5.5],
      },
    ],
  ];

  if (bodyStack.length > 0) {
    rows.push([
      {
        stack: bodyStack,
        margin: [8, 5.5, 8, 6.5],
      },
    ]);
  }

  return {
    unbreakable: !allowBreak,
    table: {
      widths: ["*"],
      dontBreakRows: !allowBreak,
      body: rows,
    },
    layout: {
      hLineWidth: (i, node) => {
        if (i === 0 || i === node.table.body.length) return 0.7;
        return 0.45;
      },
      vLineWidth: (i) => (i === 0 ? 2.2 : 0.7),
      hLineColor: (i, node) =>
        i === 0 || i === node.table.body.length ? BORDER_STRONG : BORDER_SOFT,
      vLineColor: (i) => (i === 0 ? accentColor : BORDER_STRONG),
      paddingLeft: () => 0,
      paddingRight: () => 0,
      paddingTop: () => 0,
      paddingBottom: () => 0,
    },
    margin: [0, 0, 0, marginBottom],
  };
}

/**
 * Прохід 1: вимірює точну висоту кожної картки окремо на ширині `colWidth`.
 */
async function measurePromoCards(
  pdfMake: PdfMakeRuntime,
  cards: PreparedPromoCard[],
  colWidth: number
): Promise<void> {
  if (cards.length === 0) {
    return;
  }

  const starts = new Map<number, number>();
  const ends = new Map<number, number>();

  const content: Content[] = cards.map((card, idx) => ({
    pageBreak: idx > 0 ? "before" : undefined,
    stack: [
      buildSentinel(`pm-s-${idx}`),
      buildPromoCardContent(card, colWidth, false, 0),
      buildSentinel(`pm-e-${idx}`),
    ],
  }));

  const measureDoc: TDocumentDefinitions = {
    pageSize: { width: colWidth + 20, height: 4500 },
    pageMargins: [10, 10, 10, 10],
    defaultStyle: {
      font: "Roboto",
      fontSize: 7.9,
      color: TEXT_BODY,
    },
    content,
    pageBreakBefore: (currentNode) => {
      const nodeId = currentNode.id;
      const top = currentNode.startPosition?.top;
      if (typeof nodeId === "string" && typeof top === "number") {
        if (nodeId.startsWith("pm-s-")) {
          const idx = Number(nodeId.slice(5));
          if (Number.isInteger(idx)) starts.set(idx, top);
        } else if (nodeId.startsWith("pm-e-")) {
          const idx = Number(nodeId.slice(5));
          if (Number.isInteger(idx)) ends.set(idx, top);
        }
      }
      return false;
    },
  };

  await pdfMake.createPdf(measureDoc).getBuffer();

  cards.forEach((card, idx) => {
    const startTop = starts.get(idx);
    const endTop = ends.get(idx);
    if (
      typeof startTop === "number" &&
      typeof endTop === "number" &&
      endTop > startTop
    ) {
      card.measuredHeight = endTop - startTop + 2;
    } else {
      card.measuredHeight = 140;
    }
  });
}

/**
 * Щільне masonry-укладання карток по сторінках і колонках (Best-Fit Decreasing).
 */
function packCardsIntoMasonryPages(
  cards: PreparedPromoCard[],
  numCols: number,
  cardGap: number,
  firstPageBudget: number,
  nextPageBudget: number
): PackedPage[] {
  const remaining = [...cards].sort((a, b) => {
    const diff = b.measuredHeight - a.measuredHeight;
    if (Math.abs(diff) > 1) return diff;
    return a.promo.title.localeCompare(b.promo.title, "uk");
  });

  const pages: PackedPage[] = [];

  while (remaining.length > 0) {
    const budget = pages.length === 0 ? firstPageBudget : nextPageBudget;
    const columns: PreparedPromoCard[][] = Array.from(
      { length: numCols },
      () => []
    );
    const colHeights: number[] = Array.from({ length: numCols }, () => 0);
    let placedAny = false;

    while (remaining.length > 0) {
      let bestCol = 0;
      for (let c = 1; c < numCols; c += 1) {
        if (colHeights[c] < colHeights[bestCol]) {
          bestCol = c;
        }
      }

      const gapOverhead = columns[bestCol].length > 0 ? cardGap : 0;
      const availableHeight = budget - colHeights[bestCol] - gapOverhead;

      const fitIdx = remaining.findIndex(
        (card) => card.measuredHeight <= availableHeight
      );
      if (fitIdx === -1) {
        break;
      }

      const [picked] = remaining.splice(fitIdx, 1);
      columns[bestCol].push(picked);
      colHeights[bestCol] += gapOverhead + picked.measuredHeight;
      placedAny = true;
    }

    if (!placedAny) {
      const [oversized] = remaining.splice(0, 1);
      pages.push({ type: "overflow", card: oversized });
    } else {
      pages.push({ type: "masonry", columns });
    }
  }

  return pages;
}

/**
 * Компактний заголовок окремого Excel-додатка (займає мінімум висоти для щільного верстання).
 */
function buildExcelAppendixHeader(
  title: string,
  subtitle: string,
  contentWidth: number
): Content {
  return {
    stack: [
      {
        columns: [
          {
            text: title,
            fontSize: 10.5,
            bold: true,
            color: TEXT_TITLE,
            width: "*",
          },
          subtitle
            ? {
                text: subtitle,
                fontSize: 7.6,
                color: TEXT_MUTED,
                alignment: "right" as const,
                width: "auto",
                margin: [10, 2, 0, 0] as [number, number, number, number],
              }
            : { text: "", width: 0 },
        ],
      },
      {
        canvas: [
          {
            type: "line",
            x1: 0,
            y1: 0,
            x2: contentWidth,
            y2: 0,
            lineWidth: 1.1,
            lineColor: SES_BLUE,
          },
        ],
        margin: [0, 3.5, 0, 6],
      },
    ],
  };
}

/**
 * Будує блок одного Excel-додатка.
 * Перший додаток починає секцію «Додатки» з нового аркуша, далі таблиці йдуть щільно одна за одною:
 * - короткі (до 15 рядків без довгих комірок) тримаються цілим блоком (`unbreakable`);
 * - великі автоматично переносять заголовок на новий аркуш лише якщо внизу лишилося замало місця.
 */
function buildExcelAppendixBlock(
  spec: ExcelAppendixSpec,
  contentWidth: number,
  isFirstAppendix: boolean,
  isLastAppendix: boolean
): Content {
  const colCount = spec.sheet.columns.length;
  const fontSize = colCount >= 7 ? 6.6 : colCount >= 5 ? 7.2 : 7.9;
  const widths: (string | number)[] =
    colCount >= 6
      ? spec.sheet.columns.map(() => "*")
      : spec.sheet.columns.map((_, cIdx) => (cIdx === 0 ? "*" : "auto"));

  const headerRow: TableCell[] = spec.sheet.columns.map((col) => ({
    text: col,
    bold: true,
    fontSize,
    color: TEXT_TITLE,
    fillColor: HEADER_BG,
  }));

  const bodyRows: TableCell[][] = spec.sheet.rows.map((cells, rIdx) =>
    spec.sheet.columns.map((_, cIdx) => ({
      text: cells[cIdx] || "—",
      fontSize,
      color: TEXT_BODY,
      fillColor: rIdx % 2 === 1 ? ZEBRA_BG : undefined,
    }))
  );

  const subtitleParts = [
    spec.promoPeriod,
    spec.showSheetName ? spec.sheet.sheetName : null,
  ].filter(Boolean);

  const hasLongCells = spec.sheet.rows.some((row) =>
    row.some((cell) => cell.length > 90)
  );
  const keepWhole =
    spec.sheet.rows.length <= MAX_UNBREAKABLE_APPENDIX_ROWS && !hasLongCells;

  return {
    pageBreak: isFirstAppendix ? "before" : undefined,
    unbreakable: keepWhole,
    headlineLevel: !isFirstAppendix && !keepWhole ? 2 : undefined,
    margin: [0, 0, 0, isLastAppendix ? 0 : 14],
    stack: [
      buildExcelAppendixHeader(
        `Додаток ${spec.appendixNumber} — ${spec.promoTitle}`,
        subtitleParts.join(" · "),
        contentWidth
      ),
      {
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths,
          body: [headerRow, ...bodyRows],
        },
        layout: {
          hLineWidth: (i, node) =>
            i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4,
          vLineWidth: (i, node) =>
            i === 0 || i === (node.table.widths?.length ?? 0) ? 0.8 : 0.4,
          hLineColor: (i, node) =>
            i === 0 || i === 1 || i === node.table.body.length
              ? BORDER_STRONG
              : BORDER_SOFT,
          vLineColor: (i, node) =>
            i === 0 || i === (node.table.widths?.length ?? 0)
              ? BORDER_STRONG
              : BORDER_SOFT,
          paddingLeft: () => 5.5,
          paddingRight: () => 5.5,
          paddingTop: () => 2.8,
          paddingBottom: () => 2.8,
        },
      },
    ],
  };
}

/**
 * Генерує легкий 1-сторінковий векторний штамп-колонтитул із кирилицею (`Roboto` через pdfmake)
 * для накладання зверху кожної вшитої сторінки PDF-додатка.
 */
async function buildPdfAppendixHeaderStrip(
  pdfMake: PdfMakeRuntime,
  width: number,
  appendixNumber: number,
  promoTitle: string,
  subtitle: string
): Promise<Uint8Array> {
  const stripHeight = 32;
  const marginX = 18;
  const maxTitleChars = width > 700 ? 92 : 56;
  const safeTitle =
    promoTitle.length > maxTitleChars
      ? `${promoTitle.slice(0, maxTitleChars - 1).trimEnd()}…`
      : promoTitle;

  const stripDoc: TDocumentDefinitions = {
    pageSize: { width, height: stripHeight },
    pageMargins: [marginX, 6, marginX, 0],
    defaultStyle: {
      font: "Roboto",
      color: TEXT_BODY,
    },
    content: [
      {
        columns: [
          {
            text: [
              {
                text: `ДОДАТОК ${appendixNumber}`,
                bold: true,
                fontSize: 8.5,
                color: SES_BLUE,
              },
              {
                text: ` — ${safeTitle}`,
                bold: true,
                fontSize: 8.5,
                color: TEXT_TITLE,
              },
            ],
            width: "*",
          },
          {
            text: subtitle,
            fontSize: 7.5,
            color: TEXT_MUTED,
            alignment: "right",
            width: "auto",
            margin: [10, 1, 0, 0],
          },
        ],
      },
      {
        canvas: [
          {
            type: "line",
            x1: 0,
            y1: 0,
            x2: width - marginX * 2,
            y2: 0,
            lineWidth: 1.2,
            lineColor: SES_BLUE,
          },
        ],
        margin: [0, 4, 0, 0],
      },
    ],
  };

  return pdfMake.createPdf(stripDoc).getBuffer();
}

/**
 * Приєднує сторінки прикріплених PDF-файлів у кінець базового A4-документа
 * з пронумерованими векторними заголовками «ДОДАТОК N — <Назва акції>».
 */
async function appendPdfAppendices(
  baseA4Bytes: Uint8Array,
  pdfAppendices: PdfAppendixSpec[],
  pdfMake: PdfMakeRuntime,
  orientation: PromoPdfOrientation,
  title: string,
  reserveFooterSpace: boolean
): Promise<Uint8Array> {
  if (pdfAppendices.length === 0) {
    return baseA4Bytes;
  }

  const { PDFDocument } = await import("pdf-lib");
  const outDoc = await PDFDocument.load(baseA4Bytes);
  outDoc.setTitle(title);
  outDoc.setAuthor("SES-helper");

  const pageWidth =
    orientation === "landscape" ? A4_LANDSCAPE_WIDTH : A4_PORTRAIT_WIDTH;
  const pageHeight =
    orientation === "landscape" ? A4_LANDSCAPE_HEIGHT : A4_PORTRAIT_HEIGHT;
  const stripHeight = 32;
  const topOffset = 8;
  const sideMargin = 14;
  const bottomMargin = reserveFooterSpace ? 24 : 14;
  const availWidth = pageWidth - sideMargin * 2;
  const availHeight = pageHeight - topOffset - stripHeight - bottomMargin;

  for (const spec of pdfAppendices) {
    try {
      const attachedDoc = await PDFDocument.load(spec.bytes, {
        ignoreEncryption: true,
      });
      const srcPages = attachedDoc.getPages();
      if (srcPages.length === 0) {
        continue;
      }

      const embeddedPages = await outDoc.embedPages(srcPages);

      for (let pIdx = 0; pIdx < embeddedPages.length; pIdx += 1) {
        const embedded = embeddedPages[pIdx];
        const subtitle =
          embeddedPages.length > 1
            ? `${spec.promoPeriod} · стор. ${pIdx + 1}/${embeddedPages.length}`
            : spec.promoPeriod;

        const stripBytes = await buildPdfAppendixHeaderStrip(
          pdfMake,
          pageWidth,
          spec.appendixNumber,
          spec.promoTitle,
          subtitle
        );
        const [embeddedStrip] = await outDoc.embedPdf(stripBytes);

        const outPage = outDoc.addPage([pageWidth, pageHeight]);
        outPage.drawPage(embeddedStrip, {
          x: 0,
          y: pageHeight - topOffset - stripHeight,
          width: pageWidth,
          height: stripHeight,
        });

        const scale = Math.min(
          availWidth / embedded.width,
          availHeight / embedded.height
        );
        const drawWidth = embedded.width * scale;
        const drawHeight = embedded.height * scale;
        const offsetX = sideMargin + (availWidth - drawWidth) / 2;
        const offsetY = bottomMargin + (availHeight - drawHeight) / 2;

        outPage.drawPage(embedded, {
          x: offsetX,
          y: offsetY,
          width: drawWidth,
          height: drawHeight,
        });
      }
    } catch {
      // Якщо прикріплений PDF захищений або пошкоджений — додаємо акуратну сторінку-пояснення
      const fallbackDoc: TDocumentDefinitions = {
        pageSize: "A4",
        pageOrientation: orientation,
        pageMargins: [24, 24, 24, 24],
        defaultStyle: { font: "Roboto", color: TEXT_BODY },
        content: [
          buildDocumentHeader(
            `Додаток ${spec.appendixNumber} — ${spec.promoTitle}`,
            spec.promoPeriod,
            pageWidth - 48
          ),
          {
            text: "Не вдалося вбудувати сторінки цього PDF-документа автоматично (файл може мати шифрування або нестандартний формат). Відкрийте його безпосередньо в картці акції в додатку.",
            fontSize: 9.5,
            color: TEXT_MUTED,
            margin: [0, 12, 0, 0],
          },
        ],
      };
      const fallbackBytes = await pdfMake.createPdf(fallbackDoc).getBuffer();
      const [fallbackPage] = await outDoc.embedPdf(fallbackBytes);
      const outPage = outDoc.addPage([pageWidth, pageHeight]);
      outPage.drawPage(fallbackPage, {
        x: 0,
        y: 0,
        width: pageWidth,
        height: pageHeight,
      });
    }
  }

  return outDoc.save();
}

/**
 * Проставляє єдину наскрізну нумерацію сторінок (`Сторінка X з Y`) унизу всіх сторінок
 * зібраного A4-документа (включно з вшитими сторінками PDF-додатків).
 */
async function stampPageNumberFooters(
  sourceA4Bytes: Uint8Array,
  pdfMake: PdfMakeRuntime,
  pageTitle: string,
  marginX: number,
  docTitle: string
): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib");
  const outDoc = await PDFDocument.load(sourceA4Bytes);
  outDoc.setTitle(docTitle);
  outDoc.setAuthor("SES-helper");

  const pages = outDoc.getPages();
  const totalPages = pages.length;
  if (totalPages === 0) {
    return sourceA4Bytes;
  }

  const { width: pageWidth } = pages[0].getSize();
  const footerStripHeight = 16;

  const footerPagesContent: Content[] = pages.map((_, idx) => ({
    pageBreak: idx > 0 ? "before" : undefined,
    columns: [
      {
        text: pageTitle,
        fontSize: 7.2,
        color: TEXT_SUBTLE,
        width: "*",
      },
      {
        text: `Сторінка ${idx + 1} з ${totalPages}`,
        fontSize: 7.2,
        color: TEXT_SUBTLE,
        alignment: "right",
        width: "auto",
      },
    ],
  }));

  const footersDoc: TDocumentDefinitions = {
    pageSize: { width: pageWidth, height: footerStripHeight },
    pageMargins: [marginX, 2, marginX, 0],
    defaultStyle: {
      font: "Roboto",
      color: TEXT_SUBTLE,
    },
    content: footerPagesContent,
  };

  const footersBytes = await pdfMake.createPdf(footersDoc).getBuffer();
  const footerSrcDoc = await PDFDocument.load(footersBytes);
  const embeddedFooters = await outDoc.embedPages(footerSrcDoc.getPages());

  pages.forEach((page, idx) => {
    const embeddedFooter = embeddedFooters[idx];
    if (!embeddedFooter) return;
    const { width } = page.getSize();
    page.drawPage(embeddedFooter, {
      x: 0,
      y: 5,
      width,
      height: footerStripHeight,
    });
  });

  return outDoc.save();
}

async function imposeA5TwoUpOnA4(
  sourceA4Bytes: Uint8Array,
  orientation: PromoPdfOrientation,
  title: string
): Promise<Blob> {
  const { PDFDocument, rgb } = await import("pdf-lib");

  const srcDoc = await PDFDocument.load(sourceA4Bytes);
  const outDoc = await PDFDocument.create();
  const orientationLabel =
    orientation === "landscape" ? "альбомна" : "книжкова";
  outDoc.setTitle(`${title} (A5, ${orientationLabel})`);
  outDoc.setAuthor("SES-helper");
  outDoc.setSubject(
    `Акції та промо — буклет A5 ${orientationLabel} (2 шт. на аркуші A4)`
  );

  const embeddedPages = await outDoc.embedPages(srcDoc.getPages());

  for (const embedded of embeddedPages) {
    if (orientation === "landscape") {
      const outPage = outDoc.addPage([A4_PORTRAIT_WIDTH, A4_PORTRAIT_HEIGHT]);
      const scale = Math.min(
        A4_PORTRAIT_WIDTH / embedded.width,
        A4_PORTRAIT_HALF_HEIGHT / embedded.height
      );
      const drawWidth = embedded.width * scale;
      const drawHeight = embedded.height * scale;
      const offsetX = (A4_PORTRAIT_WIDTH - drawWidth) / 2;
      const offsetY = (A4_PORTRAIT_HALF_HEIGHT - drawHeight) / 2;

      outPage.drawPage(embedded, {
        x: offsetX,
        y: A4_PORTRAIT_HALF_HEIGHT + offsetY,
        width: drawWidth,
        height: drawHeight,
      });

      outPage.drawPage(embedded, {
        x: offsetX,
        y: offsetY,
        width: drawWidth,
        height: drawHeight,
      });

      outPage.drawLine({
        start: { x: 0, y: A4_PORTRAIT_HALF_HEIGHT },
        end: { x: A4_PORTRAIT_WIDTH, y: A4_PORTRAIT_HALF_HEIGHT },
        thickness: 0.6,
        color: rgb(0.75, 0.78, 0.82),
        dashArray: [5, 4],
      });
    } else {
      const outPage = outDoc.addPage([A4_LANDSCAPE_WIDTH, A4_LANDSCAPE_HEIGHT]);
      const scale = Math.min(
        A4_LANDSCAPE_HALF_WIDTH / embedded.width,
        A4_LANDSCAPE_HEIGHT / embedded.height
      );
      const drawWidth = embedded.width * scale;
      const drawHeight = embedded.height * scale;
      const offsetX = (A4_LANDSCAPE_HALF_WIDTH - drawWidth) / 2;
      const offsetY = (A4_LANDSCAPE_HEIGHT - drawHeight) / 2;

      outPage.drawPage(embedded, {
        x: offsetX,
        y: offsetY,
        width: drawWidth,
        height: drawHeight,
      });

      outPage.drawPage(embedded, {
        x: A4_LANDSCAPE_HALF_WIDTH + offsetX,
        y: offsetY,
        width: drawWidth,
        height: drawHeight,
      });

      outPage.drawLine({
        start: { x: A4_LANDSCAPE_HALF_WIDTH, y: 0 },
        end: { x: A4_LANDSCAPE_HALF_WIDTH, y: A4_LANDSCAPE_HEIGHT },
        thickness: 0.6,
        color: rgb(0.75, 0.78, 0.82),
        dashArray: [5, 4],
      });
    }
  }

  const imposedBytes = await outDoc.save();
  return new Blob([new Uint8Array(imposedBytes)], {
    type: "application/pdf",
  });
}

export async function generatePromosPdf(params: {
  promos: PromoItem[];
  todayIso: string;
  pageTitle: string;
  scopeSubtitle: string;
  options?: Partial<PromoPdfOptions>;
}): Promise<GeneratedPromosPdf> {
  const options: PromoPdfOptions = {
    ...DEFAULT_PROMO_PDF_OPTIONS,
    ...params.options,
  };

  const sourcePromos = params.promos.filter((promo) => promo.isActive);
  if (sourcePromos.length === 0) {
    throw new Error("Немає видимих акцій для формування PDF.");
  }

  const [pdfMakeModule, pdfFontsModule] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
  ]);

  const pdfMake = (pdfMakeModule.default ??
    pdfMakeModule) as unknown as PdfMakeRuntime;
  const vfs = (pdfFontsModule.default ?? pdfFontsModule) as Record<
    string,
    string
  >;
  pdfMake.addVirtualFileSystem(vfs);

  // Паралельне завантаження вибраних вкладень (зображення, Excel-таблиці, PDF-файли)
  const imageAssetByFileId = new Map<string, PreparedImageAsset>();
  const tableAssetByFileId = new Map<string, PreparedTableAsset>();
  const pdfBytesByFileId = new Map<string, Uint8Array>();

  const assetTasks: Promise<void>[] = [];
  for (const promo of sourcePromos) {
    for (const file of promo.files) {
      if (options.includeImages && file.mimeType.startsWith("image/")) {
        assetTasks.push(
          fetchImageAsPdfAsset(file).then((asset) => {
            if (asset) imageAssetByFileId.set(file.id, asset);
          })
        );
      } else if (
        options.includeTables &&
        isSpreadsheetFile(file.mimeType, file.originalName)
      ) {
        assetTasks.push(
          fetchSpreadsheetAsset(file).then((asset) => {
            if (asset) tableAssetByFileId.set(file.id, asset);
          })
        );
      } else if (
        options.includePdfs &&
        file.mimeType === "application/pdf"
      ) {
        assetTasks.push(
          fetchPdfBytesAsset(file).then((bytes) => {
            if (bytes) pdfBytesByFileId.set(file.id, bytes);
          })
        );
      }
    }
  }
  if (assetTasks.length > 0) {
    await Promise.all(assetTasks);
  }

  // Наскрізна нумерація додатків: спочатку всі Excel-таблиці (1..M), далі всі PDF-документи (M+1..N)
  const excelAppendices: ExcelAppendixSpec[] = [];
  const pdfAppendices: PdfAppendixSpec[] = [];
  const appendixNumbersByPromoId = new Map<string, number[]>();
  let nextAppendixNumber = 1;

  if (options.includeTables) {
    for (const promo of sourcePromos) {
      const promoPeriod = formatPromoPeriod(promo.startsAt, promo.endsAt);
      for (const file of promo.files) {
        if (!isSpreadsheetFile(file.mimeType, file.originalName)) continue;
        const loaded = tableAssetByFileId.get(file.id);
        if (!loaded) continue;

        const showSheetName = loaded.sheets.length > 1;
        for (const sheet of loaded.sheets) {
          const num = nextAppendixNumber++;
          excelAppendices.push({
            appendixNumber: num,
            promoTitle: promo.title,
            promoPeriod,
            sheet,
            showSheetName,
          });
          const list = appendixNumbersByPromoId.get(promo.id) ?? [];
          list.push(num);
          appendixNumbersByPromoId.set(promo.id, list);
        }
      }
    }
  }

  if (options.includePdfs) {
    for (const promo of sourcePromos) {
      const promoPeriod = formatPromoPeriod(promo.startsAt, promo.endsAt);
      for (const file of promo.files) {
        if (file.mimeType !== "application/pdf") continue;
        const bytes = pdfBytesByFileId.get(file.id);
        if (!bytes) continue;

        const num = nextAppendixNumber++;
        pdfAppendices.push({
          appendixNumber: num,
          promoTitle: promo.title,
          promoPeriod,
          bytes,
        });
        const list = appendixNumbersByPromoId.get(promo.id) ?? [];
        list.push(num);
        appendixNumbersByPromoId.set(promo.id, list);
      }
    }
  }

  const preparedCards: PreparedPromoCard[] = sourcePromos.map((promo) => {
    const status = getPromoStatus(promo, params.todayIso);
    const images: PreparedImageAsset[] = [];

    if (options.includeImages) {
      for (const file of promo.files) {
        if (file.mimeType.startsWith("image/")) {
          const loaded = imageAssetByFileId.get(file.id);
          if (loaded) images.push(loaded);
        }
      }
    }

    return {
      promo,
      status,
      images,
      appendixNumbers: appendixNumbersByPromoId.get(promo.id) ?? [],
      measuredHeight: 0,
    };
  });

  const numCols =
    options.columns === 1 || options.columns === 2 || options.columns === 3
      ? options.columns
      : 1;
  const isLandscape = options.orientation === "landscape";
  const pageWidth = isLandscape ? A4_LANDSCAPE_WIDTH : A4_PORTRAIT_WIDTH;
  const pageHeight = isLandscape ? A4_LANDSCAPE_HEIGHT : A4_PORTRAIT_HEIGHT;
  const marginX = 18;
  const marginTop = isLandscape ? 16 : 18;
  const marginBottom = options.includePageNumbers
    ? isLandscape
      ? 22
      : 24
    : isLandscape
      ? 14
      : 16;
  const contentWidth = pageWidth - marginX * 2;
  const colGap = numCols === 3 && !isLandscape ? 8 : 10;
  const cardGap = 8;
  const colWidth =
    numCols === 1
      ? contentWidth
      : (contentWidth - colGap * (numCols - 1)) / numCols;

  const pageBodyHeight = pageHeight - marginTop - marginBottom;
  const headerReserve = 42;
  const firstPageBudget = pageBodyHeight - headerReserve - 6;
  const nextPageBudget = pageBodyHeight - 6;

  // Прохід 1: вимірюємо фактичну висоту кожної картки акції
  await measurePromoCards(pdfMake, preparedCards, colWidth);

  // Щільне masonry-укладання всіх акцій на перших аркушах
  const packedPages = packCardsIntoMasonryPages(
    preparedCards,
    numCols,
    cardGap,
    firstPageBudget,
    nextPageBudget
  );

  const pageTitle = params.pageTitle.trim() || "Акції та промо";
  const content: Content[] = [
    buildDocumentHeader(pageTitle, params.scopeSubtitle, contentWidth),
  ];

  packedPages.forEach((page, pageIdx) => {
    if (page.type === "overflow") {
      content.push({
        pageBreak: pageIdx > 0 ? "before" : undefined,
        stack: [buildPromoCardContent(page.card, contentWidth, true, 0)],
      });
      return;
    }

    if (numCols === 1) {
      const colCards = page.columns[0] ?? [];
      content.push({
        pageBreak: pageIdx > 0 ? "before" : undefined,
        stack: colCards.map((card, cardIdx) =>
          buildPromoCardContent(
            card,
            contentWidth,
            false,
            cardIdx === colCards.length - 1 ? 0 : cardGap
          )
        ),
      });
      return;
    }

    const activeCols = page.columns.map((colCards) => ({
      width: colWidth,
      stack: colCards.map((card, cardIdx) =>
        buildPromoCardContent(
          card,
          colWidth,
          false,
          cardIdx === colCards.length - 1 ? 0 : cardGap
        )
      ),
    }));

    content.push({
      pageBreak: pageIdx > 0 ? "before" : undefined,
      columns: activeCols,
      columnGap: colGap,
    });
  });

  // Нумеровані Excel-додатки: секція починається з нового аркуша, далі таблиці йдуть щільно одна за одною
  excelAppendices.forEach((excelSpec, idx) => {
    content.push(
      buildExcelAppendixBlock(
        excelSpec,
        contentWidth,
        idx === 0,
        idx === excelAppendices.length - 1
      )
    );
  });

  const docTitle = `${pageTitle} (${params.scopeSubtitle})`;

  const docDefinition: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: options.orientation,
    pageMargins: [marginX, marginTop, marginX, marginBottom],
    info: {
      title: docTitle,
      author: "SES-helper",
      subject: "Актуальні акції та промо SES",
    },
    defaultStyle: {
      font: "Roboto",
      fontSize: 7.9,
      color: TEXT_BODY,
    },
    pageBreakBefore: (currentNode) => {
      if (
        currentNode.headlineLevel === 2 &&
        typeof currentNode.startPosition?.top === "number"
      ) {
        // Якщо до нижнього краю аркуша лишилося менше ~105pt (заголовок + шапка + 3–4 рядки),
        // переносимо початок великої таблиці на наступну сторінку без «відірваного» заголовка.
        return currentNode.startPosition.top > pageHeight - marginBottom - 105;
      }
      return false;
    },
    footer: (currentPage, pageCount) =>
      options.includePageNumbers && pdfAppendices.length === 0
        ? {
            columns: [
              {
                text: pageTitle,
                fontSize: 7.2,
                color: TEXT_SUBTLE,
                width: "*",
              },
              {
                text: `Сторінка ${currentPage} з ${pageCount}`,
                fontSize: 7.2,
                color: TEXT_SUBTLE,
                alignment: "right",
                width: "auto",
              },
            ],
            margin: [marginX, 4, marginX, 0],
          }
        : "",
    content,
  };

  const scopeSlug = options.scope === "active" ? "aktyvni" : "filtr";
  const fileName = `aktsii-promo-${scopeSlug}-${options.format}-${options.orientation}.pdf`;

  let finalA4Bytes = await pdfMake.createPdf(docDefinition).getBuffer();

  // Вшиваємо нумеровані PDF-додатки в кінець документа
  if (pdfAppendices.length > 0) {
    finalA4Bytes = await appendPdfAppendices(
      finalA4Bytes,
      pdfAppendices,
      pdfMake,
      options.orientation,
      docTitle,
      options.includePageNumbers
    );

    if (options.includePageNumbers) {
      finalA4Bytes = await stampPageNumberFooters(
        finalA4Bytes,
        pdfMake,
        pageTitle,
        marginX,
        docTitle
      );
    }
  }

  if (options.format === "a5") {
    const blob = await imposeA5TwoUpOnA4(
      finalA4Bytes,
      options.orientation,
      docTitle
    );
    return {
      blob,
      fileName,
      sizeBytes: blob.size,
    };
  }

  const blob = new Blob([new Uint8Array(finalA4Bytes)], {
    type: "application/pdf",
  });
  return {
    blob,
    fileName,
    sizeBytes: blob.size,
  };
}
