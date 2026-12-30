"use client";

import * as React from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  Globe2,
  Loader2,
  Sparkles,
  Trophy,
  Upload,
  X,
} from "lucide-react";
import {
  computeNpsMetrics,
  formatDateUk,
  formatPeriodMonthUk,
  formatRatingValue,
  type NpsThresholds,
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
import { AppSelect } from "@/components/ui/select";
import {
  mergeNetworkParsedReports,
  parseNetworkExcelFile,
  type MergedNetworkImportRow,
  type ParsedNetworkWorkbookResult,
} from "@/lib/ratings/network-nps-parser";
import { cn } from "@/lib/utils";
import {
  batchImportNetworkNpsAction,
  type RatingsActionState,
} from "./actions";
import { NpsMetricCell } from "./nps-summary-cards";

interface NetworkNpsImportDialogProps {
  slice: {
    periodMonth: string;
    snapshotDate: string;
    label: string;
    isMonthlySummary: boolean;
  };
  stores: RatingStoreRef[];
  storeReportAliases: Record<string, string>;
  npsThresholds: NpsThresholds;
  triggerVariant?: "default" | "outline";
  onSuccess: (
    state: RatingsActionState,
    meta?: { periodMonth: string; snapshotDate: string }
  ) => void;
}

export function NetworkNpsImportDialog({
  slice,
  stores,
  storeReportAliases,
  npsThresholds,
  triggerVariant = "default",
  onSuccess,
}: NetworkNpsImportDialogProps) {
  const [open, setOpen] = React.useState(false);

  const [npsReport, setNpsReport] =
    React.useState<ParsedNetworkWorkbookResult | null>(null);
  const [loyaltyReport, setLoyaltyReport] =
    React.useState<ParsedNetworkWorkbookResult | null>(null);
  const [isParsingSlot, setIsParsingSlot] = React.useState<
    "nps" | "loyalty" | null
  >(null);
  const [dragOverSlot, setDragOverSlot] = React.useState<
    "nps" | "loyalty" | null
  >(null);
  const [slotNotice, setSlotNotice] = React.useState<string | null>(null);
  const [parseError, setParseError] = React.useState<string | null>(null);

  // Ручні зміни прив'язки canonicalKey -> storeId (або null для відв'язки)
  const [manualBindings, setManualBindings] = React.useState<
    Record<string, string | null>
  >({});
  const [previewFilter, setPreviewFilter] = React.useState<
    "all" | "linked" | "issues"
  >("all");

  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const npsInputRef = React.useRef<HTMLInputElement>(null);
  const loyaltyInputRef = React.useRef<HTMLInputElement>(null);

  const resetState = React.useCallback(() => {
    setNpsReport(null);
    setLoyaltyReport(null);
    setIsParsingSlot(null);
    setDragOverSlot(null);
    setSlotNotice(null);
    setParseError(null);
    setManualBindings({});
    setPreviewFilter("all");
    setSubmitError(null);
    if (npsInputRef.current) npsInputRef.current.value = "";
    if (loyaltyInputRef.current) loyaltyInputRef.current.value = "";
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      resetState();
    }
  };

  const handleFileLoad = async (file: File, targetSlot: "nps" | "loyalty") => {
    setParseError(null);
    setSubmitError(null);
    setSlotNotice(null);
    setIsParsingSlot(targetSlot);

    try {
      const parsed = await parseNetworkExcelFile(file);

      if (parsed.kind === "combined") {
        setNpsReport(parsed);
        setLoyaltyReport(parsed);
        setSlotNotice(
          `Файл «${file.name}» містить одразу дані НПС та ПЛ — обидва блоки заповнено автоматично.`
        );
      } else if (parsed.kind === "nps") {
        setNpsReport(parsed);
        if (targetSlot === "loyalty") {
          setSlotNotice(
            `Файл «${file.name}» розпізнано як звіт НПС і автоматично поміщено в слот НПС.`
          );
        }
      } else {
        setLoyaltyReport(parsed);
        if (targetSlot === "nps") {
          setSlotNotice(
            `Файл «${file.name}» розпізнано як звіт ПЛ (КЛ) і автоматично поміщено в слот ПЛ.`
          );
        }
      }
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : "Не вдалося розпізнати Excel-файл. Перевірте формат звіту."
      );
    } finally {
      setIsParsingSlot(null);
      if (targetSlot === "nps" && npsInputRef.current) {
        npsInputRef.current.value = "";
      }
      if (targetSlot === "loyalty" && loyaltyInputRef.current) {
        loyaltyInputRef.current.value = "";
      }
    }
  };

  // Склеювання двох файлів із урахуванням ручних прив'язок
  const mergedRows = React.useMemo<MergedNetworkImportRow[]>(() => {
    if (!npsReport && !loyaltyReport) return [];

    const isSameCombined =
      npsReport && loyaltyReport && npsReport === loyaltyReport;

    const base = mergeNetworkParsedReports({
      npsReport,
      loyaltyReport: isSameCombined ? null : loyaltyReport,
      stores,
      storeReportAliases,
    });

    return base.map((row) => {
      if (
        row.rowKind === "store" &&
        Object.prototype.hasOwnProperty.call(manualBindings, row.canonicalKey)
      ) {
        const overrideId = manualBindings[row.canonicalKey];
        return {
          ...row,
          storeId: overrideId,
          matchSource: overrideId ? "manual" : null,
        };
      }
      return row;
    });
  }, [npsReport, loyaltyReport, stores, storeReportAliases, manualBindings]);

  const rowsWithComputed = React.useMemo(
    () =>
      mergedRows.map((row) => ({
        row,
        computed: computeNpsMetrics(row, npsThresholds),
      })),
    [mergedRows, npsThresholds]
  );

  // Статистика попереднього перегляду
  const stats = React.useMemo(() => {
    const storeItems = rowsWithComputed.filter(
      (item) => item.row.rowKind === "store"
    );
    const regionItems = rowsWithComputed.filter(
      (item) => item.row.rowKind === "region"
    );
    const networkItem =
      rowsWithComputed.find((item) => item.row.rowKind === "network") ?? null;
    const linkedCount = storeItems.filter(
      (item) => item.row.storeId !== null
    ).length;
    const issueCount = storeItems.filter(
      (item) =>
        item.computed.npsPass === false ||
        item.computed.loyaltyPass === false ||
        item.computed.responsePass === false
    ).length;
    const mismatchCount = storeItems.filter(
      (item) => item.row.loyaltyChecksMismatch
    ).length;

    return {
      storeCount: storeItems.length,
      regionCount: regionItems.length,
      networkItem,
      linkedCount,
      issueCount,
      mismatchCount,
    };
  }, [rowsWithComputed]);

  const filteredPreviewItems = React.useMemo(() => {
    if (previewFilter === "linked") {
      return rowsWithComputed.filter(
        (item) => item.row.rowKind !== "store" || item.row.storeId !== null
      );
    }
    if (previewFilter === "issues") {
      return rowsWithComputed.filter(
        (item) =>
          item.row.rowKind !== "store" ||
          item.computed.npsPass === false ||
          item.computed.loyaltyPass === false ||
          item.computed.responsePass === false
      );
    }
    return rowsWithComputed;
  }, [rowsWithComputed, previewFilter]);

  const boundStoreOwnerMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const row of mergedRows) {
      if (row.rowKind === "store" && row.storeId) {
        map.set(row.storeId, row.canonicalKey);
      }
    }
    return map;
  }, [mergedRows]);

  const handleBindStore = (canonicalKey: string, nextValue: string) => {
    const nextStoreId = nextValue === "__none__" ? null : nextValue;
    setManualBindings((prev) => {
      const next: Record<string, string | null> = { ...prev };
      if (nextStoreId) {
        const previousOwner = boundStoreOwnerMap.get(nextStoreId);
        if (previousOwner && previousOwner !== canonicalKey) {
          next[previousOwner] = null;
        }
      }
      next[canonicalKey] = nextStoreId;
      return next;
    });
  };

  const hasNpsData = Boolean(
    npsReport || (loyaltyReport && loyaltyReport.kind === "combined")
  );
  const hasLoyaltyData = Boolean(
    loyaltyReport || (npsReport && npsReport.kind === "combined")
  );

  const handleSubmit = async () => {
    if (mergedRows.length === 0 || isSubmitting) return;
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const res = await batchImportNetworkNpsAction({
        periodMonth: slice.periodMonth,
        snapshotDate: slice.snapshotDate,
        label: slice.label,
        isMonthlySummary: slice.isMonthlySummary,
        hasNpsData,
        hasLoyaltyData,
        rows: mergedRows.map((row) => ({
          rowKind: row.rowKind,
          canonicalKey: row.canonicalKey,
          storeName: row.storeName,
          regionName: row.regionName,
          storeId: row.storeId,
          totalChecks: row.totalChecks,
          loyaltyChecks: row.loyaltyChecks,
          promotersCount: row.promotersCount,
          passivesCount: row.passivesCount,
          detractorsCount: row.detractorsCount,
          npsPercent: row.npsPercent,
          loyaltySharePercent: row.loyaltySharePercent,
          responseSharePercent: row.responseSharePercent,
          sortOrder: row.sortOrder,
        })),
        aliasUpdates:
          Object.keys(manualBindings).length > 0 ? manualBindings : undefined,
      });

      if (res.status === "error") {
        setSubmitError(res.message);
        return;
      }

      setOpen(false);
      onSuccess(res, {
        periodMonth: slice.periodMonth,
        snapshotDate: slice.snapshotDate,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderDropZone = (slot: "nps" | "loyalty") => {
    const isNpsSlot = slot === "nps";
    const report = isNpsSlot ? npsReport : loyaltyReport;
    const isParsing = isParsingSlot === slot;
    const isDragOver = dragOverSlot === slot;
    const inputRef = isNpsSlot ? npsInputRef : loyaltyInputRef;

    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverSlot(slot);
        }}
        onDragLeave={() => setDragOverSlot(null)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOverSlot(null);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFileLoad(file, slot);
        }}
        className={cn(
          "relative flex flex-col justify-between rounded-xl border border-dashed p-3.5 transition-colors",
          report
            ? "border-emerald-500/45 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.07]"
            : isDragOver
              ? "border-primary bg-primary/[0.06]"
              : "border-border bg-muted/20 hover:border-foreground/30"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFileLoad(file, slot);
          }}
        />

        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                report
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-secondary text-secondary-foreground"
              )}
            >
              {isParsing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : report ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">
                {isNpsSlot ? "1. Файл НПС" : "2. Файл ПЛ (КЛ)"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {isNpsSlot
                  ? "Аркуш «Рейтинг» (оцінки 10–9, 0–6, чеки КЛ)"
                  : "Аркуш «Лист1» (усі чеки, чеки з КЛ)"}
              </p>
            </div>
          </div>

          {report ? (
            <button
              type="button"
              onClick={() => {
                if (isNpsSlot) setNpsReport(null);
                else setLoyaltyReport(null);
                setSlotNotice(null);
              }}
              aria-label="Прибрати файл"
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          {report ? (
            <div className="min-w-0 text-[11px]">
              <p className="truncate font-medium text-foreground">
                {report.fileName}
              </p>
              <p className="text-muted-foreground">
                Аркуш «{report.sheetName.trim()}» · рядків: {report.rows.length}
              </p>
            </div>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              Перетягніть .xlsx сюди або оберіть файл
            </span>
          )}

          <Button
            type="button"
            variant={report ? "outline" : "secondary"}
            size="sm"
            className="h-7 shrink-0 gap-1.5 text-xs"
            disabled={isParsing}
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-3 w-3" />
            <span>{report ? "Замінити" : "Обрати"}</span>
          </Button>
        </div>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={triggerVariant}
          size="sm"
          className="gap-1.5"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Автоімпорт NPS + ПЛ</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="flex max-h-[92vh] max-w-5xl flex-col overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Globe2 className="h-4 w-4 text-primary" />
            <span>Автоімпорт NPS та ПЛ у поточний зріз</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Завантажте обидва Excel-звіти одразу або лише один із них (система
            доповнить поточний зріз, не затираючи інші цифри). Підключені
            магазини та таблиця «Рейтинг мережі» оновляться автоматично.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Цільовий поточний зріз */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-muted/25 px-3.5 py-2.5 text-xs">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">Поточний зріз:</span>
            <strong className="font-semibold text-foreground">
              {slice.label}
            </strong>
            <span className="text-muted-foreground">
              ({formatDateUk(slice.snapshotDate)} ·{" "}
              {formatPeriodMonthUk(slice.periodMonth)})
            </span>
            {slice.isMonthlySummary ? (
              <Badge className="h-5 gap-1 bg-amber-500/15 px-1.5 text-[11px] font-medium text-amber-700 hover:bg-amber-500/15 dark:text-amber-300">
                <Trophy className="h-3 w-3" />
                <span>Підсумок місяця</span>
              </Badge>
            ) : null}
          </div>

          {/* 1. Два слоти завантаження Excel */}
          <div className="grid gap-3 sm:grid-cols-2">
            {renderDropZone("nps")}
            {renderDropZone("loyalty")}
          </div>

          {slotNotice ? (
            <Alert>
              <AlertDescription className="text-xs">
                {slotNotice}
              </AlertDescription>
            </Alert>
          ) : null}

          {parseError ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {parseError}
              </AlertDescription>
            </Alert>
          ) : null}

          {/* 2. Підсумок і таблиця попереднього перегляду */}
          {rowsWithComputed.length > 0 ? (
            <div className="space-y-3">
              {/* Зведена статистика */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant="secondary" className="gap-1 font-medium">
                    <Building2 className="h-3 w-3" />
                    <span>Магазинів: {stats.storeCount}</span>
                  </Badge>
                  <Badge
                    variant="outline"
                    className="gap-1 border-emerald-500/40 bg-emerald-500/10 font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>
                      Прив&apos;язано до акаунтів: {stats.linkedCount} з{" "}
                      {stores.length}
                    </span>
                  </Badge>
                  {stats.regionCount > 0 ? (
                    <Badge variant="outline" className="font-normal">
                      Регіонів: {stats.regionCount}
                    </Badge>
                  ) : null}
                  {stats.networkItem ? (
                    <span className="text-xs text-muted-foreground">
                      <strong className="text-foreground">
                        {stats.networkItem.row.storeName}:
                      </strong>{" "}
                      NPS{" "}
                      <strong className="tabular-nums text-foreground">
                        {formatRatingValue(
                          stats.networkItem.computed.effectiveNpsPercent,
                          "%"
                        )}
                      </strong>{" "}
                      · ПЛ{" "}
                      <strong className="tabular-nums text-foreground">
                        {formatRatingValue(
                          stats.networkItem.computed
                            .effectiveLoyaltySharePercent,
                          "%"
                        )}
                      </strong>{" "}
                      · Відгуки{" "}
                      <strong className="tabular-nums text-foreground">
                        {formatRatingValue(
                          stats.networkItem.computed
                            .effectiveResponseSharePercent,
                          "%"
                        )}
                      </strong>
                    </span>
                  ) : null}
                </div>

                {/* Фільтр таблиці попереднього перегляду */}
                <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-[11px]">
                  {(
                    [
                      ["all", `Усі (${rowsWithComputed.length})`],
                      ["linked", `Підключені (${stats.linkedCount})`],
                      ["issues", `Нижче порогу (${stats.issueCount})`],
                    ] as const
                  ).map(([key, text]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPreviewFilter(key)}
                      className={cn(
                        "rounded-md px-2 py-1 font-medium transition-colors",
                        previewFilter === key
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>

              {stats.mismatchCount > 0 ? (
                <Alert>
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    <AlertDescription className="text-xs">
                      У {stats.mismatchCount} рядках кількість «Чеків з КЛ»
                      відрізняється між файлами НПС та КЛ — використано значення
                      з файлу КЛ.
                    </AlertDescription>
                  </div>
                </Alert>
              ) : null}

              {/* Таблиця попереднього перегляду */}
              <div className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="max-h-[380px] overflow-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs">
                      <tr>
                        <th className="border-b border-r border-border px-2.5 py-2 font-semibold text-muted-foreground">
                          Магазин / підсумок
                        </th>
                        <th className="w-48 border-b border-r border-border px-2.5 py-2 font-semibold text-muted-foreground">
                          Акаунт у системі
                        </th>
                        <th className="border-b border-r border-border px-2 py-2 text-right font-semibold text-muted-foreground">
                          Чеки ПЛ / Всі
                        </th>
                        <th className="border-b border-r border-border px-2 py-2 text-right font-semibold text-muted-foreground">
                          Доля ПЛ
                        </th>
                        <th className="border-b border-r border-border px-2 py-2 text-right font-semibold text-muted-foreground">
                          9–10 / 7–8 / 0–6
                        </th>
                        <th className="border-b border-r border-border px-2 py-2 text-right font-semibold text-muted-foreground">
                          NPS
                        </th>
                        <th className="border-b border-border px-2 py-2 text-right font-semibold text-muted-foreground">
                          Проникнення
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {filteredPreviewItems.map(({ row, computed }) => {
                        const isSummary = row.rowKind !== "store";
                        const isNetwork = row.rowKind === "network";

                        return (
                          <tr
                            key={row.canonicalKey}
                            className={cn(
                              "transition-colors hover:bg-accent/40",
                              row.storeId && "bg-primary/[0.04]",
                              row.rowKind === "region" &&
                                "bg-muted/35 font-medium",
                              isNetwork &&
                                "bg-amber-500/[0.08] font-semibold dark:bg-amber-500/[0.12]"
                            )}
                          >
                            <td className="border-r border-border/60 px-2.5 py-2 align-middle">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-foreground">
                                  {row.storeName}
                                </span>
                                {row.rowKind === "region" ? (
                                  <Badge
                                    variant="outline"
                                    className="h-4 px-1 text-[10px]"
                                  >
                                    Регіон
                                  </Badge>
                                ) : null}
                                {isNetwork ? (
                                  <Badge
                                    variant="secondary"
                                    className="h-4 px-1 text-[10px]"
                                  >
                                    Уся мережа
                                  </Badge>
                                ) : null}
                              </div>
                              {row.regionName ? (
                                <p className="text-[10px] text-muted-foreground">
                                  {row.regionName}
                                </p>
                              ) : null}
                            </td>

                            <td className="border-r border-border/60 px-2 py-1.5 align-middle">
                              {isSummary ? (
                                <span className="text-[11px] text-muted-foreground">
                                  У рейтинг мережі
                                </span>
                              ) : stores.length === 0 ? (
                                <span className="text-[11px] text-muted-foreground">
                                  Немає акаунтів
                                </span>
                              ) : (
                                <AppSelect
                                  ariaLabel={`Прив'язка магазину ${row.storeName}`}
                                  size="sm"
                                  value={row.storeId ?? "__none__"}
                                  onValueChange={(val) =>
                                    handleBindStore(row.canonicalKey, val)
                                  }
                                  className="h-7 w-full text-[11px]"
                                  options={[
                                    {
                                      value: "__none__",
                                      label: "Лише рейтинг мережі",
                                    },
                                    ...stores.map((st) => ({
                                      value: st.id,
                                      label: st.storeName,
                                    })),
                                  ]}
                                />
                              )}
                            </td>

                            <td className="border-r border-border/60 px-2 py-2 text-right align-middle tabular-nums text-muted-foreground">
                              {row.loyaltyChecks !== null ||
                              row.totalChecks !== null
                                ? `${row.loyaltyChecks ?? "—"} / ${row.totalChecks ?? "—"}`
                                : "—"}
                            </td>

                            <td className="border-r border-border/60 px-2 py-2 text-right align-middle">
                              <NpsMetricCell
                                percent={computed.effectiveLoyaltySharePercent}
                                pass={computed.loyaltyPass}
                              />
                            </td>

                            <td className="border-r border-border/60 px-2 py-2 text-right align-middle tabular-nums text-muted-foreground">
                              {computed.totalResponses !== null
                                ? `${row.promotersCount ?? 0} / ${row.passivesCount ?? 0} / ${row.detractorsCount ?? 0}`
                                : "—"}
                            </td>

                            <td className="border-r border-border/60 px-2 py-2 text-right align-middle">
                              <NpsMetricCell
                                percent={computed.effectiveNpsPercent}
                                pass={computed.npsPass}
                              />
                            </td>

                            <td className="px-2 py-2 text-right align-middle">
                              <NpsMetricCell
                                percent={computed.effectiveResponseSharePercent}
                                pass={computed.responsePass}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-muted/15 px-6 py-10 text-center">
              <p className="text-sm font-medium text-foreground">
                Оберіть файл НПС та/або файл ПЛ (КЛ)
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Пороги: NPS ≥ {npsThresholds.minNpsPercent}%, ПЛ ≥{" "}
                {npsThresholds.minLoyaltySharePercent}%, Відгуки ≥{" "}
                {npsThresholds.minResponseSharePercent}%.
              </p>
            </div>
          )}

          {submitError ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {submitError}
              </AlertDescription>
            </Alert>
          ) : null}
        </div>

        <DialogFooter className="border-t border-border bg-muted/20 px-5 py-3">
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
            disabled={mergedRows.length === 0 || isSubmitting}
            onClick={() => void handleSubmit()}
            className="gap-1.5"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Імпортуємо...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  Додати в поточний зріз
                  {stats.storeCount > 0 ? ` (${stats.storeCount})` : ""}
                </span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
