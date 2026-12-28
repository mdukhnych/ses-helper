import type {
  Content,
  TableCell,
  TDocumentDefinitions,
} from "pdfmake/interfaces";
import {
  DEFAULT_WARRANTY_BOOKLET_SETTINGS,
  formatPercent,
  type WarrantyBookletFormat,
  type WarrantyBookletSettings,
  type WarrantyProtection,
} from "@ses-helper/shared";

const SES_BLUE = "#1e3a8a";
const CARD_BG = "#eef6f8";
const CARD_BORDER = "#d4e3e9";
const CARD_RADIUS = 10;
const HIGHLIGHT_BG = "#e6e8ec";
const HIGHLIGHT_RADIUS = 10;
const TEXT_TITLE = "#0f172a";
const TEXT_DARK = "#111827";
const TEXT_BODY = "#475569";
const TEXT_MUTED = "#6b7280";

/** A4 Альбомна: 841.89 × 595.28 pt. A4 Вертикальна (для 2×A5): 595.28 × 841.89 pt. */
const PAGE_WIDTH = 841.89;
const PAGE_HEIGHT = 595.28;
const A4_PORTRAIT_WIDTH = 595.28;
const A4_PORTRAIT_HEIGHT = 841.89;
const A4_PORTRAIT_HALF_HEIGHT = A4_PORTRAIT_HEIGHT / 2;
const PAGE_MARGIN_X = 22;
const PAGE_MARGIN_TOP = 18;
const PAGE_MARGIN_BOTTOM = 22;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN_X * 2; // 797.89 pt
const COLUMN_GAP = 14;
const CARD_WIDTH = (CONTENT_WIDTH - COLUMN_GAP * 2) / 3; // ~256.63 pt
const ROW_GAP = 14;
const BADGE_WIDTH = 48;
const BADGE_HEIGHT = 25;
const QR_BOX_SIZE = 68;
const QR_FIT_SIZE = 60;

export interface GeneratedPdfBooklet {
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

interface MeasuredBox {
  pageNumber: number;
  top: number;
  height: number;
}

interface ServiceRowSpec {
  id: string;
  items: (WarrantyProtection | null)[];
}

const ZERO_BORDER_TABLE_LAYOUT = {
  hLineWidth: () => 0,
  vLineWidth: () => 0,
  paddingLeft: () => 0,
  paddingRight: () => 0,
  paddingTop: () => 0,
  paddingBottom: () => 0,
};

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
        color: TEXT_DARK,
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
  let paragraphLines: string[] = [];

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push({
      ul: listItems,
      fontSize: 8.4,
      lineHeight: 1.32,
      color: TEXT_BODY,
      margin: [0, 0, 0, 5],
    });
    listItems = [];
  };

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const runs: Content[] = [];
    paragraphLines.forEach((line, idx) => {
      if (idx > 0) {
        runs.push("\n");
      }
      const parsed = parseInlineBoldRuns(line);
      if (Array.isArray(parsed)) {
        runs.push(...parsed);
      } else {
        runs.push(parsed);
      }
    });

    blocks.push({
      text: runs,
      fontSize: 8.4,
      lineHeight: 1.32,
      color: TEXT_BODY,
      margin: [0, 0, 0, 5.5],
    });
    paragraphLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      flushParagraph();
      continue;
    }

    const bulletMatch = /^[-•*]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      flushParagraph();
      listItems.push({
        text: parseInlineBoldRuns(bulletMatch[1]),
        margin: [0, 0, 0, 2.5],
      });
      continue;
    }

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(line);
    if (headingMatch) {
      flushList();
      flushParagraph();
      blocks.push({
        text: parseInlineBoldRuns(headingMatch[1]),
        bold: true,
        fontSize: 8.7,
        color: TEXT_DARK,
        margin: [0, 2, 0, 3.5],
      });
      continue;
    }

    flushList();
    paragraphLines.push(line);
  }

  flushList();
  flushParagraph();

  return blocks;
}

/**
 * Синя кутова плашка, чий верхній правий кут повторює радіус картки (`r = 10`),
 * а нижній лівий кут м'яко заокруглений (`r = 9`).
 */
