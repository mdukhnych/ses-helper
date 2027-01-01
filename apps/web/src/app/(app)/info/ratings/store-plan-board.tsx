"use client";

import * as React from "react";
import {
  Archive,
  CalendarDays,
  Layers,
  Table2,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  SALARY_TIER_SHORT_LABELS,
  formatDateUk,
  formatNumericUk,
  formatRatingValue,
  formatUahAmount,
  isTrackedActualShareCategory,
  type ComputedSalesPlanSummary,
  type ComputedStoreSalesDashboard,
  type PlanCompletionTone,
  type UserRole,
} from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PlanSummaryBlock } from "./plan-summary-block";

interface StorePlanBoardProps {
  dashboard: ComputedStoreSalesDashboard;
  summary: ComputedSalesPlanSummary;
  previousSummary?: ComputedSalesPlanSummary;
  currentUserId: string;
  currentUserRole: UserRole;
  canSeeColleagues: boolean;
  todayIsoDate?: string;
  isArchived?: boolean;
  isCustomShares?: boolean;
  planNotes?: string;
}

function pctToneClass(tone: PlanCompletionTone): string {
  if (tone === "good") {
    return "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
  }
  if (tone === "warn") {
    return "bg-amber-500/15 text-amber-800 dark:bg-amber-500/18 dark:text-amber-300";
  }
  if (tone === "bad") {
    return "bg-rose-500/12 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300";
  }
  return "text-muted-foreground";
}

function formatCompactMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return formatNumericUk(Math.round(value));
}

function formatShortPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const rounded = Math.round(value * 10) / 10;
  return `${formatNumericUk(rounded)}%`;
}

