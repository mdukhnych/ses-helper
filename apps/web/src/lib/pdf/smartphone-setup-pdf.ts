import type {
  Content,
  TableCell,
  TDocumentDefinitions,
} from "pdfmake/interfaces";
import {
  DEFAULT_SETUP_PDF_OPTIONS,
  DEFAULT_SMARTPHONE_SETUP_SETTINGS,
  type SetupPackage,
  type SetupPdfOptions,
  type SetupPdfOrientation,
  type SetupTask,
} from "@ses-helper/shared";

const SES_BLUE = "#1e3a8a";
const HEADER_BG = "#eef2f7";
const ZEBRA_BG = "#f8fafc";
const BORDER_STRONG = "#cbd5e1";
const BORDER_SOFT = "#e2e8f0";
const TEXT_TITLE = "#0f172a";
const TEXT_BODY = "#1e293b";
const TEXT_MUTED = "#64748b";
const TEXT_SUBTLE = "#94a3b8";

/** Стандартні розміри аркуша A4 у PDF-пунктах (72 pt = 1 дюйм). */
const A4_PORTRAIT_WIDTH = 595.28;
const A4_PORTRAIT_HEIGHT = 841.89;
const A4_PORTRAIT_HALF_HEIGHT = A4_PORTRAIT_HEIGHT / 2;

const A4_LANDSCAPE_WIDTH = 841.89;
const A4_LANDSCAPE_HEIGHT = 595.28;
const A4_LANDSCAPE_HALF_WIDTH = A4_LANDSCAPE_WIDTH / 2;

/** Чітка векторна галочка (не залежить від гліфів шрифту). */
const CHECKMARK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 16 16"><path d="M2.8 8.4L6.3 11.9L13.3 4.3" fill="none" stroke="#1e3a8a" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export interface GeneratedSetupPdf {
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

function buildInstructionBodyContent(rawText: string): Content[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return [
      {
        text: "Опис дій для цього пункту ще не заповнено.",
        italics: true,
        fontSize: 8.2,
        color: TEXT_SUBTLE,
        margin: [0, 0, 0, 0],
      },
    ];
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
      fontSize: 8.5,
      lineHeight: 1.35,
      color: TEXT_BODY,
      margin: [4, 1, 0, 5],
    });
    listItems = [];
  };

  const flushNumberedList = () => {
    if (numberedItems.length === 0) return;
    blocks.push({
      stack: numberedItems.map((entry, idx) => ({
        columns: [
          {
            text: `${entry.marker}.`,
            bold: true,
            fontSize: 8.5,
            color: SES_BLUE,
            width: 17,
            alignment: "right" as const,
          },
          {
            text: entry.content,
            fontSize: 8.5,
            lineHeight: 1.35,
            color: TEXT_BODY,
            width: "*",
            margin: [5, 0, 0, 0] as [number, number, number, number],
          },
        ],
        margin: [0, 0, 0, idx === numberedItems.length - 1 ? 0 : 2.5] as [
          number,
          number,
          number,
          number,
        ],
      })),
      margin: [2, 1.5, 0, 5],
    });
    numberedItems = [];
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
      fontSize: 8.5,
      lineHeight: 1.35,
      color: TEXT_BODY,
      margin: [0, 0, 0, 4.5],
    });
    paragraphLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      flushNumberedList();
      flushParagraph();
      continue;
    }

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(line);
    if (headingMatch) {
      flushList();
      flushNumberedList();
      flushParagraph();
      blocks.push({
        text: headingMatch[1],
        bold: true,
        fontSize: 8.9,
        color: TEXT_TITLE,
        margin: [0, 3, 0, 2.5],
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
      flushNumberedList();
      flushParagraph();
      listItems.push({
        text: parseInlineBoldRuns(bulletMatch[1]),
        margin: [0, 0, 0, 2],
      });
      continue;
    }

    flushList();
    flushNumberedList();
    paragraphLines.push(line);
  }

  flushList();
  flushNumberedList();
  flushParagraph();

  // Прибираємо нижній margin в останнього блоку, щоб відступи зверху й знизу тіла картки були симетричними
  const lastBlock = blocks[blocks.length - 1];
  if (
    lastBlock &&
    typeof lastBlock === "object" &&
    !Array.isArray(lastBlock) &&
    "margin" in lastBlock &&
    Array.isArray(lastBlock.margin) &&
    lastBlock.margin.length === 4
  ) {
    lastBlock.margin = [
      lastBlock.margin[0],
      lastBlock.margin[1],
      lastBlock.margin[2],
      0,
    ];
  }

  return blocks;
}