function buildCornerBadgeSvg(): string {
  const rTopRight = CARD_RADIUS;
  const rBottomLeft = 9;
  return `<svg width="${BADGE_WIDTH}" height="${BADGE_HEIGHT}" viewBox="0 0 ${BADGE_WIDTH} ${BADGE_HEIGHT}" xmlns="http://www.w3.org/2000/svg"><path d="M0 0 H${BADGE_WIDTH - rTopRight} Q${BADGE_WIDTH} 0 ${BADGE_WIDTH} ${rTopRight} V${BADGE_HEIGHT} H${rBottomLeft} Q0 ${BADGE_HEIGHT} 0 ${BADGE_HEIGHT - rBottomLeft} Z" fill="${SES_BLUE}"/></svg>`;
}

function deriveQrCaption(qrUrl: string, customCaption: string): string {
  const trimmed = customCaption.trim();
  if (trimmed) {
    return trimmed;
  }
  try {
    const parsed = new URL(qrUrl);
    return parsed.hostname.replace(/^www\./i, "");
  } catch {
    return qrUrl;
  }
}

function buildSentinel(id: string): Content {
  return {
    id,
    text: " ",
    fontSize: 0.01,
    lineHeight: 0.01,
  };
}

function buildHeaderSection(settings: WarrantyBookletSettings): Content {
  const hasQr = Boolean(settings.qrUrl.trim());
  const titleText =
    settings.title.trim() || DEFAULT_WARRANTY_BOOKLET_SETTINGS.title;
  const hotlineText = settings.hotline.trim();
  const qrCaption = hasQr
    ? deriveQrCaption(settings.qrUrl.trim(), settings.qrCaption)
    : "";

  const leftStack: Content[] = [
    {
      text: titleText,
      bold: true,
      fontSize: 23,
      lineHeight: 1.15,
      color: "#ffffff",
    },
  ];

  if (hotlineText) {
    leftStack.push({
      text: hotlineText,
      bold: true,
      fontSize: 10.5,
      color: "#f1f5f9",
      margin: [0, 10, 0, 0],
    });
  }

  const leftCell: TableCell = {
    stack: leftStack,
    margin: [28, 22, 16, 20],
  };

  if (!hasQr) {
    return {
      stack: [
        {
          table: {
            widths: ["*"],
            body: [[leftCell]],
          },
          layout: ZERO_BORDER_TABLE_LAYOUT,
          margin: [-PAGE_MARGIN_X, -PAGE_MARGIN_TOP, -PAGE_MARGIN_X, 0],
        },
        buildSentinel("header-end"),
      ],
      margin: [0, 0, 0, 18],
    };
  }

  const qrStack: Content[] = [];
  if (settings.qrLabel.trim()) {
    qrStack.push({
      text: settings.qrLabel.trim(),
      bold: true,
      fontSize: 8.5,
      lineHeight: 1.15,
      color: "#ffffff",
      alignment: "center",
      margin: [0, 0, 0, 5],
    });
  }

  // Білий заокруглений квадрат + векторний QR-код поверх нього (без жодних ліній і стиків)
  qrStack.push({
    stack: [
      {
        canvas: [
          {
            type: "rect",
            x: 0,
            y: 0,
            w: QR_BOX_SIZE,
            h: QR_BOX_SIZE,
            r: 5,
            color: "#ffffff",
          },
        ],
      },
      {
        qr: settings.qrUrl.trim(),
        fit: QR_FIT_SIZE,
        eccLevel: "M",
        foreground: "#000000",
        background: "#ffffff",
        margin: [
          (QR_BOX_SIZE - QR_FIT_SIZE) / 2,
          -(QR_BOX_SIZE - (QR_BOX_SIZE - QR_FIT_SIZE) / 2),
          0,
          (QR_BOX_SIZE - QR_FIT_SIZE) / 2,
        ],
      },
    ],
    margin: [24, 0, 24, 0],
  });

  if (qrCaption) {
    qrStack.push({
      text: qrCaption,
      fontSize: 7.8,
      color: "#cbd5e1",
      alignment: "center",
      margin: [0, 5, 0, 0],
    });
  }

  const rightCell: TableCell = {
    stack: qrStack,
    margin: [0, 14, 24, 14],
  };

  return {
    stack: [
      {
        table: {
          widths: ["*", 140],
          body: [[leftCell, rightCell]],
        },
        layout: ZERO_BORDER_TABLE_LAYOUT,
        margin: [-PAGE_MARGIN_X, -PAGE_MARGIN_TOP, -PAGE_MARGIN_X, 0],
      },
      buildSentinel("header-end"),
    ],
    margin: [0, 0, 0, 18],
  };
}

