"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  Globe,
  Megaphone,
  Percent,
  Sparkles,
  Store,
  Target,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import {
  formatDaysUk,
  formatNumericUk,
  formatUahAmount,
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
  DashboardEmployeeSnapshot,
  DashboardNetworkSnapshot,
  DashboardPageData,
  DashboardStoreSnapshot,
} from "@/lib/dashboard/load-dashboard";
import { cn } from "@/lib/utils";
import {
  AnnouncementsWidget,
  type AnnouncementsWidgetHandle,
} from "./announcements-widget";
import {
  BirthdaysCard,
  MaskedMoneyValue,
  MaskedSalaryCard,
  MotivationsTodayCard,
  NpsTrioRow,
  PlanCategoriesGrid,
  PlanProgressBar,
  PromosTodayCard,
  QuickAccessGrid,
  SalaryPrivacyToggleButton,
  formatPercentShort,
  getPassBadgeClasses,
  getToneBadgeClasses,
} from "./dashboard-cards";

interface DashboardViewProps {
  data: DashboardPageData;
}

export function DashboardView({ data }: DashboardViewProps) {
  const canSwitchAdminTabs =
    data.userRole === "admin" && data.storeSnapshot !== null;
  const [adminTab, setAdminTab] = React.useState<"network" | "my_store">(
    "network"
  );
  // ЗП завжди прихована за замовчуванням (для приватності в торговому залі)
  const [salaryVisible, setSalaryVisible] = React.useState(false);
  const announcementsRef = React.useRef<AnnouncementsWidgetHandle>(null);

  const toggleSalaryVisibility = React.useCallback(() => {
    setSalaryVisible((prev) => !prev);
  }, []);

  const isAdminNetworkView =
    data.userRole === "admin" && (!canSwitchAdminTabs || adminTab === "network");
  const isStoreOrAdminMyStoreView =
    data.userRole === "store" ||
    (data.userRole === "admin" && canSwitchAdminTabs && adminTab === "my_store");

  return (
    <div className="space-y-6 animate-page-enter">
      {/* Верхня шапка дня */}
      <section className="flex flex-col gap-4 border-b pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary">{data.roleLabel}</Badge>
            {data.ownStoreName ? (
              <Badge variant="outline" className="gap-1 font-normal">
                <Store className="h-3 w-3 text-muted-foreground" />
                <span>{data.ownStoreName}</span>
              </Badge>
            ) : null}
            {data.positionName ? (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                {data.positionName}
              </Badge>
            ) : null}
            <Badge variant="outline" className="gap-1 font-normal text-muted-foreground">
              <Calendar className="h-3 w-3" />
              <span>
                {data.activePeriodMonthLabel} · {data.monthProgress.workedDays} з{" "}
                {data.monthProgress.daysInMonth} дн.
                {data.monthProgress.remainingDays > 0
                  ? ` (залиш. ${data.monthProgress.remainingDays})`
                  : " (місяць завершено)"}
              </span>
            </Badge>
            {data.latestSnapshotDateLabel ? (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                Зріз: {data.latestSnapshotDateLabel}
              </Badge>
            ) : null}
          </div>

          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {data.greeting}, {data.displayName}!
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {data.todayFormatted}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSwitchAdminTabs ? (
            <div className="inline-flex rounded-lg border bg-muted/40 p-1">
              <button
                type="button"
                onClick={() => setAdminTab("network")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  adminTab === "network"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Огляд мережі</span>
              </button>
              <button
                type="button"
                onClick={() => setAdminTab("my_store")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  adminTab === "my_store"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Store className="h-3.5 w-3.5" />
                <span>Мій магазин</span>
              </button>
            </div>
          ) : null}

          {data.canManageAnnouncements ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => announcementsRef.current?.openCreate()}
            >
              <Megaphone className="h-3.5 w-3.5" />
              <span>Фокус дня</span>
            </Button>
          ) : null}

          {data.canShowRatings ? (
            <Button asChild size="sm" variant="default">
              <Link href="/info/ratings">
                <Trophy className="h-3.5 w-3.5" />
                <span>Рейтинги</span>
              </Link>
            </Button>
          ) : null}
        </div>
      </section>

      {/* Фокус дня та оголошення */}
      <AnnouncementsWidget
        widgetRef={announcementsRef}
        announcements={data.announcements}
        todayIso={data.todayIso}
        userRole={data.userRole}
        ownStoreId={data.ownStoreId}
        ownStoreName={data.ownStoreName}
        stores={data.storesForAnnouncements}
        canManage={data.canManageAnnouncements}
        filterStoreId={
          isStoreOrAdminMyStoreView ? data.ownStoreId : null
        }
        defaultScope={
          data.userRole === "store" ||
          (canSwitchAdminTabs && adminTab === "my_store")
            ? "store"
            : "network"
        }
      />

      {/* Рольовий вміст */}
      {data.userRole === "employee" ? (
        <EmployeeDashboardSection
          data={data}
          snapshot={data.employeeSnapshot}
          salaryVisible={salaryVisible}
          onToggleSalary={toggleSalaryVisibility}
        />
      ) : null}

      {isStoreOrAdminMyStoreView && data.storeSnapshot ? (
        <StoreDashboardSection
          data={data}
          storeSnapshot={data.storeSnapshot}
          personalSnapshot={
            data.userRole === "admin" ? data.employeeSnapshot : null
          }
          salaryVisible={salaryVisible}
          onToggleSalary={toggleSalaryVisibility}
        />
      ) : null}

      {isAdminNetworkView && data.networkSnapshot ? (
        <AdminNetworkDashboardSection
          data={data}
          network={data.networkSnapshot}
        />
      ) : null}

      {/* Швидкий доступ */}
      <QuickAccessGrid links={data.quickLinks} />
    </div>
  );
}

