import type {
  Content,
  TableCell,
  TDocumentDefinitions,
} from "pdfmake/interfaces";
import {
  DEFAULT_EKTA_PDF_OPTIONS,
  formatUahGrn,
  type EktaPdfOptions,
  type EktaPdfOrientation,
  type EktaServiceGroup,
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

const A4_PORTRAIT_WIDTH = 595.28;
const A4_PORTRAIT_HEIGHT = 841.89;
const A4_PORTRAIT_HALF_HEIGHT = A4_PORTRAIT_HEIGHT / 2;

const A4_LANDSCAPE_WIDTH = 841.89;
const A4_LANDSCAPE_HEIGHT = 595.28;
const A4_LANDSCAPE_HALF_WIDTH = A4_LANDSCAPE_WIDTH / 2;

export interface GeneratedEktaPdf {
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
            fontSize: 14,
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
        margin: [0, 6, 0, 12],
      },
    ],
  };
}

function buildGroupBlock(
  group: EktaServiceGroup,
  orientation: EktaPdfOrientation,
  showGroupBanner: boolean
): Content {
  const isLandscape = orientation === "landscape";
  const codeColWidth = isLandscape ? 92 : 76;
  const priceColWidth = isLandscape ? 104 : 88;
  const fontSize = isLandscape ? 8.8 : 8.7;
  const padY = isLandscape ? 4.2 : 4.6;

  const headerRow: TableCell[] = [
    {
      text: "Код товару",
      bold: true,
      fontSize: 8.6,
      color: TEXT_TITLE,
      fillColor: HEADER_BG,
    },
    {
      text: "Найменування",
      bold: true,
      fontSize: 8.6,
      color: TEXT_TITLE,
      fillColor: HEADER_BG,
    },
    {
      text: "Ціна",
      bold: true,
      fontSize: 8.6,
      color: TEXT_TITLE,
      alignment: "right",
      fillColor: HEADER_BG,
    },
  ];

  const rows: TableCell[][] = group.services.map((service, idx) => {
    const fillColor = idx % 2 === 1 ? ZEBRA_BG : undefined;
    return [
      {
        text: service.productCode,
        fontSize,
        color: TEXT_MUTED,
        fillColor,
      },
      {
        text: service.name,
        fontSize,
        bold: true,
        lineHeight: 1.2,
        color: TEXT_BODY,
        fillColor,
      },
      {
        text: formatUahGrn(service.price),
        fontSize,
        bold: true,
        color: TEXT_TITLE,
        alignment: "right",
        fillColor,
      },
    ];
  });

  const tableBlock: Content = {
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: [codeColWidth, "*", priceColWidth],
      body: [headerRow, ...rows],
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
      paddingLeft: () => 8,
      paddingRight: () => 8,
      paddingTop: (i) => (i === 0 ? 5.5 : padY),
      paddingBottom: (i) => (i === 0 ? 5.5 : padY),
    },
  };

  if (!showGroupBanner) {
    return {
      stack: [tableBlock],
      margin: [0, 0, 0, 8],
    };
  }

  return {
    unbreakable: group.services.length <= 12,
    stack: [
      {
        columns: [
          {
            text: group.name,
            fontSize: 10.2,
            bold: true,
            color: SES_BLUE,
            width: "*",
          },
          {
            text: `Позицій: ${group.services.length}`,
            fontSize: 8,
            color: TEXT_SUBTLE,
            alignment: "right",
            width: "auto",
            margin: [8, 2, 0, 0],
          },
        ],
        margin: [0, 0, 0, 4],
      },
      tableBlock,
    ],
    margin: [0, 0, 0, 12],
  };
}

async function imposeA5TwoUpOnA4(
  sourceA4Bytes: Uint8Array,
  orientation: EktaPdfOrientation,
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
    `ЕКТА сервіс — прайс-лист A5 ${orientationLabel} (2 шт. на аркуші A4)`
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

export async function generateEktaPriceListPdf(
  groups: EktaServiceGroup[],
  rawPageTitle?: string,
  rawOptions?: Partial<EktaPdfOptions>
): Promise<GeneratedEktaPdf> {
  const options: EktaPdfOptions = {
    ...DEFAULT_EKTA_PDF_OPTIONS,
    ...rawOptions,
  };

  const activeGroups: EktaServiceGroup[] = groups
    .filter((group) => group.isActive)
    .map((group) => ({
      ...group,
      services: group.services.filter((service) => service.isActive),
    }))
    .filter((group) => group.services.length > 0);

  if (activeGroups.length === 0) {
    throw new Error("Немає активних послуг для формування прайс-листа.");
  }

  const targetGroups =
    options.groupId !== "all"
      ? activeGroups.filter((group) => group.id === options.groupId)
      : activeGroups;

  const finalGroups = targetGroups.length > 0 ? targetGroups : activeGroups;
  const isSingleGroup = options.groupId !== "all" && targetGroups.length === 1;
  const singleGroup = isSingleGroup ? finalGroups[0] : null;

  const pageTitle = rawPageTitle?.trim() || "ЕКТА сервіс";
  const docTitle = singleGroup
    ? `${pageTitle} — ${singleGroup.name}`
    : `${pageTitle} — Прайс-лист`;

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
    buildDocumentHeader(
      singleGroup ? singleGroup.name : pageTitle,
      singleGroup ? pageTitle : "Прайс-лист сервісних послуг",
      contentWidth
    ),
    ...finalGroups.map((group) =>
      buildGroupBlock(group, options.orientation, !isSingleGroup)
    ),
  ];

  const docDefinition: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: options.orientation,
    pageMargins: [marginX, marginTop, marginX, marginBottom],
    info: {
      title: docTitle,
      author: "SES-helper",
      subject: "Прайс-лист послуг ЕКТА сервіс",
    },
    defaultStyle: {
      font: "Roboto",
      fontSize: 8.7,
      color: TEXT_BODY,
    },
    footer: (currentPage, pageCount) =>
      pageCount > 1
        ? {
            columns: [
              {
                text: docTitle,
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

  const scopeSlug = isSingleGroup ? "grupa" : "vsi-servisy";
  const fileName = `ekta-servis-${scopeSlug}-${options.format}-${options.orientation}.pdf`;

  if (options.format === "a5") {
    const a4Bytes = await pdfMake.createPdf(docDefinition).getBuffer();
    const blob = await imposeA5TwoUpOnA4(
      a4Bytes,
      options.orientation,
      docTitle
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