function buildHighlightsSection(
  settings: WarrantyBookletSettings
): { content: Content; count: number } | null {
  const activeHighlights = settings.highlights.filter(
    (entry) => entry.title.trim() || entry.subtitle.trim()
  );
  if (activeHighlights.length === 0) {
    return null;
  }

  const count = activeHighlights.length;
  const itemWidth = (CONTENT_WIDTH - COLUMN_GAP * (count - 1)) / count;
  const widths: number[] = [];
  const rowCells: TableCell[] = [];

  activeHighlights.forEach((entry, index) => {
    if (index > 0) {
      widths.push(COLUMN_GAP);
      rowCells.push({ text: "" });
    }

    widths.push(itemWidth);
    const cellStack: Content[] = [];
    if (entry.title.trim()) {
      cellStack.push({
        text: entry.title.trim(),
        bold: true,
        fontSize: 12.5,
        lineHeight: 1.18,
        color: TEXT_DARK,
      });
    }
    if (entry.subtitle.trim()) {
      cellStack.push({
        text: entry.subtitle.trim(),
        fontSize: 8.2,
        lineHeight: 1.25,
        color: TEXT_MUTED,
        margin: [0, entry.title.trim() ? 6 : 0, 0, 0],
      });
    }

    rowCells.push({
      stack: cellStack,
      margin: [14, 13, 14, 13],
    });
  });

  return {
    count,
    content: {
      unbreakable: true,
      stack: [
        buildSentinel("highlights-start"),
        {
          table: {
            widths,
            dontBreakRows: true,
            body: [rowCells],
          },
          layout: ZERO_BORDER_TABLE_LAYOUT,
        },
        buildSentinel("highlights-end"),
      ],
      margin: [0, 0, 0, 16],
    },
  };
}

function buildServiceCardForegroundCell(item: WarrantyProtection): TableCell {
  const descriptionBlocks = buildDescriptionContent(item.description);
  const isPriceList =
    item.pricingType === "price_list" || item.percent === null;
  const badgeText = isPriceList ? "Прайс" : formatPercent(item.percent!);

  const cardStack: Content[] = [
    {
      table: {
        widths: ["*", BADGE_WIDTH],
        body: [
          [
            { text: "" },
            {
              text: badgeText,
              bold: true,
              fontSize: isPriceList ? 8.8 : 9.8,
              color: "#ffffff",
              alignment: "center",
              margin: [2, isPriceList ? 7 : 6.5, 0, 5.5],
            },
          ],
        ],
      },
      layout: ZERO_BORDER_TABLE_LAYOUT,
    },
    {
      text: item.name,
      bold: true,
      fontSize: 10.8,
      lineHeight: 1.2,
      color: TEXT_TITLE,
      margin: [14, 4, 14, 8],
    },
  ];

  if (descriptionBlocks.length > 0) {
    cardStack.push({
      stack: descriptionBlocks,
      margin: [14, 0, 14, 12],
    });
  }

  return {
    stack: cardStack,
  };
}

function buildServiceRowBlock(spec: ServiceRowSpec): Content {
  const cells: TableCell[] = [];

  spec.items.forEach((item, colIndex) => {
    if (colIndex > 0) {
      cells.push({ text: "" });
    }
    cells.push(item ? buildServiceCardForegroundCell(item) : { text: "" });
  });

  return {
    unbreakable: true,
    stack: [
      buildSentinel(`${spec.id}-start`),
      {
        table: {
          widths: [CARD_WIDTH, COLUMN_GAP, CARD_WIDTH, COLUMN_GAP, CARD_WIDTH],
          dontBreakRows: true,
          body: [cells],
        },
        layout: ZERO_BORDER_TABLE_LAYOUT,
      },
      buildSentinel(`${spec.id}-end`),
    ],
    margin: [0, 0, 0, ROW_GAP],
  };
}

function chunkIntoOrderRows(items: WarrantyProtection[]): ServiceRowSpec[] {
  const rows: ServiceRowSpec[] = [];
  for (let i = 0; i < items.length; i += 3) {
    rows.push({
      id: `row-${rows.length}`,
      items: [items[i] ?? null, items[i + 1] ?? null, items[i + 2] ?? null],
    });
  }
  return rows;
}