export function StorePlanBoard({
  dashboard,
  summary,
  previousSummary,
  currentUserId,
  currentUserRole,
  canSeeColleagues,
  todayIsoDate,
  isArchived = false,
  isCustomShares = false,
  planNotes,
}: StorePlanBoardProps) {
  const [boardTab, setBoardTab] = React.useState<"execution" | "channels">(
    "execution"
  );

  // Коли адмін дозволив бачити колег (і працівник у повному режимі), показуємо повну таблицю магазину 1-в-1 як у робочому Excel;
  // коли видимість колег вимкнена — працівник бачить лише власну ЗП.
  const canSeeAllSalaries =
    currentUserRole === "admin" ||
    currentUserRole === "store" ||
    canSeeColleagues;

  const visibleEmployeeRows = React.useMemo(() => {
    if (canSeeColleagues) return dashboard.employeeRows;
    return dashboard.employeeRows.filter((r) => r.employeeId === currentUserId);
  }, [dashboard.employeeRows, canSeeColleagues, currentUserId]);

  const showSalaryCols =
    canSeeAllSalaries ||
    visibleEmployeeRows.some((r) => r.employeeId === currentUserId);

  const cats = dashboard.activeCategories;
  const factCats = dashboard.factCategories;
  const includedSubsByRootId = React.useMemo(() => {
    const map = new Map<string, string[]>();
    for (const c of dashboard.storeRow.categories) {
      if (c.includedSubcategoryNames.length > 0) {
        map.set(c.categoryId, c.includedSubcategoryNames);
      }
    }
    return map;
  }, [dashboard.storeRow.categories]);
  const rootNameById = React.useMemo(
    () => new Map(cats.map((c) => [c.id, c.name])),
    [cats]
  );
  // Факт частку (%) показуємо лише для «Аксесуари» та «Послуги» (як у робочому Excel)
  const trackedShareStoreCats = React.useMemo(
    () =>
      dashboard.storeRow.categories.filter((c) =>
        isTrackedActualShareCategory(c.name)
      ),
    [dashboard.storeRow.categories]
  );
  const trackedShareCatIds = React.useMemo(
    () => new Set(trackedShareStoreCats.map((c) => c.categoryId)),
    [trackedShareStoreCats]
  );
  const dailyGridClass =
    dashboard.dailyTargets.length >= 5
      ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-5"
      : "grid-cols-2 sm:grid-cols-4";
  const formattedMorningDate = todayIsoDate
    ? formatDateUk(todayIsoDate)
    : null;

  return (
    <div className="space-y-4">
      {/* 1. Панель автоматичних календарних днів + Денний план (100% і 110%) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/20 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Днів у місяці:</span>
              <strong className="font-semibold tabular-nums text-foreground">
                {dashboard.daysInMonth}
              </strong>
            </span>

            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span>Відпрацьовано днів:</span>
              <strong className="font-semibold tabular-nums text-foreground">
                {dashboard.workedDays}
              </strong>
              {!isArchived && formattedMorningDate ? (
                <span className="text-[11px] text-muted-foreground/80">
                  (на ранок {formattedMorningDate})
                </span>
              ) : null}
            </span>

            <span className="text-muted-foreground">
              Залишилось:{" "}
              <strong className="font-semibold tabular-nums text-foreground">
                {dashboard.remainingDays} дн.
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isArchived ? (
              <Badge
                variant="outline"
                className="gap-1 border-amber-500/40 bg-amber-500/10 text-[10px] font-medium text-amber-800 dark:text-amber-300"
              >
                <Archive className="h-3 w-3" />
                <span>Архів · місяць закрито</span>
              </Badge>
            ) : null}
            {dashboard.actualsSource === "employees_sum" ? (
              <Badge
                variant="outline"
                className="border-emerald-500/35 bg-emerald-500/8 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
              >
                Факт магазину: сума продавців (УТ + Бопіс)
              </Badge>
            ) : dashboard.actualsSource === "mixed" ? (
              <Badge variant="outline" className="text-[10px] font-normal">
                Змішаний факт (магазин + продавці)
              </Badge>
            ) : null}
          </div>
        </div>

        {/* План на день до 100% і до 110% (лише для відкритого місяця) */}
        {!isArchived && dashboard.storeRow.totalPlanAmount !== null ? (
          <div className="grid gap-2.5 lg:grid-cols-2">
            {/* До 100% */}
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.04] p-3 dark:bg-sky-500/[0.07]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Target className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>
                    {dashboard.remainingDays > 0
                      ? "План на день (до 100%)"
                      : "Залишок до 100%"}
                  </span>
                </span>
                {dashboard.remainingDays > 0 ? (
                  <span className="text-[10px] text-muted-foreground">
                    на кожен із {dashboard.remainingDays} дн.
                  </span>
                ) : null}
              </div>
              <div className={cn("grid gap-1.5", dailyGridClass)}>
                {dashboard.dailyTargets.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-lg border border-border/70 bg-card px-2 py-1.5"
                  >
                    <p className="truncate text-[10px] text-muted-foreground">
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-xs font-bold tabular-nums text-foreground">
                      {item.dailyTo100 === 0
                        ? "Виконано"
                        : formatUahAmount(item.dailyTo100)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* До 110% */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-3 dark:bg-emerald-500/[0.07]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {dashboard.remainingDays > 0
                      ? "План на день до 110%"
                      : "Залишок до 110%"}
                  </span>
                </span>
                <span className="text-[10px] text-muted-foreground">
                  макс. коеф. бонусу
                </span>
              </div>
              <div className={cn("grid gap-1.5", dailyGridClass)}>
                {dashboard.dailyTargets.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-lg border border-border/70 bg-card px-2 py-1.5"
                  >
                    <p className="truncate text-[10px] text-muted-foreground">
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-xs font-bold tabular-nums text-foreground">
                      {item.dailyTo110 === 0
                        ? "Виконано"
                        : formatUahAmount(item.dailyTo110)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* 2. Зведені картки магазину (загалом + по кожній категорії) */}
      <PlanSummaryBlock
        summary={summary}
        previousSummary={previousSummary}
        subtitle={planNotes || undefined}
        isCustomShares={isCustomShares}
        actualsSource={dashboard.actualsSource}
      />

      {/* 3. Детальні таблиці (аналог робочого Excel: Таблиця виконання/ЗП + Факт УТ/Бопіс) */}
      {visibleEmployeeRows.length > 0 ||
      dashboard.storeRow.totalPlanAmount !== null ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Таблиці виконання плану"
              className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={boardTab === "execution"}
                onClick={() => setBoardTab("execution")}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                  boardTab === "execution"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span>План, виконання (%) та ЗП</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={boardTab === "channels"}
                onClick={() => setBoardTab("channels")}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                  boardTab === "channels"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Факт: УТ та Бопіс (грн)</span>
              </button>
            </div>

            {showSalaryCols && boardTab === "execution" ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Wallet className="h-3 w-3" />
                <span>
                  {canSeeAllSalaries
                    ? "ЗП вказано чистими (після податку)"
                    : "Ви бачите лише свою особисту ЗП чистими"}
                </span>
              </span>
            ) : null}
          </div>

          {boardTab === "execution" ? (
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs dark:shadow-black/25">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    {/* Груповий рядок 1 */}
                    <tr>
                      <th
                        rowSpan={2}
                        className="sticky left-0 z-20 min-w-[165px] border-b border-r border-border bg-muted px-3 py-2 font-semibold text-foreground"
                      >
                        Продавець
                      </th>
                      <th
                        rowSpan={2}
                        className="w-12 border-b border-r border-border bg-muted/70 px-1.5 py-2 text-center font-semibold text-muted-foreground"
                        title="Посада / тарифна група ЗП"
                      >
                        Пос.
                      </th>
                      <th
                        rowSpan={2}
                        className="w-14 border-b border-r border-border bg-muted/70 px-1.5 py-2 text-center font-semibold text-muted-foreground"
                        title="Коефіцієнт зайнятості"
                      >
                        Коеф.
                      </th>
                      <th
                        rowSpan={2}
                        className="w-12 border-b border-r border-border bg-muted/70 px-1.5 py-2 text-center font-semibold text-muted-foreground"
                        title="Кількість робочих днів у місяці"
                      >
                        Дні
                      </th>
                      <th
                        colSpan={1 + cats.length}
                        className="border-b border-r border-border bg-sky-500/12 px-2 py-1.5 text-center font-semibold text-sky-900 dark:bg-sky-500/15 dark:text-sky-200"
                      >
                        План на місяць, грн
                      </th>
                      <th
                        colSpan={1 + cats.length}
                        className="border-b border-r border-border bg-amber-500/12 px-2 py-1.5 text-center font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                      >
                        Факт виконання, %
                      </th>
                      <th
                        colSpan={1 + cats.length}
                        className="border-b border-r border-border bg-violet-500/12 px-2 py-1.5 text-center font-semibold text-violet-900 dark:bg-violet-500/15 dark:text-violet-200 last:border-r-0"
                      >
                        Прогноз виконання, %
                      </th>
                      {showSalaryCols ? (
                        <th
                          colSpan={2}
                          className="border-b border-border bg-emerald-500/14 px-2 py-1.5 text-center font-semibold text-emerald-900 dark:bg-emerald-500/18 dark:text-emerald-200"
                        >
                          ЗП чистими, грн
                        </th>
                      ) : null}
                    </tr>

                    {/* Підзаголовки колонок */}
                    <tr>
                      {/* План */}
                      <th className="min-w-[82px] border-b border-r border-border/80 bg-sky-500/[0.06] px-2 py-1.5 text-right font-semibold leading-tight text-muted-foreground whitespace-normal">
                        Оборот
                      </th>
                      {cats.map((c) => {
                        const subs = includedSubsByRootId.get(c.id);
                        return (
                          <th
                            key={`hp-${c.id}`}
                            className="min-w-[74px] max-w-[96px] border-b border-r border-border/80 bg-sky-500/[0.06] px-1.5 py-1.5 text-right font-medium leading-tight text-muted-foreground whitespace-normal"
                            title={
                              subs && subs.length > 0
                                ? `${c.name} (включає: ${subs.join(", ")})`
                                : c.name
                            }
                          >
                            <span className="block break-words">{c.name}</span>
                          </th>
                        );
                      })}

                      {/* Факт % */}
                      <th className="min-w-[62px] border-b border-r border-border/80 bg-amber-500/[0.06] px-1.5 py-1.5 text-right font-semibold leading-tight text-muted-foreground whitespace-normal">
                        Оборот
                      </th>
                      {cats.map((c) => {
                        const subs = includedSubsByRootId.get(c.id);
                        return (
                          <th
                            key={`hf-${c.id}`}
                            className="min-w-[62px] max-w-[88px] border-b border-r border-border/80 bg-amber-500/[0.06] px-1.5 py-1.5 text-right font-medium leading-tight text-muted-foreground whitespace-normal"
                            title={
                              subs && subs.length > 0
                                ? `${c.name} (включає: ${subs.join(", ")})`
                                : c.name
                            }
                          >
                            <span className="block break-words">{c.name}</span>
                          </th>
                        );
                      })}

                      {/* Прогноз % */}
                      <th className="min-w-[62px] border-b border-r border-border/80 bg-violet-500/[0.06] px-1.5 py-1.5 text-right font-semibold leading-tight text-muted-foreground whitespace-normal">
                        Оборот
                      </th>
                      {cats.map((c) => {
                        const subs = includedSubsByRootId.get(c.id);
                        return (
                          <th
                            key={`hpr-${c.id}`}
                            className="min-w-[62px] max-w-[88px] border-b border-r border-border/80 bg-violet-500/[0.06] px-1.5 py-1.5 text-right font-medium leading-tight text-muted-foreground whitespace-normal last:border-r-0"
                            title={
                              subs && subs.length > 0
                                ? `${c.name} (включає: ${subs.join(", ")})`
                                : c.name
                            }
                          >
                            <span className="block break-words">{c.name}</span>
                          </th>
                        );
                      })}

                      {/* ЗП */}
                      {showSalaryCols ? (
                        <>
                          <th className="min-w-[74px] max-w-[88px] border-b border-r border-border/80 bg-emerald-500/[0.08] px-1.5 py-1.5 text-right font-semibold leading-tight text-emerald-800 whitespace-normal dark:text-emerald-300">
                            Факт ЗП
                          </th>
                          <th className="min-w-[76px] max-w-[92px] border-b border-border bg-emerald-500/[0.08] px-1.5 py-1.5 text-right font-semibold leading-tight text-emerald-800 whitespace-normal dark:text-emerald-300">
                            Прогноз ЗП
                          </th>
                        </>
                      ) : null}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-border/75">
                    {visibleEmployeeRows.map((row) => {
                      const isMe = row.employeeId === currentUserId;
                      const showRowSalary = canSeeAllSalaries || isMe;
                      return (
                        <tr
                          key={row.employeeId}
                          className={cn(
                            "transition-colors hover:bg-accent/45",
                            isMe && "bg-primary/[0.06]"
                          )}
                        >
                          <td
                            className={cn(
                              "sticky left-0 z-10 border-r border-border/80 px-3 py-2 font-medium text-foreground",
                              isMe ? "bg-primary/[0.08]" : "bg-card"
                            )}
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate">{row.displayName}</span>
                              {isMe ? (
                                <Badge
                                  variant="secondary"
                                  className="h-4 px-1 text-[10px]"
                                >
                                  Ви
                                </Badge>
                              ) : null}
                              {row.isPartTime ? (
                                <Badge
                                  variant="outline"
                                  className="h-4 border-sky-500/40 bg-sky-500/10 px-1 text-[10px] font-medium text-sky-700 dark:text-sky-300"
                                  title="Парт-таймер: фіксований коефіцієнт ДЗП K = 1,0 (без 0,8–1,1)"
                                >
                                  ПТ · K=1
                                </Badge>
                              ) : null}
                            </div>
                          </td>
                          <td className="border-r border-border/60 px-1.5 py-2 text-center">
                            <Badge
                              variant="outline"
                              className="h-5 px-1.5 text-[10px] font-semibold"
                            >
                              {SALARY_TIER_SHORT_LABELS[row.salaryTier]}
                            </Badge>
                          </td>
                          <td className="border-r border-border/60 px-1.5 py-2 text-center tabular-nums text-muted-foreground">
                            {Math.round(row.employmentRate * 100)}%
                          </td>
                          <td className="border-r border-border/80 px-1.5 py-2 text-center font-medium tabular-nums text-foreground">
                            {row.workingDays}
                          </td>

                          {/* План грн */}
                          <td className="border-r border-border/60 px-2 py-2 text-right font-semibold tabular-nums text-foreground">
                            {formatCompactMoney(row.totalPlanAmount)}
                          </td>
                          {row.categories.map((cat) => (
                            <td
                              key={`p-${cat.categoryId}`}
                              className="border-r border-border/60 px-2 py-2 text-right tabular-nums text-muted-foreground"
                            >
                              {formatCompactMoney(cat.planAmount)}
                            </td>
                          ))}

                          {/* Факт % */}
                          <td
                            className={cn(
                              "border-r border-border/60 px-2 py-2 text-right font-bold tabular-nums",
                              pctToneClass(row.totalFactTone)
                            )}
                          >
                            {formatShortPct(row.totalFactCompletionPercent)}
                          </td>
                          {row.categories.map((cat) => (
                            <td
                              key={`f-${cat.categoryId}`}
                              className={cn(
                                "border-r border-border/60 px-2 py-2 text-right font-semibold tabular-nums",
                                pctToneClass(cat.factTone)
                              )}
                            >
                              {formatShortPct(cat.factCompletionPercent)}
                            </td>
                          ))}

                          {/* Прогноз % */}
                          <td
                            className={cn(
                              "border-r border-border/60 px-2 py-2 text-right font-bold tabular-nums",
                              pctToneClass(row.totalForecastTone)
                            )}
                          >
                            {formatShortPct(row.totalForecastCompletionPercent)}
                          </td>
                          {row.categories.map((cat) => (
                            <td
                              key={`pr-${cat.categoryId}`}
                              className={cn(
                                "border-r border-border/60 px-2 py-2 text-right font-semibold tabular-nums last:border-r-0",
                                pctToneClass(cat.forecastTone)
                              )}
                            >
                              {formatShortPct(cat.forecastCompletionPercent)}
                            </td>
                          ))}

                          {/* ЗП чистими */}
                          {showSalaryCols ? (
                            <>
                              <td className="border-r border-border/60 bg-emerald-500/[0.04] px-2 py-2 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                                {showRowSalary
                                  ? formatCompactMoney(row.factNetSalary)
                                  : "—"}
                              </td>
                              <td className="bg-emerald-500/[0.04] px-2 py-2 text-right font-semibold tabular-nums text-foreground">
                                {showRowSalary
                                  ? formatCompactMoney(row.forecastNetSalary)
                                  : "—"}
                              </td>
                            </>
                          ) : null}
                        </tr>
                      );
                    })}

                    {/* Підсумковий рядок «Магазин» (+ ЗП ДМ для admin/store) */}
                    <tr className="border-t-2 border-border bg-muted/55 font-semibold">
                      <td className="sticky left-0 z-10 border-r border-border/80 bg-muted px-3 py-2.5 text-foreground">
                        Магазин (План)
                      </td>
                      <td className="border-r border-border/60 px-1.5 py-2.5 text-center">
                        {canSeeAllSalaries ? (
                          <Badge
                            variant="secondary"
                            className="h-5 px-1.5 text-[10px] font-semibold"
                          >
                            ДМ
                          </Badge>
                        ) : null}
                      </td>
                      <td className="border-r border-border/60 px-1.5 py-2.5 text-center text-muted-foreground">
                        —
                      </td>
                      <td className="border-r border-border/80 px-1.5 py-2.5 text-center text-muted-foreground">
                        —
                      </td>

                      {/* План магазину */}
                      <td className="border-r border-border/60 px-2 py-2.5 text-right font-bold tabular-nums text-foreground">
                        {formatCompactMoney(dashboard.storeRow.totalPlanAmount)}
                      </td>
                      {dashboard.storeRow.categories.map((cat) => (
                        <td
                          key={`sp-${cat.categoryId}`}
                          className="border-r border-border/60 px-2 py-2.5 text-right tabular-nums text-foreground"
                        >
                          <div>{formatCompactMoney(cat.planAmount)}</div>
                          <div className="text-[10px] font-normal text-muted-foreground">
                            {formatRatingValue(cat.sharePercent, "%")}
                          </div>
                        </td>
                      ))}

                      {/* Факт % магазину */}
                      <td
                        className={cn(
                          "border-r border-border/60 px-2 py-2.5 text-right font-bold tabular-nums",
                          pctToneClass(dashboard.storeRow.totalFactTone)
                        )}
                      >
                        {formatShortPct(
                          dashboard.storeRow.totalFactCompletionPercent
                        )}
                      </td>
                      {dashboard.storeRow.categories.map((cat) => (
                        <td
                          key={`sf-${cat.categoryId}`}
                          className={cn(
                            "border-r border-border/60 px-2 py-2.5 text-right font-bold tabular-nums",
                            pctToneClass(cat.factTone)
                          )}
                        >
                          {formatShortPct(cat.factCompletionPercent)}
                        </td>
                      ))}

                      {/* Прогноз % магазину */}
                      <td
                        className={cn(
                          "border-r border-border/60 px-2 py-2.5 text-right font-bold tabular-nums",
                          pctToneClass(dashboard.storeRow.totalForecastTone)
                        )}
                      >
                        {formatShortPct(
                          dashboard.storeRow.totalForecastCompletionPercent
                        )}
                      </td>
                      {dashboard.storeRow.categories.map((cat) => (
                        <td
                          key={`spr-${cat.categoryId}`}
                          className={cn(
                            "border-r border-border/60 px-2 py-2.5 text-right font-bold tabular-nums last:border-r-0",
                            pctToneClass(cat.forecastTone)
                          )}
                        >
                          {formatShortPct(cat.forecastCompletionPercent)}
                        </td>
                      ))}

                      {/* ЗП ДМ */}
                      {showSalaryCols ? (
                        <>
                          <td className="border-r border-border/60 bg-emerald-500/10 px-2 py-2.5 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                            {canSeeAllSalaries
                              ? formatCompactMoney(
                                  dashboard.storeRow.dmFactNetSalary
                                )
                              : "—"}
                          </td>
                          <td className="bg-emerald-500/10 px-2 py-2.5 text-right font-bold tabular-nums text-foreground">
                            {canSeeAllSalaries
                              ? formatCompactMoney(
                                  dashboard.storeRow.dmForecastNetSalary
                                )
                              : "—"}
                          </td>
                        </>
                      ) : null}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Вкладка 2: Факт продажів (Разом, Частка %, УТ, Бопіс) */
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs dark:shadow-black/25">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr>
                      <th
                        rowSpan={2}
                        className="sticky left-0 z-20 min-w-[165px] border-b border-r border-border bg-muted px-3 py-2 font-semibold text-foreground"
                      >
                        Продавець
                      </th>
                      <th
                        colSpan={1 + factCats.length}
                        className="border-b border-r border-border bg-violet-500/12 px-2 py-1.5 text-center font-semibold text-violet-900 dark:bg-violet-500/15 dark:text-violet-200"
                      >
                        Факт разом (УТ + Бопіс), грн
                      </th>
                      {trackedShareStoreCats.length > 0 ? (
                        <th
                          colSpan={trackedShareStoreCats.length}
                          className="border-b border-r border-border bg-sky-500/12 px-2 py-1.5 text-center font-semibold text-sky-900 dark:bg-sky-500/15 dark:text-sky-200"
                        >
                          Факт частка, %
                        </th>
                      ) : null}
                      <th
                        colSpan={factCats.length}
                        className="border-b border-r border-border bg-emerald-500/12 px-2 py-1.5 text-center font-semibold text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200"
                      >
                        Факт УТ, грн
                      </th>
                      <th
                        colSpan={factCats.length}
                        className="border-b border-border bg-amber-500/12 px-2 py-1.5 text-center font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                      >
                        Факт Бопіс, грн
                      </th>
                    </tr>
                    <tr>
                      <th className="min-w-[82px] border-b border-r border-border/80 bg-violet-500/[0.06] px-2 py-1.5 text-right font-semibold leading-tight text-muted-foreground whitespace-normal">
                        Оборот
                      </th>
                      {factCats.map((c) => {
                        const parentName = c.parentCategoryId
                          ? rootNameById.get(c.parentCategoryId)
                          : null;
                        return (
                          <th
                            key={`ct-${c.id}`}
                            className="min-w-[74px] max-w-[96px] border-b border-r border-border/80 bg-violet-500/[0.06] px-1.5 py-1.5 text-right font-medium leading-tight text-muted-foreground whitespace-normal"
                            title={
                              parentName
                                ? `${c.name} (сумується в план «${parentName}»)`
                                : c.name
                            }
                          >
                            <span className="block break-words">{c.name}</span>
                          </th>
                        );
                      })}
                      {trackedShareStoreCats.map((c) => (
                        <th
                          key={`cs-${c.categoryId}`}
                          className="min-w-[72px] max-w-[92px] border-b border-r border-border/80 bg-sky-500/[0.06] px-1.5 py-1.5 text-right font-medium leading-tight text-muted-foreground whitespace-normal"
                        >
                          <div className="break-words">{c.name}</div>
                          <div className="mt-0.5 text-[10px] font-normal tabular-nums opacity-80">
                            план {formatRatingValue(c.sharePercent, "%")}
                          </div>
                        </th>
                      ))}
                      {factCats.map((c) => (
                        <th
                          key={`cu-${c.id}`}
                          className="min-w-[74px] max-w-[96px] border-b border-r border-border/80 bg-emerald-500/[0.06] px-1.5 py-1.5 text-right font-medium leading-tight text-muted-foreground whitespace-normal"
                          title={c.name}
                        >
                          <span className="block break-words">{c.name}</span>
                        </th>
                      ))}
                      {factCats.map((c) => (
                        <th
                          key={`cb-${c.id}`}
                          className="min-w-[74px] max-w-[96px] border-b border-r border-border/80 bg-amber-500/[0.06] px-1.5 py-1.5 text-right font-medium leading-tight text-muted-foreground whitespace-normal last:border-r-0"
                          title={c.name}
                        >
                          <span className="block break-words">{c.name}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-border/75">
                    {visibleEmployeeRows.map((row) => {
                      const isMe = row.employeeId === currentUserId;
                      return (
                        <tr
                          key={row.employeeId}
                          className={cn(
                            "transition-colors hover:bg-accent/45",
                            isMe && "bg-primary/[0.06]"
                          )}
                        >
                          <td
                            className={cn(
                              "sticky left-0 z-10 border-r border-border/80 px-3 py-2 font-medium text-foreground",
                              isMe ? "bg-primary/[0.08]" : "bg-card"
                            )}
                          >
                            {row.displayName}
                          </td>
                          <td className="border-r border-border/60 px-2 py-2 text-right font-bold tabular-nums text-foreground">
                            {row.hasActual
                              ? formatCompactMoney(row.totalActualAmount)
                              : "—"}
                          </td>
                          {row.factCategories.map((cat) => (
                            <td
                              key={`rt-${cat.categoryId}`}
                              className="border-r border-border/60 px-2 py-2 text-right tabular-nums text-foreground"
                            >
                              {row.hasActual
                                ? formatCompactMoney(cat.totalActualAmount)
                                : "—"}
                            </td>
                          ))}
                          {row.categories
                            .filter((cat) =>
                              trackedShareCatIds.has(cat.categoryId)
                            )
                            .map((cat) => (
                              <td
                                key={`rs-${cat.categoryId}`}
                                className={cn(
                                  "border-r border-border/60 px-2 py-2 text-right tabular-nums",
                                  cat.actualShareTone !== "none"
                                    ? cn(
                                        "font-semibold",
                                        pctToneClass(cat.actualShareTone)
                                      )
                                    : "text-muted-foreground"
                                )}
                              >
                                {cat.actualSharePercent !== null
                                  ? formatRatingValue(
                                      cat.actualSharePercent,
                                      "%"
                                    )
                                  : "—"}
                              </td>
                            ))}
                          {row.factCategories.map((cat) => (
                            <td
                              key={`ru-${cat.categoryId}`}
                              className="border-r border-border/60 px-2 py-2 text-right tabular-nums text-foreground"
                            >
                              {cat.utAmount > 0
                                ? formatCompactMoney(cat.utAmount)
                                : "—"}
                            </td>
                          ))}
                          {row.factCategories.map((cat) => (
                            <td
                              key={`rb-${cat.categoryId}`}
                              className="border-r border-border/60 px-2 py-2 text-right tabular-nums text-foreground last:border-r-0"
                            >
                              {cat.bopisAmount > 0
                                ? formatCompactMoney(cat.bopisAmount)
                                : "—"}
                            </td>
                          ))}
                        </tr>
                      );
                    })}

                    {/* Рядок Магазин */}
                    <tr className="border-t-2 border-border bg-muted/55 font-semibold">
                      <td className="sticky left-0 z-10 border-r border-border/80 bg-muted px-3 py-2.5 text-foreground">
                        Магазин (Разом)
                      </td>
                      <td className="border-r border-border/60 px-2 py-2.5 text-right font-bold tabular-nums text-foreground">
                        {dashboard.storeRow.hasActual
                          ? formatCompactMoney(
                              dashboard.storeRow.totalActualAmount
                            )
                          : "—"}
                      </td>
                      {dashboard.storeRow.factCategories.map((cat) => (
                        <td
                          key={`st-${cat.categoryId}`}
                          className="border-r border-border/60 px-2 py-2.5 text-right tabular-nums text-foreground"
                        >
                          {dashboard.storeRow.hasActual
                            ? formatCompactMoney(cat.totalActualAmount)
                            : "—"}
                        </td>
                      ))}
                      {trackedShareStoreCats.map((cat) => (
                        <td
                          key={`ss-${cat.categoryId}`}
                          className={cn(
                            "border-r border-border/60 px-2 py-2.5 text-right tabular-nums",
                            cat.actualShareTone !== "none"
                              ? cn("font-bold", pctToneClass(cat.actualShareTone))
                              : "text-foreground"
                          )}
                        >
                          {cat.actualSharePercent !== null
                            ? formatRatingValue(cat.actualSharePercent, "%")
                            : "—"}
                        </td>
                      ))}
                      {dashboard.storeRow.factCategories.map((cat) => (
                        <td
                          key={`su-${cat.categoryId}`}
                          className="border-r border-border/60 px-2 py-2.5 text-right tabular-nums text-foreground"
                        >
                          {cat.utAmount > 0
                            ? formatCompactMoney(cat.utAmount)
                            : "—"}
                        </td>
                      ))}
                      {dashboard.storeRow.factCategories.map((cat) => (
                        <td
                          key={`sb-${cat.categoryId}`}
                          className="border-r border-border/60 px-2 py-2.5 text-right tabular-nums text-foreground last:border-r-0"
                        >
                          {cat.bopisAmount > 0
                            ? formatCompactMoney(cat.bopisAmount)
                            : "—"}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