function buildSectionHeader(
  title: string,
  subtitle: string,
  contentWidth: number,
  options?: { pageBreakBefore?: boolean }
): Content {
  return {
    pageBreak: options?.pageBreakBefore ? "before" : undefined,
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
            fontSize: 8.5,
            color: TEXT_MUTED,
            alignment: "right",
            width: "auto",
            margin: [12, 4, 0, 0],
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
        margin: [0, 6, 0, 10],
      },
    ],
  };
}

function buildComparisonTable(
  activePackages: SetupPackage[],
  activeTasks: SetupTask[],
  orientation: SetupPdfOrientation
): Content {
  const isLandscape = orientation === "landscape";
  const isDense = isLandscape
    ? activeTasks.length > 22
    : activeTasks.length > 30;

  const pkgCount = Math.max(1, activePackages.length);
  const isManyPackages = pkgCount > 4;
  const isVeryManyPackages = pkgCount > 6;

  const taskFontSize = isLandscape ? (isDense ? 8 : 8.6) : isDense ? 8.2 : 9;
  const headerNameSize = isLandscape
    ? isVeryManyPackages
      ? 8
      : isManyPackages
        ? 8.6
        : 9.5
    : isVeryManyPackages
      ? 7.5
      : isManyPackages
        ? 8.2
        : 9;
  const headerPriceSize = isLandscape
    ? isVeryManyPackages
      ? 7
      : isManyPackages
        ? 7.4
        : 8
    : isVeryManyPackages
      ? 6.6
      : isManyPackages
        ? 7
        : 7.6;
  const checkSize = isLandscape
    ? isDense || isVeryManyPackages
      ? 9.5
      : 11
    : isVeryManyPackages
      ? 9.5
      : 11;
  const cellPadY = isLandscape ? (isDense ? 3 : 4) : isDense ? 3.5 : 5;
  const headerPadY = isLandscape ? 6 : 6.5;

  const pkgColWidth = isLandscape
    ? Math.max(42, Math.min(108, Math.floor(360 / pkgCount)))
    : Math.max(36, Math.min(82, Math.floor(256 / pkgCount)));

  const widths: (string | number)[] = [
    "*",
    ...activePackages.map(() => pkgColWidth),
  ];

  const headerRow: TableCell[] = [
    {
      text: "Перелік робіт",
      bold: true,
      fontSize: headerNameSize,
      color: TEXT_TITLE,
      fillColor: HEADER_BG,
      margin: [0, 3, 0, 0],
    },
    ...activePackages.map<TableCell>((pkg) => ({
      stack: [
        {
          text: pkg.name,
          bold: true,
          fontSize: headerNameSize,
          color: TEXT_TITLE,
          alignment: "center",
        },
        {
          text: pkg.priceLabel || "—",
          bold: true,
          fontSize: headerPriceSize,
          color: SES_BLUE,
          alignment: "center",
          margin: [0, 2, 0, 0],
        },
      ],
      fillColor: HEADER_BG,
    })),
  ];

  const taskRows: TableCell[][] = activeTasks.map((task, rowIdx) => {
    const fillColor = rowIdx % 2 === 1 ? ZEBRA_BG : undefined;
    const pkgSet = new Set(task.packageIds);

    return [
      {
        text: task.title,
        fontSize: taskFontSize,
        lineHeight: 1.18,
        color: TEXT_BODY,
        fillColor,
      },
      ...activePackages.map<TableCell>((pkg) =>
        pkgSet.has(pkg.id)
          ? {
              svg: CHECKMARK_SVG,
              width: checkSize,
              height: checkSize,
              alignment: "center",
              fillColor,
              margin: [0, 0.5, 0, 0],
            }
          : {
              text: "",
              fillColor,
            }
      ),
    ];
  });

  return {
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths,
      body: [headerRow, ...taskRows],
    },
    layout: {
      hLineWidth: (i, node) => {
        if (i === 0 || i === node.table.body.length) return 0.9;
        if (i === 1) return 1.1;
        return 0.45;
      },
      vLineWidth: (i, node) => {
        const colCount = node.table.widths?.length ?? 0;
        if (i === 0 || i === colCount) return 0.9;
        return 0.45;
      },
      hLineColor: (i, node) => {
        if (i === 0 || i === 1 || i === node.table.body.length) {
          return BORDER_STRONG;
        }
        return BORDER_SOFT;
      },
      vLineColor: (i, node) => {
        const colCount = node.table.widths?.length ?? 0;
        if (i === 0 || i === colCount) return BORDER_STRONG;
        return BORDER_SOFT;
      },
      paddingLeft: (i) => (i === 0 ? 8 : 4),
      paddingRight: (i) => (i === 0 ? 8 : 4),
      paddingTop: (i) => (i === 0 ? headerPadY : cellPadY),
      paddingBottom: (i) => (i === 0 ? headerPadY : cellPadY),
    },
  };
}