/**
 * Вимірює фактичну висоту кожної картки окремо (на ширині `CARD_WIDTH`),
 * щоб у режимі «Автозаповнення» оптимально згрупувати картки по 3 в ряд
 * і розкласти рядки по сторінках із мінімумом порожнього місця.
 */
async function measureIndividualCardHeights(
  pdfMake: PdfMakeRuntime,
  items: WarrantyProtection[]
): Promise<Map<string, number>> {
  const starts = new Map<string, { pageNumber: number; top: number }>();
  const ends = new Map<string, { pageNumber: number; top: number }>();

  const content: Content[] = items.map((item, idx) => ({
    unbreakable: true,
    stack: [
      buildSentinel(`m-${idx}-start`),
      {
        table: {
          widths: [CARD_WIDTH],
          dontBreakRows: true,
          body: [[buildServiceCardForegroundCell(item)]],
        },
        layout: ZERO_BORDER_TABLE_LAYOUT,
      },
      buildSentinel(`m-${idx}-end`),
    ],
    margin: [0, 0, 0, 8],
  }));

  const measureDoc: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [
      PAGE_MARGIN_X,
      PAGE_MARGIN_TOP,
      PAGE_MARGIN_X,
      PAGE_MARGIN_BOTTOM,
    ],
    defaultStyle: {
      font: "Roboto",
      fontSize: 8.4,
      color: TEXT_BODY,
    },
    content,
    pageBreakBefore: (node) => {
      if (node.id && node.startPosition) {
        if (node.id.endsWith("-start")) {
          starts.set(node.id.slice(0, -6), {
            pageNumber: node.startPosition.pageNumber,
            top: node.startPosition.top,
          });
        } else if (node.id.endsWith("-end")) {
          ends.set(node.id.slice(0, -4), {
            pageNumber: node.startPosition.pageNumber,
            top: node.startPosition.top,
          });
        }
      }
      return false;
    },
  };

  await pdfMake.createPdf(measureDoc).getBuffer();

  const heights = new Map<string, number>();
  items.forEach((item, idx) => {
    const key = `m-${idx}`;
    const start = starts.get(key);
    const end = ends.get(key);
    if (start && end && start.pageNumber === end.pageNumber) {
      heights.set(item.id, Math.max(60, end.top - start.top));
    } else {
      heights.set(item.id, 180);
    }
  });

  return heights;
}

/**
 * Автозаповнення:
 * 1) Групує картки близької висоти по 3 в ряд (мінімум порожнечі всередині карток).
 * 2) Розкладає рядки по сторінках методом Best-Fit, щоб перша сторінка (під шапкою)
 *    та наступні аркуші заповнювались максимально щільно без зайвих розривів.
 */
function buildAutoPackedRows(
  items: WarrantyProtection[],
  heights: Map<string, number>,
  page1AvailableHeight: number
): ServiceRowSpec[] {
  const sortedByHeightDesc = [...items].sort(
    (a, b) => (heights.get(b.id) ?? 180) - (heights.get(a.id) ?? 180)
  );

  interface CandidateRow {
    items: (WarrantyProtection | null)[];
    rowHeight: number;
  }

  const candidateRows: CandidateRow[] = [];
  for (let i = 0; i < sortedByHeightDesc.length; i += 3) {
    const group = sortedByHeightDesc.slice(i, i + 3);
    const rowHeight = Math.max(
      ...group.map((entry) => heights.get(entry.id) ?? 180)
    );
    candidateRows.push({
      items: [group[0] ?? null, group[1] ?? null, group[2] ?? null],
      rowHeight,
    });
  }

  const fullPageAvailable =
    PAGE_HEIGHT - PAGE_MARGIN_TOP - PAGE_MARGIN_BOTTOM - 16;

  const remaining = [...candidateRows];
  const packed: CandidateRow[] = [];
  let pageRemaining = Math.max(120, page1AvailableHeight);

  while (remaining.length > 0) {
    let bestIndex = -1;
    let bestHeight = -1;

    for (let i = 0; i < remaining.length; i += 1) {
      const h = remaining[i].rowHeight;
      if (h <= pageRemaining && h > bestHeight) {
        bestHeight = h;
        bestIndex = i;
      }
    }

    if (bestIndex !== -1) {
      const [chosen] = remaining.splice(bestIndex, 1);
      packed.push(chosen);
      pageRemaining -= chosen.rowHeight + ROW_GAP;
    } else if (pageRemaining < fullPageAvailable) {
      // Переходимо на новий аркуш із повним запасом висоти
      pageRemaining = fullPageAvailable;
    } else {
      // Навіть один рядок вищий за аркуш — беремо наступний як є
      const [fallback] = remaining.splice(0, 1);
      packed.push(fallback);
      pageRemaining = fullPageAvailable;
    }
  }

  return packed.map((entry, idx) => ({
    id: `row-${idx}`,
    items: entry.items,
  }));
}

