"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  PieChart,
  Upload,
} from "lucide-react";
import {
  computeSalesPlanSummary,
  formatPeriodMonthUk,
  formatRatingValue,
  formatUahAmount,
  getActivePlanRootCategories,
  getOrderedFactCategories,
  normalizeNetworkNpsRowIdentity,
  resolveStoreCategoryShares,
  type RatingMonthlyPlanShares,
  type RatingPlanCategory,
  type RatingSnapshot,
  type RatingStorePlan,
  type RatingStoreRef,
} from "@ses-helper/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  detectSalesPlanColumnRoles,
  extractPlanSharesFromSheet,
  parseSalesPlanWorkbook,
  type ParsedPlanSheet,
  type PlanColRole,
  type SalesPlanImportMode,
} from "@/lib/ratings/sales-plan-excel-parser";
import {
  saveStorePlansAndActualsAction,
  type RatingsActionState,
  type StorePlanAndActualInput,
} from "./actions";

interface ImportSalesPlanDialogProps {
  periodMonth: string;
  snapshotDate?: string;
  sliceLabel?: string;
  stores: RatingStoreRef[];
  storeReportAliases: Record<string, string>;
  snapshotsByStoreId?: Map<string, RatingSnapshot>;
  planCategories: RatingPlanCategory[];
  monthlyPlanShares: RatingMonthlyPlanShares[];
  storePlans: RatingStorePlan[];
  closedMonths?: readonly string[];
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState, meta?: { periodMonth: string }) => void;
}

const IMPORT_MODE_OPTIONS: Array<{
  value: SalesPlanImportMode;
  label: string;
}> = [
  { value: "plan", label: "Файл плану (сума + %)" },
  { value: "actuals", label: "Файл факту (продажі)" },
  { value: "mixed", label: "План + факт разом" },
];

