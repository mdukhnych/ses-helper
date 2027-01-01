"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Cake,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Percent,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Table2,
  Trophy,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import {
  MOTIVATION_MECHANIC_LABELS,
  RATING_MOTIVATION_STATUS_LABELS,
  formatDaysUk,
  formatNumericUk,
  formatUahAmount,
  type PlanCompletionTone,
  type RatingMotivationStatus,
  type UpcomingBirthdayItem,
} from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  DashboardMotivationBoardCard,
  DashboardMotivationProgramCard,
  DashboardNpsSummary,
  DashboardPlanCategorySummary,
  DashboardPromosSummary,
  DashboardQuickLinkItem,
} from "@/lib/dashboard/load-dashboard";
import { cn } from "@/lib/utils";

export function getToneBadgeClasses(tone: PlanCompletionTone): string {
  if (tone === "good") {
    return "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  }
  if (tone === "warn") {
    return "border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300";
  }
  if (tone === "bad") {
    return "border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300";
  }
  return "border-border bg-muted/60 text-muted-foreground";
}

export function getToneProgressBarClasses(tone: PlanCompletionTone): string {
  if (tone === "good") return "bg-emerald-500";
  if (tone === "warn") return "bg-amber-500";
  if (tone === "bad") return "bg-rose-500";
  return "bg-muted-foreground/40";
}

export function getPassBadgeClasses(pass: boolean | null): string {
  if (pass === true) {
    return "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  }
  if (pass === false) {
    return "border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300";
  }
  return "border-border bg-muted/60 text-muted-foreground";
}

export function formatPercentShort(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return `${formatNumericUk(value)}%`;
}

export function MaskedMoneyValue({
  amount,
  visible,
  className,
}: {
  amount: number | null;
  visible: boolean;
  className?: string;
}) {
  if (amount === null || !Number.isFinite(amount)) {
    return <span className={cn("text-muted-foreground", className)}>—</span>;
  }
  if (!visible) {
    return (
      <span
        className={cn("font-mono tracking-wider text-muted-foreground", className)}
        aria-label="Сума прихована"
      >
        •••••• грн
      </span>
    );
  }
  return (
    <span className={cn("tabular-nums", className)}>
      {formatUahAmount(amount)} грн
    </span>
  );
}

export function SalaryPrivacyToggleButton({
  visible,
  onToggle,
  compact = false,
}: {
  visible: boolean;
  onToggle: () => void;
  compact?: boolean;
}) {
  return (
    <Button
      type="button"
      size={compact ? "icon" : "sm"}
      variant="ghost"
      onClick={onToggle}
      title={visible ? "Приховати суми ЗП" : "Показати суми ЗП"}
      aria-label={visible ? "Приховати суми ЗП" : "Показати суми ЗП"}
      className={cn(
        "text-muted-foreground hover:text-foreground",
        compact ? "h-7 w-7" : "h-7 px-2 text-xs"
      )}
    >
      {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      {!compact ? <span>{visible ? "Приховати" : "Показати"}</span> : null}
    </Button>
  );
}

export function PlanProgressBar({
  percent,
  tone,
}: {
  percent: number | null;
  tone: PlanCompletionTone;
}) {
  const width =
    percent !== null && Number.isFinite(percent)
      ? Math.max(0, Math.min(100, percent))
      : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div
        className={cn(
          "h-full rounded-full transition-all duration-300",
          getToneProgressBarClasses(tone)
        )}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

export function PlanCategoriesGrid({
  categories,
}: {
  categories: DashboardPlanCategorySummary[];
}) {
  if (categories.length === 0) return null;

  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {categories.map((cat) => (
        <div
          key={cat.id}
          className="rounded-lg border bg-muted/25 px-3 py-2 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-foreground">
              {cat.name}
            </span>
            <Badge
              variant="outline"
              className={cn(
                "h-5 px-1.5 text-[11px] font-semibold tabular-nums",
                getToneBadgeClasses(cat.factTone)
              )}
            >
              {formatPercentShort(cat.factCompletionPercent)}
            </Badge>
          </div>
          <PlanProgressBar
            percent={cat.factCompletionPercent}
            tone={cat.factTone}
          />
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground tabular-nums">
            <span>
              {formatUahAmount(cat.actualAmount)} /{" "}
              {cat.planAmount !== null ? formatUahAmount(cat.planAmount) : "—"} грн
            </span>
            {cat.isTrackedShare && cat.actualSharePercent !== null ? (
              <span
                className={cn(
                  "rounded px-1 py-0.5 text-[10px] font-medium",
                  getToneBadgeClasses(cat.actualShareTone)
                )}
                title={`Цільова частка: ${formatNumericUk(cat.targetSharePercent)}%`}
              >
                частка {formatNumericUk(cat.actualSharePercent)}%
              </span>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

export function NpsTrioRow({ nps }: { nps: DashboardNpsSummary }) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      <div className="rounded-md border bg-muted/25 px-2 py-1.5 text-center">
        <div className="text-[10px] text-muted-foreground">NPS</div>
        <div
          className={cn(
            "mt-0.5 inline-flex rounded px-1.5 py-0.5 text-xs font-semibold tabular-nums",
            getPassBadgeClasses(nps.npsPass)
          )}
        >
          {formatPercentShort(nps.npsPercent)}
        </div>
      </div>
      <div className="rounded-md border bg-muted/25 px-2 py-1.5 text-center">
        <div className="text-[10px] text-muted-foreground">Доля ПЛ</div>
        <div
          className={cn(
            "mt-0.5 inline-flex rounded px-1.5 py-0.5 text-xs font-semibold tabular-nums",
            getPassBadgeClasses(nps.loyaltyPass)
          )}
        >
          {formatPercentShort(nps.loyaltySharePercent)}
        </div>
      </div>
      <div className="rounded-md border bg-muted/25 px-2 py-1.5 text-center">
        <div className="text-[10px] text-muted-foreground">Проникн.</div>
        <div
          className={cn(
            "mt-0.5 inline-flex rounded px-1.5 py-0.5 text-xs font-semibold tabular-nums",
            getPassBadgeClasses(nps.responsePass)
          )}
        >
          {formatPercentShort(nps.responseSharePercent)}
        </div>
      </div>
    </div>
  );
}

export function MaskedSalaryCard({
  title,
  subtitle,
  factNet,
  forecastNet,
  visible,
  onToggle,
  badgeText,
}: {
  title: string;
  subtitle: string;
  factNet: number | null;
  forecastNet: number | null;
  visible: boolean;
  onToggle: () => void;
  badgeText?: string | null;
}) {
  return (
    <Card className="animate-card-enter">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Wallet className="h-4 w-4" />
            <span className="text-xs font-medium">{title}</span>
          </div>
          <div className="flex items-center gap-1">
            {badgeText ? (
              <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                {badgeText}
              </Badge>
            ) : null}
            <SalaryPrivacyToggleButton
              visible={visible}
              onToggle={onToggle}
              compact
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="space-y-0.5">
          <div className="text-[11px] text-muted-foreground">Факт чистими</div>
          <div className="text-xl font-semibold tracking-tight">
            <MaskedMoneyValue amount={factNet} visible={visible} />
          </div>
        </div>
        <div className="flex items-center justify-between border-t pt-2 text-xs">
          <span className="text-muted-foreground">Прогноз чистими</span>
          <MaskedMoneyValue
            amount={forecastNet}
            visible={visible}
            className="font-medium text-foreground"
          />
        </div>
        <p className="text-[11px] text-muted-foreground">{subtitle}</p>
      </CardContent>
    </Card>
  );
}

export function MotivationsTodayCard({
  title,
  description,
  mode,
  programs,
  boards,
  localMotivations = [],
  salaryVisible,
}: {
  title: string;
  description: string;
  mode: "employee" | "store";
  programs: DashboardMotivationProgramCard[];
  boards: DashboardMotivationBoardCard[];
  localMotivations?: Array<{
    id: string;
    title: string;
    progressText: string;
    rewardText: string;
    status: RatingMotivationStatus;
  }>;
  salaryVisible: boolean;
}) {
  const totalCount = programs.length + boards.length + localMotivations.length;

  return (
    <Card className="animate-card-enter flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">{title}</CardTitle>
            {totalCount > 0 ? (
              <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                {totalCount}
              </Badge>
            ) : null}
          </div>
          <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
            <Link href="/info/ratings">
              <span>У рейтингах</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>

      <CardContent className="flex-1 space-y-2.5">
        {totalCount === 0 ? (
          <div className="rounded-lg border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
            На поточний місяць ще немає активних додаткових мотивацій.
            <div className="mt-2">
              <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                <Link href="/info/motivations">Переглянути умови мотивацій</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {programs.map((prog) => (
              <Link
                key={prog.id}
                href="/info/ratings"
                className="block rounded-lg border bg-muted/20 px-3 py-2.5 transition-colors hover:border-foreground/20 hover:bg-muted/35"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-medium leading-tight">
                        {prog.title}
                      </span>
                      <Badge
                        variant="outline"
                        className="h-4 px-1 text-[10px] font-normal"
                      >
                        {prog.scope === "store" ? "Магазин" : "Мережа"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {MOTIVATION_MECHANIC_LABELS[prog.mechanicType]} ·{" "}
                      {prog.dateRangeLabel}
                    </p>
                  </div>

                  {mode === "employee" && prog.myBonusNet !== null ? (
                    <div className="shrink-0 text-right">
                      <div className="text-xs font-semibold">
                        <MaskedMoneyValue
                          amount={prog.myBonusNet}
                          visible={salaryVisible}
                        />
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {prog.taxMode === "gross" ? "чистими (орієнт.)" : "премія"}
                      </div>
                    </div>
                  ) : mode === "store" ? (
                    <Badge variant="secondary" className="shrink-0 text-[11px]">
                      {prog.participantsActiveCount > 0
                        ? `${prog.participantsActiveCount} уч. · ${formatNumericUk(prog.totalUnitsOrValue)}`
                        : "Без записів"}
                    </Badge>
                  ) : null}
                </div>

                {mode === "employee" && prog.myProgressText ? (
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-muted-foreground">
                      {prog.myProgressText}
                    </span>
                    {prog.allowEmployeeSelfEntry &&
                    prog.mechanicType !== "metric_race" ? (
                      <span className="font-medium text-foreground">
                        Внести продаж →
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </Link>
            ))}

            {boards.map((board) => (
              <Link
                key={board.id}
                href="/info/ratings"
                className="block rounded-lg border bg-card px-3 py-2.5 transition-colors hover:border-foreground/20 hover:bg-muted/25"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium">
                        {board.programName}
                      </span>
                      {board.subjectLabel ? (
                        <Badge
                          variant="outline"
                          className="h-4 px-1 text-[10px] font-normal"
                        >
                          {board.subjectLabel}
                        </Badge>
                      ) : null}
                    </div>
                    {board.title && board.title !== board.programName ? (
                      <p className="truncate text-[11px] text-muted-foreground">
                        {board.title}
                      </p>
                    ) : null}
                  </div>

                  <div className="shrink-0 text-right">
                    {board.rankLabel ? (
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-5 px-1.5 text-xs font-semibold tabular-nums",
                          board.prizeHintStatus === "winner"
                            ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "border-border bg-muted/60 text-foreground"
                        )}
                      >
                        {board.rankLabel}
                        {board.totalParticipants > 0 &&
                        board.rankPosition !== null
                          ? ` / ${board.totalParticipants}`
                          : ""}
                      </Badge>
                    ) : null}
                    {board.primaryValue ? (
                      <div className="mt-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                        {board.primaryValue}
                      </div>
                    ) : null}
                  </div>
                </div>

                {board.prizeHintText ? (
                  <p
                    className={cn(
                      "mt-1 text-[11px]",
                      board.prizeHintStatus === "winner"
                        ? "font-medium text-emerald-700 dark:text-emerald-300"
                        : "text-muted-foreground"
                    )}
                  >
                    {board.prizeHintText}
                  </p>
                ) : null}
              </Link>
            ))}

            {localMotivations.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border bg-muted/15 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{item.title}</div>
                  {item.progressText ? (
                    <div className="truncate text-[11px] text-muted-foreground">
                      {item.progressText}
                      {item.rewardText ? ` · ${item.rewardText}` : ""}
                    </div>
                  ) : null}
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    "shrink-0 text-[10px]",
                    item.status === "achieved"
                      ? getToneBadgeClasses("good")
                      : item.status === "not_achieved"
                        ? getToneBadgeClasses("bad")
                        : getToneBadgeClasses("warn")
                  )}
                >
                  {RATING_MOTIVATION_STATUS_LABELS[item.status]}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function PromosTodayCard({
  promos,
}: {
  promos: DashboardPromosSummary;
}) {
  return (
    <Card className="animate-card-enter flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Percent className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">Акції на сьогодні</CardTitle>
            <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
              {promos.activeCount}
            </Badge>
            {promos.endingSoonCount > 0 ? (
              <Badge
                variant="outline"
                className="h-5 gap-1 border-amber-500/35 bg-amber-500/15 px-1.5 text-[10px] text-amber-700 dark:text-amber-300"
              >
                <Flame className="h-2.5 w-2.5" />
                Скоро завершення: {promos.endingSoonCount}
              </Badge>
            ) : null}
          </div>

          <div className="flex items-center gap-1">
            {promos.hasPromoTable ? (
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
              >
                <Link href="/info/promos/table">
                  <Table2 className="h-3.5 w-3.5" />
                  <span>Таблиця</span>
                </Link>
              </Button>
            ) : null}
            <Button
              asChild
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
            >
              <Link href="/info/promos">
                <span>Усі</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
        <CardDescription className="text-xs">
          Актуальні пропозиції (спочатку ті, що завершуються найближчими днями).
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 space-y-3">
        {promos.activeItems.length === 0 ? (
          <div className="rounded-lg border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
            На сьогодні немає активних акцій.
          </div>
        ) : (
          <div className="space-y-1.5">
            {promos.activeItems.map((promo) => {
              const isLastDay = promo.daysRemaining === 0;
              const isEndingSoon =
                promo.daysRemaining !== null &&
                promo.daysRemaining >= 0 &&
                promo.daysRemaining <= 3;

              return (
                <Link
                  key={promo.id}
                  href={`/info/promos?item=${encodeURIComponent(promo.id)}`}
                  className="flex items-start justify-between gap-2 rounded-lg border bg-muted/15 px-3 py-2 transition-colors hover:border-foreground/20 hover:bg-muted/35"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium leading-snug">
                      {promo.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      {promo.categoryName ? (
                        <span>{promo.categoryName}</span>
                      ) : null}
                      {promo.categoryName ? <span>·</span> : null}
                      <span>{promo.periodLabel}</span>
                    </div>
                  </div>

                  {isEndingSoon ? (
                    <Badge
                      variant="outline"
                      className={cn(
                        "shrink-0 h-5 px-1.5 text-[10px]",
                        isLastDay
                          ? getToneBadgeClasses("bad")
                          : getToneBadgeClasses("warn")
                      )}
                    >
                      {isLastDay
                        ? "Останній день"
                        : `Ще ${formatDaysUk(promo.daysRemaining!)}`}
                    </Badge>
                  ) : null}
                </Link>
              );
            })}
          </div>
        )}

        {promos.upcomingItems.length > 0 ? (
          <div className="space-y-1.5 border-t pt-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>Заплановані ({promos.upcomingCount})</span>
            </div>
            <div className="space-y-1">
              {promos.upcomingItems.map((item) => (
                <Link
                  key={item.id}
                  href={`/info/promos?item=${encodeURIComponent(item.id)}`}
                  className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs transition-colors hover:bg-muted/40"
                >
                  <span className="truncate text-foreground">{item.title}</span>
                  <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                    з {item.startsAtLabel}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function BirthdaysCard({
  title,
  items,
  showStoreName = false,
}: {
  title: string;
  items: UpcomingBirthdayItem[];
  showStoreName?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <Card className="animate-card-enter">
      <CardHeader className="pb-2.5">
        <div className="flex items-center gap-2">
          <Cake className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
            {items.length}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((person) => (
            <div
              key={person.id}
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg border px-3 py-2",
                person.isToday
                  ? "border-amber-500/40 bg-amber-500/[0.08] dark:border-amber-400/35"
                  : "bg-muted/20"
              )}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium">
                    {person.displayName}
                  </span>
                  {person.isCurrentUser && person.isToday ? (
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  ) : null}
                </div>
                <div className="truncate text-[11px] text-muted-foreground">
                  {[
                    person.positionName,
                    showStoreName ? person.storeName : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Команда"}
                </div>
              </div>

              <div className="shrink-0 text-right">
                <Badge
                  variant="outline"
                  className={cn(
                    "h-5 px-1.5 text-[11px] tabular-nums",
                    person.isToday
                      ? "border-amber-500/40 bg-amber-500/15 font-semibold text-amber-700 dark:text-amber-300"
                      : "bg-background"
                  )}
                >
                  {person.isToday
                    ? person.isCurrentUser
                      ? "Вітаємо!"
                      : "Сьогодні"
                    : person.daysUntil === 1
                      ? "Завтра"
                      : `Через ${formatDaysUk(person.daysUntil)}`}
                </Badge>
                <div className="mt-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                  {person.dayMonth}
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const QUICK_LINK_ICONS = {
  shield: ShieldCheck,
  smartphone: Smartphone,
  wrench: Wrench,
  percent: Percent,
  book: BookOpen,
  file: FileText,
  award: Award,
  trophy: Trophy,
  users: Users,
} as const;

export function QuickAccessGrid({
  links,
}: {
  links: DashboardQuickLinkItem[];
}) {
  if (links.length === 0) return null;

  return (
    <section className="space-y-2.5 animate-card-enter">
      <h2 className="text-sm font-semibold tracking-tight text-muted-foreground">
        Швидкий доступ
      </h2>
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {links.map((item) => {
          const Icon = QUICK_LINK_ICONS[item.iconKey];
          return (
            <Link
              key={item.id}
              href={item.href}
              className="group flex items-center justify-between gap-3 rounded-xl border bg-card px-3.5 py-3 transition-colors hover:border-foreground/25 hover:bg-muted/30"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-muted/40 text-muted-foreground transition-colors group-hover:bg-background group-hover:text-foreground">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-foreground">
                      {item.title}
                    </span>
                    {item.badgeText ? (
                      <Badge
                        variant="secondary"
                        className="h-4 shrink-0 px-1.5 text-[10px]"
                      >
                        {item.badgeText}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {item.subtitle}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