async function measureDocumentLayout(
  pdfMake: PdfMakeRuntime,
  docDefinition: TDocumentDefinitions
): Promise<{
  headerBottomY: number;
  highlightsBox: MeasuredBox | null;
  rowBoxes: Map<string, MeasuredBox>;
}> {
  const starts = new Map<string, { pageNumber: number; top: number }>();
  const ends = new Map<string, { pageNumber: number; top: number }>();
  let headerBottomY = 128;

  const dryDoc: TDocumentDefinitions = {
    ...docDefinition,
    pageBreakBefore: (node) => {
      if (node.id && node.startPosition) {
        if (node.id === "header-end") {
          headerBottomY = node.startPosition.top;
        } else if (node.id.endsWith("-start")) {
          starts.set(node.id.slice(0, -6), {
            pageNumber: node.startPosition.pageNumber,
            top: node.startPosition.top,
          });
        } else if (node.id.endsWith("-end")) {
          ends.set(node.id.slice(0, -4), {
            pageNumber: node.startPosition.pageNumber,
            top: node.startPosition.top,
          });
        }
      }
      return false;
    },
  };

  await pdfMake.createPdf(dryDoc).getBuffer();

  const readBox = (key: string): MeasuredBox | null => {
    const start = starts.get(key);
    const end = ends.get(key);
    if (!start || !end || start.pageNumber !== end.pageNumber) {
      return null;
    }
    return {
      pageNumber: start.pageNumber,
      top: start.top,
      height: Math.max(24, end.top - start.top),
    };
  };

  const highlightsBox = readBox("highlights");
  const rowBoxes = new Map<string, MeasuredBox>();
  for (const key of starts.keys()) {
    if (key.startsWith("row-")) {
      const box = readBox(key);
      if (box) {
        rowBoxes.set(key, box);
      }
    }
  }

  return { headerBottomY, highlightsBox, rowBoxes };
}

function buildPageBackground(
  currentPage: number,
  layout: {
    headerBottomY: number;
    highlightsBox: MeasuredBox | null;
    highlightsCount: number;
    rowSpecs: ServiceRowSpec[];
    rowBoxes: Map<string, MeasuredBox>;
  }
): Content {
  const elements: Content[] = [];
  const badgeSvg = buildCornerBadgeSvg();

  // 1. Суцільна чорна шапка на 1-й сторінці (один прямокутник — жодних швів і ліній біля QR!)
  if (currentPage === 1) {
    elements.push({
      canvas: [
        {
          type: "rect",
          x: 0,
          y: 0,
          w: PAGE_WIDTH,
          h: Math.max(96, layout.headerBottomY),
          color: "#000000",
        },
      ],
      absolutePosition: { x: 0, y: 0 },
    });
  }

  // 2. Заокруглені сірі картки переваг (#e6e8ec, r = 10)
  if (
    layout.highlightsBox &&
    layout.highlightsBox.pageNumber === currentPage &&
    layout.highlightsCount > 0
  ) {
    const count = layout.highlightsCount;
    const itemWidth = (CONTENT_WIDTH - COLUMN_GAP * (count - 1)) / count;
    const rects = Array.from({ length: count }, (_, idx) => ({
      type: "rect" as const,
      x: PAGE_MARGIN_X + idx * (itemWidth + COLUMN_GAP),
      y: layout.highlightsBox!.top,
      w: itemWidth,
      h: layout.highlightsBox!.height,
      r: HIGHLIGHT_RADIUS,
      color: HIGHLIGHT_BG,
    }));

    elements.push({
      canvas: rects,
      absolutePosition: { x: 0, y: 0 },
    });
  }

  // 3. Заокруглені світло-блакитні картки послуг (#eef6f8, r = 10) + сині кутові плашки (#1e3a8a)
  for (const spec of layout.rowSpecs) {
    const box = layout.rowBoxes.get(spec.id);
    if (!box || box.pageNumber !== currentPage) {
      continue;
    }

    const cardRects: {
      type: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
      r: number;
      color: string;
      lineColor: string;
      lineWidth: number;
    }[] = [];

    const badgeOverlays: Content[] = [];

    spec.items.forEach((item, colIndex) => {
      if (!item) return;
      const x = PAGE_MARGIN_X + colIndex * (CARD_WIDTH + COLUMN_GAP);
      const y = box.top;

      cardRects.push({
        type: "rect",
        x,
        y,
        w: CARD_WIDTH,
        h: box.height,
        r: CARD_RADIUS,
        color: CARD_BG,
        lineColor: CARD_BORDER,
        lineWidth: 0.75,
      });

      badgeOverlays.push({
        svg: badgeSvg,
        width: BADGE_WIDTH,
        height: BADGE_HEIGHT,
        absolutePosition: {
          x: x + CARD_WIDTH - BADGE_WIDTH,
          y,
        },
      });
    });

    if (cardRects.length > 0) {
      elements.push({
        canvas: cardRects,
        absolutePosition: { x: 0, y: 0 },
      });
    }
    elements.push(...badgeOverlays);
  }

  return elements.length > 0 ? elements : "";
}

