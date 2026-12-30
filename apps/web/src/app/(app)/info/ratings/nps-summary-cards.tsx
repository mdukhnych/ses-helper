"use client";

import * as React from "react";
import {
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  XCircle,
} from "lucide-react";
import {
  computeNpsMetrics,
  formatRatingDelta,
  formatRatingValue,
  type NpsThresholds,
  type RatingNpsEntry,
} from "@ses-helper/shared";
import { cn } from "@/lib/utils";

interface NpsSummaryCardsProps {
  entry?: RatingNpsEntry;
  previousEntry?: RatingNpsEntry;
  thresholds: NpsThresholds;
  compact?: boolean;
}

function ThresholdPill({
  pass,
  threshold,
}: {
  pass: boolean | null;
  threshold: number;
}) {
  if (pass === null) {
    return (
      <span className="shrink-0 rounded-md border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
        ≥ {threshold}%
      </span>
    );
  }
  if (pass) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        <span>≥ {threshold}%</span>
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/12 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-rose-700 dark:text-rose-300">
      <XCircle className="h-3 w-3" />
      <span>&lt; {threshold}%</span>
    </span>
  );
}

function DeltaIndicator({ delta }: { delta: number | null }) {
  if (delta === null || Math.abs(delta) < 1e-9) return null;
  const isUp = delta > 0;
  return (
    <span
      title="Зміна відносно попереднього зрізу"
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium tabular-nums",
        isUp
          ? "text-emerald-600 dark:text-emerald-400"
          : "text-rose-600 dark:text-rose-400"
      )}
    >
      {isUp ? (
        <TrendingUp className="h-3.5 w-3.5" />
      ) : (
        <TrendingDown className="h-3.5 w-3.5" />
      )}
      <span>{formatRatingDelta(delta, "%")}</span>
    </span>
  );
}

