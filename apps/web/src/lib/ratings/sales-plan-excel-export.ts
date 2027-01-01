import type { Buffer as ExcelBuffer, Cell, Workbook, Worksheet } from "exceljs";
import {
  SALARY_TIER_SHORT_LABELS,
  formatPeriodMonthUk,
  isTrackedActualShareCategory,
  resolveCategoryBonusRate,
  type ComputedStoreSalesDashboard,
  type PlanCompletionTone,
  type SalaryConfig,
} from "@ses-helper/shared";

export interface StoreSalesExcelExportInput {
  storeName: string;
  snapshotLabel?: string;
  dashboard: ComputedStoreSalesDashboard;
  salaryConfig: SalaryConfig;
}

export interface GeneratedStoreSalesExcel {
  blob: Blob;
  fileName: string;
  sizeBytes: number;
}

function colLetter(colNumber: number): string {
  let n = colNumber;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function cellRef(colNumber: number, rowNumber: number): string {
  return `${colLetter(colNumber)}${rowNumber}`;
}

function absRef(colNumber: number, rowNumber: number): string {
  return `$${colLetter(colNumber)}$${rowNumber}`;
}

const THIN_BORDER = {
  top: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
  left: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
  right: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
};

const SUMMARY_BORDER = {
  top: { style: "medium" as const, color: { argb: "FF64748B" } },
  left: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
  bottom: { style: "medium" as const, color: { argb: "FF64748B" } },
  right: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
};

const FONT_BASE = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
const FONT_BOLD = {
  name: "Calibri",
  size: 10,
  bold: true,
  color: { argb: "FF0F172A" },
};
const FONT_HEADER = {
  name: "Calibri",
  size: 9.5,
  bold: true,
  color: { argb: "FF0F172A" },
};
const FONT_BANNER = {
  name: "Calibri",
  size: 11,
  bold: true,
  color: { argb: "FFFFFFFF" },
};

function solidFill(argb: string) {
  return {
    type: "pattern" as const,
    pattern: "solid" as const,
    fgColor: { argb },
  };
}

function applyToneStyle(cell: Cell, tone: PlanCompletionTone) {
  if (tone === "good") {
    cell.fill = solidFill("FFD1FAE5");
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: "FF065F46" },
    };
  } else if (tone === "warn") {
    cell.fill = solidFill("FFFEF3C7");
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: "FF92400E" },
    };
  } else if (tone === "bad") {
    cell.fill = solidFill("FFFFE4E6");
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: "FF9F1239" },
    };
  }
}

function styleRange(
  ws: Worksheet,
  startCol: number,
  endCol: number,
  row: number,
  opts: {
    fillArgb?: string;
    font?: Partial<Cell["font"]>;
    border?: Cell["border"];
    alignment?: Cell["alignment"];
  }
) {
  for (let c = startCol; c <= endCol; c += 1) {
    const cell = ws.getCell(row, c);
    if (opts.fillArgb) cell.fill = solidFill(opts.fillArgb);
    if (opts.font) cell.font = { ...FONT_BASE, ...opts.font };
    if (opts.border) cell.border = opts.border;
    if (opts.alignment) cell.alignment = opts.alignment;
  }
}

function buildKpiMultiplierFormula(
  pctRef: string,
  refs: {
    capThresholdRef: string;
    capMultiplierRef: string;
    midHighThresholdRef: string;
    lowThresholdRef: string;
    midMultiplierRef: string;
    lowMultiplierRef: string;
  }
): string {
  return `IF(${pctRef}>${refs.capThresholdRef},${refs.capMultiplierRef},IF(${pctRef}>=${refs.midHighThresholdRef},${pctRef},IF(${pctRef}>=${refs.lowThresholdRef},${refs.midMultiplierRef},${refs.lowMultiplierRef})))`;
}

function sanitizeFileSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-zа-яіїєґ0-9_-]/gi, "")
    .slice(0, 60);
}

/**
 * Генерує стилізований `.xlsx`-буфер із 2 аркушами (`Таблиця` та `Дані`),
 * живими формулами Excel, об'єднаними шапками та світлофором виконання плану.
 */