/**
 * Векторна розкладка 2-up A5 на вертикальному аркуші A4 під двосторонній друк:
 * кожна логічна сторінка буклета P_k масштабується пропорційно (×0.707)
 * і розміщується у верхній та нижній половинах аркуша A4 із пунктирною лінією різу посередині.
 * При двосторонньому друці (переворот по довгому краю) P2 лягає точно на зворот обох копій P1.
 */
async function imposeA5DuplexOnA4Portrait(
  sourceA4Bytes: Uint8Array,
  title: string
): Promise<Blob> {
  const { PDFDocument, rgb } = await import("pdf-lib");

  const srcDoc = await PDFDocument.load(sourceA4Bytes);
  const outDoc = await PDFDocument.create();
  outDoc.setTitle(`${title} (A5)`);
  outDoc.setAuthor("SES-helper");
  outDoc.setSubject("Інформаційний буклет A5 (2 шт. на A4, двосторонній друк)");

  const embeddedPages = await outDoc.embedPages(srcDoc.getPages());

  for (const embedded of embeddedPages) {
    const outPage = outDoc.addPage([A4_PORTRAIT_WIDTH, A4_PORTRAIT_HEIGHT]);

    const scale = Math.min(
      A4_PORTRAIT_WIDTH / embedded.width,
      A4_PORTRAIT_HALF_HEIGHT / embedded.height
    );
    const drawWidth = embedded.width * scale;
    const drawHeight = embedded.height * scale;
    const offsetX = (A4_PORTRAIT_WIDTH - drawWidth) / 2;
    const offsetY = (A4_PORTRAIT_HALF_HEIGHT - drawHeight) / 2;

    // Верхня половина A5
    outPage.drawPage(embedded, {
      x: offsetX,
      y: A4_PORTRAIT_HALF_HEIGHT + offsetY,
      width: drawWidth,
      height: drawHeight,
    });

    // Нижня половина A5 (така сама сторінка для 2-up і ідеального двостороннього друку)
    outPage.drawPage(embedded, {
      x: offsetX,
      y: offsetY,
      width: drawWidth,
      height: drawHeight,
    });

    // Тонка пунктирна лінія різу рівно посередині аркуша A4
    outPage.drawLine({
      start: { x: 0, y: A4_PORTRAIT_HALF_HEIGHT },
      end: { x: A4_PORTRAIT_WIDTH, y: A4_PORTRAIT_HALF_HEIGHT },
      thickness: 0.6,
      color: rgb(0.75, 0.78, 0.82),
      dashArray: [5, 4],
    });
  }

  const imposedBytes = await outDoc.save();
  return new Blob([new Uint8Array(imposedBytes)], {
    type: "application/pdf",
  });
}