export function NpsSummaryCards({
  entry,
  previousEntry,
  thresholds,
  compact = false,
}: NpsSummaryCardsProps) {
  const current = computeNpsMetrics(entry, thresholds);
  const prev = computeNpsMetrics(previousEntry, thresholds);

  const npsDelta =
    current.effectiveNpsPercent !== null && prev.effectiveNpsPercent !== null
      ? Math.round(
          (current.effectiveNpsPercent - prev.effectiveNpsPercent) * 100
        ) / 100
      : null;

  const loyaltyDelta =
    current.effectiveLoyaltySharePercent !== null &&
    prev.effectiveLoyaltySharePercent !== null
      ? Math.round(
          (current.effectiveLoyaltySharePercent -
            prev.effectiveLoyaltySharePercent) *
            100
        ) / 100
      : null;

  const responseDelta =
    current.effectiveResponseSharePercent !== null &&
    prev.effectiveResponseSharePercent !== null
      ? Math.round(
          (current.effectiveResponseSharePercent -
            prev.effectiveResponseSharePercent) *
            100
        ) / 100
      : null;

  const cardBorderTone = (pass: boolean | null) =>
    pass === null
      ? "border-border bg-card"
      : pass
        ? "border-emerald-500/35 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.06]"
        : "border-rose-500/45 bg-rose-500/[0.05] dark:bg-rose-500/[0.08]";

  const valueTextTone = (pass: boolean | null) =>
    pass === null
      ? "text-foreground"
      : pass
        ? "text-emerald-700 dark:text-emerald-400"
        : "text-rose-700 dark:text-rose-400";

  const promoters = entry?.promotersCount ?? 0;
  const passives = entry?.passivesCount ?? 0;
  const detractors = entry?.detractorsCount ?? 0;
  const totalResp = current.totalResponses ?? 0;

  const responseDenom =
    thresholds.responseShareBase === "loyalty_checks"
      ? entry?.loyaltyChecks
      : entry?.totalChecks;
  const responseDenomLabel =
    thresholds.responseShareBase === "loyalty_checks"
      ? "чеків із ПЛ"
      : "чеків";

  return (
    <div className="space-y-2">
      <div className="grid gap-3 sm:grid-cols-3">
        {/* 1. NPS (%) + розбивка 9-10 / 7-8 / 0-6 */}
        <div
          className={cn(
            "flex flex-col justify-between rounded-xl border shadow-xs transition-colors dark:shadow-black/20",
            compact ? "p-3" : "p-3.5",
            cardBorderTone(current.npsPass)
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-foreground">NPS</span>
              {current.isNpsManual ? (
                <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                  вручну
                </span>
              ) : null}
            </div>
            <ThresholdPill
              pass={current.npsPass}
              threshold={thresholds.minNpsPercent}
            />
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span
              className={cn(
                "font-bold tracking-tight tabular-nums",
                compact ? "text-xl" : "text-2xl",
                valueTextTone(current.npsPass)
              )}
            >
              {formatRatingValue(current.effectiveNpsPercent, "%")}
            </span>
            <DeltaIndicator delta={npsDelta} />
          </div>

          {current.totalResponses !== null ? (
            <div className="mt-2.5 space-y-1.5">
              {totalResp > 0 ? (
                <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  {promoters > 0 ? (
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${(promoters / totalResp) * 100}%` }}
                      title={`Хороші (9–10): ${promoters}`}
                    />
                  ) : null}
                  {passives > 0 ? (
                    <div
                      className="h-full bg-slate-400 dark:bg-slate-500"
                      style={{ width: `${(passives / totalResp) * 100}%` }}
                      title={`Нейтральні (7–8): ${passives}`}
                    />
                  ) : null}
                  {detractors > 0 ? (
                    <div
                      className="h-full bg-rose-500"
                      style={{ width: `${(detractors / totalResp) * 100}%` }}
                      title={`Погані (0–6): ${detractors}`}
                    />
                  ) : null}
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] tabular-nums">
                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                  9–10: {promoters}
                </span>
                <span className="text-muted-foreground">7–8: {passives}</span>
                <span
                  className={cn(
                    detractors > 0
                      ? "font-semibold text-rose-700 dark:text-rose-400"
                      : "text-muted-foreground"
                  )}
                >
                  0–6: {detractors}
                </span>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-[11px] text-muted-foreground">
              Кількість оцінок не внесено
            </p>
          )}
        </div>

        {/* 2. Доля чеків із програмою лояльності (%) */}
        <div
          className={cn(
            "flex flex-col justify-between rounded-xl border shadow-xs transition-colors dark:shadow-black/20",
            compact ? "p-3" : "p-3.5",
            cardBorderTone(current.loyaltyPass)
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-foreground">
                Доля чеків із ПЛ
              </span>
              {current.isLoyaltyShareManual ? (
                <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                  вручну
                </span>
              ) : null}
            </div>
            <ThresholdPill
              pass={current.loyaltyPass}
              threshold={thresholds.minLoyaltySharePercent}
            />
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span
              className={cn(
                "font-bold tracking-tight tabular-nums",
                compact ? "text-xl" : "text-2xl",
                valueTextTone(current.loyaltyPass)
              )}
            >
              {formatRatingValue(current.effectiveLoyaltySharePercent, "%")}
            </span>
            <DeltaIndicator delta={loyaltyDelta} />
          </div>

          <div className="mt-2.5 space-y-1.5">
            {current.effectiveLoyaltySharePercent !== null ? (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    current.loyaltyPass ? "bg-emerald-500" : "bg-rose-500"
                  )}
                  style={{
                    width: `${Math.min(100, Math.max(3, current.effectiveLoyaltySharePercent))}%`,
                  }}
                />
              </div>
            ) : null}
            <p className="text-[11px] tabular-nums text-muted-foreground">
              {entry?.loyaltyChecks !== null &&
              entry?.loyaltyChecks !== undefined &&
              entry?.totalChecks !== null &&
              entry?.totalChecks !== undefined
                ? `${entry.loyaltyChecks} з ${entry.totalChecks} чеків із бонусною картою`
                : "Кількість чеків не внесено"}
            </p>
          </div>
        </div>

        {/* 3. Доля відгуків до чеків (%) */}
        <div
          className={cn(
            "flex flex-col justify-between rounded-xl border shadow-xs transition-colors dark:shadow-black/20",
            compact ? "p-3" : "p-3.5",
            cardBorderTone(current.responsePass)
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-foreground">
                Доля відгуків до чеків
              </span>
              {current.isResponseShareManual ? (
                <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                  вручну
                </span>
              ) : null}
            </div>
            <ThresholdPill
              pass={current.responsePass}
              threshold={thresholds.minResponseSharePercent}
            />
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span
              className={cn(
                "font-bold tracking-tight tabular-nums",
                compact ? "text-xl" : "text-2xl",
                valueTextTone(current.responsePass)
              )}
            >
              {formatRatingValue(current.effectiveResponseSharePercent, "%")}
            </span>
            <DeltaIndicator delta={responseDelta} />
          </div>

          <div className="mt-2.5 space-y-1.5">
            {current.effectiveResponseSharePercent !== null ? (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    current.responsePass ? "bg-emerald-500" : "bg-rose-500"
                  )}
                  style={{
                    width: `${Math.min(100, Math.max(3, current.effectiveResponseSharePercent))}%`,
                  }}
                />
              </div>
            ) : null}
            <p className="text-[11px] tabular-nums text-muted-foreground">
              {current.totalResponses !== null &&
              responseDenom !== null &&
              responseDenom !== undefined
                ? `${current.totalResponses} відгуків із ${responseDenom} ${responseDenomLabel}`
                : current.totalResponses !== null
                  ? `Усього відгуків: ${current.totalResponses}`
                  : "Дані про відгуки не внесено"}
            </p>
          </div>
        </div>
      </div>

      {entry?.comment ? (
        <p className="text-xs text-muted-foreground">
          Коментар NPS: {entry.comment}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Компактна 2-колірна комірка для таблиць рейтингу працівників і мережі.
 */
export function NpsMetricCell({
  percent,
  pass,
  subtitle,
}: {
  percent: number | null;
  pass: boolean | null;
  subtitle?: string;
}) {
  if (percent === null) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  return (
    <div className="space-y-0.5">
      <span
        className={cn(
          "inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs font-semibold tabular-nums",
          pass
            ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
            : "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300"
        )}
      >
        {formatRatingValue(percent, "%")}
      </span>
      {subtitle ? (
        <div className="text-[10px] tabular-nums text-muted-foreground">
          {subtitle}
        </div>
      ) : null}
    </div>
  );
}
