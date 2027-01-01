"use client";

import * as React from "react";
import {
  CheckCircle2,
  Clock,
  Target,
  TrendingDown,
  TrendingUp,
  XCircle,
} from "lucide-react";
import {
  formatRatingDelta,
  formatRatingValue,
  formatUahAmount,
  isTrackedActualShareCategory,
  type ComputedSalesPlanSummary,
  type PlanCompletionTone,
  type StorePlanActualsSource,
} from "@ses-helper/shared";
import { cn } from "@/lib/utils";

function toneBorderClass(tone: PlanCompletionTone): string {
  if (tone === "good") {
    return "border-emerald-500/35 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.06]";
  }
  if (tone === "warn") {
    return "border-amber-500/40 bg-amber-500/[0.04] dark:bg-amber-500/[0.06]";
  }
  if (tone === "bad") {
    return "border-rose-500/40 bg-rose-500/[0.04] dark:bg-rose-500/[0.06]";
  }
  return "border-border bg-card";
}

function toneTextClass(tone: PlanCompletionTone): string {
  if (tone === "good") return "text-emerald-700 dark:text-emerald-400";
  if (tone === "warn") return "text-amber-700 dark:text-amber-400";
  if (tone === "bad") return "text-rose-700 dark:text-rose-400";
  return "text-foreground";
}

function toneBarClass(tone: PlanCompletionTone): string {
  if (tone === "good") return "bg-emerald-500";
  if (tone === "warn") return "bg-amber-500";
  if (tone === "bad") return "bg-rose-500";
  return "bg-primary";
}

function ToneBadge({
  percent,
  tone,
}: {
  percent: number | null;
  tone: PlanCompletionTone;
}) {
  if (percent === null) {
    return (
      <span className="shrink-0 rounded-md border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
        Немає факту
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
        tone === "good" &&
          "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
        tone === "warn" &&
          "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300",
        tone === "bad" &&
          "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300"
      )}
    >
      {tone === "good" ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : tone === "warn" ? (
        <Clock className="h-3 w-3" />
      ) : (
        <XCircle className="h-3 w-3" />
      )}
      <span>{formatRatingValue(percent, "%")}</span>
    </span>
  );
}

interface PlanSummaryBlockProps {
  summary: ComputedSalesPlanSummary;
  previousSummary?: ComputedSalesPlanSummary;
  subtitle?: string;
  isCustomShares?: boolean;
  actualsSource?: StorePlanActualsSource;
  compact?: boolean;
}