/* ============================================================================
 * 1. Дашборд Працівника («Мій день сьогодні»)
 * ========================================================================== */
function EmployeeDashboardSection({
  data,
  snapshot,
  salaryVisible,
  onToggleSalary,
}: {
  data: DashboardPageData;
  snapshot: DashboardEmployeeSnapshot | null;
  salaryVisible: boolean;
  onToggleSalary: () => void;
}) {
  return (
    <div className="space-y-6">
      {data.canShowRatings && snapshot ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* Картка 1: Мій план */}
            <Card className="animate-card-enter">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Target className="h-4 w-4" />
                    <span className="text-xs font-medium">Мій план</span>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "h-5 px-1.5 text-xs font-semibold tabular-nums",
                      getToneBadgeClasses(snapshot.factTone)
                    )}
                  >
                    {formatPercentShort(snapshot.factCompletionPercent)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {snapshot.hasPlan ? (
                  <>
                    <div>
                      <div className="text-xl font-semibold tracking-tight tabular-nums">
                        {formatUahAmount(snapshot.totalActualAmount)} грн
                      </div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        з {formatUahAmount(snapshot.totalPlanAmount)} грн
                      </div>
                    </div>
                    <PlanProgressBar
                      percent={snapshot.factCompletionPercent}
                      tone={snapshot.factTone}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      <span className="text-muted-foreground">
                        Прогноз:{" "}
                        <span
                          className={cn(
                            "rounded px-1 py-0.5 font-medium tabular-nums",
                            getToneBadgeClasses(snapshot.forecastTone)
                          )}
                        >
                          {formatPercentShort(snapshot.forecastCompletionPercent)}
                        </span>
                      </span>
                      <div className="flex items-center gap-1">
                        {snapshot.isPartTime ? (
                          <Badge
                            variant="secondary"
                            className="h-5 px-1.5 text-[10px]"
                          >
                            ПТ · K=1
                          </Badge>
                        ) : null}
                        {snapshot.employmentRate !== 1 ? (
                          <Badge
                            variant="outline"
                            className="h-5 px-1.5 text-[10px]"
                          >
                            {Math.round(snapshot.employmentRate * 100)}%
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="py-3 text-xs text-muted-foreground">
                    План на {data.activePeriodMonthLabel} ще не розподілено.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Картка 2: Ціль на сьогодні */}
            <Card className="animate-card-enter">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <TrendingUp className="h-4 w-4" />
                    <span className="text-xs font-medium">Ціль у день</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {data.monthProgress.remainingDays > 0
                      ? `ще ${formatDaysUk(data.monthProgress.remainingDays)}`
                      : "місяць закрито"}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {snapshot.dailyTo100 !== null ? (
                  <>
                    <div>
                      <div className="text-[11px] text-muted-foreground">
                        До 100% плану
                      </div>
                      <div className="text-xl font-semibold tracking-tight tabular-nums">
                        {formatUahAmount(snapshot.dailyTo100)} грн
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t pt-2 text-xs">
                      <span className="text-muted-foreground">До 110% плану</span>
                      <span className="font-medium tabular-nums">
                        {snapshot.dailyTo110 !== null
                          ? `${formatUahAmount(snapshot.dailyTo110)} грн`
                          : "—"}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Робочих днів у плані: {snapshot.workingDays || "—"}
                    </p>
                  </>
                ) : (
                  <p className="py-3 text-xs text-muted-foreground">
                    Денна ціль зʼявиться після розподілу плану на поточний місяць.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Картка 3: Моя ЗП (прихована за замовчуванням) */}
            <MaskedSalaryCard
              title="Моя орієнтовна ЗП"
              subtitle="Натисніть «око», щоб показати чи приховати суму."
              factNet={snapshot.factNetSalary}
              forecastNet={snapshot.forecastNetSalary}
              visible={salaryVisible}
              onToggle={onToggleSalary}
              badgeText={snapshot.isPartTime ? "ПТ · K=1" : null}
            />

            {/* Картка 4: Мій NPS та магазин */}
            <Card className="animate-card-enter">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Sparkles className="h-4 w-4" />
                    <span className="text-xs font-medium">Мій NPS і ПЛ</span>
                  </div>
                  {snapshot.storeNetworkRank ? (
                    <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                      Магазин #{snapshot.storeNetworkRank.rank} з{" "}
                      {snapshot.storeNetworkRank.total}
                    </Badge>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {snapshot.personalNps ? (
                  <NpsTrioRow nps={snapshot.personalNps} />
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Особистий NPS за поточний зріз ще не внесено.
                  </p>
                )}

                {snapshot.storeNps ? (
                  <div className="flex items-center justify-between border-t pt-2 text-[11px]">
                    <span className="text-muted-foreground">NPS магазину</span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-semibold tabular-nums",
                          getPassBadgeClasses(snapshot.storeNps.npsPass)
                        )}
                      >
                        {formatPercentShort(snapshot.storeNps.npsPercent)}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        ПЛ {formatPercentShort(snapshot.storeNps.loyaltySharePercent)}
                      </span>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>

          {/* Розбивка плану по категоріях */}
          {snapshot.categories.length > 0 && snapshot.hasPlan ? (
            <PlanCategoriesGrid categories={snapshot.categories} />
          ) : null}
        </div>
      ) : null}

      {/* Мотивації та Акції */}
      <div className="grid gap-4 lg:grid-cols-2">
        {data.canShowRatings && snapshot ? (
          <MotivationsTodayCard
            title="Мої активні мотивації"
            description="Поточні премії, участь у програмах і позиція в мережевих мотиваціях."
            mode="employee"
            programs={snapshot.activePrograms}
            boards={snapshot.activeBoards}
            localMotivations={snapshot.localMotivations}
            salaryVisible={salaryVisible}
          />
        ) : null}

        {data.canShowPromos && data.promosSummary ? (
          <PromosTodayCard promos={data.promosSummary} />
        ) : null}
      </div>

      {/* Найближчі дні народження колег магазину */}
      <BirthdaysCard
        title="Найближчі дні народження в магазині"
        items={data.storeBirthdays}
      />
    </div>
  );
}

/* ============================================================================
 * 2. Дашборд Магазину (та вкладка «Мій магазин» для Адміністратора)
 * ========================================================================== */
function StoreDashboardSection({
  data,
  storeSnapshot,
  personalSnapshot,
  salaryVisible,
  onToggleSalary,
}: {
  data: DashboardPageData;
  storeSnapshot: DashboardStoreSnapshot;
  personalSnapshot: DashboardEmployeeSnapshot | null;
  salaryVisible: boolean;
  onToggleSalary: () => void;
}) {
  const hasPersonalMetrics = Boolean(
    personalSnapshot &&
      (personalSnapshot.hasPlan ||
        personalSnapshot.totalActualAmount > 0 ||
        personalSnapshot.personalNps !== null)
  );

  return (
    <div className="space-y-6">
      {/* Якщо це адмін-працівник магазину — показуємо компактну смужку його особистих цифр */}
      {data.canShowRatings && personalSnapshot && hasPersonalMetrics ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/25 px-4 py-3 animate-card-enter">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <UserCheck className="h-4 w-4 text-muted-foreground" />
              <span>Мої особисті показники:</span>
            </div>
            {personalSnapshot.hasPlan ? (
              <span className="flex items-center gap-1.5 tabular-nums">
                <span className="text-muted-foreground">План</span>
                <Badge
                  variant="outline"
                  className={cn(
                    "h-5 px-1.5 text-[11px] font-semibold",
                    getToneBadgeClasses(personalSnapshot.factTone)
                  )}
                >
                  {formatPercentShort(personalSnapshot.factCompletionPercent)}
                </Badge>
                {personalSnapshot.dailyTo100 !== null ? (
                  <span className="text-muted-foreground">
                    · день 100%: {formatUahAmount(personalSnapshot.dailyTo100)} грн
                  </span>
                ) : null}
              </span>
            ) : null}
            <span className="flex items-center gap-1.5">
              <span className="text-muted-foreground">ЗП чистими:</span>
              <MaskedMoneyValue
                amount={personalSnapshot.factNetSalary}
                visible={salaryVisible}
                className="font-semibold text-foreground"
              />
            </span>
          </div>

          <SalaryPrivacyToggleButton
            visible={salaryVisible}
            onToggle={onToggleSalary}
          />
        </div>
      ) : null}

      {/* 4 KPI-картки магазину */}
      {data.canShowRatings ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* Картка 1: План магазину */}
            <Card className="animate-card-enter">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Target className="h-4 w-4" />
                    <span className="text-xs font-medium">План магазину</span>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "h-5 px-1.5 text-xs font-semibold tabular-nums",
                      getToneBadgeClasses(storeSnapshot.factTone)
                    )}
                  >
                    {formatPercentShort(storeSnapshot.factCompletionPercent)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {storeSnapshot.hasPlan ? (
                  <>
                    <div>
                      <div className="text-xl font-semibold tracking-tight tabular-nums">
                        {formatUahAmount(storeSnapshot.totalActualAmount)} грн
                      </div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        з {formatUahAmount(storeSnapshot.totalPlanAmount)} грн
                      </div>
                    </div>
                    <PlanProgressBar
                      percent={storeSnapshot.factCompletionPercent}
                      tone={storeSnapshot.factTone}
                    />
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Прогноз місяця</span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-semibold tabular-nums",
                          getToneBadgeClasses(storeSnapshot.forecastTone)
                        )}
                      >
                        {formatPercentShort(
                          storeSnapshot.forecastCompletionPercent
                        )}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="py-3 text-xs text-muted-foreground">
                    План на {data.activePeriodMonthLabel} ще не внесено.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Картка 2: Денний план магазину */}
            <Card className="animate-card-enter">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <TrendingUp className="h-4 w-4" />
                    <span className="text-xs font-medium">Денний план</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {data.monthProgress.remainingDays > 0
                      ? `ще ${formatDaysUk(data.monthProgress.remainingDays)}`
                      : "місяць закрито"}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {storeSnapshot.dailyTo100 !== null ? (
                  <>
                    <div>
                      <div className="text-[11px] text-muted-foreground">
                        Магазину в день до 100%
                      </div>
                      <div className="text-xl font-semibold tracking-tight tabular-nums">
                        {formatUahAmount(storeSnapshot.dailyTo100)} грн
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t pt-2 text-xs">
                      <span className="text-muted-foreground">До 110% плану</span>
                      <span className="font-medium tabular-nums">
                        {storeSnapshot.dailyTo110 !== null
                          ? `${formatUahAmount(storeSnapshot.dailyTo110)} грн`
                          : "—"}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      УТ: {formatUahAmount(storeSnapshot.totalUtAmount)} · Бопіс:{" "}
                      {formatUahAmount(storeSnapshot.totalBopisAmount)} грн
                    </p>
                  </>
                ) : (
                  <p className="py-3 text-xs text-muted-foreground">
                    Зʼявиться після внесення плану магазину на місяць.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Картка 3: NPS та Загальний рейтинг */}
            <Card className="animate-card-enter">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <BarChart3 className="h-4 w-4" />
                    <span className="text-xs font-medium">NPS та рейтинг</span>
                  </div>
                  {storeSnapshot.storeNetworkRank ? (
                    <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                      #{storeSnapshot.storeNetworkRank.rank} з{" "}
                      {storeSnapshot.storeNetworkRank.total}
                    </Badge>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {storeSnapshot.storeNps ? (
                  <NpsTrioRow nps={storeSnapshot.storeNps} />
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Дані NPS за поточний місяць ще не завантажено.
                  </p>
                )}
                {storeSnapshot.overallRating &&
                storeSnapshot.overallRating.score !== null ? (
                  <div
                    className="flex items-center justify-between border-t pt-2 text-xs"
                    title={storeSnapshot.overallRating.tooltipText}
                  >
                    <span className="text-muted-foreground">
                      Загальний рейтинг
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-5 px-1.5 text-xs font-semibold tabular-nums",
                        getToneBadgeClasses(storeSnapshot.overallRating.tone)
                      )}
                    >
                      {formatNumericUk(storeSnapshot.overallRating.score)}
                    </Badge>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {/* Картка 4: ЗП ДМ (прихована) та статус команди */}
            <MaskedSalaryCard
              title="ЗП ДМ та команда"
              subtitle={
                storeSnapshot.teamWithoutDaysCount > 0
                  ? `Увага: ${storeSnapshot.teamWithoutDaysCount} без робочих днів у плані`
                  : storeSnapshot.teamWithoutSalesCount > 0
                    ? `Працівників: ${storeSnapshot.teamCount} · ${storeSnapshot.teamWithoutSalesCount} без факту`
                    : `Активних у команді: ${storeSnapshot.teamCount}`
              }
              factNet={storeSnapshot.dmFactNetSalary}
              forecastNet={storeSnapshot.dmForecastNetSalary}
              visible={salaryVisible}
              onToggle={onToggleSalary}
              badgeText={`${storeSnapshot.teamCount} ос.`}
            />
          </div>

          {/* Розбивка плану магазину по категоріях */}
          {storeSnapshot.categories.length > 0 && storeSnapshot.hasPlan ? (
            <PlanCategoriesGrid categories={storeSnapshot.categories} />
          ) : null}

          {/* Компактна таблиця команди на сьогодні */}
          <Card className="animate-card-enter">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <CardTitle className="text-base">Команда сьогодні</CardTitle>
                  <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                    {storeSnapshot.teamCount}
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5">
                  {data.userRole === "store" ? (
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs"
                    >
                      <Link href="/store/employees">Профілі команди</Link>
                    </Button>
                  ) : null}
                  <Button
                    asChild
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                  >
                    <Link href="/info/ratings">
                      <span>Внести продажі / план</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
              <CardDescription className="text-xs">
                Виконання плану, прогноз, денна ціль до 100% та особистий NPS по кожному працівнику.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {storeSnapshot.teamRows.length === 0 ? (
                <div className="rounded-lg border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                  У магазині ще немає закріплених працівників.
                </div>
              ) : (
                <div className="overflow-x-auto -mx-2 px-2">
                  <table className="w-full min-w-[600px] text-xs">
                    <thead>
                      <tr className="border-b text-left text-[11px] text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Працівник</th>
                        <th className="px-2 py-2 text-right font-medium">План %</th>
                        <th className="px-2 py-2 text-right font-medium">Прогноз %</th>
                        <th className="px-2 py-2 text-right font-medium">День 100%</th>
                        <th className="px-2 py-2 text-right font-medium">Факт (грн)</th>
                        <th className="pl-2 py-2 text-right font-medium">NPS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {storeSnapshot.teamRows.map((emp) => (
                        <tr
                          key={emp.employeeId}
                          className="transition-colors hover:bg-muted/30"
                        >
                          <td className="py-2 pr-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-foreground">
                                {emp.displayName}
                              </span>
                              {emp.isPartTime ? (
                                <Badge
                                  variant="secondary"
                                  className="h-4 px-1 text-[10px]"
                                >
                                  ПТ
                                </Badge>
                              ) : null}
                              {emp.employmentRate !== 1 ? (
                                <span className="text-[10px] text-muted-foreground">
                                  {Math.round(emp.employmentRate * 100)}%
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {emp.positionName || "Працівник"}
                              {emp.workingDays > 0
                                ? ` · ${emp.workingDays} дн.`
                                : " · дні не задано"}
                            </div>
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums">
                            <span
                              className={cn(
                                "inline-flex rounded border px-1.5 py-0.5 font-semibold",
                                getToneBadgeClasses(emp.factTone)
                              )}
                            >
                              {formatPercentShort(emp.factCompletionPercent)}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums">
                            <span
                              className={cn(
                                "inline-flex rounded border px-1.5 py-0.5 font-medium",
                                getToneBadgeClasses(emp.forecastTone)
                              )}
                            >
                              {formatPercentShort(emp.forecastCompletionPercent)}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-medium tabular-nums">
                            {emp.dailyTo100 !== null
                              ? `${formatUahAmount(emp.dailyTo100)} грн`
                              : "—"}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                            {emp.actualAmount > 0
                              ? formatUahAmount(emp.actualAmount)
                              : "—"}
                          </td>
                          <td className="pl-2 py-2 text-right tabular-nums">
                            {emp.npsPercent !== null ? (
                              <span
                                className={cn(
                                  "inline-flex rounded border px-1.5 py-0.5 font-medium",
                                  getPassBadgeClasses(emp.npsPass)
                                )}
                              >
                                {formatPercentShort(emp.npsPercent)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Активні мотивації та Акції */}
      <div className="grid gap-4 lg:grid-cols-2">
        {data.canShowRatings ? (
          <MotivationsTodayCard
            title="Активні мотивації магазину"
            description="Позиція магазину й ДМ у мережевих мотиваціях та участь команди у програмах."
            mode="store"
            programs={storeSnapshot.activePrograms}
            boards={storeSnapshot.activeBoards}
            salaryVisible={salaryVisible}
          />
        ) : null}

        {data.canShowPromos && data.promosSummary ? (
          <PromosTodayCard promos={data.promosSummary} />
        ) : null}
      </div>

      {/* Дні народження команди */}
      <BirthdaysCard
        title="Найближчі дні народження команди"
        items={data.storeBirthdays}
      />
    </div>
  );
}

/* ============================================================================
 * 3. Дашборд Адміністратора («Огляд мережі»)
 * ========================================================================== */
function AdminNetworkDashboardSection({
  data,
  network,
}: {
  data: DashboardPageData;
  network: DashboardNetworkSnapshot;
}) {
  return (
    <div className="space-y-6">
      {/* 4 Мережеві KPI-картки */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Картка 1: План підключених магазинів */}
        <Card className="animate-card-enter">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Target className="h-4 w-4" />
                <span className="text-xs font-medium">План мережі</span>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  "h-5 px-1.5 text-xs font-semibold tabular-nums",
                  getToneBadgeClasses(network.networkPlanTone)
                )}
              >
                {formatPercentShort(network.networkPlanCompletionPercent)}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {network.storesWithPlanCount > 0 ? (
              <>
                <div>
                  <div className="text-xl font-semibold tracking-tight tabular-nums">
                    {formatUahAmount(network.totalNetworkActualAmount)} грн
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    з {formatUahAmount(network.totalNetworkPlanAmount)} грн
                  </div>
                </div>
                <PlanProgressBar
                  percent={network.networkPlanCompletionPercent}
                  tone={network.networkPlanTone}
                />
                <p className="text-[11px] text-muted-foreground">
                  Із планом: {network.storesWithPlanCount} з{" "}
                  {network.connectedStoresCount} підкл. магазинів
                </p>
              </>
            ) : (
              <p className="py-3 text-xs text-muted-foreground">
                Плани на {data.activePeriodMonthLabel} ще не внесено.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Картка 2: NPS мережі (Protoria) */}
        <Card className="animate-card-enter">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Globe className="h-4 w-4" />
                <span className="text-xs font-medium">NPS Protoria</span>
              </div>
              {network.latestNetworkNpsDate ? (
                <span className="text-[11px] text-muted-foreground">
                  {network.latestNetworkNpsDate}
                </span>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {network.networkNps ? (
              <NpsTrioRow nps={network.networkNps} />
            ) : (
              <p className="py-2 text-xs text-muted-foreground">
                Мережевий звіт NPS + ПЛ ще не імпортовано.
              </p>
            )}
            {network.regionsSummary.length > 0 ? (
              <div className="flex flex-wrap gap-1 border-t pt-2">
                {network.regionsSummary.map((reg) => (
                  <Badge
                    key={reg.name}
                    variant="outline"
                    className={cn(
                      "h-5 px-1.5 text-[10px] font-normal tabular-nums",
                      getPassBadgeClasses(reg.npsPass)
                    )}
                  >
                    {reg.name.replace(/^Регіон\s+/i, "")}:{" "}
                    {formatPercentShort(reg.npsPercent)}
                  </Badge>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* Картка 3: Мережа та мотивації */}
        <Card className="animate-card-enter">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Building2 className="h-4 w-4" />
                <span className="text-xs font-medium">Мережа і мотивації</span>
              </div>
              <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                {network.connectedStoresCount} маг.
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-md border bg-muted/20 px-2.5 py-1.5">
                <div className="text-[10px] text-muted-foreground">Працівників</div>
                <div className="text-base font-semibold tabular-nums">
                  {network.activeEmployeesCount}
                </div>
              </div>
              <div className="rounded-md border bg-muted/20 px-2.5 py-1.5">
                <div className="text-[10px] text-muted-foreground">
                  Мотивацій акт.
                </div>
                <div className="text-base font-semibold tabular-nums">
                  {network.activeMotivationBoardsCount +
                    network.activeMotivationProgramsCount}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Зрізів дощок: {network.activeMotivationBoardsCount} · Конструктор:{" "}
              {network.activeMotivationProgramsCount}
            </p>
          </CardContent>
        </Card>

        {/* Картка 4: Акції та контент бази */}
        <Card className="animate-card-enter">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Percent className="h-4 w-4" />
                <span className="text-xs font-medium">Акції та база знань</span>
              </div>
              {data.promosSummary && data.promosSummary.endingSoonCount > 0 ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "h-5 px-1.5 text-[10px]",
                    getToneBadgeClasses("warn")
                  )}
                >
                  {data.promosSummary.endingSoonCount} скоро заверш.
                </Badge>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-semibold tabular-nums">
                {data.promosSummary?.activeCount ?? 0}
              </span>
              <span className="text-xs text-muted-foreground">
                активних акцій
                {data.promosSummary && data.promosSummary.upcomingCount > 0
                  ? ` (+${data.promosSummary.upcomingCount} запл.)`
                  : ""}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 border-t pt-2 text-[11px] text-muted-foreground">
              <span>Інструкцій: {data.knowledgeCounts.instructions}</span>
              <span>Документів: {data.knowledgeCounts.documents}</span>
              <span>Мотивацій: {data.knowledgeCounts.motivations}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ТОП-5 та Потребують уваги */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* ТОП-5 магазинів */}
        <Card className="animate-card-enter">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500" />
                <CardTitle className="text-base">ТОП-5 магазинів</CardTitle>
              </div>
              <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
                <Link href="/info/ratings">
                  <span>Уся таблиця</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
            <CardDescription className="text-xs">
              Лідери за загальним рейтингом (або NPS % для магазинів без плану).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {network.topStores.length === 0 ? (
              <div className="rounded-lg border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                Дані рейтингу зʼявляться після імпорту плану або NPS + ПЛ.
              </div>
            ) : (
              <div className="space-y-1.5">
                {network.topStores.map((item, idx) => (
                  <Link
                    key={item.id}
                    href={
                      item.storeId
                        ? `/info/ratings?store=${encodeURIComponent(item.storeId)}`
                        : "/info/ratings"
                    }
                    className="flex items-center justify-between gap-2 rounded-lg border bg-muted/15 px-3 py-2 text-xs transition-colors hover:border-foreground/20 hover:bg-muted/35"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                          idx === 0
                            ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-medium text-foreground">
                          {item.storeName}
                        </div>
                        {item.regionName ? (
                          <div className="truncate text-[11px] text-muted-foreground">
                            {item.regionName}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                      {item.overallScore !== null ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "h-5 px-1.5 text-[11px] font-semibold",
                            getToneBadgeClasses(item.overallTone)
                          )}
                        >
                          ★ {formatNumericUk(item.overallScore)}
                        </Badge>
                      ) : null}
                      {item.planCompletionPercent !== null ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "h-5 px-1.5 text-[11px]",
                            getToneBadgeClasses(item.planTone)
                          )}
                        >
                          План {formatPercentShort(item.planCompletionPercent)}
                        </Badge>
                      ) : null}
                      {item.npsPercent !== null ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "h-5 px-1.5 text-[11px]",
                            getPassBadgeClasses(item.npsPass)
                          )}
                        >
                          NPS {formatPercentShort(item.npsPercent)}
                        </Badge>
                      ) : null}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Потребують уваги */}
        <Card className="animate-card-enter">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-rose-500" />
                <CardTitle className="text-base">Потребують уваги</CardTitle>
                {network.attentionStores.length > 0 ? (
                  <Badge
                    variant="outline"
                    className={cn(
                      "h-5 px-1.5 text-[11px]",
                      getToneBadgeClasses("bad")
                    )}
                  >
                    {network.attentionStores.length}
                  </Badge>
                ) : null}
              </div>
              <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
                <Link href="/info/ratings">
                  <span>Перевірити</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
            <CardDescription className="text-xs">
              Магазини з планом нижче 90% або показниками NPS / ПЛ / Проникнення нижче порогу.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {network.attentionStores.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                <span>Наразі критичних відхилень по магазинах не зафіксовано.</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                {network.attentionStores.map((item) => (
                  <Link
                    key={item.id}
                    href={
                      item.storeId
                        ? `/info/ratings?store=${encodeURIComponent(item.storeId)}`
                        : "/info/ratings"
                    }
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/20 bg-rose-500/[0.04] px-3 py-2 text-xs transition-colors hover:border-rose-500/40"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-foreground">
                        {item.storeName}
                      </div>
                      {item.regionName ? (
                        <div className="truncate text-[11px] text-muted-foreground">
                          {item.regionName}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {item.issues.map((issue) => (
                        <Badge
                          key={issue}
                          variant="outline"
                          className={cn(
                            "h-5 px-1.5 text-[10px] tabular-nums",
                            getToneBadgeClasses("bad")
                          )}
                        >
                          {issue}
                        </Badge>
                      ))}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Акції на сьогодні + Регіони / Статус (збалансовано) */}
      <div className="grid gap-4 lg:grid-cols-2">
        {data.promosSummary ? <PromosTodayCard promos={data.promosSummary} /> : null}

        <Card className="animate-card-enter flex flex-col">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base">Оперативний статус мережі</CardTitle>
              </div>
              <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
                <Link href="/admin/users">
                  <span>Користувачі</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
            <CardDescription className="text-xs">
              Деталізація по регіонах (NPS / ПЛ / Проникнення) та швидкі адмін-дії.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-3">
            {network.regionsSummary.length > 0 ? (
              <div className="space-y-2">
                {network.regionsSummary.map((reg) => (
                  <div
                    key={reg.name}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs"
                  >
                    <span className="font-medium">{reg.name}</span>
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-5 px-1.5 text-[11px]",
                          getPassBadgeClasses(reg.npsPass)
                        )}
                      >
                        NPS {formatPercentShort(reg.npsPercent)}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-5 px-1.5 text-[11px]",
                          getPassBadgeClasses(reg.loyaltyPass)
                        )}
                      >
                        ПЛ {formatPercentShort(reg.loyaltyPercent)}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-5 px-1.5 text-[11px]",
                          getPassBadgeClasses(reg.responsePass)
                        )}
                      >
                        Прон. {formatPercentShort(reg.responsePercent)}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed px-4 py-5 text-center text-xs text-muted-foreground">
                Регіональна розбивка зʼявиться після імпорту мережевого файлу NPS + ПЛ.
              </div>
            )}

            <div className="flex flex-wrap gap-2 border-t pt-3">
              <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                <Link href="/info/ratings">Імпорт планів / NPS</Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                <Link href="/info/promos">Керувати акціями</Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                <Link href="/info/motivations">Файли мотивацій</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Дні народження по мережі (7 днів) */}
      <BirthdaysCard
        title="Найближчі дні народження по мережі (7 днів)"
        items={data.networkBirthdays}
        showStoreName
      />
    </div>
  );
}