function buildInstructionsSection(
  tableTitle: string,
  activePackages: SetupPackage[],
  activeTasks: SetupTask[],
  contentWidth: number,
  includeEmptyInstructions: boolean
): Content[] {
  const blocks: Content[] = [
    buildSectionHeader("Інструкція виконання робіт", tableTitle, contentWidth, {
      pageBreakBefore: true,
    }),
  ];

  const entries = activeTasks
    .map((task, index) => ({ task, number: index + 1 }))
    .filter(
      ({ task }) =>
        includeEmptyInstructions || task.instructions.trim().length > 0
    );

  if (entries.length === 0) {
    blocks.push({
      table: {
        widths: ["*"],
        body: [
          [
            {
              text: "Для активних пунктів робіт ще немає заповнених описів дій.",
              italics: true,
              fontSize: 8.6,
              color: TEXT_MUTED,
              alignment: "center",
              fillColor: ZEBRA_BG,
            },
          ],
        ],
      },
      layout: {
        hLineWidth: () => 0.75,
        vLineWidth: () => 0.75,
        hLineColor: () => BORDER_STRONG,
        vLineColor: () => BORDER_STRONG,
        paddingLeft: () => 12,
        paddingRight: () => 12,
        paddingTop: () => 12,
        paddingBottom: () => 12,
      },
    });
    return blocks;
  }

  entries.forEach(({ task, number }) => {
    const pkgSet = new Set(task.packageIds);
    const matchingPackages = activePackages
      .filter((pkg) => pkgSet.has(pkg.id))
      .map((pkg) => pkg.name);

    const taskHeader: Content = {
      columns: [
        {
          text: [
            { text: `${number}. `, bold: true, color: SES_BLUE },
            { text: task.title, bold: true, color: TEXT_TITLE },
          ],
          fontSize: 9.3,
          lineHeight: 1.2,
          width: "*",
        },
        ...(matchingPackages.length > 0
          ? [
              {
                text: matchingPackages.join("  ·  "),
                bold: true,
                fontSize: 7.9,
                color: SES_BLUE,
                alignment: "right" as const,
                width: "auto" as const,
                margin: [12, 1, 0, 0] as [number, number, number, number],
              },
            ]
          : []),
      ],
    };

    const bodyBlocks = buildInstructionBodyContent(task.instructions);
    const keepTogether = task.instructions.length < 1600;

    blocks.push({
      unbreakable: keepTogether,
      table: {
        widths: ["*"],
        body: [
          [
            {
              stack: [taskHeader],
              fillColor: HEADER_BG,
            },
          ],
          [
            {
              stack: bodyBlocks,
              fillColor: "#ffffff",
            },
          ],
        ],
      },
      layout: {
        hLineWidth: () => 0.75,
        vLineWidth: (i) => (i === 0 ? 2.5 : 0.75),
        hLineColor: () => BORDER_STRONG,
        vLineColor: (i) => (i === 0 ? SES_BLUE : BORDER_STRONG),
        paddingLeft: () => 10,
        paddingRight: () => 10,
        paddingTop: (i) => (i === 0 ? 5.5 : 7),
        paddingBottom: (i) => (i === 0 ? 5.5 : 7),
      },
      margin: [0, 0, 0, 8.5],
    });
  });

  return blocks;
}

/**
 * Розкладка 2-up A5 на аркуші A4 під зручний друк та порізку:
 * - Альбомна A5: 2 копії одна під одною на вертикальному A4 (горизонтальна лінія різу посередині).
 * - Книжкова A5: 2 копії поруч на альбомному A4 (вертикальна лінія різу посередині).
 */