export function PlanSummaryBlock({
  summary,
  previousSummary,
  subtitle,
  isCustomShares = false,
  actualsSource,
  compact = false,
}: PlanSummaryBlockProps) {
  const totalDelta =
    summary.totalCompletionPercent !== null &&
    previousSummary?.totalCompletionPercent !== null &&
    previousSummary?.totalCompletionPercent !== undefined
      ? Math.round(
          (summary.totalCompletionPercent -
            previousSummary.totalCompletionPercent) *
            100
        ) / 100
      : null;

  if (!summary.hasAnyData) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card px-4 py-6 text-center text-xs text-muted-foreground">
        План і факт продажів на цей період ще не внесено.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Головна картка: Загальний план місяця */}
      <div
        className={cn(
          "rounded-xl border shadow-xs transition-colors dark:shadow-black/20",
          compact ? "p-3" : "p-3.5 sm:p-4",
          toneBorderClass(summary.tone)
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <Target className="h-4 w-4 text-muted-foreground" />
              <span className="text-xs font-semibold text-foreground sm:text-sm">
                Загальний план місяця
              </span>
              {isCustomShares ? (
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  Індивідуальні частки
                </span>
              ) : null}
              {actualsSource === "employees_sum" ? (
                <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                  Сума факту продавців
                </span>
              ) : null}
            </div>
            {subtitle ? (
              <p className="text-[11px] text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {totalDelta !== null && Math.abs(totalDelta) > 1e-9 ? (
              <span
                title="Зміна % виконання відносно попереднього зрізу"
                className={cn(
                  "inline-flex items-center gap-0.5 text-xs font-medium tabular-nums",
                  totalDelta > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                )}
              >
                {totalDelta > 0 ? (
                  <TrendingUp className="h-3.5 w-3.5" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" />
                )}
                <span>{formatRatingDelta(totalDelta, "%")}</span>
              </span>
            ) : null}
            <ToneBadge
              percent={summary.totalCompletionPercent}
              tone={summary.tone}
            />
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <span
              className={cn(
                "font-bold tracking-tight tabular-nums",
                compact ? "text-lg sm:text-xl" : "text-xl sm:text-2xl",
                toneTextClass(summary.tone)
              )}
            >
              {summary.totalActualAmount !== null
                ? formatUahAmount(summary.totalActualAmount)
                : "Факт не внесено"}
            </span>
            {summary.totalPlanAmount !== null ? (
              <span className="text-xs font-medium tabular-nums text-muted-foreground sm:text-sm">
                з {formatUahAmount(summary.totalPlanAmount)}
              </span>
            ) : null}
          </div>

          {summary.totalRemainingAmount !== null ? (
            <span
              className={cn(
                "text-xs font-medium tabular-nums",
                summary.totalRemainingAmount <= 0
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-muted-foreground"
              )}
            >
              {summary.totalRemainingAmount <= 0
                ? `Понад план: +${formatUahAmount(Math.abs(summary.totalRemainingAmount))}`
                : `Залишилось: ${formatUahAmount(summary.totalRemainingAmount)}`}
            </span>
          ) : null}
        </div>

        {summary.totalCompletionPercent !== null ? (
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                toneBarClass(summary.tone)
              )}
              style={{
                width: `${Math.min(100, Math.max(2, summary.totalCompletionPercent))}%`,
              }}
            />
          </div>
        ) : null}
      </div>

      {/* Картки по категоріях плану (Основний товар, Аксесуари, Послуги, …) */}
      {summary.categories.length > 0 ? (
        <div
          className={cn(
            "grid gap-2.5",
            summary.categories.length === 2
              ? "sm:grid-cols-2"
              : summary.categories.length >= 4
                ? "sm:grid-cols-2 lg:grid-cols-4"
                : "sm:grid-cols-3"
          )}
        >
          {summary.categories.map((cat) => (
            <div
              key={cat.categoryId}
              className={cn(
                "flex flex-col justify-between rounded-xl border shadow-xs dark:shadow-black/20",
                compact ? "p-2.5" : "p-3",
                toneBorderClass(cat.tone)
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-foreground">
                    {cat.name}
                  </p>
                  <p className="text-[11px] tabular-nums text-muted-foreground">
                    Частка плану: {formatRatingValue(cat.sharePercent, "%")}
                  </p>
                  {cat.includedSubcategoryNames.length > 0 ? (
                    <p
                      className="truncate text-[10px] text-muted-foreground/85"
                      title={`Разом із підкатегорією: ${cat.includedSubcategoryNames.join(", ")}`}
                    >
                      Вкл.: {cat.includedSubcategoryNames.join(", ")}
                    </p>
                  ) : null}
                </div>
                <ToneBadge percent={cat.completionPercent} tone={cat.tone} />
              </div>

              <div className="mt-2 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-1">
                  <span
                    className={cn(
                      "text-sm font-bold tabular-nums sm:text-base",
                      toneTextClass(cat.tone)
                    )}
                  >
                    {cat.actualAmount !== null
                      ? formatUahAmount(cat.actualAmount)
                      : "—"}
                  </span>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    / {formatUahAmount(cat.planAmount)}
                  </span>
                </div>

                {cat.completionPercent !== null ? (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        toneBarClass(cat.tone)
                      )}
                      style={{
                        width: `${Math.min(100, Math.max(2, cat.completionPercent))}%`,
                      }}
                    />
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] tabular-nums text-muted-foreground">
                  {cat.remainingAmount !== null ? (
                    <span>
                      {cat.remainingAmount <= 0
                        ? `+${formatUahAmount(Math.abs(cat.remainingAmount))}`
                        : `Ще ${formatUahAmount(cat.remainingAmount)}`}
                    </span>
                  ) : (
                    <span>Очікує факт</span>
                  )}
                  {cat.actualSharePercent !== null &&
                  isTrackedActualShareCategory(cat.name) ? (
                    <span
                      className={cn(
                        cat.actualShareTone !== "none" &&
                          "rounded px-1.5 py-0.5 font-semibold",
                        cat.actualShareTone === "good" &&
                          "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
                        cat.actualShareTone === "warn" &&
                          "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                        cat.actualShareTone === "bad" &&
                          "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                      )}
                    >
                      У факті: {formatRatingValue(cat.actualSharePercent, "%")}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function shortCategoryLabel(name: string): string {
  const lower = name.trim().toLowerCase();
  if (
    lower.includes("преміум") ||
    lower.includes("премиум") ||
    lower.includes("premium") ||
    lower.includes("флагман") ||
    lower.includes("flagship")
  ) {
    return "Прем";
  }
  if (lower.includes("основн")) return "ОТ";
  if (lower.includes("аксесуар")) return "АСС";
  if (lower.includes("послуг")) return "Посл";
  return name.length > 8 ? `${name.slice(0, 7)}…` : name;
}

/**
 * Компактна комірка виконання плану для таблиць рейтингу магазинів і працівників.
 */
export function PlanCompletionCell({
  percent,
  tone,
  actualAmount,
  planAmount,
  categories,
}: {
  percent: number | null;
  tone: PlanCompletionTone;
  actualAmount?: number | null;
  planAmount?: number | null;
  categories?: Array<{
    categoryId: string;
    name: string;
    completionPercent: number | null;
    tone: PlanCompletionTone;
  }>;
}) {
  if (percent === null && (planAmount === null || planAmount === undefined)) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  const filledCats = (categories ?? []).filter(
    (c) => c.completionPercent !== null
  );

  return (
    <div className="space-y-0.5">
      {percent !== null ? (
        <span
          className={cn(
            "inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs font-semibold tabular-nums",
            tone === "good" &&
              "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
            tone === "warn" &&
              "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300",
            tone === "bad" &&
              "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300"
          )}
        >
          {formatRatingValue(percent, "%")}
        </span>
      ) : (
        <span className="text-xs font-medium tabular-nums text-muted-foreground">
          План задано
        </span>
      )}
      {planAmount !== null && planAmount !== undefined ? (
        actualAmount !== null && actualAmount !== undefined ? (
          <div className="space-y-0 text-[10px] leading-tight tabular-nums">
            <div className="font-medium text-foreground/85">
              {formatUahAmount(actualAmount)}
            </div>
            <div className="text-muted-foreground">
              з {formatUahAmount(planAmount)}
            </div>
          </div>
        ) : (
          <div className="text-[10px] tabular-nums text-muted-foreground">
            {formatUahAmount(planAmount)}
          </div>
        )
      ) : actualAmount !== null && actualAmount !== undefined ? (
        <div className="text-[10px] font-medium tabular-nums text-foreground/85">
          {formatUahAmount(actualAmount)}
        </div>
      ) : null}
      {filledCats.length > 0 ? (
        <div className="flex flex-wrap justify-end gap-1 pt-0.5">
          {filledCats.map((cat) => (
            <span
              key={cat.categoryId}
              title={`${cat.name}: ${formatRatingValue(cat.completionPercent, "%")}`}
              className={cn(
                "rounded px-1 py-0.2 text-[9px] font-semibold tabular-nums",
                cat.tone === "good" &&
                  "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
                cat.tone === "warn" &&
                  "bg-amber-500/12 text-amber-700 dark:text-amber-300",
                cat.tone === "bad" &&
                  "bg-rose-500/12 text-rose-700 dark:text-rose-300",
                cat.tone === "none" && "bg-muted text-muted-foreground"
              )}
            >
              {shortCategoryLabel(cat.name)}{" "}
              {Math.round((cat.completionPercent ?? 0) * 10) / 10}%
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
