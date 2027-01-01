import type {
  Content,
  TableCell,
  TDocumentDefinitions,
} from "pdfmake/interfaces";
import {
  MOTIVATION_AUDIENCE_LABELS,
  MOTIVATION_MECHANIC_LABELS,
  RATING_MOTIVATION_STATUS_LABELS,
  SALARY_TIER_SHORT_LABELS,
  computeMetricRaceStandings,
  computeNetBonusEstimate,
  computeNpsMetrics,
  computePerUnitParticipantSummary,
  computeSalesTargetParticipantSummary,
  formatDateUk,
  formatNumericUk,
  formatPeriodMonthUk,
  formatRatingValue,
  formatUahAmount,
  getPlanCompletionTone,
  isTrackedActualShareCategory,
  type ComputedNpsMetrics,
  type ComputedStoreSalesDashboard,
  type MotivationMetricRaceConfig,
  type MotivationPerUnitConfig,
  type MotivationSalesTargetConfig,
  type NpsThresholds,
  type PlanCompletionTone,
  type RatingEmployeeRef,
  type RatingMetric,
  type RatingMotivation,
  type RatingMotivationBoard,
  type RatingMotivationEntry,
  type RatingMotivationProgram,
  type RatingMotivationProgramLog,
  type RatingNetworkNpsEntry,
  type RatingNpsEntry,
  type RatingPlanCategory,
  type RatingStoreRef,
} from "@ses-helper/shared";

const SES_BLUE = "#1e3a8a";
const HEADER_BG = "#eef2f7";
const HEADER_SOFT = "#f1f5f9";
const ZEBRA_BG = "#f8fafc";
const SUMMARY_BG = "#dbeafe";
const BORDER_STRONG = "#94a3b8";
const BORDER_SOFT = "#cbd5e1";
const TEXT_TITLE = "#0f172a";
const TEXT_BODY = "#1e293b";
const TEXT_MUTED = "#64748b";
const TEXT_SUBTLE = "#94a3b8";

const TONE_GOOD_BG = "#d1fae5";
const TONE_GOOD_TEXT = "#065f46";
const TONE_WARN_BG = "#fef3c7";
const TONE_WARN_TEXT = "#92400e";
const TONE_BAD_BG = "#ffe4e6";
const TONE_BAD_TEXT = "#9f1239";

const A4_PORTRAIT_WIDTH = 595.28;
const A4_PORTRAIT_HEIGHT = 841.89;
const A4_PORTRAIT_HALF_HEIGHT = A4_PORTRAIT_HEIGHT / 2;

const A4_LANDSCAPE_WIDTH = 841.89;
const A4_LANDSCAPE_HEIGHT = 595.28;
const A4_LANDSCAPE_HALF_WIDTH = A4_LANDSCAPE_WIDTH / 2;

export type RatingsPdfFormat = "a4" | "a5";
export type RatingsPdfOrientation = "portrait" | "landscape";

export interface RatingsPdfOptions {
  format: RatingsPdfFormat;
  orientation: RatingsPdfOrientation;
  /** Для блоку «Виконання плану магазину»: показувати колонки Факт ЗП і Прогноз ЗП. */
  includeSalary: boolean;
}

export const DEFAULT_RATINGS_PDF_OPTIONS: RatingsPdfOptions = {
  format: "a4",
  orientation: "landscape",
  includeSalary: true,
};

export interface GeneratedRatingsPdf {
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

/* ============================================================================
 * Вхідні дані для кожного окремого PDF-блоку на /info/ratings
 * ============================================================================ */

export interface StoreNpsPdfEmployeeRow {
  displayName: string;
  positionName: string | null;
  entry?: RatingNpsEntry;
  computed: ComputedNpsMetrics;
}

export interface StoreKpiPdfRow {
  metric: RatingMetric;
  actualValue: number | null;
  targetValue: number | null;
  completionPercent: number | null;
  deltaText: string | null;
}

export interface StoreEmployeeRankingPdfRow {
  displayName: string;
  positionName: string | null;
  planPercent: number | null;
  planTone: PlanCompletionTone;
  npsComputed: ComputedNpsMetrics;
  kpiByMetricId: Record<string, number | null>;
}

export interface NetworkPlanPdfStoreRow {
  storeName: string;
  regionName: string | null;
  totalPlan: number | null;
  totalActual: number | null;
  totalPercent: number | null;
  totalTone: PlanCompletionTone;
  categories: Array<{
    categoryId: string;
    name: string;
    plan: number | null;
    actual: number | null;
    percent: number | null;
    tone: PlanCompletionTone;
  }>;
}

export interface NetworkKpiPdfItem {
  metric: RatingMetric;
  isAverageMetric: boolean;
  headlineValue: number | null;
  secondaryAverage: number | null;
  targetValue: number | null;
  completionPercent: number | null;
  storesCount: number;
  totalStores: number;
  leader: { storeName: string; value: number } | null;
}

export interface NetworkStoreRankingPdfRow {
  storeName: string;
  regionName: string | null;
  isConnected: boolean;
  overallScore: number | null;
  overallTone: PlanCompletionTone;
  planPercent: number | null;
  planTone: PlanCompletionTone;
  planActual: number | null;
  planTarget: number | null;
  planCategories: Array<{
    categoryId: string;
    percent: number | null;
    tone: PlanCompletionTone;
    actual: number | null;
    plan: number | null;
  }>;
  npsComputed: ComputedNpsMetrics;
  kpiByMetricId: Record<string, number | null>;
}

export interface NetworkEmployeeRankingPdfRow {
  displayName: string;
  positionName: string | null;
  storeName: string;
  planPercent: number | null;
  planTone: PlanCompletionTone;
  npsComputed: ComputedNpsMetrics;
  kpiByMetricId: Record<string, number | null>;
}

export interface HistorySummaryPdfRow {
  periodMonth: string;
  isClosed: boolean;
  snapshotLabel: string | null;
  planPercent: number | null;
  planTone: PlanCompletionTone;
  planActual: number | null;
  planTarget: number | null;
  npsComputed: ComputedNpsMetrics;
  kpiByMetricId: Record<string, number | null>;
  motivationsSummary: string | null;
}

export type RatingsPdfPayload =
  | {
      kind: "store_nps";
      storeName: string;
      periodMonth: string;
      sliceLabel: string;
      thresholds: NpsThresholds;
      storeEntry?: RatingNpsEntry;
      storeComputed: ComputedNpsMetrics;
      prevStoreComputed?: ComputedNpsMetrics;
      employeeRows: StoreNpsPdfEmployeeRow[];
    }
  | {
      kind: "store_plan";
      storeName: string;
      periodMonth: string;
      sliceLabel: string;
      dashboard: ComputedStoreSalesDashboard;
      isArchived?: boolean;
      planNotes?: string;
    }
  | {
      kind: "store_kpi";
      storeName: string;
      periodMonth: string;
      sliceLabel: string;
      storeKpis: StoreKpiPdfRow[];
      employeeMetrics: RatingMetric[];
      employeeRows: Array<{
        displayName: string;
        kpiByMetricId: Record<string, number | null>;
      }>;
    }
  | {
      kind: "store_employees";
      storeName: string;
      periodMonth: string;
      sliceLabel: string;
      sortLabel: string;
      employeeMetrics: RatingMetric[];
      rows: StoreEmployeeRankingPdfRow[];
    }
  | {
      kind: "store_motivations";
      storeName: string;
      storeId: string;
      periodMonth: string;
      sliceLabel: string;
      programs: RatingMotivationProgram[];
      logs: RatingMotivationProgramLog[];
      boards: RatingMotivationBoard[];
      entriesByBoardId: Record<string, RatingMotivationEntry[]>;
      legacyMotivations: RatingMotivation[];
      stores: RatingStoreRef[];
      employees: RatingEmployeeRef[];
      planCategories: RatingPlanCategory[];
      salaryTaxPercent: number;
      storeDashboard?: ComputedStoreSalesDashboard | null;
      storeNpsEntry?: RatingNpsEntry;
      storeEmployeeNpsEntries?: RatingNpsEntry[];
      npsThresholds: NpsThresholds;
    }
  | {
      kind: "network_nps";
      periodMonth: string;
      sliceLabel: string;
      thresholds: NpsThresholds;
      totalRow: { entry: RatingNetworkNpsEntry; computed: ComputedNpsMetrics } | null;
      regionRows: Array<{
        entry: RatingNetworkNpsEntry;
        computed: ComputedNpsMetrics;
      }>;
      storeRows: Array<{
        entry: RatingNetworkNpsEntry;
        computed: ComputedNpsMetrics;
      }>;
    }
  | {
      kind: "network_plan";
      periodMonth: string;
      sliceLabel: string;
      sharesLabel: string | null;
      totalPlan: number;
      totalActual: number | null;
      totalPercent: number | null;
      totalTone: PlanCompletionTone;
      storesWithPlan: number;
      totalConnectedStores: number;
      categorySummaries: Array<{
        categoryId: string;
        name: string;
        sharePercent: number;
        plan: number;
        actual: number | null;
        percent: number | null;
        tone: PlanCompletionTone;
      }>;
      storeRows: NetworkPlanPdfStoreRow[];
    }
  | {
      kind: "network_kpi";
      periodMonth: string;
      sliceLabel: string;
      items: NetworkKpiPdfItem[];
      storeMatrix: Array<{
        storeName: string;
        valuesByMetricId: Record<string, number | null>;
      }>;
    }
  | {
      kind: "network_stores";
      periodMonth: string;
      sliceLabel: string;
      filterLabel: string;
      sortLabel: string;
      planCategories: RatingPlanCategory[];
      storeMetrics: RatingMetric[];
      rows: NetworkStoreRankingPdfRow[];
    }
  | {
      kind: "network_employees";
      periodMonth: string;
      sliceLabel: string;
      sortLabel: string;
      employeeMetrics: RatingMetric[];
      rows: NetworkEmployeeRankingPdfRow[];
    }
  | {
      kind: "network_motivations";
      periodMonth: string;
      sliceLabel: string;
      programs: RatingMotivationProgram[];
      logs: RatingMotivationProgramLog[];
      boards: RatingMotivationBoard[];
      entriesByBoardId: Record<string, RatingMotivationEntry[]>;
      stores: RatingStoreRef[];
      employees: RatingEmployeeRef[];
      planCategories: RatingPlanCategory[];
      salaryTaxPercent: number;
    }
  | {
      kind: "history_summary";
      scopeLabel: string;
      metrics: RatingMetric[];
      rows: HistorySummaryPdfRow[];
    };

export function getDefaultOrientationForRatingsPdf(
  kind: RatingsPdfPayload["kind"]
): RatingsPdfOrientation {
  if (kind === "store_nps" || kind === "store_kpi") {
    return "portrait";
  }
  return "landscape";
}

export function getHeadingForRatingsPdf(payload: RatingsPdfPayload): string {
  switch (payload.kind) {
    case "store_nps":
      return `PDF — NPS та ПЛ (${payload.storeName})`;
    case "store_plan":
      return `PDF — Виконання плану (${payload.storeName})`;
    case "store_kpi":
      return `PDF — Інші показники KPI (${payload.storeName})`;
    case "store_employees":
      return `PDF — Рейтинг працівників (${payload.storeName})`;
    case "store_motivations":
      return `PDF — Додаткові мотивації (${payload.storeName})`;
    case "network_nps":
      return "PDF — NPS та ПЛ мережі";
    case "network_plan":
      return "PDF — Виконання плану мережі";
    case "network_kpi":
      return "PDF — Інші показники (KPI) мережі";
    case "network_stores":
      return "PDF — Рейтинг магазинів мережі";
    case "network_employees":
      return "PDF — Рейтинг працівників мережі";
    case "network_motivations":
      return "PDF — Додаткові мотивації мережі";
    case "history_summary":
      return `PDF — Історія показників (${payload.scopeLabel})`;
  }
}

/* ============================================================================
 * Допоміжні хелпери оформлення pdfmake
 * ============================================================================ */

function sanitizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-zа-яіїєґ0-9_-]/gi, "")
    .slice(0, 50);
}

function fmtMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return formatNumericUk(Math.round(value));
}

function fmtPct1(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return `${formatNumericUk(Math.round(value * 10) / 10)}%`;
}

function fmtPct2(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return `${formatNumericUk(Math.round(value * 100) / 100)}%`;
}

function toneColors(tone: PlanCompletionTone): {
  fillColor?: string;
  color: string;
  bold?: boolean;
} {
  if (tone === "good") {
    return { fillColor: TONE_GOOD_BG, color: TONE_GOOD_TEXT, bold: true };
  }
  if (tone === "warn") {
    return { fillColor: TONE_WARN_BG, color: TONE_WARN_TEXT, bold: true };
  }
  if (tone === "bad") {
    return { fillColor: TONE_BAD_BG, color: TONE_BAD_TEXT, bold: true };
  }
  return { color: TEXT_MUTED };
}

function passColors(pass: boolean | null): {
  fillColor?: string;
  color: string;
  bold?: boolean;
} {
  if (pass === true) {
    return { fillColor: TONE_GOOD_BG, color: TONE_GOOD_TEXT, bold: true };
  }
  if (pass === false) {
    return { fillColor: TONE_BAD_BG, color: TONE_BAD_TEXT, bold: true };
  }
  return { color: TEXT_MUTED };
}

const COMPACT_TABLE_LAYOUT = {
  hLineWidth: (i: number, node: { table: { body: unknown[] } }) =>
    i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.45,
  vLineWidth: () => 0.45,
  hLineColor: (i: number, node: { table: { body: unknown[] } }) =>
    i === 0 || i === 1 || i === node.table.body.length
      ? BORDER_STRONG
      : BORDER_SOFT,
  vLineColor: () => BORDER_SOFT,
  paddingLeft: () => 4,
  paddingRight: () => 4,
  paddingTop: () => 3,
  paddingBottom: () => 3,
};

function hdrCell(
  text: string,
  opts?: {
    alignment?: "left" | "center" | "right";
    colSpan?: number;
    fillColor?: string;
    fontSize?: number;
  }
): TableCell {
  return {
    text,
    bold: true,
    fontSize: opts?.fontSize ?? 7.6,
    color: TEXT_TITLE,
    fillColor: opts?.fillColor ?? HEADER_BG,
    alignment: opts?.alignment ?? "center",
    colSpan: opts?.colSpan,
  };
}

function txtCell(
  text: string,
  opts?: {
    alignment?: "left" | "center" | "right";
    bold?: boolean;
    color?: string;
    fillColor?: string;
    fontSize?: number;
    colSpan?: number;
  }
): TableCell {
  return {
    text,
    bold: opts?.bold,
    fontSize: opts?.fontSize ?? 7.8,
    color: opts?.color ?? TEXT_BODY,
    fillColor: opts?.fillColor,
    alignment: opts?.alignment ?? "left",
    colSpan: opts?.colSpan,
  };
}