export function ImportSalesPlanDialog({
  periodMonth,
  snapshotDate,
  sliceLabel,
  stores,
  storeReportAliases,
  snapshotsByStoreId,
  planCategories,
  monthlyPlanShares,
  storePlans,
  closedMonths = [],
  trigger,
  onSuccess,
}: ImportSalesPlanDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [targetMonth, setTargetMonth] = React.useState(periodMonth);
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [sheets, setSheets] = React.useState<ParsedPlanSheet[]>([]);
  const [selectedSheetIndex, setSelectedSheetIndex] = React.useState(0);
  const [importMode, setImportMode] =
    React.useState<SalesPlanImportMode>("plan");
  const [colRoles, setColRoles] = React.useState<PlanColRole[]>([]);
  const [rowStoreIds, setRowStoreIds] = React.useState<string[]>([]);
  const [manualAliases, setManualAliases] = React.useState<
    Record<string, string | null>
  >({});
  const [applyMonthlyShares, setApplyMonthlyShares] = React.useState(true);
  const [rowFilter, setRowFilter] = React.useState<"matched" | "all">("matched");

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isParsing, setIsParsing] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Планові (кореневі) категорії — для часток (%)
  const planRootCategories = React.useMemo(
    () => getActivePlanRootCategories(planCategories),
    [planCategories]
  );

  // Усі активні факт-категорії (включно з підкатегоріями оплати)
  const activeCategories = React.useMemo(
    () => getOrderedFactCategories(planCategories),
    [planCategories]
  );

  const storeByCanonicalKey = React.useMemo(() => {
    const map = new Map<string, RatingStoreRef>();
    for (const st of stores) {
      const id = normalizeNetworkNpsRowIdentity(st.storeName);
      if (id.rowKind === "store") {
        map.set(id.canonicalKey, st);
      }
    }
    return map;
  }, [stores]);

  const storeIdSet = React.useMemo(
    () => new Set(stores.map((s) => s.id)),
    [stores]
  );

  const autoMatchStoreId = React.useCallback(
    (rawStoreName: string, isSummaryRow: boolean): string => {
      if (isSummaryRow) return "skip";
      const clean = rawStoreName.trim();
      if (!clean) return "skip";
      const id = normalizeNetworkNpsRowIdentity(clean);
      if (id.rowKind !== "store") return "skip";
      const aliased = storeReportAliases[id.canonicalKey];
      if (aliased && storeIdSet.has(aliased)) return aliased;
      const auto = storeByCanonicalKey.get(id.canonicalKey);
      if (auto) return auto.id;

      const lower = clean.toLowerCase();
      const exact = stores.find((s) => s.storeName.toLowerCase() === lower);
      return exact ? exact.id : "skip";
    },
    [storeReportAliases, storeIdSet, storeByCanonicalKey, stores]
  );

  const applySheet = React.useCallback(
    (sheet: ParsedPlanSheet, modeOverride?: SalesPlanImportMode) => {
      const nextMode = modeOverride ?? sheet.detectedMode;
      const roles = detectSalesPlanColumnRoles(
        sheet.columns,
        activeCategories,
        nextMode
      );
      setImportMode(nextMode);
      setColRoles(roles);

      const storeColIdx = Math.max(
        0,
        roles.findIndex((r) => r === "store")
      );
      const matchedIds = sheet.rows.map((row) =>
        autoMatchStoreId(row.cells[storeColIdx]?.text ?? "", row.isSummaryRow)
      );
      setRowStoreIds(matchedIds);
      setManualAliases({});
      setApplyMonthlyShares(roles.some((r) => r.startsWith("share:")));
      setRowFilter(matchedIds.some((id) => id !== "skip") ? "matched" : "all");
    },
    [activeCategories, autoMatchStoreId]
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setTargetMonth(periodMonth);
    } else {
      setFileName(null);
      setSheets([]);
      setSelectedSheetIndex(0);
      setImportMode("plan");
      setColRoles([]);
      setRowStoreIds([]);
      setManualAliases({});
      setApplyMonthlyShares(true);
      setRowFilter("matched");
      setErrorMessage(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const isTargetMonthClosed = closedMonths.includes(targetMonth);
  const isSameAsActiveSliceMonth = targetMonth === periodMonth;

  const handleDownloadTemplate = async () => {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    const headers = [
      "Магазин",
      `План ${formatPeriodMonthUk(targetMonth)}`,
      ...activeCategories.map((c) => `Факт: ${c.name} (грн)`),
    ];
    const rows = [
      headers,
      ...stores.map((st) => {
        const existingPlan = storePlans.find(
          (p) => p.storeId === st.id && p.periodMonth === targetMonth
        );
        return [
          st.storeName,
          existingPlan && existingPlan.totalPlanAmount > 0
            ? Math.round(existingPlan.totalPlanAmount)
            : "",
          ...activeCategories.map(() => ""),
        ];
      }),
    ];
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet["!cols"] = headers.map((_, idx) => ({ wch: idx === 0 ? 28 : 22 }));
    XLSX.utils.book_append_sheet(wb, sheet, "План_і_факт");
    XLSX.writeFile(wb, `План_продажів_${targetMonth}.xlsx`);
  };

  const handleFileChange = async (file: File) => {
    setErrorMessage(null);
    setIsParsing(true);
    try {
      const XLSX = await import("xlsx");
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });

      const parsedSheets = parseSalesPlanWorkbook(XLSX, wb, activeCategories);
      if (parsedSheets.length === 0) {
        setErrorMessage("У файлі не знайдено таблиці з заголовками та рядками.");
        return;
      }

      setFileName(file.name);
      setSheets(parsedSheets);
      setSelectedSheetIndex(0);
      if (
        parsedSheets[0].detectedPeriodMonth &&
        !closedMonths.includes(parsedSheets[0].detectedPeriodMonth)
      ) {
        setTargetMonth(parsedSheets[0].detectedPeriodMonth);
      }
      applySheet(parsedSheets[0]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Не вдалося прочитати Excel/CSV файл."
      );
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const currentSheet = sheets[selectedSheetIndex] ?? null;
  const storeColIdx = colRoles.findIndex((r) => r === "store");
  const planColIdx = colRoles.findIndex((r) => r === "plan_total");

  const extractedShares = React.useMemo(() => {
    if (!currentSheet) {
      return {
        networkShares: {} as Record<string, number>,
        hasShareColumns: false,
        totalSharePercent: 0,
        rowCustomShares: new Map<number, Record<string, number>>(),
      };
    }
    return extractPlanSharesFromSheet(currentSheet, colRoles);
  }, [currentSheet, colRoles]);

  // Ефективні помісячні частки для попереднього перегляду (із урахуванням нових часток з файлу)
  const previewMonthlyPlanShares = React.useMemo<RatingMonthlyPlanShares[]>(() => {
    if (!applyMonthlyShares || !extractedShares.hasShareColumns) {
      return monthlyPlanShares;
    }
    const others = monthlyPlanShares.filter(
      (m) => m.periodMonth !== targetMonth
    );
    return [
      ...others,
      {
        periodMonth: targetMonth,
        categoryShares: extractedShares.networkShares,
        createdAt: "",
        updatedAt: "",
      },
    ];
  }, [
    applyMonthlyShares,
    extractedShares,
    monthlyPlanShares,
    targetMonth,
  ]);

  const preparedEntries = React.useMemo<StorePlanAndActualInput[]>(() => {
    if (!currentSheet) return [];

    const byStore = new Map<string, StorePlanAndActualInput>();
    currentSheet.rows.forEach((row, rIdx) => {
      const storeId = rowStoreIds[rIdx] ?? "skip";
      if (storeId === "skip") return;

      const parsedPlan =
        planColIdx >= 0 ? (row.cells[planColIdx]?.money ?? null) : null;

      const actualsByCategory: Record<string, number | null> = {};
      let hasAnyActualCol = false;
      colRoles.forEach((role, cIdx) => {
        if (role.startsWith("actual:")) {
          hasAnyActualCol = true;
          const catId = role.slice("actual:".length);
          const val = row.cells[cIdx]?.money ?? null;
          if (val !== null) {
            actualsByCategory[catId] = val;
          }
        }
      });

      const hasActualValues = Object.keys(actualsByCategory).length > 0;
      if (parsedPlan === null && !hasActualValues) return;

      const customRowShares = applyMonthlyShares
        ? extractedShares.rowCustomShares.get(row.rowIndex)
        : undefined;

      const snap = isSameAsActiveSliceMonth
        ? snapshotsByStoreId?.get(storeId)
        : undefined;
      byStore.set(storeId, {
        storeId,
        totalPlanAmount: parsedPlan !== null ? parsedPlan : undefined,
        categoryShares: customRowShares ? customRowShares : undefined,
        snapshotId: snap?.id ?? null,
        actualsByCategory:
          hasAnyActualCol && hasActualValues ? actualsByCategory : undefined,
      });
    });

    return Array.from(byStore.values());
  }, [
    currentSheet,
    rowStoreIds,
    planColIdx,
    colRoles,
    applyMonthlyShares,
    extractedShares,
    isSameAsActiveSliceMonth,
    snapshotsByStoreId,
  ]);

  const willUpdateMonthlyShares =
    applyMonthlyShares && extractedShares.hasShareColumns;
  const canImport =
    !isTargetMonthClosed &&
    /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(targetMonth) &&
    (preparedEntries.length > 0 || willUpdateMonthlyShares);

  const roleSelectOptions = React.useMemo(
    () => [
      { value: "ignore", label: "— Пропустити —" },
      { value: "store", label: "Магазин" },
      { value: "plan_total", label: "Загальний план (грн)" },
      ...planRootCategories.map((cat) => ({
        value: `share:${cat.id}`,
        label: `Частка %: ${cat.name}`,
      })),
      ...activeCategories.map((cat) => ({
        value: `actual:${cat.id}`,
        label: `Факт: ${cat.name} (грн)`,
      })),
    ],
    [planRootCategories, activeCategories]
  );

  const handleModeChange = (nextMode: SalesPlanImportMode) => {
    if (!currentSheet) return;
    setImportMode(nextMode);
    const roles = detectSalesPlanColumnRoles(
      currentSheet.columns,
      activeCategories,
      nextMode
    );
    setColRoles(roles);
    setApplyMonthlyShares(roles.some((r) => r.startsWith("share:")));
  };

  const handleBindRowStore = (rIdx: number, nextVal: string) => {
    setRowStoreIds((prev) => {
      const next = [...prev];
      next[rIdx] = nextVal;
      return next;
    });
    if (currentSheet && storeColIdx >= 0) {
      const rawName = currentSheet.rows[rIdx]?.cells[storeColIdx]?.text ?? "";
      const identity = normalizeNetworkNpsRowIdentity(rawName);
      if (identity.rowKind === "store") {
        setManualAliases((prev) => ({
          ...prev,
          [identity.canonicalKey]: nextVal === "skip" ? null : nextVal,
        }));
      }
    }
  };

  const handleImport = async () => {
    if (!canImport || isSubmitting) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const res = await saveStorePlansAndActualsAction({
        periodMonth: targetMonth,
        snapshotDate: isSameAsActiveSliceMonth ? snapshotDate : undefined,
        entries: preparedEntries,
        monthlyCategoryShares: willUpdateMonthlyShares
          ? extractedShares.networkShares
          : undefined,
        aliasUpdates:
          Object.keys(manualAliases).length > 0 ? manualAliases : undefined,
      });
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      setOpen(false);
      onSuccess(res, { periodMonth: targetMonth });
    } finally {
      setIsSubmitting(false);
    }
  };

  const dataRowIndices = React.useMemo(() => {
    if (!currentSheet) return [];
    return currentSheet.rows
      .map((row, idx) => ({ row, idx, boundId: rowStoreIds[idx] ?? "skip" }))
      .filter((item) => !item.row.isSummaryRow);
  }, [currentSheet, rowStoreIds]);

  const matchedRowsCount = React.useMemo(
    () => dataRowIndices.filter((item) => item.boundId !== "skip").length,
    [dataRowIndices]
  );

  const visiblePreviewRows = React.useMemo(() => {
    if (rowFilter === "matched") {
      return dataRowIndices.filter((item) => item.boundId !== "skip");
    }
    return dataRowIndices;
  }, [dataRowIndices, rowFilter]);

  const hasAnyActualColMapped = colRoles.some((r) => r.startsWith("actual:"));
  const isExtractedSumExact100 =
    Math.abs(extractedShares.totalSharePercent - 100) < 0.05;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Імпорт плану (Excel)</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            <span>Імпорт плану, часток та факту з Excel</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Підтримує робочі таблиці плану (об&apos;єднані заголовки{" "}
            <strong className="text-foreground">Послуги / АСС / ОТ</strong>,
            частки <strong className="text-foreground">%</strong>, суми з
            комами) та звіти факту. Збережеться у робочий місяць{" "}
            <strong className="text-foreground">
              {formatPeriodMonthUk(targetMonth)}
            </strong>
            {isSameAsActiveSliceMonth && sliceLabel ? (
              <>
                {" "}
                (зріз <strong className="text-foreground">«{sliceLabel}»</strong>)
              </>
            ) : (
              " (відкриє звітний період автоматично)"
            )}
            .
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Вибір робочого місяця */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/20 px-3.5 py-2.5">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <Label
                  htmlFor="import-plan-working-month"
                  className="text-xs font-semibold text-foreground"
                >
                  Робочий місяць
                </Label>
                {currentSheet?.detectedPeriodMonth === targetMonth ? (
                  <Badge
                    variant="outline"
                    className="h-4 border-emerald-500/40 bg-emerald-500/10 px-1.5 text-[10px] text-emerald-700 dark:text-emerald-300"
                  >
                    Визначено з файлу
                  </Badge>
                ) : null}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Якщо за цей місяць ще немає зрізів — звітність відкриється
                автоматично.
              </p>
            </div>
            <Input
              id="import-plan-working-month"
              type="month"
              value={targetMonth}
              onChange={(e) => setTargetMonth(e.target.value)}
              className="h-8 w-44 bg-card text-xs font-semibold"
              required
            />
          </div>

          {isTargetMonthClosed ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                Місяць «{formatPeriodMonthUk(targetMonth)}» вже закрито в архів
                («Історія»). Оберіть інший відкритий робочий місяць.
              </AlertDescription>
            </Alert>
          ) : null}

          {/* Зона завантаження файлу */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border bg-muted/20 p-3.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileChange(file);
              }}
            />

            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                {isParsing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
              </div>
              <div className="text-xs">
                <p className="font-medium text-foreground">
                  {fileName
                    ? `Завантажено: ${fileName}`
                    : "Оберіть файл .xlsx, .xls або .csv"}
                </p>
                <p className="text-muted-foreground">
                  Автоматично визначає підключені магазини, частки % і пропускає
                  підсумкові рядки.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 gap-1.5 text-xs"
                onClick={() => void handleDownloadTemplate()}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Шаблон Excel</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 bg-card text-xs"
                disabled={isParsing}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{fileName ? "Інший файл" : "Обрати файл"}</span>
              </Button>
            </div>
          </div>

          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {errorMessage}
              </AlertDescription>
            </Alert>
          ) : null}

          {currentSheet ? (
            <>
              {/* Попередження, якщо місяць у файлі відрізняється від обраного */}
              {currentSheet.detectedPeriodMonth &&
              currentSheet.detectedPeriodMonth !== targetMonth ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/45 bg-amber-500/[0.08] px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div>
                    У заголовку файлу розпізнано{" "}
                    <strong>
                      {formatPeriodMonthUk(currentSheet.detectedPeriodMonth)}
                    </strong>
                    {closedMonths.includes(currentSheet.detectedPeriodMonth)
                      ? " (цей місяць уже закрито в архів)"
                      : ""}
                    , а зараз обрано{" "}
                    <strong>{formatPeriodMonthUk(targetMonth)}</strong>. Дані
                    збережуться саме за{" "}
                    <strong>{formatPeriodMonthUk(targetMonth)}</strong>.
                  </div>
                </div>
              ) : null}

              {/* Перемикач режиму файлу + вибір аркуша */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Тип файлу:
                  </span>
                  <div
                    role="tablist"
                    className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
                  >
                    {IMPORT_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        role="tab"
                        aria-selected={importMode === opt.value}
                        onClick={() => handleModeChange(opt.value)}
                        className={cn(
                          "h-7 rounded-md px-2.5 text-xs font-medium transition-colors",
                          importMode === opt.value
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {sheets.length > 1 ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Аркуш:</span>
                    <AppSelect
                      ariaLabel="Аркуш Excel"
                      size="sm"
                      value={String(selectedSheetIndex)}
                      onValueChange={(v) => {
                        const idx = Number(v);
                        setSelectedSheetIndex(idx);
                        if (sheets[idx]) applySheet(sheets[idx]);
                      }}
                      className="w-44"
                      options={sheets.map((s, idx) => ({
                        value: String(idx),
                        label: s.name,
                      }))}
                    />
                  </div>
                ) : null}
              </div>

              {/* Автоматично витягнуті помісячні частки % */}
              {extractedShares.hasShareColumns ? (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.05] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
                      <input
                        type="checkbox"
                        checked={applyMonthlyShares}
                        onChange={(e) =>
                          setApplyMonthlyShares(e.target.checked)
                        }
                        className="h-4 w-4 rounded border-border accent-primary"
                      />
                      <PieChart className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        Оновити частки на {formatPeriodMonthUk(targetMonth)} для
                        всіх магазинів із файлу
                      </span>
                    </label>

                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[11px] tabular-nums",
                        isExtractedSumExact100
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      )}
                    >
                      Сума:{" "}
                      {formatRatingValue(
                        extractedShares.totalSharePercent,
                        "%"
                      )}
                    </Badge>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {planRootCategories.map((cat) => {
                      const val = extractedShares.networkShares[cat.id];
                      if (val === undefined) return null;
                      return (
                        <span
                          key={cat.id}
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-xs"
                        >
                          <span className="text-muted-foreground">
                            {cat.name}:
                          </span>
                          <strong className="font-semibold tabular-nums text-foreground">
                            {formatRatingValue(val, "%")}
                          </strong>
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Призначення колонок */}
              <div className="space-y-2 rounded-xl border border-border bg-muted/15 p-3">
                <p className="text-xs font-semibold text-foreground">
                  Призначення колонок таблиці
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {currentSheet.columns.map((col, cIdx) => {
                    const role = colRoles[cIdx] ?? "ignore";
                    const isSkippedPlanCalc =
                      role === "ignore" &&
                      importMode === "plan" &&
                      col.isMergedChild &&
                      col.moneyRatio >= 0.5;

                    return (
                      <div
                        key={cIdx}
                        className="space-y-1 rounded-lg border border-border bg-card p-2"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <p
                            className="truncate text-[11px] font-medium text-foreground"
                            title={col.displayHeader}
                          >
                            {col.displayHeader}
                          </p>
                          {isSkippedPlanCalc ? (
                            <span className="shrink-0 text-[10px] text-muted-foreground">
                              розрах.
                            </span>
                          ) : null}
                        </div>
                        <AppSelect
                          ariaLabel={`Роль колонки ${col.displayHeader}`}
                          size="sm"
                          value={role}
                          onValueChange={(v) =>
                            setColRoles((prev) => {
                              const next = [...prev];
                              next[cIdx] = v as PlanColRole;
                              return next;
                            })
                          }
                          className="h-7 w-full text-[11px]"
                          options={roleSelectOptions}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Попередній перегляд рядків */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      role="tablist"
                      className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={rowFilter === "matched"}
                        onClick={() => setRowFilter("matched")}
                        className={cn(
                          "h-6 rounded-md px-2 text-[11px] font-medium transition-colors",
                          rowFilter === "matched"
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        Підключені ({matchedRowsCount})
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={rowFilter === "all"}
                        onClick={() => setRowFilter("all")}
                        className={cn(
                          "h-6 rounded-md px-2 text-[11px] font-medium transition-colors",
                          rowFilter === "all"
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        Усі рядки ({dataRowIndices.length})
                      </button>
                    </div>

                    {currentSheet.summaryRowsCount > 0 ? (
                      <span className="text-[11px] text-muted-foreground">
                        Пропущено підсумків: {currentSheet.summaryRowsCount}
                      </span>
                    ) : null}
                  </div>

                  <Badge variant="secondary" className="text-xs">
                    Готово магазинів: {preparedEntries.length}
                  </Badge>
                </div>

                {visiblePreviewRows.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                    {rowFilter === "matched"
                      ? "Не знайдено автоматично прив'язаних підключених магазинів — перемкніться на «Усі рядки», щоб прив'язати вручну."
                      : "У таблиці немає рядків магазинів."}
                  </p>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-border">
                    <div className="max-h-[300px] overflow-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs">
                          <tr>
                            <th className="border-b border-r border-border px-2.5 py-2 font-semibold text-muted-foreground">
                              Рядок у файлі
                            </th>
                            <th className="w-48 border-b border-r border-border px-2.5 py-2 font-semibold text-muted-foreground">
                              Магазин у системі
                            </th>
                            <th className="border-b border-r border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                              План (грн)
                            </th>
                            {hasAnyActualColMapped ? (
                              <>
                                <th className="border-b border-r border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                                  Факт (грн)
                                </th>
                                <th className="border-b border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                                  Викон. %
                                </th>
                              </>
                            ) : (
                              planRootCategories.map((cat) => (
                                <th
                                  key={cat.id}
                                  className="min-w-[100px] border-b border-r border-border px-2.5 py-2 text-right font-semibold leading-tight text-muted-foreground whitespace-normal last:border-r-0"
                                >
                                  {cat.name}
                                </th>
                              ))
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/70">
                          {visiblePreviewRows.map(({ row, idx, boundId }) => {
                            const rawLabel =
                              storeColIdx >= 0
                                ? (row.cells[storeColIdx]?.text ?? "")
                                : `Рядок ${idx + 1}`;
                            const planVal =
                              planColIdx >= 0
                                ? (row.cells[planColIdx]?.money ?? null)
                                : null;
                            const existingPlan =
                              boundId !== "skip"
                                ? storePlans.find(
                                    (p) =>
                                      p.storeId === boundId &&
                                      p.periodMonth === targetMonth
                                  )
                                : undefined;
                            const customRowShares = applyMonthlyShares
                              ? extractedShares.rowCustomShares.get(row.rowIndex)
                              : undefined;
                            const resolvedShares = resolveStoreCategoryShares(
                              planCategories,
                              customRowShares
                                ? { categoryShares: customRowShares }
                                : existingPlan,
                              previewMonthlyPlanShares,
                              targetMonth
                            );
                            const actualMap = new Map<string, number>();
                            colRoles.forEach((role, cIdx) => {
                              if (role.startsWith("actual:")) {
                                const catId = role.slice("actual:".length);
                                const v = row.cells[cIdx]?.money ?? null;
                                if (v !== null) actualMap.set(catId, v);
                              }
                            });
                            const effectivePlan =
                              planVal ?? existingPlan?.totalPlanAmount ?? null;
                            const calc = computeSalesPlanSummary({
                              totalPlanAmount: effectivePlan,
                              categories: activeCategories,
                              categoryShares: resolvedShares.shares,
                              actualsByCategory: actualMap,
                            });

                            return (
                              <tr
                                key={idx}
                                className={
                                  boundId === "skip" ? "opacity-55" : ""
                                }
                              >
                                <td className="border-r border-border/60 px-2.5 py-1.5 font-medium text-foreground">
                                  {rawLabel || "—"}
                                </td>
                                <td className="border-r border-border/60 px-2 py-1.5">
                                  <AppSelect
                                    ariaLabel={`Магазин для рядка ${idx + 1}`}
                                    size="sm"
                                    value={boundId}
                                    onValueChange={(v) =>
                                      handleBindRowStore(idx, v)
                                    }
                                    className="h-7 w-full text-[11px]"
                                    options={[
                                      { value: "skip", label: "Пропустити" },
                                      ...stores.map((s) => ({
                                        value: s.id,
                                        label: s.storeName,
                                      })),
                                    ]}
                                  />
                                </td>
                                <td className="border-r border-border/60 px-2.5 py-1.5 text-right font-semibold tabular-nums">
                                  {planVal !== null
                                    ? formatUahAmount(planVal)
                                    : "—"}
                                </td>
                                {hasAnyActualColMapped ? (
                                  <>
                                    <td className="border-r border-border/60 px-2.5 py-1.5 text-right tabular-nums">
                                      {calc.totalActualAmount !== null
                                        ? formatUahAmount(
                                            calc.totalActualAmount
                                          )
                                        : "—"}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums">
                                      {formatRatingValue(
                                        calc.totalCompletionPercent,
                                        "%"
                                      )}
                                    </td>
                                  </>
                                ) : (
                                  calc.categories.map((cat) => (
                                    <td
                                      key={cat.categoryId}
                                      className="border-r border-border/60 px-2.5 py-1.5 text-right tabular-nums text-muted-foreground last:border-r-0"
                                    >
                                      {formatUahAmount(cat.planAmount)}
                                    </td>
                                  ))
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-5 py-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpen(false)}
            disabled={isSubmitting}
          >
            Скасувати
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!canImport || isSubmitting}
            onClick={() => void handleImport()}
          >
            {isSubmitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            <span>
              Імпортувати
              {preparedEntries.length > 0
                ? ` (${preparedEntries.length} маг.${willUpdateMonthlyShares ? " + частки" : ""})`
                : willUpdateMonthlyShares
                  ? " (частки місяця)"
                  : ""}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