async function imposeA5TwoUpOnA4(
  sourceA4Bytes: Uint8Array,
  orientation: SetupPdfOrientation,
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
    `Налаштування смартфонів — A5 ${orientationLabel} (2 шт. на аркуші A4)`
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

      // Верхня копія A5
      outPage.drawPage(embedded, {
        x: offsetX,
        y: A4_PORTRAIT_HALF_HEIGHT + offsetY,
        width: drawWidth,
        height: drawHeight,
      });

      // Нижня копія A5
      outPage.drawPage(embedded, {
        x: offsetX,
        y: offsetY,
        width: drawWidth,
        height: drawHeight,
      });

      // Горизонтальна пунктирна лінія різу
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

      // Ліва копія A5
      outPage.drawPage(embedded, {
        x: offsetX,
        y: offsetY,
        width: drawWidth,
        height: drawHeight,
      });

      // Права копія A5
      outPage.drawPage(embedded, {
        x: A4_LANDSCAPE_HALF_WIDTH + offsetX,
        y: offsetY,
        width: drawWidth,
        height: drawHeight,
      });

      // Вертикальна пунктирна лінія різу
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

export async function generateSmartphoneSetupPdf(
  packages: SetupPackage[],
  tasks: SetupTask[],
  rawTableTitle?: string,
  rawOptions?: Partial<SetupPdfOptions>
): Promise<GeneratedSetupPdf> {
  const activePackages = packages.filter((pkg) => pkg.isActive);
  const activeTasks = tasks.filter((task) => task.isActive);

  if (activePackages.length === 0) {
    throw new Error("Немає активних пакетів для формування PDF.");
  }
  if (activeTasks.length === 0) {
    throw new Error("Немає активних пунктів робіт для формування PDF.");
  }

  const options: SetupPdfOptions = {
    ...DEFAULT_SETUP_PDF_OPTIONS,
    ...rawOptions,
  };
  const tableTitle =
    rawTableTitle?.trim() || DEFAULT_SMARTPHONE_SETUP_SETTINGS.tableTitle;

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

  const isLandscape = options.orientation === "landscape";
  const marginX = isLandscape ? 26 : 24;
  const marginTop = isLandscape ? 20 : 24;
  const marginBottom = isLandscape ? 22 : 26;
  const pageWidth = isLandscape ? A4_LANDSCAPE_WIDTH : A4_PORTRAIT_WIDTH;
  const contentWidth = pageWidth - marginX * 2;

  const content: Content[] = [
    buildSectionHeader(tableTitle, "Налаштування смартфонів", contentWidth),
    buildComparisonTable(activePackages, activeTasks, options.orientation),
  ];

  if (options.includeInstructions) {
    content.push(
      ...buildInstructionsSection(
        tableTitle,
        activePackages,
        activeTasks,
        contentWidth,
        options.includeEmptyInstructions
      )
    );
  }

  const docDefinition: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: options.orientation,
    pageMargins: [marginX, marginTop, marginX, marginBottom],
    info: {
      title: tableTitle,
      author: "SES-helper",
      subject: options.includeInstructions
        ? "Налаштування смартфонів — порівняльна таблиця та інструкція"
        : "Налаштування смартфонів — порівняльна таблиця пакетів",
    },
    defaultStyle: {
      font: "Roboto",
      fontSize: 8.6,
      color: TEXT_BODY,
    },
    footer: (currentPage, pageCount) =>
      pageCount > 1
        ? {
            columns: [
              {
                text: tableTitle,
                fontSize: 7.5,
                color: TEXT_SUBTLE,
                width: "*",
              },
              {
                text: `Сторінка ${currentPage} з ${pageCount}`,
                fontSize: 7.5,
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

  const suffixParts = [
    options.format,
    options.orientation,
    ...(options.includeInstructions ? ["instruktsiya"] : []),
  ];
  const fileName = `nalashtuvannya-smartfoniv-${suffixParts.join("-")}.pdf`;

  if (options.format === "a5") {
    const a4Bytes = await pdfMake.createPdf(docDefinition).getBuffer();
    const blob = await imposeA5TwoUpOnA4(
      a4Bytes,
      options.orientation,
      tableTitle
    );
    return {
      blob,
      fileName,
      sizeBytes: blob.size,
    };
  }

  const blob = await pdfMake.createPdf(docDefinition).getBlob();
  return {
    blob,
    fileName,
    sizeBytes: blob.size,
  };
}