function buildDocHeader(
  title: string,
  subtitle: string,
  metaRight: string,
  contentWidth: number
): Content {
  return {
    stack: [
      {
        columns: [
          {
            stack: [
              { text: title, fontSize: 13.5, bold: true, color: TEXT_TITLE },
              {
                text: subtitle,
                fontSize: 8.5,
                color: TEXT_MUTED,
                margin: [0, 2, 0, 0],
              },
            ],
            width: "*",
          },
          {
            text: metaRight,
            fontSize: 8,
            color: TEXT_MUTED,
            alignment: "right",
            width: "auto",
            margin: [10, 2, 0, 0],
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

function sectionTitle(text: string): Content {
  return {
    text,
    fontSize: 9.5,
    bold: true,
    color: SES_BLUE,
    margin: [0, 8, 0, 4],
  };
}

function emptyNotice(text: string): Content {
  return {
    text,
    fontSize: 8.5,
    italics: true,
    color: TEXT_MUTED,
    margin: [0, 4, 0, 6],
  };
}

/* ============================================================================
 * 12 окремих білдерів контенту PDF
 * ============================================================================ */

function buildStoreNpsContent(
  payload: Extract<RatingsPdfPayload, { kind: "store_nps" }>,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const {
    storeName,
    periodMonth,
    sliceLabel,
    thresholds,
    storeEntry,
    storeComputed,
    employeeRows,
  } = payload;
  const monthLabel = formatPeriodMonthUk(periodMonth);
  const content: Content[] = [
    buildDocHeader(
      `NPS та програма лояльності — ${storeName}`,
      `${monthLabel} · ${sliceLabel}`,
      `Пороги: NPS ≥ ${thresholds.minNpsPercent}% · ПЛ ≥ ${thresholds.minLoyaltySharePercent}% · Відг. ≥ ${thresholds.minResponseSharePercent}%`,
      contentWidth
    ),
  ];

  // Картка-таблиця підсумків магазину
  const npsC = passColors(storeComputed.npsPass);
  const plC = passColors(storeComputed.loyaltyPass);
  const respC = passColors(storeComputed.responsePass);
  const checksLabel =
    storeEntry &&
    (storeEntry.loyaltyChecks !== null || storeEntry.totalChecks !== null)
      ? `${storeEntry.loyaltyChecks ?? "—"} / ${storeEntry.totalChecks ?? "—"}`
      : "—";
  const ratingsLabel =
    storeComputed.totalResponses !== null && storeEntry
      ? `${storeEntry.promotersCount ?? 0} / ${storeEntry.passivesCount ?? 0} / ${storeEntry.detractorsCount ?? 0} (усього ${storeComputed.totalResponses})`
      : "—";

  content.push(sectionTitle("Показники магазину"));
  content.push({
    table: {
      headerRows: 1,
      widths: ["*", "*", "*", "*", "*"],
      body: [
        [
          hdrCell(`NPS % (≥ ${thresholds.minNpsPercent}%)`),
          hdrCell(`Доля ПЛ % (≥ ${thresholds.minLoyaltySharePercent}%)`),
          hdrCell(`Проникнення % (≥ ${thresholds.minResponseSharePercent}%)`),
          hdrCell("Чеки (з ПЛ / Усі)"),
          hdrCell("Оцінки (9–10 / 7–8 / 0–6)"),
        ],
        [
          txtCell(formatRatingValue(storeComputed.effectiveNpsPercent, "%"), {
            alignment: "center",
            fontSize: 10,
            ...npsC,
          }),
          txtCell(
            formatRatingValue(storeComputed.effectiveLoyaltySharePercent, "%"),
            { alignment: "center", fontSize: 10, ...plC }
          ),
          txtCell(
            formatRatingValue(storeComputed.effectiveResponseSharePercent, "%"),
            { alignment: "center", fontSize: 10, ...respC }
          ),
          txtCell(checksLabel, { alignment: "center", bold: true }),
          txtCell(ratingsLabel, { alignment: "center" }),
        ],
      ],
    },
    layout: COMPACT_TABLE_LAYOUT,
  });

  if (employeeRows.length > 0) {
    content.push(sectionTitle(`NPS працівників магазину (${employeeRows.length})`));
    const body: TableCell[][] = [
      [
        hdrCell("#"),
        hdrCell("Працівник", { alignment: "left" }),
        hdrCell("NPS %"),
        hdrCell("Оцінки (9–10 / 7–8 / 0–6)"),
        hdrCell("Доля ПЛ %"),
        hdrCell("Проникнення %"),
      ],
    ];
    employeeRows.forEach((row, idx) => {
      const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
      const eNps = passColors(row.computed.npsPass);
      const ePl = passColors(row.computed.loyaltyPass);
      const eResp = passColors(row.computed.responsePass);
      const empRatings =
        row.entry &&
        row.computed.totalResponses !== null &&
        row.computed.totalResponses > 0
          ? `${row.entry.promotersCount ?? 0} / ${row.entry.passivesCount ?? 0} / ${row.entry.detractorsCount ?? 0}`
          : "—";
      body.push([
        txtCell(String(idx + 1), { alignment: "center", fillColor: bg }),
        txtCell(
          row.positionName
            ? `${row.displayName} (${row.positionName})`
            : row.displayName,
          { bold: true, fillColor: bg }
        ),
        txtCell(formatRatingValue(row.computed.effectiveNpsPercent, "%"), {
          alignment: "right",
          fillColor: eNps.fillColor ?? bg,
          color: eNps.color,
          bold: eNps.bold,
        }),
        txtCell(empRatings, { alignment: "center", fillColor: bg }),
        txtCell(
          formatRatingValue(row.computed.effectiveLoyaltySharePercent, "%"),
          {
            alignment: "right",
            fillColor: ePl.fillColor ?? bg,
            color: ePl.color,
            bold: ePl.bold,
          }
        ),
        txtCell(
          formatRatingValue(row.computed.effectiveResponseSharePercent, "%"),
          {
            alignment: "right",
            fillColor: eResp.fillColor ?? bg,
            color: eResp.color,
            bold: eResp.bold,
          }
        ),
      ]);
    });

    content.push({
      table: {
        headerRows: 1,
        widths: [18, "*", 52, 92, 56, 62],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });
  }

  return {
    title: `NPS та ПЛ — ${storeName} (${monthLabel})`,
    slug: `nps-${sanitizeSlug(storeName)}-${periodMonth}`,
    content,
  };
}

function buildStorePlanContent(
  payload: Extract<RatingsPdfPayload, { kind: "store_plan" }>,
  options: RatingsPdfOptions,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const { storeName, periodMonth, sliceLabel, dashboard, isArchived, planNotes } =
    payload;
  const monthLabel = formatPeriodMonthUk(periodMonth);
  const rootCats = dashboard.activeCategories;
  const factCats = dashboard.factCategories;
  const trackedCats = rootCats.filter((c) => isTrackedActualShareCategory(c.name));
  const showSal = options.includeSalary;
  const fontSize = options.orientation === "landscape" ? 7.1 : 6.4;

  const content: Content[] = [
    buildDocHeader(
      `Виконання плану продажів — ${storeName}`,
      `${monthLabel} · ${sliceLabel}${isArchived ? " · Архів" : ""}${planNotes ? ` · ${planNotes}` : ""}`,
      `Днів: ${dashboard.daysInMonth} · Відпр.: ${dashboard.workedDays} · Залиш.: ${dashboard.remainingDays}`,
      contentWidth
    ),
  ];

  // Блок денних планів (100% і 110%)
  if (dashboard.dailyTargets.length > 0) {
    const dtHeaders: TableCell[] = [
      hdrCell("Денний орієнтир", { alignment: "left", fontSize }),
      ...dashboard.dailyTargets.map((t) => hdrCell(t.name, { fontSize })),
    ];
    const dt100Row: TableCell[] = [
      txtCell("План на день до 100% (грн)", {
        bold: true,
        fillColor: HEADER_SOFT,
        fontSize,
      }),
      ...dashboard.dailyTargets.map((t) =>
        txtCell(fmtMoney(t.dailyTo100), {
          alignment: "right",
          bold: true,
          fontSize,
        })
      ),
    ];
    const dt110Row: TableCell[] = [
      txtCell("План на день до 110% (грн)", {
        bold: true,
        fillColor: TONE_GOOD_BG,
        color: TONE_GOOD_TEXT,
        fontSize,
      }),
      ...dashboard.dailyTargets.map((t) =>
        txtCell(fmtMoney(t.dailyTo110), {
          alignment: "right",
          bold: true,
          fillColor: "#f0fdf4",
          fontSize,
        })
      ),
    ];
    content.push({
      table: {
        headerRows: 1,
        widths: [115, ...dashboard.dailyTargets.map(() => "*")],
        body: [dtHeaders, dt100Row, dt110Row],
      },
      layout: COMPACT_TABLE_LAYOUT,
      margin: [0, 0, 0, 6],
    });
  }

  // Таблиця 1: План, виконання %, прогноз % (+ опціонально ЗП)
  content.push(
    sectionTitle(
      showSal
        ? "План по продавцях, виконання (%), прогноз (%) та ЗП чистими"
        : "План по продавцях, виконання (%) та прогноз (%)"
    )
  );

  const planSpan = rootCats.length + 1;
  const topGroupRow: TableCell[] = [
    hdrCell("Продавець", { alignment: "left", colSpan: 3, fontSize }),
    {},
    {},
    hdrCell("План на місяць, грн", {
      colSpan: planSpan,
      fillColor: "#fef9c3",
      fontSize,
    }),
    ...Array(planSpan - 1).fill({}),
    hdrCell("Факт виконання, %", {
      colSpan: planSpan,
      fillColor: "#fee2e2",
      fontSize,
    }),
    ...Array(planSpan - 1).fill({}),
    hdrCell("Прогноз, %", {
      colSpan: planSpan,
      fillColor: "#d1fae5",
      fontSize,
    }),
    ...Array(planSpan - 1).fill({}),
    ...(showSal
      ? [
          hdrCell("ЗП чист., грн", {
            colSpan: 2,
            fillColor: "#e0f2fe",
            fontSize,
          }),
          {},
        ]
      : []),
  ];

  const topSubRow: TableCell[] = [
    hdrCell("ПІБ", { alignment: "left", fontSize }),
    hdrCell("Пос.", { fontSize }),
    hdrCell("Дні", { fontSize }),
    hdrCell("Оборот", { fillColor: "#dbeafe", fontSize }),
    ...rootCats.map((c) => hdrCell(c.name, { fillColor: "#fef9c3", fontSize })),
    hdrCell("Оборот", { fillColor: "#dbeafe", fontSize }),
    ...rootCats.map((c) => hdrCell(c.name, { fillColor: "#fecaca", fontSize })),
    hdrCell("Оборот", { fillColor: "#dbeafe", fontSize }),
    ...rootCats.map((c) => hdrCell(c.name, { fillColor: "#a7f3d0", fontSize })),
    ...(showSal
      ? [
          hdrCell("Факт ЗП", { fillColor: "#bbf7d0", fontSize }),
          hdrCell("Прогн. ЗП", { fillColor: "#fef08a", fontSize }),
        ]
      : []),
  ];

  const topBody: TableCell[][] = [topGroupRow, topSubRow];

  dashboard.employeeRows.forEach((emp, idx) => {
    const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
    const fTot = toneColors(emp.totalFactTone);
    const fcTot = toneColors(emp.totalForecastTone);

    topBody.push([
      txtCell(emp.displayName, { bold: true, fillColor: bg, fontSize }),
      txtCell(
        `${SALARY_TIER_SHORT_LABELS[emp.salaryTier]} ${Math.round(emp.employmentRate * 100)}%${emp.isPartTime ? " · ПТ" : ""}`,
        { alignment: "center", fillColor: bg, fontSize }
      ),
      txtCell(String(emp.workingDays), {
        alignment: "center",
        fillColor: bg,
        fontSize,
      }),
      txtCell(fmtMoney(emp.totalPlanAmount), {
        alignment: "right",
        bold: true,
        fillColor: bg,
        fontSize,
      }),
      ...emp.categories.map((c) =>
        txtCell(fmtMoney(c.planAmount), {
          alignment: "right",
          fillColor: bg,
          fontSize,
        })
      ),
      txtCell(fmtPct1(emp.totalFactCompletionPercent), {
        alignment: "right",
        fillColor: fTot.fillColor ?? bg,
        color: fTot.color,
        bold: fTot.bold,
        fontSize,
      }),
      ...emp.categories.map((c) => {
        const tc = toneColors(c.factTone);
        return txtCell(fmtPct1(c.factCompletionPercent), {
          alignment: "right",
          fillColor: tc.fillColor ?? bg,
          color: tc.color,
          bold: tc.bold,
          fontSize,
        });
      }),
      txtCell(fmtPct1(emp.totalForecastCompletionPercent), {
        alignment: "right",
        fillColor: fcTot.fillColor ?? bg,
        color: fcTot.color,
        bold: fcTot.bold,
        fontSize,
      }),
      ...emp.categories.map((c) => {
        const tc = toneColors(c.forecastTone);
        return txtCell(fmtPct1(c.forecastCompletionPercent), {
          alignment: "right",
          fillColor: tc.fillColor ?? bg,
          color: tc.color,
          bold: tc.bold,
          fontSize,
        });
      }),
      ...(showSal
        ? [
            txtCell(fmtMoney(emp.factNetSalary), {
              alignment: "right",
              bold: true,
              fillColor: "#f0fdf4",
              fontSize,
            }),
            txtCell(fmtMoney(emp.forecastNetSalary), {
              alignment: "right",
              bold: true,
              fillColor: "#fefce8",
              fontSize,
            }),
          ]
        : []),
    ]);
  });

  // Підсумок «Магазин / План»
  const st = dashboard.storeRow;
  const stFTot = toneColors(st.totalFactTone);
  const stFcTot = toneColors(st.totalForecastTone);

  topBody.push([
    txtCell("Магазин (План)", {
      bold: true,
      fillColor: SUMMARY_BG,
      colSpan: 3,
      fontSize,
    }),
    {},
    {},
    txtCell(fmtMoney(st.totalPlanAmount), {
      alignment: "right",
      bold: true,
      fillColor: SUMMARY_BG,
      fontSize,
    }),
    ...st.categories.map((c) =>
      txtCell(fmtMoney(c.planAmount), {
        alignment: "right",
        bold: true,
        fillColor: SUMMARY_BG,
        fontSize,
      })
    ),
    txtCell(fmtPct1(st.totalFactCompletionPercent), {
      alignment: "right",
      fillColor: stFTot.fillColor ?? SUMMARY_BG,
      color: stFTot.color,
      bold: true,
      fontSize,
    }),
    ...st.categories.map((c) => {
      const tc = toneColors(c.factTone);
      return txtCell(fmtPct1(c.factCompletionPercent), {
        alignment: "right",
        fillColor: tc.fillColor ?? SUMMARY_BG,
        color: tc.color,
        bold: true,
        fontSize,
      });
    }),
    txtCell(fmtPct1(st.totalForecastCompletionPercent), {
      alignment: "right",
      fillColor: stFcTot.fillColor ?? SUMMARY_BG,
      color: stFcTot.color,
      bold: true,
      fontSize,
    }),
    ...st.categories.map((c) => {
      const tc = toneColors(c.forecastTone);
      return txtCell(fmtPct1(c.forecastCompletionPercent), {
        alignment: "right",
        fillColor: tc.fillColor ?? SUMMARY_BG,
        color: tc.color,
        bold: true,
        fontSize,
      });
    }),
    ...(showSal
      ? [
          txtCell(fmtMoney(st.dmFactNetSalary), {
            alignment: "right",
            bold: true,
            fillColor: "#bbf7d0",
            fontSize,
          }),
          txtCell(fmtMoney(st.dmForecastNetSalary), {
            alignment: "right",
            bold: true,
            fillColor: "#fef08a",
            fontSize,
          }),
        ]
      : []),
  ]);

  // Рядок планових часток
  const extraAfterPlan = planSpan * 2 + (showSal ? 2 : 0);
  topBody.push([
    txtCell("Планова частка, %", {
      bold: true,
      fillColor: HEADER_SOFT,
      colSpan: 3,
      fontSize,
    }),
    {},
    {},
    txtCell("100%", {
      alignment: "right",
      bold: true,
      fillColor: HEADER_SOFT,
      fontSize,
    }),
    ...st.categories.map((c) =>
      txtCell(fmtPct2(c.sharePercent), {
        alignment: "right",
        bold: true,
        fillColor: HEADER_SOFT,
        fontSize,
      })
    ),
    txtCell("", { colSpan: extraAfterPlan, fillColor: HEADER_SOFT, fontSize }),
    ...Array(extraAfterPlan - 1).fill({}),
  ]);

  const topWidths: Array<number | string> = [
    options.orientation === "landscape" ? 76 : 54,
    options.orientation === "landscape" ? 30 : 24,
    20,
    ...Array(planSpan * 3 + (showSal ? 2 : 0)).fill("*"),
  ];

  content.push({
    table: {
      headerRows: 2,
      widths: topWidths,
      body: topBody,
    },
    layout: COMPACT_TABLE_LAYOUT,
  });

  // Таблиця 2: Факт (УТ + Бопіс) та фактичні частки АСС і Послуг
  content.push(
    sectionTitle("Факт продажів (УТ та Бопіс, грн) і фактичні частки")
  );
  const rootIndexById = new Map(rootCats.map((c, idx) => [c.id, idx]));

  const factGroupRow: TableCell[] = [
    hdrCell("Продавець", { alignment: "left", fontSize }),
    hdrCell("Факт всього, грн", {
      colSpan: planSpan,
      fillColor: "#ede9fe",
      fontSize,
    }),
    ...Array(planSpan - 1).fill({}),
    ...(trackedCats.length > 0
      ? [
          hdrCell("Факт частка", {
            colSpan: trackedCats.length,
            fillColor: "#e0f2fe",
            fontSize,
          }),
          ...Array(trackedCats.length - 1).fill({}),
        ]
      : []),
    hdrCell("Факт УТ, грн", {
      colSpan: factCats.length,
      fillColor: "#dcfce7",
      fontSize,
    }),
    ...Array(Math.max(0, factCats.length - 1)).fill({}),
    hdrCell("Факт Бопіс, грн", {
      colSpan: factCats.length,
      fillColor: "#fef3c7",
      fontSize,
    }),
    ...Array(Math.max(0, factCats.length - 1)).fill({}),
  ];

  const factSubRow: TableCell[] = [
    hdrCell("ПІБ", { alignment: "left", fontSize }),
    hdrCell("Оборот", { fillColor: "#dbeafe", fontSize }),
    ...rootCats.map((c) => hdrCell(c.name, { fillColor: "#ede9fe", fontSize })),
    ...trackedCats.map((c) =>
      hdrCell(`Частка ${c.name}`, { fillColor: "#bae6fd", fontSize })
    ),
    ...factCats.map((c) => hdrCell(c.name, { fillColor: "#bbf7d0", fontSize })),
    ...factCats.map((c) => hdrCell(c.name, { fillColor: "#fde68a", fontSize })),
  ];

  const factBody: TableCell[][] = [factGroupRow, factSubRow];

  dashboard.employeeRows.forEach((emp, idx) => {
    const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
    factBody.push([
      txtCell(emp.displayName, { bold: true, fillColor: bg, fontSize }),
      txtCell(fmtMoney(emp.totalActualAmount), {
        alignment: "right",
        bold: true,
        fillColor: bg,
        fontSize,
      }),
      ...emp.categories.map((c) =>
        txtCell(fmtMoney(c.totalActualAmount), {
          alignment: "right",
          fillColor: bg,
          fontSize,
        })
      ),
      ...trackedCats.map((tc) => {
        const rIdx = rootIndexById.get(tc.id) ?? 0;
        const c = emp.categories[rIdx];
        const tone = c ? toneColors(c.actualShareTone) : { color: TEXT_MUTED };
        return txtCell(fmtPct2(c?.actualSharePercent), {
          alignment: "right",
          fillColor: tone.fillColor ?? bg,
          color: tone.color,
          bold: tone.bold,
          fontSize,
        });
      }),
      ...emp.factCategories.map((fc) =>
        txtCell(fmtMoney(fc.utAmount), {
          alignment: "right",
          fillColor: bg,
          fontSize,
        })
      ),
      ...emp.factCategories.map((fc) =>
        txtCell(fmtMoney(fc.bopisAmount), {
          alignment: "right",
          fillColor: bg,
          fontSize,
        })
      ),
    ]);
  });

  factBody.push([
    txtCell("Магазин", { bold: true, fillColor: "#fef9c3", fontSize }),
    txtCell(fmtMoney(st.totalActualAmount), {
      alignment: "right",
      bold: true,
      fillColor: "#fef9c3",
      fontSize,
    }),
    ...st.categories.map((c) =>
      txtCell(fmtMoney(c.totalActualAmount), {
        alignment: "right",
        bold: true,
        fillColor: "#fef9c3",
        fontSize,
      })
    ),
    ...trackedCats.map((tc) => {
      const rIdx = rootIndexById.get(tc.id) ?? 0;
      const c = st.categories[rIdx];
      const tone = c ? toneColors(c.actualShareTone) : { color: TEXT_MUTED };
      return txtCell(fmtPct2(c?.actualSharePercent), {
        alignment: "right",
        fillColor: tone.fillColor ?? "#fef9c3",
        color: tone.color,
        bold: true,
        fontSize,
      });
    }),
    ...st.factCategories.map((fc) =>
      txtCell(fmtMoney(fc.utAmount), {
        alignment: "right",
        bold: true,
        fillColor: "#fef9c3",
        fontSize,
      })
    ),
    ...st.factCategories.map((fc) =>
      txtCell(fmtMoney(fc.bopisAmount), {
        alignment: "right",
        bold: true,
        fillColor: "#fef9c3",
        fontSize,
      })
    ),
  ]);

  const factColCount =
    planSpan + trackedCats.length + factCats.length * 2;
  content.push({
    table: {
      headerRows: 2,
      widths: [
        options.orientation === "landscape" ? 76 : 54,
        ...Array(factColCount).fill("*"),
      ],
      body: factBody,
    },
    layout: COMPACT_TABLE_LAYOUT,
  });

  return {
    title: `Виконання плану — ${storeName} (${monthLabel})`,
    slug: `plan-${sanitizeSlug(storeName)}-${periodMonth}`,
    content,
  };
}

function buildStoreKpiContent(
  payload: Extract<RatingsPdfPayload, { kind: "store_kpi" }>,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const { storeName, periodMonth, sliceLabel, storeKpis, employeeMetrics, employeeRows } =
    payload;
  const monthLabel = formatPeriodMonthUk(periodMonth);
  const content: Content[] = [
    buildDocHeader(
      `Інші показники (KPI) — ${storeName}`,
      `${monthLabel} · ${sliceLabel}`,
      `Показників магазину: ${storeKpis.length}`,
      contentWidth
    ),
  ];

  if (storeKpis.length === 0) {
    content.push(emptyNotice("Немає активних KPI магазину."));
  } else {
    const body: TableCell[][] = [
      [
        hdrCell("Показник", { alignment: "left" }),
        hdrCell("Факт"),
        hdrCell("План"),
        hdrCell("Виконання %"),
        hdrCell("Динаміка"),
      ],
    ];
    storeKpis.forEach((row, idx) => {
      const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
      const tone = getPlanCompletionTone(row.completionPercent);
      const tc = toneColors(tone);
      body.push([
        txtCell(row.metric.name, { bold: true, fillColor: bg }),
        txtCell(
          row.actualValue !== null
            ? formatRatingValue(row.actualValue, row.metric.unit)
            : "—",
          { alignment: "right", bold: true, fillColor: bg }
        ),
        txtCell(
          row.targetValue !== null
            ? formatRatingValue(row.targetValue, row.metric.unit)
            : "—",
          { alignment: "right", fillColor: bg }
        ),
        txtCell(
          row.completionPercent !== null ? `${row.completionPercent}%` : "—",
          {
            alignment: "right",
            fillColor: tc.fillColor ?? bg,
            color: tc.color,
            bold: tc.bold,
          }
        ),
        txtCell(row.deltaText ?? "—", { alignment: "right", fillColor: bg }),
      ]);
    });

    content.push({
      table: {
        headerRows: 1,
        widths: ["*", 78, 78, 68, 68],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });
  }

  if (employeeMetrics.length > 0 && employeeRows.length > 0) {
    content.push(sectionTitle("KPI працівників магазину"));
    const body: TableCell[][] = [
      [
        hdrCell("Працівник", { alignment: "left" }),
        ...employeeMetrics.map((m) => hdrCell(m.name)),
      ],
      ...employeeRows.map((emp, idx) => {
        const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
        return [
          txtCell(emp.displayName, { bold: true, fillColor: bg }),
          ...employeeMetrics.map((m) => {
            const val = emp.kpiByMetricId[m.id];
            return txtCell(
              val !== null && val !== undefined
                ? formatRatingValue(val, m.unit)
                : "—",
              { alignment: "right", fillColor: bg }
            );
          }),
        ];
      }),
    ];
    content.push({
      table: {
        headerRows: 1,
        widths: [130, ...employeeMetrics.map(() => "*")],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });
  }

  return {
    title: `Показники KPI — ${storeName} (${monthLabel})`,
    slug: `kpi-${sanitizeSlug(storeName)}-${periodMonth}`,
    content,
  };
}

function buildStoreEmployeesContent(
  payload: Extract<RatingsPdfPayload, { kind: "store_employees" }>,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const { storeName, periodMonth, sliceLabel, sortLabel, employeeMetrics, rows } =
    payload;
  const monthLabel = formatPeriodMonthUk(periodMonth);
  const content: Content[] = [
    buildDocHeader(
      `Рейтинг працівників магазину — ${storeName}`,
      `${monthLabel} · ${sliceLabel}`,
      `Сортування: ${sortLabel} · Усього: ${rows.length}`,
      contentWidth
    ),
  ];

  if (rows.length === 0) {
    content.push(emptyNotice("Дані по працівниках відсутні."));
  } else {
    const body: TableCell[][] = [
      [
        hdrCell("#"),
        hdrCell("Працівник", { alignment: "left" }),
        hdrCell("План %"),
        hdrCell("NPS %"),
        hdrCell("Доля ПЛ %"),
        hdrCell("Проникнення %"),
        ...employeeMetrics.map((m) => hdrCell(m.name)),
      ],
    ];
    rows.forEach((row, idx) => {
      const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
      const pC = toneColors(row.planTone);
      const nC = passColors(row.npsComputed.npsPass);
      const lC = passColors(row.npsComputed.loyaltyPass);
      const rC = passColors(row.npsComputed.responsePass);
      body.push([
        txtCell(String(idx + 1), { alignment: "center", bold: true, fillColor: bg }),
        txtCell(
          row.positionName
            ? `${row.displayName} (${row.positionName})`
            : row.displayName,
          { bold: true, fillColor: bg }
        ),
        txtCell(fmtPct1(row.planPercent), {
          alignment: "right",
          fillColor: pC.fillColor ?? bg,
          color: pC.color,
          bold: pC.bold,
        }),
        txtCell(formatRatingValue(row.npsComputed.effectiveNpsPercent, "%"), {
          alignment: "right",
          fillColor: nC.fillColor ?? bg,
          color: nC.color,
          bold: nC.bold,
        }),
        txtCell(
          formatRatingValue(row.npsComputed.effectiveLoyaltySharePercent, "%"),
          {
            alignment: "right",
            fillColor: lC.fillColor ?? bg,
            color: lC.color,
            bold: lC.bold,
          }
        ),
        txtCell(
          formatRatingValue(
            row.npsComputed.effectiveResponseSharePercent,
            "%"
          ),
          {
            alignment: "right",
            fillColor: rC.fillColor ?? bg,
            color: rC.color,
            bold: rC.bold,
          }
        ),
        ...employeeMetrics.map((m) => {
          const val = row.kpiByMetricId[m.id];
          return txtCell(
            val !== null && val !== undefined
              ? formatRatingValue(val, m.unit)
              : "—",
            { alignment: "right", fillColor: bg }
          );
        }),
      ]);
    });

    content.push({
      table: {
        headerRows: 1,
        widths: [18, 125, "*", "*", "*", "*", ...employeeMetrics.map(() => "*")],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });
  }

  return {
    title: `Рейтинг працівників — ${storeName} (${monthLabel})`,
    slug: `reityng-pratsivnykiv-${sanitizeSlug(storeName)}-${periodMonth}`,
    content,
  };
}

function buildProgramPdfBlocks(params: {
  programs: RatingMotivationProgram[];
  logs: RatingMotivationProgramLog[];
  stores: RatingStoreRef[];
  employees: RatingEmployeeRef[];
  planCategories: RatingPlanCategory[];
  salaryTaxPercent: number;
  storeId?: string;
  storeDashboard?: ComputedStoreSalesDashboard | null;
  storeNpsEntry?: RatingNpsEntry;
  storeEmployeeNpsEntries?: RatingNpsEntry[];
  npsThresholds?: NpsThresholds;
}): Content[] {
  const {
    programs,
    logs,
    stores,
    employees,
    planCategories,
    salaryTaxPercent,
    storeId,
    storeDashboard,
    storeNpsEntry,
    storeEmployeeNpsEntries,
    npsThresholds,
  } = params;
  const blocks: Content[] = [];
  const storeNameById = new Map(stores.map((s) => [s.id, s.storeName]));
  const empById = new Map(employees.map((e) => [e.id, e]));

  for (const program of programs) {
    const programLogs = logs.filter(
      (l) => l.programId === program.id && (!storeId || l.storeId === storeId)
    );
    const periodText =
      program.startsAt || program.endsAt
        ? `${program.startsAt ? formatDateUk(program.startsAt) : "..."} – ${program.endsAt ? formatDateUk(program.endsAt) : "..."}`
        : formatPeriodMonthUk(program.periodMonth);
    const taxLabel =
      program.taxMode === "net"
        ? "після податків (чистими)"
        : `до податків (податок ${salaryTaxPercent}%)`;
    const scopeLabel =
      program.scope === "network"
        ? "Мережа"
        : (program.storeId ? storeNameById.get(program.storeId) : null) ??
          "Магазин";

    blocks.push(
      sectionTitle(
        `${program.title} — ${MOTIVATION_MECHANIC_LABELS[program.mechanicType]} (${scopeLabel})`
      )
    );
    blocks.push({
      text: `Період: ${periodText} · Премії: ${taxLabel}${program.description ? ` · ${program.description}` : ""}`,
      fontSize: 7.5,
      color: TEXT_MUTED,
      margin: [0, 0, 0, 4],
    });

    if (program.mechanicType === "per_unit") {
      const perUnitCfg = program.config as MotivationPerUnitConfig;
      // Збираємо всіх учасників із логами
      const participantKeys = new Map<
        string,
        { label: string; storeLabel: string; employeeId: string | null; stId: string | null }
      >();
      for (const l of programLogs) {
        if (l.quantity <= 0) continue;
        const key = l.employeeId ? `emp:${l.employeeId}` : `store:${l.storeId ?? ""}`;
        if (!participantKeys.has(key)) {
          const emp = l.employeeId ? empById.get(l.employeeId) : null;
          participantKeys.set(key, {
            label: emp
              ? emp.displayName
              : (l.storeId ? storeNameById.get(l.storeId) : null) ?? "Магазин",
            storeLabel:
              (l.storeId ? storeNameById.get(l.storeId) : null) ?? "—",
            employeeId: l.employeeId,
            stId: l.storeId,
          });
        }
      }

      if (participantKeys.size === 0) {
        blocks.push(emptyNotice("Продажів за цією мотивацією ще не внесено."));
      } else {
        const rows = Array.from(participantKeys.values())
          .map((p) => {
            const pLogs = programLogs.filter((l) =>
              p.employeeId
                ? l.employeeId === p.employeeId
                : l.employeeId === null && l.storeId === p.stId
            );
            const summary = computePerUnitParticipantSummary(perUnitCfg, pLogs);
            return { ...p, summary };
          })
          .sort((a, b) => b.summary.totalBonus - a.summary.totalBonus);

        const body: TableCell[][] = [
          [
            hdrCell("#"),
            hdrCell("Учасник", { alignment: "left" }),
            ...(storeId ? [] : [hdrCell("Магазин", { alignment: "left" })]),
            hdrCell("Продано шт."),
            hdrCell("Сума премії"),
            ...(program.taxMode === "gross" ? [hdrCell("Чистими (орієнт.)")] : []),
          ],
          ...rows.map((r, idx) => {
            const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
            return [
              txtCell(String(idx + 1), { alignment: "center", fillColor: bg }),
              txtCell(r.label, { bold: true, fillColor: bg }),
              ...(storeId ? [] : [txtCell(r.storeLabel, { fillColor: bg })]),
              txtCell(String(r.summary.totalUnits), {
                alignment: "right",
                fillColor: bg,
              }),
              txtCell(formatUahAmount(r.summary.totalBonus), {
                alignment: "right",
                bold: true,
                fillColor: TONE_GOOD_BG,
                color: TONE_GOOD_TEXT,
              }),
              ...(program.taxMode === "gross"
                ? [
                    txtCell(
                      formatUahAmount(
                        computeNetBonusEstimate(
                          r.summary.totalBonus,
                          program.taxMode,
                          salaryTaxPercent
                        )
                      ),
                      { alignment: "right", fillColor: bg }
                    ),
                  ]
                : []),
            ];
          }),
        ];

        blocks.push({
          table: {
            headerRows: 1,
            widths: [
              18,
              "*",
              ...(storeId ? [] : [110]),
              62,
              82,
              ...(program.taxMode === "gross" ? [82] : []),
            ],
            body,
          },
          layout: COMPACT_TABLE_LAYOUT,
          margin: [0, 0, 0, 6],
        });
      }
    } else if (program.mechanicType === "sales_target") {
      const targetCfg = program.config as MotivationSalesTargetConfig;
      const targetLogs = programLogs.filter((l) => l.quantity > 0);
      if (targetLogs.length === 0) {
        blocks.push(emptyNotice("Фактичних продажів за цією ціллю ще не внесено."));
      } else {
        const grouped = new Map<string, { label: string; logs: RatingMotivationProgramLog[] }>();
        for (const l of targetLogs) {
          const key = l.employeeId ?? `store:${l.storeId ?? ""}`;
          const emp = l.employeeId ? empById.get(l.employeeId) : null;
          const label = emp
            ? emp.displayName
            : (l.storeId ? storeNameById.get(l.storeId) : null) ?? "Магазин";
          const cur = grouped.get(key) ?? { label, logs: [] };
          cur.logs.push(l);
          grouped.set(key, cur);
        }
        const rows = Array.from(grouped.values()).map((g) => ({
          label: g.label,
          summary: computeSalesTargetParticipantSummary(targetCfg, g.logs),
        }));
        const body: TableCell[][] = [
          [
            hdrCell("#"),
            hdrCell("Учасник", { alignment: "left" }),
            hdrCell("Факт / Ціль"),
            hdrCell("Виконання %"),
            hdrCell("Статус"),
            hdrCell("Премія"),
          ],
          ...rows.map((r, idx) => {
            const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
            const ok = r.summary.achieved;
            return [
              txtCell(String(idx + 1), { alignment: "center", fillColor: bg }),
              txtCell(r.label, { bold: true, fillColor: bg }),
              txtCell(
                `${formatNumericUk(r.summary.currentValue)} / ${formatNumericUk(r.summary.targetValue)} ${targetCfg.unitLabel}`,
                { alignment: "right", fillColor: bg }
              ),
              txtCell(fmtPct1(r.summary.progressPercent), {
                alignment: "right",
                fillColor: ok ? TONE_GOOD_BG : bg,
                color: ok ? TONE_GOOD_TEXT : TEXT_BODY,
                bold: ok,
              }),
              txtCell(ok ? "Виконано" : "У процесі", {
                alignment: "center",
                fillColor: ok ? TONE_GOOD_BG : bg,
                color: ok ? TONE_GOOD_TEXT : TEXT_MUTED,
              }),
              txtCell(
                r.summary.earnedBonus > 0
                  ? formatUahAmount(r.summary.earnedBonus)
                  : (ok && targetCfg.rewardText ? targetCfg.rewardText : "—"),
                { alignment: "right", bold: ok, fillColor: bg }
              ),
            ];
          }),
        ];
        blocks.push({
          table: {
            headerRows: 1,
            widths: [18, "*", 96, 62, 68, 76],
            body,
          },
          layout: COMPACT_TABLE_LAYOUT,
          margin: [0, 0, 0, 6],
        });
      }
    } else if (program.mechanicType === "metric_race" && storeDashboard) {
      const mrCfg = program.config as MotivationMetricRaceConfig;
      const npsMap = new Map<string, ComputedNpsMetrics>();
      if (npsThresholds && storeEmployeeNpsEntries) {
        for (const e of storeEmployeeNpsEntries) {
          if (e.employeeId) {
            npsMap.set(e.employeeId, computeNpsMetrics(e, npsThresholds));
          }
        }
      }
      const manualLogByEmp = new Map<string, number>();
      for (const l of programLogs) {
        if (l.employeeId) manualLogByEmp.set(l.employeeId, l.quantity);
      }

      const participants = storeDashboard.employeeRows
        .filter((emp) => program.participantTiers.includes(emp.salaryTier))
        .map((emp) => {
          const nps = npsMap.get(emp.employeeId);
          let metricValue: number | null = null;
          if (mrCfg.metricSource === "plan_total") {
            metricValue = emp.totalFactCompletionPercent;
          } else if (mrCfg.metricSource === "sales_total") {
            metricValue = emp.hasActual ? emp.totalActualAmount : null;
          } else if (mrCfg.metricSource === "category_share" && mrCfg.categoryId) {
            metricValue =
              emp.categories.find((c) => c.categoryId === mrCfg.categoryId)
                ?.actualSharePercent ?? null;
          } else if (mrCfg.metricSource === "plan_category" && mrCfg.categoryId) {
            metricValue =
              emp.categories.find((c) => c.categoryId === mrCfg.categoryId)
                ?.factCompletionPercent ?? null;
          } else if (mrCfg.metricSource === "sales_category" && mrCfg.categoryId) {
            const c = emp.categories.find((x) => x.categoryId === mrCfg.categoryId);
            metricValue = c && c.hasActual ? c.totalActualAmount : null;
          } else if (mrCfg.metricSource === "nps_percent") {
            metricValue = nps?.effectiveNpsPercent ?? null;
          } else if (mrCfg.metricSource === "loyalty_share") {
            metricValue = nps?.effectiveLoyaltySharePercent ?? null;
          } else if (mrCfg.metricSource === "response_share") {
            metricValue = nps?.effectiveResponseSharePercent ?? null;
          } else if (mrCfg.metricSource === "manual") {
            metricValue = manualLogByEmp.has(emp.employeeId)
              ? (manualLogByEmp.get(emp.employeeId) ?? null)
              : null;
          }
          return {
            participantId: emp.employeeId,
            displayName: emp.displayName,
            tier: emp.salaryTier,
            metricValue,
          };
        });

      const result = computeMetricRaceStandings(mrCfg, participants);
      if (result.rows.length === 0) {
        blocks.push(
          emptyNotice("Поки немає даних для рейтингу в цьому конкурсі.")
        );
      } else {
        const body: TableCell[][] = [
          [
            hdrCell("Місце"),
            hdrCell("Учасник", { alignment: "left" }),
            hdrCell("Показник"),
            hdrCell("Приз / Статус"),
          ],
          ...result.rows.map((s, idx) => {
            const bg = s.isWinner
              ? TONE_GOOD_BG
              : idx % 2 === 1
                ? ZEBRA_BG
                : undefined;
            const formattedVal =
              s.metricValue !== null
                ? formatRatingValue(s.metricValue, result.unitLabel)
                : "—";
            const prizeLabel =
              s.rewardText ||
              (s.earnedBonus > 0
                ? formatUahAmount(s.earnedBonus)
                : s.isWinner
                  ? "У призах"
                  : "—");
            return [
              txtCell(s.rank ? `#${s.rank}` : "—", {
                alignment: "center",
                bold: true,
                fillColor: bg,
              }),
              txtCell(s.displayName, { bold: s.isWinner, fillColor: bg }),
              txtCell(formattedVal, {
                alignment: "right",
                bold: true,
                fillColor: bg,
              }),
              txtCell(prizeLabel, {
                alignment: "center",
                fillColor: bg,
                color: s.isWinner ? TONE_GOOD_TEXT : TEXT_MUTED,
                bold: s.isWinner,
              }),
            ];
          }),
        ];
        blocks.push({
          table: {
            headerRows: 1,
            widths: [38, "*", 84, 110],
            body,
          },
          layout: COMPACT_TABLE_LAYOUT,
          margin: [0, 0, 0, 6],
        });
      }
    } else if (program.mechanicType === "metric_race") {
      const mr = program.config as MotivationMetricRaceConfig;
      const prizeText = mr.prizes
        .map((p) =>
          p.rewardText
            ? `#${p.place}: ${p.rewardText}`
            : p.bonusAmount
              ? `#${p.place}: ${formatUahAmount(p.bonusAmount)}`
              : `#${p.place}`
        )
        .join(", ");
      blocks.push({
        text:
          mr.winMode === "threshold"
            ? `Конкурс із порогом ≥ ${mr.thresholdValue ?? "—"} ${mr.manualUnit || "%"}${mr.thresholdRewardText ? ` · ${mr.thresholdRewardText}` : ""}.`
            : `Конкурс за показником${prizeText ? ` · Призи: ${prizeText}` : ""}.`,
        fontSize: 8,
        color: TEXT_BODY,
        margin: [0, 0, 0, 6],
      });
    }

    void planCategories;
    void storeNpsEntry;
  }

  return blocks;
}

function buildMotivationBoardsPdfBlocks(
  boards: RatingMotivationBoard[],
  entriesByBoardId: Record<string, RatingMotivationEntry[]>,
  filterFn?: (
    board: RatingMotivationBoard,
    entry: RatingMotivationEntry
  ) => boolean
): Content[] {
  const blocks: Content[] = [];

  for (const board of boards) {
    const allEntries = entriesByBoardId[board.id] ?? [];
    const entries = filterFn
      ? allEntries.filter((e) => filterFn(board, e))
      : allEntries;
    if (entries.length === 0) continue;

    const cols = board.columns;
    const audienceLabel = MOTIVATION_AUDIENCE_LABELS[board.audience];
    blocks.push(sectionTitle(`${board.title} (${audienceLabel})`));
    const metaParts: string[] = [];
    if (board.prizeCutoffValue) {
      metaParts.push(`Поріг ТОП: ${board.prizeCutoffValue}`);
    }
    if (board.prizeRewardSummary) {
      metaParts.push(`Приз: ${board.prizeRewardSummary}`);
    }
    if (metaParts.length > 0) {
      blocks.push({
        text: metaParts.join(" · "),
        fontSize: 7.5,
        color: TEXT_MUTED,
        margin: [0, 0, 0, 4],
      });
    }

    const fontSize = cols.length >= 7 ? 6.8 : 7.4;
    const hasReward = entries.some((e) => e.rewardText.trim().length > 0);
    const body: TableCell[][] = [
      [
        hdrCell("Місце", { fontSize }),
        ...cols.map((c) =>
          hdrCell(c.label, {
            alignment: c.format === "text" ? "left" : "right",
            fontSize,
          })
        ),
        ...(hasReward ? [hdrCell("Приз", { alignment: "right", fontSize })] : []),
      ],
      ...entries.map((entry, idx) => {
        const bg = entry.isWinner
          ? TONE_GOOD_BG
          : idx % 2 === 1
            ? ZEBRA_BG
            : undefined;
        return [
          txtCell(
            entry.rankLabel ||
              (entry.rankPosition !== null ? `#${entry.rankPosition}` : "—"),
            {
              alignment: "center",
              bold: true,
              fillColor: bg,
              color: entry.isWinner ? TONE_GOOD_TEXT : TEXT_BODY,
              fontSize,
            }
          ),
          ...cols.map((c, cIdx) =>
            txtCell(entry.cells[c.key] ?? "—", {
              alignment: c.format === "text" ? "left" : "right",
              bold: c.isPrimary === true || cIdx === 0,
              fillColor: bg,
              color:
                entry.isWinner && c.isPrimary === true
                  ? TONE_GOOD_TEXT
                  : TEXT_BODY,
              fontSize,
            })
          ),
          ...(hasReward
            ? [
                txtCell(entry.rewardText || "—", {
                  alignment: "right",
                  bold: entry.isWinner,
                  fillColor: bg,
                  color: entry.isWinner ? TONE_GOOD_TEXT : TEXT_MUTED,
                  fontSize,
                }),
              ]
            : []),
        ];
      }),
    ];

    blocks.push({
      table: {
        headerRows: 1,
        widths: [
          34,
          ...cols.map(() => "*"),
          ...(hasReward ? [64] : []),
        ],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
      margin: [0, 0, 0, 6],
    });
  }

  return blocks;
}

function buildStoreMotivationsContent(
  payload: Extract<RatingsPdfPayload, { kind: "store_motivations" }>,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const { storeName, storeId, periodMonth, sliceLabel, employees } = payload;
  const monthLabel = formatPeriodMonthUk(periodMonth);
  const storeEmpIds = new Set(
    employees.filter((e) => e.storeId === storeId).map((e) => e.id)
  );
  const empNameById = new Map(employees.map((e) => [e.id, e.displayName]));

  const content: Content[] = [
    buildDocHeader(
      `Додаткові мотивації — ${storeName}`,
      `${monthLabel} · ${sliceLabel}`,
      `Програм: ${payload.programs.length} · Таблиць: ${payload.boards.length}`,
      contentWidth
    ),
  ];

  const programBlocks = buildProgramPdfBlocks({
    programs: payload.programs,
    logs: payload.logs,
    stores: payload.stores,
    employees: payload.employees,
    planCategories: payload.planCategories,
    salaryTaxPercent: payload.salaryTaxPercent,
    storeId,
    storeDashboard: payload.storeDashboard,
    storeNpsEntry: payload.storeNpsEntry,
    storeEmployeeNpsEntries: payload.storeEmployeeNpsEntries,
    npsThresholds: payload.npsThresholds,
  });

  const boardBlocks = buildMotivationBoardsPdfBlocks(
    payload.boards,
    payload.entriesByBoardId,
    (_board, entry) =>
      entry.storeId === storeId ||
      (entry.employeeId !== null && storeEmpIds.has(entry.employeeId))
  );

  content.push(...programBlocks, ...boardBlocks);

  if (payload.legacyMotivations.length > 0) {
    content.push(
      sectionTitle(`Інші мотивації (${payload.legacyMotivations.length})`)
    );
    const body: TableCell[][] = [
      [
        hdrCell("Мотивація", { alignment: "left" }),
        hdrCell("Отримувач", { alignment: "left" }),
        hdrCell("Прогрес", { alignment: "left" }),
        hdrCell("Винагорода", { alignment: "left" }),
        hdrCell("Статус"),
      ],
      ...payload.legacyMotivations.map((m, idx) => {
        const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
        return [
          txtCell(m.title, { bold: true, fillColor: bg }),
          txtCell(
            m.employeeId
              ? (empNameById.get(m.employeeId) ?? "Працівник")
              : "Магазин",
            { fillColor: bg }
          ),
          txtCell(m.progressText || "—", { fillColor: bg }),
          txtCell(m.rewardText || "—", { fillColor: bg }),
          txtCell(RATING_MOTIVATION_STATUS_LABELS[m.status] ?? m.status, {
            alignment: "center",
            fillColor: m.status === "achieved" ? TONE_GOOD_BG : bg,
            color: m.status === "achieved" ? TONE_GOOD_TEXT : TEXT_BODY,
          }),
        ];
      }),
    ];
    content.push({
      table: {
        headerRows: 1,
        widths: ["*", 95, 95, 95, 68],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });
  }

  if (
    programBlocks.length === 0 &&
    boardBlocks.length === 0 &&
    payload.legacyMotivations.length === 0
  ) {
    content.push(emptyNotice("За цей період додаткових мотивацій не знайдено."));
  }

  return {
    title: `Додаткові мотивації — ${storeName} (${monthLabel})`,
    slug: `motyvatsii-${sanitizeSlug(storeName)}-${periodMonth}`,
    content,
  };
}

function buildNetworkNpsContent(
  payload: Extract<RatingsPdfPayload, { kind: "network_nps" }>,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const { periodMonth, sliceLabel, thresholds, totalRow, regionRows, storeRows } =
    payload;
  const monthLabel = formatPeriodMonthUk(periodMonth);
  const content: Content[] = [
    buildDocHeader(
      "NPS та програма лояльності мережі",
      `${monthLabel} · ${sliceLabel}`,
      `Пороги: NPS ≥ ${thresholds.minNpsPercent}% · ПЛ ≥ ${thresholds.minLoyaltySharePercent}% · Відг. ≥ ${thresholds.minResponseSharePercent}%`,
      contentWidth
    ),
  ];

  // Зведення Protoria + регіони
  const summaryRows = [
    ...(totalRow ? [{ ...totalRow, isTotal: true }] : []),
    ...regionRows.map((r) => ({ ...r, isTotal: false })),
  ];
  if (summaryRows.length > 0) {
    content.push(sectionTitle("Підсумки по мережі та регіонах"));
    const body: TableCell[][] = [
      [
        hdrCell("Мережа / Регіон", { alignment: "left" }),
        hdrCell("NPS %"),
        hdrCell("Оцінки (9–10 / 7–8 / 0–6)"),
        hdrCell("Доля ПЛ %"),
        hdrCell("Чеки (ПЛ / Усі)"),
        hdrCell("Проникнення %"),
      ],
      ...summaryRows.map((r) => {
        const bg = r.isTotal ? SUMMARY_BG : undefined;
        const nC = passColors(r.computed.npsPass);
        const lC = passColors(r.computed.loyaltyPass);
        const rC = passColors(r.computed.responsePass);
        return [
          txtCell(r.entry.storeName, { bold: true, fillColor: bg }),
          txtCell(formatRatingValue(r.computed.effectiveNpsPercent, "%"), {
            alignment: "right",
            fillColor: nC.fillColor ?? bg,
            color: nC.color,
            bold: true,
          }),
          txtCell(
            r.computed.totalResponses !== null
              ? `${r.entry.promotersCount ?? 0} / ${r.entry.passivesCount ?? 0} / ${r.entry.detractorsCount ?? 0}`
              : "—",
            { alignment: "center", fillColor: bg }
          ),
          txtCell(
            formatRatingValue(r.computed.effectiveLoyaltySharePercent, "%"),
            {
              alignment: "right",
              fillColor: lC.fillColor ?? bg,
              color: lC.color,
              bold: true,
            }
          ),
          txtCell(
            r.entry.loyaltyChecks !== null || r.entry.totalChecks !== null
              ? `${r.entry.loyaltyChecks ?? "—"} / ${r.entry.totalChecks ?? "—"}`
              : "—",
            { alignment: "center", fillColor: bg }
          ),
          txtCell(
            formatRatingValue(r.computed.effectiveResponseSharePercent, "%"),
            {
              alignment: "right",
              fillColor: rC.fillColor ?? bg,
              color: rC.color,
              bold: true,
            }
          ),
        ];
      }),
    ];
    content.push({
      table: {
        headerRows: 1,
        widths: ["*", 60, 105, 65, 95, 72],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });
  }

  if (storeRows.length > 0) {
    content.push(sectionTitle(`Магазини мережі (${storeRows.length})`));
    const body: TableCell[][] = [
      [
        hdrCell("#"),
        hdrCell("Магазин", { alignment: "left" }),
        hdrCell("Регіон", { alignment: "left" }),
        hdrCell("NPS %"),
        hdrCell("9–10 / 7–8 / 0–6"),
        hdrCell("Доля ПЛ %"),
        hdrCell("Проникнення %"),
      ],
      ...storeRows.map((r, idx) => {
        const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
        const nC = passColors(r.computed.npsPass);
        const lC = passColors(r.computed.loyaltyPass);
        const rC = passColors(r.computed.responsePass);
        return [
          txtCell(String(idx + 1), { alignment: "center", fillColor: bg }),
          txtCell(r.entry.storeName, { bold: true, fillColor: bg }),
          txtCell(r.entry.regionName || "—", {
            color: TEXT_MUTED,
            fillColor: bg,
          }),
          txtCell(formatRatingValue(r.computed.effectiveNpsPercent, "%"), {
            alignment: "right",
            fillColor: nC.fillColor ?? bg,
            color: nC.color,
            bold: nC.bold,
          }),
          txtCell(
            r.computed.totalResponses !== null
              ? `${r.entry.promotersCount ?? 0} / ${r.entry.passivesCount ?? 0} / ${r.entry.detractorsCount ?? 0}`
              : "—",
            { alignment: "center", fillColor: bg }
          ),
          txtCell(
            formatRatingValue(r.computed.effectiveLoyaltySharePercent, "%"),
            {
              alignment: "right",
              fillColor: lC.fillColor ?? bg,
              color: lC.color,
              bold: lC.bold,
            }
          ),
          txtCell(
            formatRatingValue(r.computed.effectiveResponseSharePercent, "%"),
            {
              alignment: "right",
              fillColor: rC.fillColor ?? bg,
              color: rC.color,
              bold: rC.bold,
            }
          ),
        ];
      }),
    ];
    content.push({
      table: {
        headerRows: 1,
        widths: [18, "*", 110, 56, 84, 62, 66],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });
  } else {
    content.push(emptyNotice("Дані NPS мережі за цей період ще не завантажено."));
  }

  return {
    title: `NPS та ПЛ мережі (${monthLabel})`,
    slug: `nps-merezhi-${periodMonth}`,
    content,
  };
}

function buildNetworkPlanContent(
  payload: Extract<RatingsPdfPayload, { kind: "network_plan" }>,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const { periodMonth, sliceLabel, sharesLabel, categorySummaries, storeRows } =
    payload;
  const monthLabel = formatPeriodMonthUk(periodMonth);
  const content: Content[] = [
    buildDocHeader(
      "Виконання плану продажів мережі",
      `${monthLabel} · ${sliceLabel}${sharesLabel ? ` · Частки: ${sharesLabel}` : ""}`,
      `Магазинів із планом: ${payload.storesWithPlan} з ${payload.totalConnectedStores}`,
      contentWidth
    ),
  ];

  // Зведення по категоріях мережі
  const totTone = toneColors(payload.totalTone);
  const sumBody: TableCell[][] = [
    [
      hdrCell("Категорія", { alignment: "left" }),
      hdrCell("Частка %"),
      hdrCell("План, грн"),
      hdrCell("Факт, грн"),
      hdrCell("Виконання %"),
    ],
    [
      txtCell("Усього по підключених магазинах (Оборот)", {
        bold: true,
        fillColor: SUMMARY_BG,
      }),
      txtCell("100%", { alignment: "right", bold: true, fillColor: SUMMARY_BG }),
      txtCell(fmtMoney(payload.totalPlan), {
        alignment: "right",
        bold: true,
        fillColor: SUMMARY_BG,
      }),
      txtCell(fmtMoney(payload.totalActual), {
        alignment: "right",
        bold: true,
        fillColor: SUMMARY_BG,
      }),
      txtCell(fmtPct1(payload.totalPercent), {
        alignment: "right",
        fillColor: totTone.fillColor ?? SUMMARY_BG,
        color: totTone.color,
        bold: true,
      }),
    ],
    ...categorySummaries.map((c, idx) => {
      const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
      const tc = toneColors(c.tone);
      return [
        txtCell(c.name, { bold: true, fillColor: bg }),
        txtCell(fmtPct2(c.sharePercent), { alignment: "right", fillColor: bg }),
        txtCell(fmtMoney(c.plan), { alignment: "right", fillColor: bg }),
        txtCell(fmtMoney(c.actual), { alignment: "right", fillColor: bg }),
        txtCell(fmtPct1(c.percent), {
          alignment: "right",
          fillColor: tc.fillColor ?? bg,
          color: tc.color,
          bold: tc.bold,
        }),
      ];
    }),
  ];

  content.push(sectionTitle("Зведення по мережі"));
  content.push({
    table: {
      headerRows: 1,
      widths: ["*", 62, 95, 95, 72],
      body: sumBody,
    },
    layout: COMPACT_TABLE_LAYOUT,
  });

  if (storeRows.length > 0) {
    content.push(sectionTitle(`Деталізація по магазинах (${storeRows.length})`));
    const body: TableCell[][] = [
      [
        hdrCell("#"),
        hdrCell("Магазин", { alignment: "left" }),
        hdrCell("Оборот (Факт / План)"),
        hdrCell("Оборот %"),
        ...categorySummaries.map((c) => hdrCell(c.name)),
      ],
      ...storeRows.map((s, idx) => {
        const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
        const tC = toneColors(s.totalTone);
        return [
          txtCell(String(idx + 1), { alignment: "center", fillColor: bg }),
          txtCell(s.storeName, { bold: true, fillColor: bg }),
          txtCell(`${fmtMoney(s.totalActual)} / ${fmtMoney(s.totalPlan)}`, {
            alignment: "right",
            fillColor: bg,
          }),
          txtCell(fmtPct1(s.totalPercent), {
            alignment: "right",
            fillColor: tC.fillColor ?? bg,
            color: tC.color,
            bold: tC.bold,
          }),
          ...categorySummaries.map((catDef) => {
            const c = s.categories.find(
              (x) => x.categoryId === catDef.categoryId
            );
            const tc = c ? toneColors(c.tone) : { color: TEXT_MUTED };
            return txtCell(
              c && c.percent !== null
                ? `${fmtPct1(c.percent)}\n${fmtMoney(c.actual)} / ${fmtMoney(c.plan)}`
                : "—",
              {
                alignment: "right",
                fillColor: tc.fillColor ?? bg,
                color: tc.color,
                bold: tc.bold,
                fontSize: 7,
              }
            );
          }),
        ];
      }),
    ];
    content.push({
      table: {
        headerRows: 1,
        widths: [18, 125, 110, 56, ...categorySummaries.map(() => "*")],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });
  }

  return {
    title: `Виконання плану мережі (${monthLabel})`,
    slug: `plan-merezhi-${periodMonth}`,
    content,
  };
}

function buildNetworkKpiContent(
  payload: Extract<RatingsPdfPayload, { kind: "network_kpi" }>,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const { periodMonth, sliceLabel, items, storeMatrix } = payload;
  const monthLabel = formatPeriodMonthUk(periodMonth);
  const content: Content[] = [
    buildDocHeader(
      "Інші показники (KPI) мережі",
      `${monthLabel} · ${sliceLabel}`,
      `Показників: ${items.length}`,
      contentWidth
    ),
  ];

  if (items.length === 0) {
    content.push(emptyNotice("Немає активних KPI."));
  } else {
    content.push(sectionTitle("Зведення по показниках"));
    const body: TableCell[][] = [
      [
        hdrCell("Показник", { alignment: "left" }),
        hdrCell("Тип"),
        hdrCell("Значення"),
        hdrCell("План"),
        hdrCell("Виконання %"),
        hdrCell("Заповнено"),
        hdrCell("Лідер", { alignment: "left" }),
      ],
      ...items.map((item, idx) => {
        const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
        return [
          txtCell(item.metric.name, { bold: true, fillColor: bg }),
          txtCell(item.isAverageMetric ? "Середнє" : "Сума", {
            alignment: "center",
            color: TEXT_MUTED,
            fillColor: bg,
          }),
          txtCell(
            item.headlineValue !== null
              ? formatRatingValue(item.headlineValue, item.metric.unit)
              : "—",
            { alignment: "right", bold: true, fillColor: bg }
          ),
          txtCell(
            item.targetValue !== null
              ? formatRatingValue(item.targetValue, item.metric.unit)
              : "—",
            { alignment: "right", fillColor: bg }
          ),
          txtCell(
            item.completionPercent !== null ? `${item.completionPercent}%` : "—",
            { alignment: "right", fillColor: bg }
          ),
          txtCell(`${item.storesCount}/${item.totalStores}`, {
            alignment: "center",
            fillColor: bg,
          }),
          txtCell(
            item.leader
              ? `${item.leader.storeName} (${formatRatingValue(item.leader.value, item.metric.unit)})`
              : "—",
            { fillColor: bg }
          ),
        ];
      }),
    ];
    content.push({
      table: {
        headerRows: 1,
        widths: ["*", 52, 68, 68, 56, 48, 125],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });

    if (storeMatrix.length > 0) {
      content.push(sectionTitle("Деталізація KPI по магазинах"));
      const mBody: TableCell[][] = [
        [
          hdrCell("Магазин", { alignment: "left" }),
          ...items.map((i) => hdrCell(i.metric.name)),
        ],
        ...storeMatrix.map((st, idx) => {
          const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
          return [
            txtCell(st.storeName, { bold: true, fillColor: bg }),
            ...items.map((i) => {
              const v = st.valuesByMetricId[i.metric.id];
              return txtCell(
                v !== null && v !== undefined
                  ? formatRatingValue(v, i.metric.unit)
                  : "—",
                { alignment: "right", fillColor: bg }
              );
            }),
          ];
        }),
      ];
      content.push({
        table: {
          headerRows: 1,
          widths: [130, ...items.map(() => "*")],
          body: mBody,
        },
        layout: COMPACT_TABLE_LAYOUT,
      });
    }
  }

  return {
    title: `Показники KPI мережі (${monthLabel})`,
    slug: `kpi-merezhi-${periodMonth}`,
    content,
  };
}

function buildNetworkStoresContent(
  payload: Extract<RatingsPdfPayload, { kind: "network_stores" }>,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const {
    periodMonth,
    sliceLabel,
    filterLabel,
    sortLabel,
    planCategories,
    storeMetrics,
    rows,
  } = payload;
  const monthLabel = formatPeriodMonthUk(periodMonth);
  const fontSize = planCategories.length + storeMetrics.length >= 6 ? 6.6 : 7.2;

  const content: Content[] = [
    buildDocHeader(
      "Рейтинг магазинів мережі",
      `${monthLabel} · ${sliceLabel} · Фільтр: ${filterLabel}`,
      `Сортування: ${sortLabel} · Рядків: ${rows.length}`,
      contentWidth
    ),
  ];

  if (rows.length === 0) {
    content.push(emptyNotice("Немає даних для відображення рейтингу магазинів."));
  } else {
    const body: TableCell[][] = [
      [
        hdrCell("#", { fontSize }),
        hdrCell("Магазин", { alignment: "left", fontSize }),
        hdrCell("Заг. рейтинг", { fontSize }),
        hdrCell("План (Оборот)", { fontSize }),
        ...planCategories.map((c) => hdrCell(c.name, { fontSize })),
        hdrCell("NPS %", { fontSize }),
        hdrCell("ПЛ %", { fontSize }),
        hdrCell("Відг. %", { fontSize }),
        ...storeMetrics.map((m) => hdrCell(m.name, { fontSize })),
      ],
      ...rows.map((r, idx) => {
        const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
        const ovC = toneColors(r.overallTone);
        const plC = toneColors(r.planTone);
        const nC = passColors(r.npsComputed.npsPass);
        const lC = passColors(r.npsComputed.loyaltyPass);
        const respC = passColors(r.npsComputed.responsePass);
        return [
          txtCell(String(idx + 1), {
            alignment: "center",
            bold: true,
            fillColor: bg,
            fontSize,
          }),
          txtCell(
            r.regionName ? `${r.storeName}\n${r.regionName}` : r.storeName,
            { bold: true, fillColor: bg, fontSize }
          ),
          txtCell(fmtPct1(r.overallScore), {
            alignment: "right",
            fillColor: ovC.fillColor ?? bg,
            color: ovC.color,
            bold: ovC.bold,
            fontSize,
          }),
          txtCell(
            r.planPercent !== null
              ? `${fmtPct1(r.planPercent)}\n${fmtMoney(r.planActual)} / ${fmtMoney(r.planTarget)}`
              : "—",
            {
              alignment: "right",
              fillColor: plC.fillColor ?? bg,
              color: plC.color,
              bold: plC.bold,
              fontSize: fontSize - 0.3,
            }
          ),
          ...planCategories.map((cat) => {
            const c = r.planCategories.find((x) => x.categoryId === cat.id);
            const tc = c ? toneColors(c.tone) : { color: TEXT_MUTED };
            return txtCell(
              c && c.percent !== null
                ? `${fmtPct1(c.percent)}\n${fmtMoney(c.actual)} / ${fmtMoney(c.plan)}`
                : "—",
              {
                alignment: "right",
                fillColor: tc.fillColor ?? bg,
                color: tc.color,
                bold: tc.bold,
                fontSize: fontSize - 0.4,
              }
            );
          }),
          txtCell(formatRatingValue(r.npsComputed.effectiveNpsPercent, "%"), {
            alignment: "right",
            fillColor: nC.fillColor ?? bg,
            color: nC.color,
            bold: nC.bold,
            fontSize,
          }),
          txtCell(
            formatRatingValue(r.npsComputed.effectiveLoyaltySharePercent, "%"),
            {
              alignment: "right",
              fillColor: lC.fillColor ?? bg,
              color: lC.color,
              bold: lC.bold,
              fontSize,
            }
          ),
          txtCell(
            formatRatingValue(
              r.npsComputed.effectiveResponseSharePercent,
              "%"
            ),
            {
              alignment: "right",
              fillColor: respC.fillColor ?? bg,
              color: respC.color,
              bold: respC.bold,
              fontSize,
            }
          ),
          ...storeMetrics.map((m) => {
            const v = r.kpiByMetricId[m.id];
            return txtCell(
              v !== null && v !== undefined
                ? formatRatingValue(v, m.unit)
                : "—",
              { alignment: "right", fillColor: bg, fontSize }
            );
          }),
        ];
      }),
    ];

    const dynCount = 5 + planCategories.length + storeMetrics.length;
    content.push({
      table: {
        headerRows: 1,
        widths: [16, 105, ...Array(dynCount).fill("*")],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });
  }

  return {
    title: `Рейтинг магазинів мережі (${monthLabel})`,
    slug: `reityng-magazyniv-${periodMonth}`,
    content,
  };
}

function buildNetworkEmployeesContent(
  payload: Extract<RatingsPdfPayload, { kind: "network_employees" }>,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const { periodMonth, sliceLabel, sortLabel, employeeMetrics, rows } = payload;
  const monthLabel = formatPeriodMonthUk(periodMonth);
  const content: Content[] = [
    buildDocHeader(
      "Рейтинг працівників усієї мережі",
      `${monthLabel} · ${sliceLabel}`,
      `Сортування: ${sortLabel} · Працівників: ${rows.length}`,
      contentWidth
    ),
  ];

  if (rows.length === 0) {
    content.push(emptyNotice("Показники працівників по мережі ще не внесено."));
  } else {
    const body: TableCell[][] = [
      [
        hdrCell("#"),
        hdrCell("Працівник", { alignment: "left" }),
        hdrCell("Магазин", { alignment: "left" }),
        hdrCell("План %"),
        hdrCell("NPS %"),
        hdrCell("Доля ПЛ %"),
        hdrCell("Проникнення %"),
        ...employeeMetrics.map((m) => hdrCell(m.name)),
      ],
      ...rows.map((r, idx) => {
        const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
        const pC = toneColors(r.planTone);
        const nC = passColors(r.npsComputed.npsPass);
        const lC = passColors(r.npsComputed.loyaltyPass);
        const respC = passColors(r.npsComputed.responsePass);
        return [
          txtCell(String(idx + 1), { alignment: "center", bold: true, fillColor: bg }),
          txtCell(
            r.positionName ? `${r.displayName} (${r.positionName})` : r.displayName,
            { bold: true, fillColor: bg }
          ),
          txtCell(r.storeName, { color: TEXT_MUTED, fillColor: bg }),
          txtCell(fmtPct1(r.planPercent), {
            alignment: "right",
            fillColor: pC.fillColor ?? bg,
            color: pC.color,
            bold: pC.bold,
          }),
          txtCell(formatRatingValue(r.npsComputed.effectiveNpsPercent, "%"), {
            alignment: "right",
            fillColor: nC.fillColor ?? bg,
            color: nC.color,
            bold: nC.bold,
          }),
          txtCell(
            formatRatingValue(r.npsComputed.effectiveLoyaltySharePercent, "%"),
            {
              alignment: "right",
              fillColor: lC.fillColor ?? bg,
              color: lC.color,
              bold: lC.bold,
            }
          ),
          txtCell(
            formatRatingValue(
              r.npsComputed.effectiveResponseSharePercent,
              "%"
            ),
            {
              alignment: "right",
              fillColor: respC.fillColor ?? bg,
              color: respC.color,
              bold: respC.bold,
            }
          ),
          ...employeeMetrics.map((m) => {
            const v = r.kpiByMetricId[m.id];
            return txtCell(
              v !== null && v !== undefined
                ? formatRatingValue(v, m.unit)
                : "—",
              { alignment: "right", fillColor: bg }
            );
          }),
        ];
      }),
    ];

    content.push({
      table: {
        headerRows: 1,
        widths: [18, 120, 100, "*", "*", "*", "*", ...employeeMetrics.map(() => "*")],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });
  }

  return {
    title: `Рейтинг працівників мережі (${monthLabel})`,
    slug: `reityng-pratsivnykiv-merezhi-${periodMonth}`,
    content,
  };
}

function buildNetworkMotivationsContent(
  payload: Extract<RatingsPdfPayload, { kind: "network_motivations" }>,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const { periodMonth, sliceLabel } = payload;
  const monthLabel = formatPeriodMonthUk(periodMonth);
  const content: Content[] = [
    buildDocHeader(
      "Додаткові мотивації мережі",
      `${monthLabel} · ${sliceLabel}`,
      `Програм: ${payload.programs.length} · Таблиць: ${payload.boards.length}`,
      contentWidth
    ),
  ];

  const programBlocks = buildProgramPdfBlocks({
    programs: payload.programs,
    logs: payload.logs,
    stores: payload.stores,
    employees: payload.employees,
    planCategories: payload.planCategories,
    salaryTaxPercent: payload.salaryTaxPercent,
  });
  const boardBlocks = buildMotivationBoardsPdfBlocks(
    payload.boards,
    payload.entriesByBoardId
  );

  content.push(...programBlocks, ...boardBlocks);
  if (programBlocks.length === 0 && boardBlocks.length === 0) {
    content.push(
      emptyNotice("Мережевих мотивацій за цей період ще не додано.")
    );
  }

  return {
    title: `Додаткові мотивації мережі (${monthLabel})`,
    slug: `motyvatsii-merezhi-${periodMonth}`,
    content,
  };
}

function buildHistorySummaryContent(
  payload: Extract<RatingsPdfPayload, { kind: "history_summary" }>,
  contentWidth: number
): { title: string; slug: string; content: Content[] } {
  const { scopeLabel, metrics, rows } = payload;
  const content: Content[] = [
    buildDocHeader(
      `Історія показників по місяцях — ${scopeLabel}`,
      "Підсумкові значення по кожному звітному місяцю",
      `Місяців: ${rows.length}`,
      contentWidth
    ),
  ];

  if (rows.length === 0) {
    content.push(emptyNotice("Історія показників поки порожня."));
  } else {
    const body: TableCell[][] = [
      [
        hdrCell("Місяць", { alignment: "left" }),
        hdrCell("Статус"),
        hdrCell("План %"),
        hdrCell("Факт / План"),
        hdrCell("NPS %"),
        hdrCell("Доля ПЛ %"),
        hdrCell("Проникнення %"),
        ...metrics.map((m) => hdrCell(m.name)),
        hdrCell("Мотивації"),
      ],
      ...rows.map((r, idx) => {
        const bg = idx % 2 === 1 ? ZEBRA_BG : undefined;
        const pC = toneColors(r.planTone);
        const nC = passColors(r.npsComputed.npsPass);
        const lC = passColors(r.npsComputed.loyaltyPass);
        const respC = passColors(r.npsComputed.responsePass);
        return [
          txtCell(formatPeriodMonthUk(r.periodMonth), { bold: true, fillColor: bg }),
          txtCell(r.isClosed ? "Архів" : (r.snapshotLabel ?? "Поточний"), {
            alignment: "center",
            color: r.isClosed ? TONE_GOOD_TEXT : TEXT_MUTED,
            fillColor: bg,
          }),
          txtCell(fmtPct1(r.planPercent), {
            alignment: "right",
            fillColor: pC.fillColor ?? bg,
            color: pC.color,
            bold: pC.bold,
          }),
          txtCell(
            r.planTarget !== null
              ? `${fmtMoney(r.planActual)} / ${fmtMoney(r.planTarget)}`
              : "—",
            { alignment: "right", fillColor: bg }
          ),
          txtCell(formatRatingValue(r.npsComputed.effectiveNpsPercent, "%"), {
            alignment: "right",
            fillColor: nC.fillColor ?? bg,
            color: nC.color,
            bold: nC.bold,
          }),
          txtCell(
            formatRatingValue(r.npsComputed.effectiveLoyaltySharePercent, "%"),
            {
              alignment: "right",
              fillColor: lC.fillColor ?? bg,
              color: lC.color,
              bold: lC.bold,
            }
          ),
          txtCell(
            formatRatingValue(
              r.npsComputed.effectiveResponseSharePercent,
              "%"
            ),
            {
              alignment: "right",
              fillColor: respC.fillColor ?? bg,
              color: respC.color,
              bold: respC.bold,
            }
          ),
          ...metrics.map((m) => {
            const v = r.kpiByMetricId[m.id];
            return txtCell(
              v !== null && v !== undefined
                ? formatRatingValue(v, m.unit)
                : "—",
              { alignment: "right", fillColor: bg }
            );
          }),
          txtCell(r.motivationsSummary ?? "—", {
            alignment: "center",
            fillColor: bg,
          }),
        ];
      }),
    ];

    content.push({
      table: {
        headerRows: 1,
        widths: [
          72,
          56,
          48,
          96,
          48,
          52,
          56,
          ...metrics.map(() => "*"),
          62,
        ],
        body,
      },
      layout: COMPACT_TABLE_LAYOUT,
    });
  }

  return {
    title: `Історія показників — ${scopeLabel}`,
    slug: `istoriia-${sanitizeSlug(scopeLabel)}`,
    content,
  };
}

/* ============================================================================
 * A5 2-up і головна функція генерації PDF
 * ============================================================================ */

async function imposeA5TwoUpOnA4(
  a4Bytes: Uint8Array,
  orientation: RatingsPdfOrientation,
  docTitle: string
): Promise<Blob> {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const srcDoc = await PDFDocument.load(a4Bytes);
  const outDoc = await PDFDocument.create();
  outDoc.setTitle(docTitle);
  outDoc.setAuthor("SES-helper");

  const srcPages = srcDoc.getPages();

  for (let i = 0; i < srcPages.length; i += 1) {
    const [embedded] = await outDoc.embedPages([srcPages[i]]);

    if (orientation === "landscape") {
      // Дві альбомні A5-копії одна під одною на книжковому A4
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
      // Дві книжкові A5-копії поруч на альбомному A4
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

export async function generateRatingsSectionPdf(
  payload: RatingsPdfPayload,
  rawOptions?: Partial<RatingsPdfOptions>
): Promise<GeneratedRatingsPdf> {
  const options: RatingsPdfOptions = {
    ...DEFAULT_RATINGS_PDF_OPTIONS,
    orientation: getDefaultOrientationForRatingsPdf(payload.kind),
    ...rawOptions,
  };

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
  const marginX = isLandscape ? 20 : 22;
  const marginTop = 18;
  const marginBottom = 22;
  const pageWidth = isLandscape ? A4_LANDSCAPE_WIDTH : A4_PORTRAIT_WIDTH;
  const contentWidth = pageWidth - marginX * 2;

  let built: { title: string; slug: string; content: Content[] };
  switch (payload.kind) {
    case "store_nps":
      built = buildStoreNpsContent(payload, contentWidth);
      break;
    case "store_plan":
      built = buildStorePlanContent(payload, options, contentWidth);
      break;
    case "store_kpi":
      built = buildStoreKpiContent(payload, contentWidth);
      break;
    case "store_employees":
      built = buildStoreEmployeesContent(payload, contentWidth);
      break;
    case "store_motivations":
      built = buildStoreMotivationsContent(payload, contentWidth);
      break;
    case "network_nps":
      built = buildNetworkNpsContent(payload, contentWidth);
      break;
    case "network_plan":
      built = buildNetworkPlanContent(payload, contentWidth);
      break;
    case "network_kpi":
      built = buildNetworkKpiContent(payload, contentWidth);
      break;
    case "network_stores":
      built = buildNetworkStoresContent(payload, contentWidth);
      break;
    case "network_employees":
      built = buildNetworkEmployeesContent(payload, contentWidth);
      break;
    case "network_motivations":
      built = buildNetworkMotivationsContent(payload, contentWidth);
      break;
    case "history_summary":
      built = buildHistorySummaryContent(payload, contentWidth);
      break;
  }

  const docDefinition: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: options.orientation,
    pageMargins: [marginX, marginTop, marginX, marginBottom],
    info: {
      title: built.title,
      author: "SES-helper",
      subject: "Звіт показників SES-helper",
    },
    defaultStyle: {
      font: "Roboto",
      fontSize: 7.8,
      color: TEXT_BODY,
    },
    footer: (currentPage, pageCount) => ({
      columns: [
        {
          text: `${built.title} · SES-helper`,
          fontSize: 7,
          color: TEXT_SUBTLE,
          width: "*",
        },
        {
          text: `Сторінка ${currentPage} з ${pageCount}`,
          fontSize: 7,
          color: TEXT_SUBTLE,
          alignment: "right",
          width: "auto",
        },
      ],
      margin: [marginX, 4, marginX, 0],
    }),
    content: built.content,
  };

  const fileName = `${built.slug}-${options.format}-${options.orientation}.pdf`;

  if (options.format === "a5") {
    const a4Bytes = await pdfMake.createPdf(docDefinition).getBuffer();
    const blob = await imposeA5TwoUpOnA4(
      a4Bytes,
      options.orientation,
      built.title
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