export async function buildStoreSalesPlanWorkbookBuffer(
  input: StoreSalesExcelExportInput
): Promise<Uint8Array> {
  const excelModule = await import("exceljs");
  const ExcelJS =
    (excelModule as unknown as { default?: { Workbook: new () => Workbook } })
      .default ?? (excelModule as unknown as { Workbook: new () => Workbook });

  const wb = new ExcelJS.Workbook();
  wb.creator = "SES-helper";
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const { dashboard, salaryConfig, storeName } = input;
  const rootCats = dashboard.activeCategories;
  const factCats = dashboard.factCategories;
  const trackedShareCats = rootCats.filter((c) =>
    isTrackedActualShareCategory(c.name)
  );
  const empRows = dashboard.employeeRows;

  const R = rootCats.length;
  const F = factCats.length;
  const T = trackedShareCats.length;
  const E = empRows.length;

  const wsMain = wb.addWorksheet("Таблиця", {
    views: [{ state: "frozen", xSplit: 4, ySplit: 8 }],
    pageSetup: {
      orientation: "landscape",
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  const wsData = wb.addWorksheet("Дані", {
    views: [{ state: "frozen", xSplit: 1, ySplit: 10 }],
    pageSetup: {
      orientation: "landscape",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  // =========================================================================
  // КООРДИНАТИ АРКУША «Таблиця»
  // =========================================================================
  const daysInMonthRef = "$J$1";
  const workedDaysRef = "$O$1";

  // Верхня таблиця (План, Факт %, Прогноз %, ЗП)
  const planTotalCol = 5; // E
  const planCatStartCol = 6; // F .. F+R-1
  const factPctTotalCol = planCatStartCol + R;
  const factPctCatStartCol = factPctTotalCol + 1;
  const forecastPctTotalCol = factPctCatStartCol + R;
  const forecastPctCatStartCol = forecastPctTotalCol + 1;
  const factSalaryCol = forecastPctCatStartCol + R;
  const forecastSalaryCol = factSalaryCol + 1;
  const topLastCol = forecastSalaryCol;

  const topGroupHeaderRow = 7;
  const topColHeaderRow = 8;
  const topEmpStartRow = 9;
  const topEmpEndRow = E > 0 ? topEmpStartRow + E - 1 : topEmpStartRow - 1;
  const storePlanRow = topEmpStartRow + E;
  const shareRow = storePlanRow + 1;

  // Нижня таблиця (Факт всього, Факт частка, УТ, Бопіс)
  const bottomGroupHeaderRow = shareRow + 2;
  const bottomColHeaderRow = bottomGroupHeaderRow + 1;
  const factEmpStartRow = bottomColHeaderRow + 1;
  const factEmpEndRow = E > 0 ? factEmpStartRow + E - 1 : factEmpStartRow - 1;
  const storeFactRow = factEmpStartRow + E;

  const factTotalCol = 5; // E (під Оборот)
  const factCatStartCol = 6; // F .. F+R-1
  const actualShareStartCol = factCatStartCol + R;
  const utStartCol = actualShareStartCol + T + 1; // 1 колонка-розділювач
  const bopisStartCol = utStartCol + F;
  const bottomLastCol = bopisStartCol + F - 1;

  // Денні плани (рядки 3–5)
  const daily100StartCol = 5; // E .. E+R
  const daily110StartCol = daily100StartCol + R + 3; // 2 колонки-відступу

  // =========================================================================
  // КООРДИНАТИ АРКУША «Дані»
  // =========================================================================
  // Блок параметрів: рядки 1..7
  // Ставки: A2:B5 (A3="ДМ", B3=dmBase; A4="С", B4=seniorBase; A5="П", B5=sellerBase)
  // % ДЗП по факт-категоріях: C2..(C+F-1), Row 3 = ДМ, Row 4 = С/П
  const dataRatesStartCol = 3; // C
  const dataMetaLabelCol = dataRatesStartCol + F + 1;
  const dataMetaValCol = dataMetaLabelCol + 1;

  // Комірки параметрів на аркуші «Дані»
  const dmBaseRef = "$B$3";
  const seniorBaseRef = "$B$4";
  const sellerBaseRef = "$B$5";
  const sellerBopisRef = absRef(dataMetaValCol, 2);
  const dmBopisRef = absRef(dataMetaValCol, 3);
  const taxRateRef = absRef(dataMetaValCol, 4);
  const capThrRef = absRef(dataMetaValCol, 5);
  const capMultRef = absRef(dataMetaValCol, 6);
  const midHighThrRef = absRef(dataMetaValCol + 2, 2);
  const lowThrRef = absRef(dataMetaValCol + 2, 3);
  const midMultRef = absRef(dataMetaValCol + 2, 4);
  const lowMultRef = absRef(dataMetaValCol + 2, 5);

  // Таблиця розрахунку ДЗП на аркуші «Дані»
  const dataGroupHeaderRow = 9;
  const dataColHeaderRow = 10;
  const dataEmpStartRow = 11;
  const dataStoreRow = dataEmpStartRow + E;

  const dataNameCol = 1; // A
  const dataUtBonusStartCol = 2; // B .. B+F-1
  const dataUtBonusTotalCol = dataUtBonusStartCol + F;
  const dataBopisBonusStartCol = dataUtBonusTotalCol + 1;
  const dataBopisBonusTotalCol = dataBopisBonusStartCol + F;
  const dataBaseCol = dataBopisBonusTotalCol + 1;
  const dataGrossFactCol = dataBaseCol + 1;
  const dataNetFactCol = dataGrossFactCol + 1;
  const dataForecastBonusStartCol = dataNetFactCol + 1;
  const dataNetForecastCol = dataForecastBonusStartCol + F;

  // =========================================================================
  // ЗАПОВНЕННЯ АРКУША «Таблиця» — РЯДОК 1 (Шапка місяця та днів)
  // =========================================================================
  const monthTitle = `${storeName} — ${formatPeriodMonthUk(dashboard.periodMonth)}${input.snapshotLabel ? ` (${input.snapshotLabel})` : ""}`;
  wsMain.mergeCells(1, 1, 1, 6);
  const titleCell = wsMain.getCell(1, 1);
  titleCell.value = monthTitle;
  titleCell.font = FONT_BANNER;
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  styleRange(wsMain, 1, 6, 1, {
    fillArgb: "FF1E3A8A",
    font: FONT_BANNER,
    border: THIN_BORDER,
  });

  wsMain.mergeCells(1, 8, 1, 9);
  wsMain.getCell(1, 8).value = "Кіл-ть днів в місяці";
  styleRange(wsMain, 8, 9, 1, {
    fillArgb: "FFE2E8F0",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "right" },
  });
  const daysCell = wsMain.getCell(1, 10); // J1
  daysCell.value = dashboard.daysInMonth;
  daysCell.numFmt = "0";
  daysCell.fill = solidFill("FFDCFCE7");
  daysCell.font = FONT_BOLD;
  daysCell.border = THIN_BORDER;
  daysCell.alignment = { vertical: "middle", horizontal: "center" };

  wsMain.mergeCells(1, 12, 1, 14);
  wsMain.getCell(1, 12).value = "Відпрацьовано днів";
  styleRange(wsMain, 12, 14, 1, {
    fillArgb: "FFE2E8F0",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "right" },
  });
  const workedCell = wsMain.getCell(1, 15); // O1
  workedCell.value = dashboard.workedDays;
  workedCell.numFmt = "0";
  workedCell.fill = solidFill("FFFEE2E2");
  workedCell.font = FONT_BOLD;
  workedCell.border = THIN_BORDER;
  workedCell.alignment = { vertical: "middle", horizontal: "center" };

  wsMain.mergeCells(1, 16, 1, 17);
  wsMain.getCell(1, 16).value = "Залишилось днів";
  styleRange(wsMain, 16, 17, 1, {
    fillArgb: "FFE2E8F0",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "right" },
  });
  const remCell = wsMain.getCell(1, 18); // R1
  remCell.value = {
    formula: `MAX(0,${daysInMonthRef}-${workedDaysRef})`,
    result: dashboard.remainingDays,
  };
  remCell.numFmt = "0";
  remCell.fill = solidFill("FFDBEAFE");
  remCell.font = FONT_BOLD;
  remCell.border = THIN_BORDER;
  remCell.alignment = { vertical: "middle", horizontal: "center" };
  wsMain.getRow(1).height = 24;

  // =========================================================================
  // РЯДКИ 3–5: Денний план (до 100% та до 110%)
  // =========================================================================
  wsMain.mergeCells(3, daily100StartCol, 3, daily100StartCol + R);
  wsMain.getCell(3, daily100StartCol).value = "План на день (до 100%)";
  styleRange(wsMain, daily100StartCol, daily100StartCol + R, 3, {
    fillArgb: "FFDBEAFE",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });

  wsMain.mergeCells(3, daily110StartCol, 3, daily110StartCol + R);
  wsMain.getCell(3, daily110StartCol).value = "План на день до 110%";
  styleRange(wsMain, daily110StartCol, daily110StartCol + R, 3, {
    fillArgb: "FFDCFCE7",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });

  const dailyHeaders = ["Оборот", ...rootCats.map((c) => c.name)];
  for (let i = 0; i < dailyHeaders.length; i += 1) {
    const c100 = daily100StartCol + i;
    const c110 = daily110StartCol + i;
    const targetItem = dashboard.dailyTargets[i];
    const planCol = planTotalCol + i;
    const factCol = factTotalCol + i;

    const h100 = wsMain.getCell(4, c100);
    h100.value = dailyHeaders[i];
    h100.fill = solidFill(i === 0 ? "FFE0F2FE" : "FFDCFCE7");
    h100.font = FONT_HEADER;
    h100.border = THIN_BORDER;
    h100.alignment = { vertical: "middle", horizontal: "center", wrapText: true };

    const v100 = wsMain.getCell(5, c100);
    v100.value = {
      formula: `IF(${daysInMonthRef}-${workedDaysRef}>0,MAX(0,${cellRef(planCol, storePlanRow)}-${cellRef(factCol, storeFactRow)})/(${daysInMonthRef}-${workedDaysRef}),0)`,
      result: targetItem?.dailyTo100 ?? 0,
    };
    v100.numFmt = "#,##0";
    v100.font = FONT_BOLD;
    v100.border = THIN_BORDER;
    v100.alignment = { vertical: "middle", horizontal: "right" };

    const h110 = wsMain.getCell(4, c110);
    h110.value = dailyHeaders[i];
    h110.fill = solidFill(i === 0 ? "FFE0F2FE" : "FFDCFCE7");
    h110.font = FONT_HEADER;
    h110.border = THIN_BORDER;
    h110.alignment = { vertical: "middle", horizontal: "center", wrapText: true };

    const v110 = wsMain.getCell(5, c110);
    v110.value = {
      formula: `IF(${daysInMonthRef}-${workedDaysRef}>0,MAX(0,${cellRef(planCol, storePlanRow)}*1.1-${cellRef(factCol, storeFactRow)})/(${daysInMonthRef}-${workedDaysRef}),0)`,
      result: targetItem?.dailyTo110 ?? 0,
    };
    v110.numFmt = "#,##0";
    v110.font = FONT_BOLD;
    v110.border = THIN_BORDER;
    v110.alignment = { vertical: "middle", horizontal: "right" };
  }
  wsMain.getRow(3).height = 20;
  wsMain.getRow(4).height = 22;
  wsMain.getRow(5).height = 21;

  // =========================================================================
  // ВЕРХНЯ ТАБЛИЦЯ: Заголовки (рядки 7–8)
  // =========================================================================
  wsMain.mergeCells(topGroupHeaderRow, 4, topGroupHeaderRow, planCatStartCol + R - 1);
  wsMain.getCell(topGroupHeaderRow, 4).value = "План по продавцях на місяць, грн";
  styleRange(wsMain, 4, planCatStartCol + R - 1, topGroupHeaderRow, {
    fillArgb: "FFFEF9C3",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });

  wsMain.mergeCells(
    topGroupHeaderRow,
    factPctTotalCol,
    topGroupHeaderRow,
    factPctCatStartCol + R - 1
  );
  wsMain.getCell(topGroupHeaderRow, factPctTotalCol).value = "Факт виконання, %";
  styleRange(wsMain, factPctTotalCol, factPctCatStartCol + R - 1, topGroupHeaderRow, {
    fillArgb: "FFFEE2E2",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });

  wsMain.mergeCells(
    topGroupHeaderRow,
    forecastPctTotalCol,
    topGroupHeaderRow,
    forecastPctCatStartCol + R - 1
  );
  wsMain.getCell(topGroupHeaderRow, forecastPctTotalCol).value =
    "Прогноз виконання, %";
  styleRange(
    wsMain,
    forecastPctTotalCol,
    forecastPctCatStartCol + R - 1,
    topGroupHeaderRow,
    {
      fillArgb: "FFD1FAE5",
      font: FONT_HEADER,
      border: THIN_BORDER,
      alignment: { vertical: "middle", horizontal: "center" },
    }
  );

  wsMain.mergeCells(topGroupHeaderRow, factSalaryCol, topGroupHeaderRow, forecastSalaryCol);
  wsMain.getCell(topGroupHeaderRow, factSalaryCol).value = "ЗП чистими, грн";
  styleRange(wsMain, factSalaryCol, forecastSalaryCol, topGroupHeaderRow, {
    fillArgb: "FFE0F2FE",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });

  const topColTitles: Array<{ col: number; label: string; fill: string }> = [
    { col: 1, label: "Коеф.", fill: "FFF1F5F9" },
    { col: 2, label: "Посада", fill: "FFF1F5F9" },
    { col: 3, label: "Роб. дні", fill: "FFF1F5F9" },
    { col: 4, label: "Продавець", fill: "FFFEF9C3" },
    { col: planTotalCol, label: "Оборот", fill: "FFDBEAFE" },
    ...rootCats.map((c, idx) => ({
      col: planCatStartCol + idx,
      label: c.name,
      fill: "FFFEF9C3",
    })),
    { col: factPctTotalCol, label: "Оборот %", fill: "FFDBEAFE" },
    ...rootCats.map((c, idx) => ({
      col: factPctCatStartCol + idx,
      label: c.name,
      fill: "FFFECACA",
    })),
    { col: forecastPctTotalCol, label: "Оборот %", fill: "FFDBEAFE" },
    ...rootCats.map((c, idx) => ({
      col: forecastPctCatStartCol + idx,
      label: c.name,
      fill: "FFA7F3D0",
    })),
    { col: factSalaryCol, label: "Факт ЗП", fill: "FFBBF7D0" },
    { col: forecastSalaryCol, label: "Прогноз ЗП", fill: "FFFEF08A" },
  ];

  for (const h of topColTitles) {
    const cell = wsMain.getCell(topColHeaderRow, h.col);
    cell.value = h.label;
    cell.fill = solidFill(h.fill);
    cell.font = FONT_HEADER;
    cell.border = THIN_BORDER;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  }
  wsMain.getRow(topGroupHeaderRow).height = 20;
  wsMain.getRow(topColHeaderRow).height = 28;

  // Підготовка формули розподілу плану між авто-працівниками (підтримує змішані ручні + авто плани)
  const autoEmpIndices: number[] = [];
  const manualEmpIndices: number[] = [];
  empRows.forEach((emp, idx) => {
    if (emp.isManualPlan) manualEmpIndices.push(idx);
    else autoEmpIndices.push(idx);
  });

  const autoWeightDenominatorExpr =
    autoEmpIndices.length === E && E > 0
      ? `SUMPRODUCT($A$${topEmpStartRow}:$A$${topEmpEndRow},$C$${topEmpStartRow}:$C$${topEmpEndRow})`
      : autoEmpIndices
          .map((i) => {
            const r = topEmpStartRow + i;
            return `$A$${r}*$C$${r}`;
          })
          .join("+") || "0";

  const manualPlansSubtractExpr =
    manualEmpIndices.length > 0
      ? `-(${manualEmpIndices.map((i) => absRef(planTotalCol, topEmpStartRow + i)).join("+")})`
      : "";

  // =========================================================================
  // ВЕРХНЯ ТАБЛИЦЯ: Рядки продавців
  // =========================================================================
  empRows.forEach((emp, idx) => {
    const tr = topEmpStartRow + idx;
    const fr = factEmpStartRow + idx;
    const dr = dataEmpStartRow + idx;

    const cRate = wsMain.getCell(tr, 1);
    cRate.value = emp.employmentRate;
    cRate.numFmt = "0%";
    cRate.font = FONT_BASE;
    cRate.border = THIN_BORDER;
    cRate.alignment = { vertical: "middle", horizontal: "center" };

    const cTier = wsMain.getCell(tr, 2);
    cTier.value = emp.isPartTime
      ? `${SALARY_TIER_SHORT_LABELS[emp.salaryTier]} (ПТ)`
      : SALARY_TIER_SHORT_LABELS[emp.salaryTier];
    cTier.font = FONT_BOLD;
    cTier.border = THIN_BORDER;
    cTier.alignment = { vertical: "middle", horizontal: "center" };

    const cDays = wsMain.getCell(tr, 3);
    cDays.value = emp.workingDays;
    cDays.numFmt = "0";
    cDays.font = FONT_BASE;
    cDays.border = THIN_BORDER;
    cDays.alignment = { vertical: "middle", horizontal: "center" };

    const cName = wsMain.getCell(tr, 4);
    cName.value = emp.displayName;
    cName.font = FONT_BOLD;
    cName.border = THIN_BORDER;
    cName.alignment = { vertical: "middle", horizontal: "left" };

    // Загальний план продавця (Оборот)
    const cPlanTotal = wsMain.getCell(tr, planTotalCol);
    if (emp.isManualPlan) {
      cPlanTotal.value = emp.totalPlanAmount ?? 0;
    } else {
      cPlanTotal.value = {
        formula: `IFERROR(MAX(0,${absRef(planTotalCol, storePlanRow)}${manualPlansSubtractExpr})/(${autoWeightDenominatorExpr})*C${tr}*A${tr},0)`,
        result: emp.totalPlanAmount ?? 0,
      };
    }
    cPlanTotal.numFmt = "#,##0";
    cPlanTotal.fill = solidFill("FFFEFCE8");
    cPlanTotal.font = FONT_BOLD;
    cPlanTotal.border = THIN_BORDER;
    cPlanTotal.alignment = { vertical: "middle", horizontal: "right" };

    // План по планових категоріях
    rootCats.forEach((_, cIdx) => {
      const pCol = planCatStartCol + cIdx;
      const cell = wsMain.getCell(tr, pCol);
      const catCell = emp.categories[cIdx];
      cell.value = {
        formula: `$${colLetter(planTotalCol)}${tr}*${colLetter(pCol)}$${shareRow}`,
        result: catCell?.planAmount ?? 0,
      };
      cell.numFmt = "#,##0";
      cell.fill = solidFill("FFFEFCE8");
      cell.font = FONT_BASE;
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: "middle", horizontal: "right" };
    });

    // Факт виконання % (Оборот + планові категорії)
    const cFactTotalPct = wsMain.getCell(tr, factPctTotalCol);
    cFactTotalPct.value = {
      formula: `IFERROR(${cellRef(factTotalCol, fr)}/${cellRef(planTotalCol, tr)},0)`,
      result:
        emp.totalFactCompletionPercent !== null
          ? emp.totalFactCompletionPercent / 100
          : 0,
    };
    cFactTotalPct.numFmt = "0.0%";
    cFactTotalPct.font = FONT_BOLD;
    cFactTotalPct.border = THIN_BORDER;
    cFactTotalPct.alignment = { vertical: "middle", horizontal: "right" };
    applyToneStyle(cFactTotalPct, emp.totalFactTone);

    rootCats.forEach((_, cIdx) => {
      const fPctCol = factPctCatStartCol + cIdx;
      const catCell = emp.categories[cIdx];
      const cell = wsMain.getCell(tr, fPctCol);
      cell.value = {
        formula: `IFERROR(${cellRef(factCatStartCol + cIdx, fr)}/${cellRef(planCatStartCol + cIdx, tr)},0)`,
        result:
          catCell && catCell.factCompletionPercent !== null
            ? catCell.factCompletionPercent / 100
            : 0,
      };
      cell.numFmt = "0.0%";
      cell.font = FONT_BASE;
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: "middle", horizontal: "right" };
      if (catCell) applyToneStyle(cell, catCell.factTone);
    });

    // Прогноз виконання % (Оборот + планові категорії)
    const cFcstTotalPct = wsMain.getCell(tr, forecastPctTotalCol);
    cFcstTotalPct.value = {
      formula: `IF(${workedDaysRef}>0,${cellRef(factPctTotalCol, tr)}/${workedDaysRef}*${daysInMonthRef},0)`,
      result:
        emp.totalForecastCompletionPercent !== null
          ? emp.totalForecastCompletionPercent / 100
          : 0,
    };
    cFcstTotalPct.numFmt = "0.0%";
    cFcstTotalPct.font = FONT_BOLD;
    cFcstTotalPct.border = THIN_BORDER;
    cFcstTotalPct.alignment = { vertical: "middle", horizontal: "right" };
    applyToneStyle(cFcstTotalPct, emp.totalForecastTone);

    rootCats.forEach((_, cIdx) => {
      const fcstCol = forecastPctCatStartCol + cIdx;
      const catCell = emp.categories[cIdx];
      const cell = wsMain.getCell(tr, fcstCol);
      cell.value = {
        formula: `IF(${workedDaysRef}>0,${cellRef(factPctCatStartCol + cIdx, tr)}/${workedDaysRef}*${daysInMonthRef},0)`,
        result:
          catCell && catCell.forecastCompletionPercent !== null
            ? catCell.forecastCompletionPercent / 100
            : 0,
      };
      cell.numFmt = "0.0%";
      cell.font = FONT_BASE;
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: "middle", horizontal: "right" };
      if (catCell) applyToneStyle(cell, catCell.forecastTone);
    });

    // Факт ЗП і Прогноз ЗП (посилання на аркуш «Дані»)
    const cFactSal = wsMain.getCell(tr, factSalaryCol);
    cFactSal.value = {
      formula: `Дані!${cellRef(dataNetFactCol, dr)}`,
      result: emp.factNetSalary ?? 0,
    };
    cFactSal.numFmt = "#,##0";
    cFactSal.fill = solidFill("FFDCFCE7");
    cFactSal.font = FONT_BOLD;
    cFactSal.border = THIN_BORDER;
    cFactSal.alignment = { vertical: "middle", horizontal: "right" };

    const cFcstSal = wsMain.getCell(tr, forecastSalaryCol);
    cFcstSal.value = {
      formula: `Дані!${cellRef(dataNetForecastCol, dr)}`,
      result: emp.forecastNetSalary ?? 0,
    };
    cFcstSal.numFmt = "#,##0";
    cFcstSal.fill = solidFill("FFFEF9C3");
    cFcstSal.font = FONT_BOLD;
    cFcstSal.border = THIN_BORDER;
    cFcstSal.alignment = { vertical: "middle", horizontal: "right" };

    wsMain.getRow(tr).height = 20;
  });

  // =========================================================================
  // ВЕРХНЯ ТАБЛИЦЯ: Підсумковий рядок «План» (Магазин + ЗП ДМ)
  // =========================================================================
  styleRange(wsMain, 1, topLastCol, storePlanRow, {
    fillArgb: "FFDBEAFE",
    font: FONT_BOLD,
    border: SUMMARY_BORDER,
  });
  wsMain.getCell(storePlanRow, 4).value = "План (Магазин)";
  wsMain.getCell(storePlanRow, 4).alignment = {
    vertical: "middle",
    horizontal: "left",
  };

  const cStorePlanTotal = wsMain.getCell(storePlanRow, planTotalCol);
  cStorePlanTotal.value = dashboard.storeRow.totalPlanAmount ?? 0;
  cStorePlanTotal.numFmt = "#,##0";
  cStorePlanTotal.alignment = { vertical: "middle", horizontal: "right" };

  rootCats.forEach((_, cIdx) => {
    const pCol = planCatStartCol + cIdx;
    const catCell = dashboard.storeRow.categories[cIdx];
    const cell = wsMain.getCell(storePlanRow, pCol);
    cell.value = {
      formula: `$${colLetter(planTotalCol)}${storePlanRow}*${colLetter(pCol)}$${shareRow}`,
      result: catCell?.planAmount ?? 0,
    };
    cell.numFmt = "#,##0";
    cell.alignment = { vertical: "middle", horizontal: "right" };
  });

  const cStoreFactPct = wsMain.getCell(storePlanRow, factPctTotalCol);
  cStoreFactPct.value = {
    formula: `IFERROR(${cellRef(factTotalCol, storeFactRow)}/${cellRef(planTotalCol, storePlanRow)},0)`,
    result:
      dashboard.storeRow.totalFactCompletionPercent !== null
        ? dashboard.storeRow.totalFactCompletionPercent / 100
        : 0,
  };
  cStoreFactPct.numFmt = "0.0%";
  cStoreFactPct.alignment = { vertical: "middle", horizontal: "right" };
  applyToneStyle(cStoreFactPct, dashboard.storeRow.totalFactTone);

  rootCats.forEach((_, cIdx) => {
    const fCol = factPctCatStartCol + cIdx;
    const catCell = dashboard.storeRow.categories[cIdx];
    const cell = wsMain.getCell(storePlanRow, fCol);
    cell.value = {
      formula: `IFERROR(${cellRef(factCatStartCol + cIdx, storeFactRow)}/${cellRef(planCatStartCol + cIdx, storePlanRow)},0)`,
      result:
        catCell && catCell.factCompletionPercent !== null
          ? catCell.factCompletionPercent / 100
          : 0,
    };
    cell.numFmt = "0.0%";
    cell.alignment = { vertical: "middle", horizontal: "right" };
    if (catCell) applyToneStyle(cell, catCell.factTone);
  });

  const cStoreFcstPct = wsMain.getCell(storePlanRow, forecastPctTotalCol);
  cStoreFcstPct.value = {
    formula: `IF(${workedDaysRef}>0,${cellRef(factPctTotalCol, storePlanRow)}/${workedDaysRef}*${daysInMonthRef},0)`,
    result:
      dashboard.storeRow.totalForecastCompletionPercent !== null
        ? dashboard.storeRow.totalForecastCompletionPercent / 100
        : 0,
  };
  cStoreFcstPct.numFmt = "0.0%";
  cStoreFcstPct.alignment = { vertical: "middle", horizontal: "right" };
  applyToneStyle(cStoreFcstPct, dashboard.storeRow.totalForecastTone);

  rootCats.forEach((_, cIdx) => {
    const fcCol = forecastPctCatStartCol + cIdx;
    const catCell = dashboard.storeRow.categories[cIdx];
    const cell = wsMain.getCell(storePlanRow, fcCol);
    cell.value = {
      formula: `IF(${workedDaysRef}>0,${cellRef(factPctCatStartCol + cIdx, storePlanRow)}/${workedDaysRef}*${daysInMonthRef},0)`,
      result:
        catCell && catCell.forecastCompletionPercent !== null
          ? catCell.forecastCompletionPercent / 100
          : 0,
    };
    cell.numFmt = "0.0%";
    cell.alignment = { vertical: "middle", horizontal: "right" };
    if (catCell) applyToneStyle(cell, catCell.forecastTone);
  });

  const cDmFactSal = wsMain.getCell(storePlanRow, factSalaryCol);
  cDmFactSal.value = {
    formula: `Дані!${cellRef(dataNetFactCol, dataStoreRow)}`,
    result: dashboard.storeRow.dmFactNetSalary ?? 0,
  };
  cDmFactSal.numFmt = "#,##0";
  cDmFactSal.fill = solidFill("FFBBF7D0");
  cDmFactSal.alignment = { vertical: "middle", horizontal: "right" };

  const cDmFcstSal = wsMain.getCell(storePlanRow, forecastSalaryCol);
  cDmFcstSal.value = {
    formula: `Дані!${cellRef(dataNetForecastCol, dataStoreRow)}`,
    result: dashboard.storeRow.dmForecastNetSalary ?? 0,
  };
  cDmFcstSal.numFmt = "#,##0";
  cDmFcstSal.fill = solidFill("FFFEF08A");
  cDmFcstSal.alignment = { vertical: "middle", horizontal: "right" };
  wsMain.getRow(storePlanRow).height = 22;

  // Рядок «Планова частка»
  wsMain.getCell(shareRow, 4).value = "Планова частка";
  styleRange(wsMain, 4, planCatStartCol + R - 1, shareRow, {
    fillArgb: "FFF1F5F9",
    font: FONT_HEADER,
    border: THIN_BORDER,
  });
  wsMain.getCell(shareRow, 4).alignment = {
    vertical: "middle",
    horizontal: "left",
  };
  wsMain.getCell(shareRow, planTotalCol).value = {
    formula:
      R > 0
        ? `SUM(${cellRef(planCatStartCol, shareRow)}:${cellRef(planCatStartCol + R - 1, shareRow)})`
        : "1",
    result: 1,
  };
  wsMain.getCell(shareRow, planTotalCol).numFmt = "0.00%";
  wsMain.getCell(shareRow, planTotalCol).alignment = {
    vertical: "middle",
    horizontal: "right",
  };

  rootCats.forEach((_, cIdx) => {
    const pCol = planCatStartCol + cIdx;
    const catCell = dashboard.storeRow.categories[cIdx];
    const cell = wsMain.getCell(shareRow, pCol);
    cell.value = (catCell?.sharePercent ?? 0) / 100;
    cell.numFmt = "0.00%";
    cell.alignment = { vertical: "middle", horizontal: "right" };
  });
  wsMain.getRow(shareRow).height = 20;

  // =========================================================================
  // НИЖНЯ ТАБЛИЦЯ: Факт (всього), Факт Частка, УТ і Бопіс (із підкатегоріями)
  // =========================================================================
  wsMain.mergeCells(
    bottomGroupHeaderRow,
    factTotalCol,
    bottomGroupHeaderRow,
    factCatStartCol + R - 1
  );
  wsMain.getCell(bottomGroupHeaderRow, factTotalCol).value = "Факт всього, грн";
  styleRange(wsMain, factTotalCol, factCatStartCol + R - 1, bottomGroupHeaderRow, {
    fillArgb: "FFEDE9FE",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });

  if (T > 0) {
    wsMain.mergeCells(
      bottomGroupHeaderRow,
      actualShareStartCol,
      bottomGroupHeaderRow,
      actualShareStartCol + T - 1
    );
    wsMain.getCell(bottomGroupHeaderRow, actualShareStartCol).value =
      "Факт частка";
    styleRange(
      wsMain,
      actualShareStartCol,
      actualShareStartCol + T - 1,
      bottomGroupHeaderRow,
      {
        fillArgb: "FFE0F2FE",
        font: FONT_HEADER,
        border: THIN_BORDER,
        alignment: { vertical: "middle", horizontal: "center" },
      }
    );
  }

  wsMain.mergeCells(
    bottomGroupHeaderRow,
    utStartCol,
    bottomGroupHeaderRow,
    utStartCol + F - 1
  );
  wsMain.getCell(bottomGroupHeaderRow, utStartCol).value = "Факт УТ, грн";
  styleRange(wsMain, utStartCol, utStartCol + F - 1, bottomGroupHeaderRow, {
    fillArgb: "FFDCFCE7",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });

  wsMain.mergeCells(
    bottomGroupHeaderRow,
    bopisStartCol,
    bottomGroupHeaderRow,
    bopisStartCol + F - 1
  );
  wsMain.getCell(bottomGroupHeaderRow, bopisStartCol).value = "Факт Бопіс, грн";
  styleRange(
    wsMain,
    bopisStartCol,
    bopisStartCol + F - 1,
    bottomGroupHeaderRow,
    {
      fillArgb: "FFFEF3C7",
      font: FONT_HEADER,
      border: THIN_BORDER,
      alignment: { vertical: "middle", horizontal: "center" },
    }
  );

  // Рядок назв колонок нижньої таблиці
  const bottomColTitles: Array<{ col: number; label: string; fill: string }> = [
    { col: 4, label: "Продавець", fill: "FFFEF9C3" },
    { col: factTotalCol, label: "Оборот", fill: "FFDBEAFE" },
    ...rootCats.map((c, idx) => ({
      col: factCatStartCol + idx,
      label: c.name,
      fill: "FFEDE9FE",
    })),
    ...trackedShareCats.map((c, idx) => ({
      col: actualShareStartCol + idx,
      label: `Частка ${c.name}`,
      fill: "FFBAE6FD",
    })),
    ...factCats.map((c, idx) => ({
      col: utStartCol + idx,
      label: c.name,
      fill: "FFBBF7D0",
    })),
    ...factCats.map((c, idx) => ({
      col: bopisStartCol + idx,
      label: c.name,
      fill: "FFFDE68A",
    })),
  ];

  for (const h of bottomColTitles) {
    const cell = wsMain.getCell(bottomColHeaderRow, h.col);
    cell.value = h.label;
    cell.fill = solidFill(h.fill);
    cell.font = FONT_HEADER;
    cell.border = THIN_BORDER;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  }
  wsMain.getRow(bottomGroupHeaderRow).height = 20;
  wsMain.getRow(bottomColHeaderRow).height = 28;

  // Мапа: rootCategoryId -> індекси в factCats (включно з підкатегоріями)
  const factIndicesByRootId = new Map<string, number[]>();
  factCats.forEach((fc, fIdx) => {
    const rootId = fc.parentCategoryId ?? fc.id;
    const list = factIndicesByRootId.get(rootId) ?? [];
    list.push(fIdx);
    factIndicesByRootId.set(rootId, list);
  });

  const rootIndexById = new Map(rootCats.map((c, idx) => [c.id, idx]));

  // Рядки продавців (нижня таблиця)
  empRows.forEach((emp, idx) => {
    const tr = topEmpStartRow + idx;
    const fr = factEmpStartRow + idx;

    const cName = wsMain.getCell(fr, 4);
    cName.value = { formula: `D${tr}`, result: emp.displayName };
    cName.font = FONT_BOLD;
    cName.border = THIN_BORDER;
    cName.alignment = { vertical: "middle", horizontal: "left" };

    // Оборот = сума планових категорій
    const cFactTotal = wsMain.getCell(fr, factTotalCol);
    cFactTotal.value = {
      formula:
        R > 0
          ? `SUM(${cellRef(factCatStartCol, fr)}:${cellRef(factCatStartCol + R - 1, fr)})`
          : "0",
      result: emp.totalActualAmount,
    };
    cFactTotal.numFmt = "#,##0";
    cFactTotal.font = FONT_BOLD;
    cFactTotal.border = THIN_BORDER;
    cFactTotal.alignment = { vertical: "middle", horizontal: "right" };

    // Факт по планових категоріях (= УТ + Бопіс своєї категорії та всіх її підкатегорій)
    rootCats.forEach((root, rIdx) => {
      const col = factCatStartCol + rIdx;
      const memberIndices = factIndicesByRootId.get(root.id) ?? [];
      const sumTerms = memberIndices.flatMap((fIdx) => [
        cellRef(utStartCol + fIdx, fr),
        cellRef(bopisStartCol + fIdx, fr),
      ]);
      const catCell = emp.categories[rIdx];
      const cell = wsMain.getCell(fr, col);
      cell.value = {
        formula: sumTerms.length > 0 ? sumTerms.join("+") : "0",
        result: catCell?.totalActualAmount ?? 0,
      };
      cell.numFmt = "#,##0";
      cell.font = FONT_BASE;
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: "middle", horizontal: "right" };
    });

    // Факт частка (лише Аксесуари та Послуги)
    trackedShareCats.forEach((tc, tIdx) => {
      const col = actualShareStartCol + tIdx;
      const rIdx = rootIndexById.get(tc.id) ?? 0;
      const catCell = emp.categories[rIdx];
      const cell = wsMain.getCell(fr, col);
      cell.value = {
        formula: `IFERROR(${cellRef(factCatStartCol + rIdx, fr)}/${cellRef(factTotalCol, fr)},0)`,
        result:
          catCell && catCell.actualSharePercent !== null
            ? catCell.actualSharePercent / 100
            : 0,
      };
      cell.numFmt = "0.00%";
      cell.font = FONT_BASE;
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: "middle", horizontal: "right" };
      if (catCell) applyToneStyle(cell, catCell.actualShareTone);
    });

    // Вхідні дані УТ та Бопіс по кожній факт-категорії
    factCats.forEach((_, fIdx) => {
      const fcCell = emp.factCategories[fIdx];

      const cUt = wsMain.getCell(fr, utStartCol + fIdx);
      cUt.value = fcCell?.utAmount ?? 0;
      cUt.numFmt = "#,##0";
      cUt.fill = solidFill("FFF0FDF4");
      cUt.font = FONT_BASE;
      cUt.border = THIN_BORDER;
      cUt.alignment = { vertical: "middle", horizontal: "right" };

      const cBopis = wsMain.getCell(fr, bopisStartCol + fIdx);
      cBopis.value = fcCell?.bopisAmount ?? 0;
      cBopis.numFmt = "#,##0";
      cBopis.fill = solidFill("FFFFFBEB");
      cBopis.font = FONT_BASE;
      cBopis.border = THIN_BORDER;
      cBopis.alignment = { vertical: "middle", horizontal: "right" };
    });

    wsMain.getRow(fr).height = 20;
  });

  // Підсумковий рядок «Магазин» у нижній таблиці
  styleRange(wsMain, 4, bottomLastCol, storeFactRow, {
    fillArgb: "FFFEF9C3",
    font: FONT_BOLD,
    border: SUMMARY_BORDER,
  });
  wsMain.getCell(storeFactRow, 4).value = "Магазин";
  wsMain.getCell(storeFactRow, 4).alignment = {
    vertical: "middle",
    horizontal: "left",
  };
  // Залишаємо колонку-розділювач чистою
  const spacerCol = actualShareStartCol + T;
  wsMain.getCell(storeFactRow, spacerCol).fill = solidFill("FFFFFFFF");
  wsMain.getCell(storeFactRow, spacerCol).border = {};

  const cStoreFactTotal = wsMain.getCell(storeFactRow, factTotalCol);
  cStoreFactTotal.value = {
    formula:
      R > 0
        ? `SUM(${cellRef(factCatStartCol, storeFactRow)}:${cellRef(factCatStartCol + R - 1, storeFactRow)})`
        : "0",
    result: dashboard.storeRow.totalActualAmount,
  };
  cStoreFactTotal.numFmt = "#,##0";
  cStoreFactTotal.alignment = { vertical: "middle", horizontal: "right" };

  rootCats.forEach((root, rIdx) => {
    const col = factCatStartCol + rIdx;
    const memberIndices = factIndicesByRootId.get(root.id) ?? [];
    const sumTerms = memberIndices.flatMap((fIdx) => [
      cellRef(utStartCol + fIdx, storeFactRow),
      cellRef(bopisStartCol + fIdx, storeFactRow),
    ]);
    const catCell = dashboard.storeRow.categories[rIdx];
    const cell = wsMain.getCell(storeFactRow, col);
    cell.value = {
      formula: sumTerms.length > 0 ? sumTerms.join("+") : "0",
      result: catCell?.totalActualAmount ?? 0,
    };
    cell.numFmt = "#,##0";
    cell.alignment = { vertical: "middle", horizontal: "right" };
  });

  trackedShareCats.forEach((tc, tIdx) => {
    const col = actualShareStartCol + tIdx;
    const rIdx = rootIndexById.get(tc.id) ?? 0;
    const catCell = dashboard.storeRow.categories[rIdx];
    const cell = wsMain.getCell(storeFactRow, col);
    cell.value = {
      formula: `IFERROR(${cellRef(factCatStartCol + rIdx, storeFactRow)}/${cellRef(factTotalCol, storeFactRow)},0)`,
      result:
        catCell && catCell.actualSharePercent !== null
          ? catCell.actualSharePercent / 100
          : 0,
    };
    cell.numFmt = "0.00%";
    cell.alignment = { vertical: "middle", horizontal: "right" };
    if (catCell) applyToneStyle(cell, catCell.actualShareTone);
  });

  factCats.forEach((_, fIdx) => {
    const storeFc = dashboard.storeRow.factCategories[fIdx];
    const empUtSum = empRows.reduce(
      (sum, row) => sum + (row.factCategories[fIdx]?.utAmount ?? 0),
      0
    );
    const empBopisSum = empRows.reduce(
      (sum, row) => sum + (row.factCategories[fIdx]?.bopisAmount ?? 0),
      0
    );
    const storeUt = storeFc?.utAmount ?? 0;
    const storeBopis = storeFc?.bopisAmount ?? 0;

    const utCol = utStartCol + fIdx;
    const cUt = wsMain.getCell(storeFactRow, utCol);
    if (E > 0 && Math.abs(empUtSum - storeUt) < 1) {
      cUt.value = {
        formula: `SUM(${cellRef(utCol, factEmpStartRow)}:${cellRef(utCol, factEmpEndRow)})`,
        result: storeUt,
      };
    } else {
      cUt.value = storeUt;
    }
    cUt.numFmt = "#,##0";
    cUt.alignment = { vertical: "middle", horizontal: "right" };

    const bpCol = bopisStartCol + fIdx;
    const cBp = wsMain.getCell(storeFactRow, bpCol);
    if (E > 0 && Math.abs(empBopisSum - storeBopis) < 1) {
      cBp.value = {
        formula: `SUM(${cellRef(bpCol, factEmpStartRow)}:${cellRef(bpCol, factEmpEndRow)})`,
        result: storeBopis,
      };
    } else {
      cBp.value = storeBopis;
    }
    cBp.numFmt = "#,##0";
    cBp.alignment = { vertical: "middle", horizontal: "right" };
  });
  wsMain.getRow(storeFactRow).height = 22;

  // =========================================================================
  // ЗАПОВНЕННЯ АРКУША «Дані» (Ставки, % ДЗП, параметри та розрахунок ЗП)
  // =========================================================================
  wsData.mergeCells(1, 1, 1, 2);
  wsData.getCell(1, 1).value = "Ставки (брутто, грн)";
  styleRange(wsData, 1, 2, 1, {
    fillArgb: "FF1E3A8A",
    font: FONT_BANNER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });

  if (F > 0) {
    wsData.mergeCells(1, dataRatesStartCol, 1, dataRatesStartCol + F - 1);
    wsData.getCell(1, dataRatesStartCol).value = "% ДЗП по категоріях";
    styleRange(wsData, dataRatesStartCol, dataRatesStartCol + F - 1, 1, {
      fillArgb: "FF1E3A8A",
      font: FONT_BANNER,
      border: THIN_BORDER,
      alignment: { vertical: "middle", horizontal: "center" },
    });
  }

  wsData.mergeCells(1, dataMetaLabelCol, 1, dataMetaValCol + 2);
  wsData.getCell(1, dataMetaLabelCol).value = "Параметри ЗП, Бопіс та шкала K";
  styleRange(wsData, dataMetaLabelCol, dataMetaValCol + 2, 1, {
    fillArgb: "FF1E3A8A",
    font: FONT_BANNER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });
  wsData.getRow(1).height = 22;

  // Заголовок підблоків ставок і ДЗП (рядок 2)
  wsData.getCell(2, 1).value = "Посада";
  wsData.getCell(2, 2).value = "Ставка";
  styleRange(wsData, 1, 2, 2, {
    fillArgb: "FFFEF9C3",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });

  factCats.forEach((fc, fIdx) => {
    const c = wsData.getCell(2, dataRatesStartCol + fIdx);
    c.value = fc.name;
    c.fill = solidFill("FFFEF9C3");
    c.font = FONT_HEADER;
    c.border = THIN_BORDER;
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });

  // Рядки ставок (3..5) та % ДЗП (3 = ДМ, 4 = С/П)
  const tierBaseRows: Array<{ row: number; label: string; value: number }> = [
    { row: 3, label: "ДМ", value: salaryConfig.baseSalaries.dm },
    { row: 4, label: "С", value: salaryConfig.baseSalaries.senior },
    { row: 5, label: "П", value: salaryConfig.baseSalaries.seller },
  ];

  for (const t of tierBaseRows) {
    const lCell = wsData.getCell(t.row, 1);
    lCell.value = t.label;
    lCell.fill = solidFill("FFDCFCE7");
    lCell.font = FONT_BOLD;
    lCell.border = THIN_BORDER;
    lCell.alignment = { vertical: "middle", horizontal: "center" };

    const vCell = wsData.getCell(t.row, 2);
    vCell.value = t.value;
    vCell.numFmt = "#,##0";
    vCell.fill = solidFill("FFE0F2FE");
    vCell.font = FONT_BOLD;
    vCell.border = THIN_BORDER;
    vCell.alignment = { vertical: "middle", horizontal: "right" };
  }

  factCats.forEach((fc, fIdx) => {
    const col = dataRatesStartCol + fIdx;
    const dmRate = resolveCategoryBonusRate(fc, salaryConfig, "dm") / 100;
    const sellerRate =
      resolveCategoryBonusRate(fc, salaryConfig, "seller") / 100;

    const cDm = wsData.getCell(3, col);
    cDm.value = dmRate;
    cDm.numFmt = "0.00%";
    cDm.fill = solidFill("FFDBEAFE");
    cDm.font = FONT_BASE;
    cDm.border = THIN_BORDER;
    cDm.alignment = { vertical: "middle", horizontal: "right" };

    const cSel = wsData.getCell(4, col);
    cSel.value = sellerRate;
    cSel.numFmt = "0.00%";
    cSel.fill = solidFill("FFDBEAFE");
    cSel.font = FONT_BASE;
    cSel.border = THIN_BORDER;
    cSel.alignment = { vertical: "middle", horizontal: "right" };
  });

  // Параметри Бопіс, податку та шкали K
  const leftParams: Array<{
    row: number;
    label: string;
    val: number;
    fmt: string;
  }> = [
    {
      row: 2,
      label: "Бопіс продавці",
      val: salaryConfig.sellerBopisMultiplierPercent / 100,
      fmt: "0%",
    },
    {
      row: 3,
      label: "Бопіс ДМ",
      val: salaryConfig.dmBopisMultiplierPercent / 100,
      fmt: "0%",
    },
    {
      row: 4,
      label: "Податок",
      val: salaryConfig.taxPercent / 100,
      fmt: "0.0%",
    },
    {
      row: 5,
      label: "Поріг макс. K",
      val: salaryConfig.kpiMultiplier.maxCapPercent / 100,
      fmt: "0%",
    },
    {
      row: 6,
      label: "Макс. K",
      val: salaryConfig.kpiMultiplier.maxCapPercent / 100,
      fmt: "0.00",
    },
  ];
  for (const p of leftParams) {
    const lCell = wsData.getCell(p.row, dataMetaLabelCol);
    lCell.value = p.label;
    lCell.fill = solidFill("FFF1F5F9");
    lCell.font = FONT_HEADER;
    lCell.border = THIN_BORDER;

    const vCell = wsData.getCell(p.row, dataMetaValCol);
    vCell.value = p.val;
    vCell.numFmt = p.fmt;
    vCell.fill = solidFill("FFFEFCE8");
    vCell.font = FONT_BOLD;
    vCell.border = THIN_BORDER;
    vCell.alignment = { vertical: "middle", horizontal: "right" };
  }

  const rightParams: Array<{
    row: number;
    label: string;
    val: number;
    fmt: string;
  }> = [
    {
      row: 2,
      label: "Поріг факт K",
      val: salaryConfig.kpiMultiplier.midFloorPercent / 100,
      fmt: "0%",
    },
    {
      row: 3,
      label: "Поріг мін. K",
      val: salaryConfig.kpiMultiplier.lowFloorPercent / 100,
      fmt: "0%",
    },
    {
      row: 4,
      label: "Середній K",
      val: salaryConfig.kpiMultiplier.midTierMultiplier,
      fmt: "0.00",
    },
    {
      row: 5,
      label: "Мін. K",
      val: salaryConfig.kpiMultiplier.lowTierMultiplier,
      fmt: "0.00",
    },
  ];
  for (const p of rightParams) {
    const lCell = wsData.getCell(p.row, dataMetaValCol + 1);
    lCell.value = p.label;
    lCell.fill = solidFill("FFF1F5F9");
    lCell.font = FONT_HEADER;
    lCell.border = THIN_BORDER;

    const vCell = wsData.getCell(p.row, dataMetaValCol + 2);
    vCell.value = p.val;
    vCell.numFmt = p.fmt;
    vCell.fill = solidFill("FFFEFCE8");
    vCell.font = FONT_BOLD;
    vCell.border = THIN_BORDER;
    vCell.alignment = { vertical: "middle", horizontal: "right" };
  }

  // Заголовки таблиці розрахунку ДЗП на аркуші «Дані» (рядки 9–10)
  wsData.mergeCells(
    dataGroupHeaderRow,
    dataUtBonusStartCol,
    dataGroupHeaderRow,
    dataUtBonusTotalCol
  );
  wsData.getCell(dataGroupHeaderRow, dataUtBonusStartCol).value =
    "ДЗП Факт УТ, грн";
  styleRange(wsData, dataUtBonusStartCol, dataUtBonusTotalCol, dataGroupHeaderRow, {
    fillArgb: "FFDCFCE7",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });

  wsData.mergeCells(
    dataGroupHeaderRow,
    dataBopisBonusStartCol,
    dataGroupHeaderRow,
    dataBopisBonusTotalCol
  );
  wsData.getCell(dataGroupHeaderRow, dataBopisBonusStartCol).value =
    "ДЗП Факт Бопіс, грн";
  styleRange(
    wsData,
    dataBopisBonusStartCol,
    dataBopisBonusTotalCol,
    dataGroupHeaderRow,
    {
      fillArgb: "FFFEF3C7",
      font: FONT_HEADER,
      border: THIN_BORDER,
      alignment: { vertical: "middle", horizontal: "center" },
    }
  );

  wsData.mergeCells(
    dataGroupHeaderRow,
    dataBaseCol,
    dataGroupHeaderRow,
    dataNetFactCol
  );
  wsData.getCell(dataGroupHeaderRow, dataBaseCol).value = "Підсумок Факт ЗП";
  styleRange(wsData, dataBaseCol, dataNetFactCol, dataGroupHeaderRow, {
    fillArgb: "FFE0F2FE",
    font: FONT_HEADER,
    border: THIN_BORDER,
    alignment: { vertical: "middle", horizontal: "center" },
  });

  wsData.mergeCells(
    dataGroupHeaderRow,
    dataForecastBonusStartCol,
    dataGroupHeaderRow,
    dataNetForecastCol
  );
  wsData.getCell(dataGroupHeaderRow, dataForecastBonusStartCol).value =
    "ДЗП Прогноз та Прогноз ЗП";
  styleRange(
    wsData,
    dataForecastBonusStartCol,
    dataNetForecastCol,
    dataGroupHeaderRow,
    {
      fillArgb: "FFFEF9C3",
      font: FONT_HEADER,
      border: THIN_BORDER,
      alignment: { vertical: "middle", horizontal: "center" },
    }
  );

  const dataColHeaders: Array<{ col: number; label: string; fill: string }> = [
    { col: dataNameCol, label: "Працівник / ДМ", fill: "FFF1F5F9" },
    ...factCats.map((fc, idx) => ({
      col: dataUtBonusStartCol + idx,
      label: fc.name,
      fill: "FFBBF7D0",
    })),
    { col: dataUtBonusTotalCol, label: "УТ разом", fill: "FF86EFAC" },
    ...factCats.map((fc, idx) => ({
      col: dataBopisBonusStartCol + idx,
      label: fc.name,
      fill: "FFFDE68A",
    })),
    { col: dataBopisBonusTotalCol, label: "Бопіс разом", fill: "FFFCD34D" },
    { col: dataBaseCol, label: "Ставка", fill: "FFE0F2FE" },
    { col: dataGrossFactCol, label: "ЗП брутто", fill: "FFBAE6FD" },
    { col: dataNetFactCol, label: "ЗП чистими", fill: "FFBBF7D0" },
    ...factCats.map((fc, idx) => ({
      col: dataForecastBonusStartCol + idx,
      label: `Прогн. ${fc.name}`,
      fill: "FFFEF9C3",
    })),
    { col: dataNetForecastCol, label: "Прогноз ЗП чист.", fill: "FFFEF08A" },
  ];

  for (const h of dataColHeaders) {
    const c = wsData.getCell(dataColHeaderRow, h.col);
    c.value = h.label;
    c.fill = solidFill(h.fill);
    c.font = FONT_HEADER;
    c.border = THIN_BORDER;
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  }
  wsData.getRow(dataGroupHeaderRow).height = 20;
  wsData.getRow(dataColHeaderRow).height = 28;

  const kpiRefs = {
    capThresholdRef: capThrRef,
    capMultiplierRef: capMultRef,
    midHighThresholdRef: midHighThrRef,
    lowThresholdRef: lowThrRef,
    midMultiplierRef: midMultRef,
    lowMultiplierRef: lowMultRef,
  };

  // Хелпер заповнення одного рядка на аркуші «Дані» (працівник або ДМ магазину)
  const fillDataSalaryRow = (params: {
    dr: number;
    tr: number;
    fr: number;
    nameFormula: string | null;
    nameText: string;
    isDmStoreRow: boolean;
    isDmRate: boolean;
    isPartTime: boolean;
    baseFormula: string;
    baseResult: number;
    factNetResult: number;
    factGrossResult: number;
    forecastNetResult: number;
    factCategoryResults: Array<{
      utBonus: number;
      bopisBonus: number;
      forecastBonus: number;
    }>;
  }) => {
    const { dr, tr, fr, isDmRate, isDmStoreRow, isPartTime } = params;
    const rateRowNum = isDmRate ? 3 : 4;
    const bopisMultCellRef = isDmRate ? dmBopisRef : sellerBopisRef;

    const cName = wsData.getCell(dr, dataNameCol);
    cName.value = params.nameFormula
      ? { formula: params.nameFormula, result: params.nameText }
      : params.nameText;
    cName.font = FONT_BOLD;
    cName.border = isDmStoreRow ? SUMMARY_BORDER : THIN_BORDER;

    let utSum = 0;
    let bopisSum = 0;

    factCats.forEach((fc, fIdx) => {
      const rootId = fc.parentCategoryId ?? fc.id;
      const rootIdx = rootIndexById.get(rootId) ?? 0;
      const factPctRef = `Таблиця!${cellRef(factPctCatStartCol + rootIdx, tr)}`;
      const forecastPctRef = `Таблиця!${cellRef(forecastPctCatStartCol + rootIdx, tr)}`;
      const utValRef = `Таблиця!${cellRef(utStartCol + fIdx, fr)}`;
      const bopisValRef = `Таблиця!${cellRef(bopisStartCol + fIdx, fr)}`;
      const rateRef = absRef(dataRatesStartCol + fIdx, rateRowNum);

      // Для парт-таймерів коефіцієнт K завжди 1,0 (без шкали 0,8..1,1)
      const factKExpr = isPartTime
        ? "1"
        : buildKpiMultiplierFormula(factPctRef, kpiRefs);
      const fcstKExpr = isPartTime
        ? "1"
        : buildKpiMultiplierFormula(forecastPctRef, kpiRefs);
      const resItem = params.factCategoryResults[fIdx];
      utSum += resItem?.utBonus ?? 0;
      bopisSum += resItem?.bopisBonus ?? 0;

      const cUt = wsData.getCell(dr, dataUtBonusStartCol + fIdx);
      cUt.value = {
        formula: `${utValRef}*${rateRef}*${factKExpr}`,
        result: Math.round(resItem?.utBonus ?? 0),
      };
      cUt.numFmt = "#,##0";
      cUt.font = FONT_BASE;
      cUt.border = isDmStoreRow ? SUMMARY_BORDER : THIN_BORDER;

      const cBp = wsData.getCell(dr, dataBopisBonusStartCol + fIdx);
      cBp.value = {
        formula: `${bopisValRef}*${bopisMultCellRef}*${rateRef}*${factKExpr}`,
        result: Math.round(resItem?.bopisBonus ?? 0),
      };
      cBp.numFmt = "#,##0";
      cBp.font = FONT_BASE;
      cBp.border = isDmStoreRow ? SUMMARY_BORDER : THIN_BORDER;

      const cFcst = wsData.getCell(dr, dataForecastBonusStartCol + fIdx);
      cFcst.value = {
        formula: `IF(Таблиця!${workedDaysRef}>0,(${utValRef}+${bopisValRef}*${bopisMultCellRef})*(Таблиця!${daysInMonthRef}/Таблиця!${workedDaysRef})*${rateRef}*${fcstKExpr},0)`,
        result: Math.round(resItem?.forecastBonus ?? 0),
      };
      cFcst.numFmt = "#,##0";
      cFcst.font = FONT_BASE;
      cFcst.border = isDmStoreRow ? SUMMARY_BORDER : THIN_BORDER;
    });

    const cUtTot = wsData.getCell(dr, dataUtBonusTotalCol);
    cUtTot.value = {
      formula:
        F > 0
          ? `SUM(${cellRef(dataUtBonusStartCol, dr)}:${cellRef(dataUtBonusStartCol + F - 1, dr)})`
          : "0",
      result: Math.round(utSum),
    };
    cUtTot.numFmt = "#,##0";
    cUtTot.font = FONT_BOLD;
    cUtTot.border = isDmStoreRow ? SUMMARY_BORDER : THIN_BORDER;

    const cBpTot = wsData.getCell(dr, dataBopisBonusTotalCol);
    cBpTot.value = {
      formula:
        F > 0
          ? `SUM(${cellRef(dataBopisBonusStartCol, dr)}:${cellRef(dataBopisBonusStartCol + F - 1, dr)})`
          : "0",
      result: Math.round(bopisSum),
    };
    cBpTot.numFmt = "#,##0";
    cBpTot.font = FONT_BOLD;
    cBpTot.border = isDmStoreRow ? SUMMARY_BORDER : THIN_BORDER;

    const cBase = wsData.getCell(dr, dataBaseCol);
    cBase.value = { formula: params.baseFormula, result: params.baseResult };
    cBase.numFmt = "#,##0";
    cBase.font = FONT_BASE;
    cBase.border = isDmStoreRow ? SUMMARY_BORDER : THIN_BORDER;

    const cGross = wsData.getCell(dr, dataGrossFactCol);
    cGross.value = {
      formula: `${cellRef(dataUtBonusTotalCol, dr)}+${cellRef(dataBopisBonusTotalCol, dr)}+${cellRef(dataBaseCol, dr)}`,
      result: params.factGrossResult,
    };
    cGross.numFmt = "#,##0";
    cGross.font = FONT_BOLD;
    cGross.border = isDmStoreRow ? SUMMARY_BORDER : THIN_BORDER;

    const cNet = wsData.getCell(dr, dataNetFactCol);
    cNet.value = {
      formula: `ROUND(${cellRef(dataGrossFactCol, dr)}*(1-${taxRateRef}),0)`,
      result: params.factNetResult,
    };
    cNet.numFmt = "#,##0";
    cNet.fill = solidFill("FFDCFCE7");
    cNet.font = FONT_BOLD;
    cNet.border = isDmStoreRow ? SUMMARY_BORDER : THIN_BORDER;

    const cFcstNet = wsData.getCell(dr, dataNetForecastCol);
    const fcstSumRange =
      F > 0
        ? `SUM(${cellRef(dataForecastBonusStartCol, dr)}:${cellRef(dataForecastBonusStartCol + F - 1, dr)})`
        : "0";
    cFcstNet.value = {
      formula: `IF(Таблиця!${workedDaysRef}>0,ROUND((${fcstSumRange}+${cellRef(dataBaseCol, dr)})*(1-${taxRateRef}),0),0)`,
      result: params.forecastNetResult,
    };
    cFcstNet.numFmt = "#,##0";
    cFcstNet.fill = solidFill("FFFEF9C3");
    cFcstNet.font = FONT_BOLD;
    cFcstNet.border = isDmStoreRow ? SUMMARY_BORDER : THIN_BORDER;

    if (isDmStoreRow) {
      for (let c = 1; c <= dataNetForecastCol; c += 1) {
        if (c !== dataNetFactCol && c !== dataNetForecastCol) {
          wsData.getCell(dr, c).fill = solidFill("FFDBEAFE");
        }
      }
      wsData.getRow(dr).height = 22;
    } else {
      wsData.getRow(dr).height = 20;
    }
  };

  // Рядки продавців на «Дані»
  empRows.forEach((emp, idx) => {
    const tr = topEmpStartRow + idx;
    const fr = factEmpStartRow + idx;
    const dr = dataEmpStartRow + idx;
    const isDmRate = emp.salaryTier === "dm";
    const bopisMult =
      (isDmRate
        ? salaryConfig.dmBopisMultiplierPercent
        : salaryConfig.sellerBopisMultiplierPercent) / 100;

    fillDataSalaryRow({
      dr,
      tr,
      fr,
      nameFormula: `Таблиця!D${tr}`,
      nameText: emp.displayName,
      isDmStoreRow: false,
      isDmRate,
      isPartTime: emp.isPartTime,
      baseFormula: `IF(OR(Таблиця!C${tr}>0,Таблиця!${cellRef(factTotalCol, fr)}>0,Таблиця!${cellRef(planTotalCol, tr)}>0),IF(LEFT(Таблиця!B${tr},2)="ДМ",${dmBaseRef},IF(LEFT(Таблиця!B${tr},1)="С",${seniorBaseRef},${sellerBaseRef}))*Таблиця!A${tr},0)`,
      baseResult: emp.baseSalaryGross,
      factGrossResult: emp.factGrossSalary ?? 0,
      factNetResult: emp.factNetSalary ?? 0,
      forecastNetResult: emp.forecastNetSalary ?? 0,
      factCategoryResults: emp.factCategories.map((fc) => {
        const denom = fc.utAmount + fc.bopisAmount * bopisMult;
        const utShare = denom > 0 ? fc.utAmount / denom : 1;
        const utBonus = fc.factBonusGross * utShare;
        const bopisBonus = fc.factBonusGross - utBonus;
        return {
          utBonus,
          bopisBonus,
          forecastBonus: fc.forecastBonusGross,
        };
      }),
    });
  });

  // Підсумковий рядок ДМ (Магазин) на «Дані»
  const dmBopisMult = salaryConfig.dmBopisMultiplierPercent / 100;
  fillDataSalaryRow({
    dr: dataStoreRow,
    tr: storePlanRow,
    fr: storeFactRow,
    nameFormula: null,
    nameText: "ДМ (Магазин)",
    isDmStoreRow: true,
    isDmRate: true,
    isPartTime: false,
    baseFormula: dmBaseRef,
    baseResult: dashboard.storeRow.dmBaseSalaryGross,
    factGrossResult: dashboard.storeRow.dmFactGrossSalary ?? 0,
    factNetResult: dashboard.storeRow.dmFactNetSalary ?? 0,
    forecastNetResult: dashboard.storeRow.dmForecastNetSalary ?? 0,
    factCategoryResults: dashboard.storeRow.factCategories.map((fc) => {
      const denom = fc.utAmount + fc.bopisAmount * dmBopisMult;
      const utShare = denom > 0 ? fc.utAmount / denom : 1;
      const utBonus = fc.factBonusGross * utShare;
      const bopisBonus = fc.factBonusGross - utBonus;
      return {
        utBonus,
        bopisBonus,
        forecastBonus: fc.forecastBonusGross,
      };
    }),
  });

  // =========================================================================
  // ШИРИНИ КОЛОНОК (читабельно без «###»)
  // =========================================================================
  const maxMainCol = Math.max(topLastCol, bottomLastCol, daily110StartCol + R, 18);
  for (let c = 1; c <= maxMainCol; c += 1) {
    let width = 12.5;
    if (c === 1) width = 8.5;
    else if (c === 2) width = 8.5;
    else if (c === 3) width = 9.5;
    else if (c === 4) width = 22;
    else if (c === spacerCol) width = 3;
    else if (c === planTotalCol) width = 14;
    else if (c >= factSalaryCol && c <= forecastSalaryCol) width = 13.5;
    wsMain.getColumn(c).width = width;
  }

  wsData.getColumn(1).width = 22;
  for (let c = 2; c <= Math.max(dataNetForecastCol, dataMetaValCol + 2); c += 1) {
    wsData.getColumn(c).width =
      c === dataMetaLabelCol || c === dataMetaValCol + 1 ? 16 : 13;
  }

  const rawBuffer: ExcelBuffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(rawBuffer);
}

/**
 * Генерує `.xlsx`-файл таблиці показників продавців магазину та ініціює його завантаження у браузері.
 */
export async function downloadStoreSalesPlanExcel(
  input: StoreSalesExcelExportInput
): Promise<GeneratedStoreSalesExcel> {
  const bytes = await buildStoreSalesPlanWorkbookBuffer(input);
  const blob = new Blob([bytes as unknown as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const slug = sanitizeFileSlug(input.storeName) || "magazyn";
  const fileName = `pokaznyky-prodavtsiv-${slug}-${input.dashboard.periodMonth}.xlsx`;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);

  return {
    blob,
    fileName,
    sizeBytes: blob.size,
  };
}