export async function generateWarrantyBookletPdf(
  items: WarrantyProtection[],
  settings: WarrantyBookletSettings = DEFAULT_WARRANTY_BOOKLET_SETTINGS,
  format?: WarrantyBookletFormat
): Promise<GeneratedPdfBooklet> {
  const activeItems = items.filter((item) => item.isActive);
  if (activeItems.length === 0) {
    throw new Error("Немає активних послуг для формування буклета.");
  }

  const targetFormat: WarrantyBookletFormat = format ?? settings.defaultFormat;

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

  const highlightsCount =
    buildHighlightsSection(settings)?.count ?? 0;

  let rowSpecs: ServiceRowSpec[];
  if (settings.autoPack && activeItems.length > 3) {
    const topHighlights = buildHighlightsSection(settings);
    const [cardHeights, topLayout] = await Promise.all([
      measureIndividualCardHeights(pdfMake, activeItems),
      measureDocumentLayout(pdfMake, {
        pageSize: "A4",
        pageOrientation: "landscape",
        pageMargins: [
          PAGE_MARGIN_X,
          PAGE_MARGIN_TOP,
          PAGE_MARGIN_X,
          PAGE_MARGIN_BOTTOM,
        ],
        defaultStyle: { font: "Roboto", fontSize: 8.4, color: TEXT_BODY },
        content: [
          buildHeaderSection(settings),
          ...(topHighlights ? [topHighlights.content] : []),
        ],
      }),
    ]);

    const usedTopY = topLayout.highlightsBox
      ? topLayout.highlightsBox.top + topLayout.highlightsBox.height + 16
      : topLayout.headerBottomY + 18;
    const page1AvailableHeight =
      PAGE_HEIGHT - PAGE_MARGIN_BOTTOM - usedTopY - 8;

    rowSpecs = buildAutoPackedRows(
      activeItems,
      cardHeights,
      page1AvailableHeight
    );
  } else {
    rowSpecs = chunkIntoOrderRows(activeItems);
  }

  const buildBaseDoc = (): TDocumentDefinitions => {
    const freshHighlights = buildHighlightsSection(settings);
    return {
      pageSize: "A4",
      pageOrientation: "landscape",
      pageMargins: [
        PAGE_MARGIN_X,
        PAGE_MARGIN_TOP,
        PAGE_MARGIN_X,
        PAGE_MARGIN_BOTTOM,
      ],
      info: {
        title:
          settings.title.replace(/\s+/g, " ").trim() ||
          "Гарантійний захист SES",
        author: "SES-helper",
        subject: "Інформаційний буклет програм гарантійного захисту",
      },
      defaultStyle: {
        font: "Roboto",
        fontSize: 8.4,
        color: TEXT_BODY,
      },
      footer: (currentPage, pageCount) =>
        pageCount > 1
          ? {
              text: `Сторінка ${currentPage} з ${pageCount}`,
              fontSize: 7.5,
              color: "#94a3b8",
              alignment: "right",
              margin: [PAGE_MARGIN_X, 4, PAGE_MARGIN_X, 0],
            }
          : "",
      content: [
        buildHeaderSection(settings),
        ...(freshHighlights ? [freshHighlights.content] : []),
        ...rowSpecs.map((spec) => buildServiceRowBlock(spec)),
      ],
    };
  };

  // Прохід 1: точний замір висоти шапки, переваг і кожного 3-карткового рядка
  const measured = await measureDocumentLayout(pdfMake, buildBaseDoc());

  // Прохід 2: фінальний рендер із заокругленими векторними картками і безшовною шапкою
  const finalDoc: TDocumentDefinitions = {
    ...buildBaseDoc(),
    background: (currentPage) =>
      buildPageBackground(currentPage, {
        headerBottomY: measured.headerBottomY,
        highlightsBox: measured.highlightsBox,
        highlightsCount,
        rowSpecs,
        rowBoxes: measured.rowBoxes,
      }),
  };

  if (targetFormat === "a5") {
    const a4Bytes = await pdfMake.createPdf(finalDoc).getBuffer();
    const docTitle =
      settings.title.replace(/\s+/g, " ").trim() || "Гарантійний захист SES";
    const blob = await imposeA5DuplexOnA4Portrait(a4Bytes, docTitle);
    return {
      blob,
      fileName: "garantiynyi-zahyst-ses-a5.pdf",
      sizeBytes: blob.size,
    };
  }

  const blob = await pdfMake.createPdf(finalDoc).getBlob();
  return {
    blob,
    fileName: "garantiynyi-zahyst-ses-a4.pdf",
    sizeBytes: blob.size,
  };
}
