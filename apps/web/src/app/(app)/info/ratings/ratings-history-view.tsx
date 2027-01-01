"use client";

import * as React from "react";
import {
  AlertTriangle,
  Archive,
  ArrowUpRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileDown,
  FileSpreadsheet,
  Globe2,
  History,
  Loader2,
  Lock,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import {
  RATING_MOTIVATION_STATUS_LABELS,
  buildEmployeePlanActualsTotalMap,
  calculateTargetCompletionPercent,
  canGeneratePdf,
  computeEmployeePlanTargets,
  computeNpsMetrics,
  computeSalesPlanSummary,
  computeStoreSalesDashboard,
  formatDateUk,
  formatPeriodMonthUk,
  formatRatingDelta,
  formatRatingValue,
  getKyivCurrentPeriodMonth,
  pickCanonicalMotivationSliceDate,
  pickCanonicalNetworkSliceDate,
  pickDefaultSnapshotForMonth,
  resolveStoreCategoryShares,
  resolveStorePlanActualsByCategory,
  type NpsThresholds,
  type PlanCompletionTone,
  type RatingEmployeePlanAllocation,
  type RatingEmployeeRef,
  type RatingMetric,
  type RatingMonthlyPlanShares,
  type RatingMotivation,
  type RatingMotivationBoard,
  type RatingMotivationEntry,
  type RatingMotivationProgram,
  type RatingMotivationProgramLog,
  type RatingNetworkNpsEntry,
  type RatingNpsEntry,
  type RatingPlanActual,
  type RatingPlanCategory,
  type RatingSnapshot,
  type RatingStorePlan,
  type RatingStoreRef,
  type RatingValue,
  type StorePlanMonthWeightAggregate,
  type StoreRatingsSettings,
  type StoreSnapshotActualsAggregate,
  type UserRole,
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
import { Label } from "@/components/ui/label";
import { AppSelect } from "@/components/ui/select";
import { type RatingsPdfPayload } from "@/lib/pdf/ratings-pdf";
import { downloadStoreSalesPlanExcel } from "@/lib/ratings/sales-plan-excel-export";
import { cn } from "@/lib/utils";
import {
  deleteHistoryMonthsAction,
  type RatingsActionState,
} from "./actions";
import { MotivationProgramsSection } from "./motivation-programs-section";
import {
  NetworkMotivationsAdminBoard,
  PersonalMotivationsCards,
  StoreMotivationsBoard,
} from "./network-motivations-section";
import { NpsMetricCell, NpsSummaryCards } from "./nps-summary-cards";
import { PlanCompletionCell } from "./plan-summary-block";
import { RatingsPdfPreviewDialog } from "./ratings-pdf-preview-dialog";
import { StorePlanBoard } from "./store-plan-board";

interface RatingsHistoryViewProps {
  currentUserId: string;
  currentUserRole: UserRole;
  ownStoreId: string | null;
  todayIsoDate?: string;
  stores: RatingStoreRef[];
  employees: RatingEmployeeRef[];
  metrics: RatingMetric[];
  snapshots: RatingSnapshot[];
  values: RatingValue[];
  motivations: RatingMotivation[];
  motivationBoards: RatingMotivationBoard[];
  motivationEntries: RatingMotivationEntry[];
  motivationPrograms: RatingMotivationProgram[];
  motivationProgramLogs: RatingMotivationProgramLog[];
  npsEntries: RatingNpsEntry[];
  networkNpsEntries: RatingNetworkNpsEntry[];
  planCategories: RatingPlanCategory[];
  monthlyPlanShares: RatingMonthlyPlanShares[];
  storePlans: RatingStorePlan[];
  employeePlanAllocations: RatingEmployeePlanAllocation[];
  planActuals: RatingPlanActual[];
  storeWeightAggregates?: StorePlanMonthWeightAggregate[];
  storeActualsAggregates?: StoreSnapshotActualsAggregate[];
  settings: StoreRatingsSettings;
  thresholds: NpsThresholds;
  initialArchiveMonth?: string | null;
  onOpenMonth: (periodMonth: string, storeId?: string | null) => void;
  onFeedback?: (state: RatingsActionState) => void;
}

const SHORT_UK_MONTHS = [
  "Січ",
  "Лют",
  "Бер",
  "Кві",
  "Тра",
  "Чер",
  "Лип",
  "Сер",
  "Вер",
  "Жов",
  "Лис",
  "Гру",
] as const;

function formatShortMonthUk(periodMonth: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(periodMonth);
  if (!match) return periodMonth;
  const yr = match[1].slice(2);
  const idx = Number(match[2]) - 1;
  return `${SHORT_UK_MONTHS[idx] ?? match[2]} ${yr}`;
}

interface MonthlyHistoryPoint {
  periodMonth: string;
  snapshotDate: string;
  label: string;
  isMonthlySummary: boolean;
  isCurrentMonth: boolean;
  npsData: Pick<
    RatingNpsEntry,
    | "totalChecks"
    | "loyaltyChecks"
    | "promotersCount"
    | "passivesCount"
    | "detractorsCount"
    | "npsPercent"
    | "loyaltySharePercent"
    | "responseSharePercent"
  > | null;
  npsComputed: ReturnType<typeof computeNpsMetrics>;
  planCompletionPercent: number | null;
  planTotalAmount: number | null;
  planActualAmount: number | null;
  planTone: PlanCompletionTone;
  kpiValues: Map<string, number>;
  motivationsTotal: number;
  motivationsAchieved: number;
  npsDelta: number | null;
  loyaltyDelta: number | null;
  responseDelta: number | null;
  planDelta: number | null;
}

function SmallDelta({ delta }: { delta: number | null }) {
  if (delta === null || Math.abs(delta) < 1e-9) return null;
  const isUp = delta > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-[10px] font-medium tabular-nums",
        isUp
          ? "text-emerald-600 dark:text-emerald-400"
          : "text-rose-600 dark:text-rose-400"
      )}
    >
      {isUp ? (
        <TrendingUp className="h-2.5 w-2.5" />
      ) : (
        <TrendingDown className="h-2.5 w-2.5" />
      )}
      <span>{formatRatingDelta(delta, "%")}</span>
    </span>
  );
}

export function RatingsHistoryView({
  currentUserId,
  currentUserRole,
  ownStoreId,
  todayIsoDate,
  stores,
  employees,
  metrics,
  snapshots,
  values,
  motivations,
  motivationBoards,
  motivationEntries,
  motivationPrograms,
  motivationProgramLogs,
  npsEntries,
  networkNpsEntries,
  planCategories,
  monthlyPlanShares,
  storePlans,
  employeePlanAllocations,
  planActuals,
  storeWeightAggregates = [],
  storeActualsAggregates = [],
  settings,
  thresholds,
  initialArchiveMonth = null,
  onOpenMonth,
  onFeedback,
}: RatingsHistoryViewProps) {
  const isAdmin = currentUserRole === "admin";
  const isStore = currentUserRole === "store";
  const isEmployee = currentUserRole === "employee";
  const canSeeArchiveColleagues =
    isAdmin ||
    isStore ||
    settings.colleagueVisibility === "store" ||
    settings.colleagueVisibility === "network";
  const closedMonthsSet = React.useMemo(
    () => new Set(settings.closedMonths),
    [settings.closedMonths]
  );
  const currentKyivMonth = React.useMemo(
    () => (todayIsoDate ? todayIsoDate.slice(0, 7) : getKyivCurrentPeriodMonth()),
    [todayIsoDate]
  );

  // Доступні мережеві сутності (Protoria + регіони) з імпортованої історії
  const networkEntities = React.useMemo(() => {
    const netMap = new Map<string, string>();
    const regMap = new Map<string, string>();
    for (const entry of networkNpsEntries) {
      if (entry.rowKind === "network" && !netMap.has(entry.canonicalKey)) {
        netMap.set(entry.canonicalKey, entry.storeName);
      } else if (
        entry.rowKind === "region" &&
        !regMap.has(entry.canonicalKey)
      ) {
        regMap.set(entry.canonicalKey, entry.storeName);
      }
    }
    return {
      networks: Array.from(netMap.entries()).map(([key, name]) => ({
        key,
        name,
      })),
      regions: Array.from(regMap.entries())
        .map(([key, name]) => ({ key, name }))
        .sort((a, b) => a.name.localeCompare(b.name, "uk")),
    };
  }, [networkNpsEntries]);

  const ownStoreEmployees = React.useMemo(
    () =>
      ownStoreId ? employees.filter((e) => e.storeId === ownStoreId) : [],
    [employees, ownStoreId]
  );

  // Доступні об'єкти для перегляду динаміки залежно від ролі
  const scopeOptions = React.useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [];

    if (isAdmin) {
      if (employees.some((e) => e.id === currentUserId)) {
        opts.push({
          value: `employee:${currentUserId}`,
          label: "Мій особистий результат",
        });
      }
      for (const net of networkEntities.networks) {
        opts.push({
          value: `net:${net.key}`,
          label: `Уся мережа (${net.name})`,
        });
      }
      for (const reg of networkEntities.regions) {
        opts.push({
          value: `net:${reg.key}`,
          label: reg.name,
        });
      }
      for (const st of stores) {
        opts.push({
          value: `store:${st.id}`,
          label: `Магазин: ${st.storeName}`,
        });
      }
    } else if (isStore) {
      if (ownStoreId) {
        const ownStore = stores.find((s) => s.id === ownStoreId);
        opts.push({
          value: `store:${ownStoreId}`,
          label: ownStore ? `Магазин: ${ownStore.storeName}` : "Мій магазин",
        });
      }
      for (const emp of ownStoreEmployees) {
        opts.push({
          value: `employee:${emp.id}`,
          label: `Працівник: ${emp.displayName}`,
        });
      }
    } else {
      opts.push({
        value: `employee:${currentUserId}`,
        label: "Мій особистий результат",
      });
      if (ownStoreId) {
        const ownStore = stores.find((s) => s.id === ownStoreId);
        opts.push({
          value: `store:${ownStoreId}`,
          label: ownStore ? `Магазин: ${ownStore.storeName}` : "Мій магазин",
        });
      }
    }

    return opts;
  }, [
    isAdmin,
    isStore,
    employees,
    networkEntities,
    stores,
    ownStoreId,
    ownStoreEmployees,
    currentUserId,
  ]);

  const [selectedScopeState, setSelectedScopeState] = React.useState("");
  const effectiveScope = React.useMemo(() => {
    if (
      selectedScopeState &&
      scopeOptions.some((o) => o.value === selectedScopeState)
    ) {
      return selectedScopeState;
    }
    return scopeOptions[0]?.value ?? "";
  }, [selectedScopeState, scopeOptions]);

  const [selectedChartMetric, setSelectedChartMetric] =
    React.useState<string>("nps");

  // Індекси даних для швидкої вибірки по зрізах
  const valuesBySnapshot = React.useMemo(() => {
    const map = new Map<string, RatingValue[]>();
    for (const v of values) {
      const arr = map.get(v.snapshotId) ?? [];
      arr.push(v);
      map.set(v.snapshotId, arr);
    }
    return map;
  }, [values]);

  const npsBySnapshot = React.useMemo(() => {
    const map = new Map<string, RatingNpsEntry[]>();
    for (const n of npsEntries) {
      const arr = map.get(n.snapshotId) ?? [];
      arr.push(n);
      map.set(n.snapshotId, arr);
    }
    return map;
  }, [npsEntries]);

  const motivationsBySnapshot = React.useMemo(() => {
    const map = new Map<string, RatingMotivation[]>();
    for (const m of motivations) {
      const arr = map.get(m.snapshotId) ?? [];
      arr.push(m);
      map.set(m.snapshotId, arr);
    }
    return map;
  }, [motivations]);

  const storePlanByStoreMonth = React.useMemo(() => {
    const map = new Map<string, RatingStorePlan>();
    for (const p of storePlans) {
      map.set(`${p.storeId}::${p.periodMonth}`, p);
    }
    return map;
  }, [storePlans]);

  const allocationsByStoreMonth = React.useMemo(() => {
    const map = new Map<string, RatingEmployeePlanAllocation[]>();
    for (const a of employeePlanAllocations) {
      const key = `${a.storeId}::${a.periodMonth}`;
      const arr = map.get(key) ?? [];
      arr.push(a);
      map.set(key, arr);
    }
    return map;
  }, [employeePlanAllocations]);

  const planActualsBySnapshot = React.useMemo(() => {
    const map = new Map<string, RatingPlanActual[]>();
    for (const a of planActuals) {
      const arr = map.get(a.snapshotId) ?? [];
      arr.push(a);
      map.set(a.snapshotId, arr);
    }
    return map;
  }, [planActuals]);

  const storeWeightAggByStoreMonth = React.useMemo(() => {
    const map = new Map<string, StorePlanMonthWeightAggregate>();
    for (const agg of storeWeightAggregates) {
      map.set(`${agg.storeId}::${agg.periodMonth}`, agg);
    }
    return map;
  }, [storeWeightAggregates]);

  const storeActualsAggBySnapshot = React.useMemo(() => {
    const map = new Map<string, StoreSnapshotActualsAggregate[]>();
    for (const agg of storeActualsAggregates) {
      const arr = map.get(agg.snapshotId) ?? [];
      arr.push(agg);
      map.set(agg.snapshotId, arr);
    }
    return map;
  }, [storeActualsAggregates]);

  const employeeById = React.useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  // Точки місячної історії (по 1 підсумку на кожен місяць, хронологічно ↑)
  const historyPoints = React.useMemo<MonthlyHistoryPoint[]>(() => {
    if (!effectiveScope) return [];

    const rawPoints: Array<
      Omit<
        MonthlyHistoryPoint,
        "npsDelta" | "loyaltyDelta" | "responseDelta" | "planDelta"
      >
    > = [];

    if (effectiveScope.startsWith("net:")) {
      const canonicalKey = effectiveScope.slice(4);
      const byMonth = new Map<string, RatingNetworkNpsEntry[]>();
      for (const entry of networkNpsEntries) {
        if (entry.canonicalKey !== canonicalKey) continue;
        const arr = byMonth.get(entry.periodMonth) ?? [];
        arr.push(entry);
        byMonth.set(entry.periodMonth, arr);
      }

      const months = Array.from(byMonth.keys()).sort((a, b) =>
        a.localeCompare(b)
      );

      for (const month of months) {
        const list = byMonth.get(month) ?? [];
        const canonicalDate = pickCanonicalNetworkSliceDate(list);
        const picked =
          list.find((e) => e.snapshotDate === canonicalDate) ?? list[0];
        if (!picked) continue;

        rawPoints.push({
          periodMonth: month,
          snapshotDate: picked.snapshotDate,
          label: picked.label || formatDateUk(picked.snapshotDate) || month,
          isMonthlySummary: picked.isMonthlySummary,
          isCurrentMonth: month === currentKyivMonth,
          npsData: picked,
          npsComputed: computeNpsMetrics(picked, thresholds),
          planCompletionPercent: null,
          planTotalAmount: null,
          planActualAmount: null,
          planTone: "none",
          kpiValues: new Map(),
          motivationsTotal: 0,
          motivationsAchieved: 0,
        });
      }
    } else if (effectiveScope.startsWith("store:")) {
      const storeId = effectiveScope.slice(6);
      const snapsByMonth = new Map<string, RatingSnapshot[]>();
      for (const snap of snapshots) {
        if (snap.storeId !== storeId) continue;
        const arr = snapsByMonth.get(snap.periodMonth) ?? [];
        arr.push(snap);
        snapsByMonth.set(snap.periodMonth, arr);
      }

      const netByMonth = new Map<string, RatingNetworkNpsEntry[]>();
      for (const entry of networkNpsEntries) {
        if (entry.storeId !== storeId) continue;
        const arr = netByMonth.get(entry.periodMonth) ?? [];
        arr.push(entry);
        netByMonth.set(entry.periodMonth, arr);
      }

      const planMonths = storePlans
        .filter((p) => p.storeId === storeId)
        .map((p) => p.periodMonth);

      const months = Array.from(
        new Set([...snapsByMonth.keys(), ...netByMonth.keys(), ...planMonths])
      ).sort((a, b) => a.localeCompare(b));

      for (const month of months) {
        const pickedSnap = pickDefaultSnapshotForMonth(
          snapsByMonth.get(month) ?? []
        );
        const netList = netByMonth.get(month) ?? [];
        const netDate = pickCanonicalNetworkSliceDate(netList);
        const pickedNet =
          netList.find((e) => e.snapshotDate === netDate) ?? null;

        const snapNps = pickedSnap
          ? (npsBySnapshot.get(pickedSnap.id) ?? []).find(
              (n) => n.employeeId === null
            ) ?? null
          : null;

        const npsData = snapNps ?? pickedNet;
        const kpiValues = new Map<string, number>();
        let motivationsTotal = 0;
        let motivationsAchieved = 0;
        if (pickedSnap) {
          for (const v of valuesBySnapshot.get(pickedSnap.id) ?? []) {
            if (v.employeeId === null) {
              kpiValues.set(v.metricId, v.actualValue);
            }
          }
          const snapMots = motivationsBySnapshot.get(pickedSnap.id) ?? [];
          motivationsTotal = snapMots.length;
          motivationsAchieved = snapMots.filter(
            (m) => m.status === "achieved"
          ).length;
        }
        const resolvedStoreActuals = pickedSnap
          ? resolveStorePlanActualsByCategory(
              planActualsBySnapshot.get(pickedSnap.id) ?? [],
              planCategories,
              storeActualsAggBySnapshot.get(pickedSnap.id)
            )
          : null;
        const storeActualsMap =
          resolvedStoreActuals?.totalByCategory ?? new Map<string, number>();

        const monthStorePlan = storePlanByStoreMonth.get(`${storeId}::${month}`);
        const resolvedShares = resolveStoreCategoryShares(
          planCategories,
          monthStorePlan,
          monthlyPlanShares,
          month
        );
        const planSummary = computeSalesPlanSummary({
          totalPlanAmount: monthStorePlan?.totalPlanAmount ?? null,
          categories: planCategories,
          categoryShares: resolvedShares.shares,
          actualsByCategory: storeActualsMap,
        });

        const snapshotDate =
          pickedSnap?.snapshotDate ?? pickedNet?.snapshotDate ?? `${month}-01`;
        const label =
          pickedSnap?.label ??
          pickedNet?.label ??
          formatPeriodMonthUk(month);
        const isMonthlySummary = Boolean(
          pickedSnap?.isMonthlySummary || pickedNet?.isMonthlySummary
        );

        rawPoints.push({
          periodMonth: month,
          snapshotDate,
          label,
          isMonthlySummary,
          isCurrentMonth: month === currentKyivMonth,
          npsData,
          npsComputed: computeNpsMetrics(npsData, thresholds),
          planCompletionPercent: planSummary.totalCompletionPercent,
          planTotalAmount: planSummary.totalPlanAmount,
          planActualAmount: planSummary.totalActualAmount,
          planTone: planSummary.tone,
          kpiValues,
          motivationsTotal,
          motivationsAchieved,
        });
      }
    } else if (effectiveScope.startsWith("employee:")) {
      const empId = effectiveScope.slice(9);
      const empStoreId = employeeById.get(empId)?.storeId ?? ownStoreId;

      const snapsByMonth = new Map<string, RatingSnapshot[]>();
      for (const snap of snapshots) {
        if (empStoreId && snap.storeId !== empStoreId) continue;
        const arr = snapsByMonth.get(snap.periodMonth) ?? [];
        arr.push(snap);
        snapsByMonth.set(snap.periodMonth, arr);
      }

      const storeEmpIds = empStoreId
        ? employees.filter((e) => e.storeId === empStoreId).map((e) => e.id)
        : [empId];

      const months = Array.from(snapsByMonth.keys()).sort((a, b) =>
        a.localeCompare(b)
      );

      for (const month of months) {
        const pickedSnap = pickDefaultSnapshotForMonth(
          snapsByMonth.get(month) ?? []
        );
        if (!pickedSnap) continue;

        const empNps =
          (npsBySnapshot.get(pickedSnap.id) ?? []).find(
            (n) => n.employeeId === empId
          ) ?? null;

        const kpiValues = new Map<string, number>();
        for (const v of valuesBySnapshot.get(pickedSnap.id) ?? []) {
          if (v.employeeId === empId) {
            kpiValues.set(v.metricId, v.actualValue);
          }
        }

        const empMots = (motivationsBySnapshot.get(pickedSnap.id) ?? []).filter(
          (m) => m.employeeId === empId
        );
        const motivationsTotal = empMots.length;
        const motivationsAchieved = empMots.filter(
          (m) => m.status === "achieved"
        ).length;

        const empActualsMap = buildEmployeePlanActualsTotalMap(
          planActualsBySnapshot.get(pickedSnap.id) ?? [],
          empId
        );

        const monthStorePlan = empStoreId
          ? storePlanByStoreMonth.get(`${empStoreId}::${month}`)
          : undefined;
        const resolvedShares = resolveStoreCategoryShares(
          planCategories,
          monthStorePlan,
          monthlyPlanShares,
          month
        );
        const monthAllocations = empStoreId
          ? (allocationsByStoreMonth.get(`${empStoreId}::${month}`) ?? [])
          : [];
        const defaultRateMap = new Map(
          employees
            .filter((e) => e.employmentRate !== undefined)
            .map((e) => [e.id, e.employmentRate!])
        );
        const targets = computeEmployeePlanTargets({
          storeTotalPlan: monthStorePlan?.totalPlanAmount ?? 0,
          employeeIds: storeEmpIds,
          allocations: monthAllocations,
          defaultRateByEmployeeId: defaultRateMap,
          storeWeightAggregate: empStoreId
            ? storeWeightAggByStoreMonth.get(`${empStoreId}::${month}`)
            : undefined,
        });
        const empTarget = targets.get(empId);
        const planSummary = computeSalesPlanSummary({
          totalPlanAmount:
            empTarget && empTarget.targetAmount > 0
              ? empTarget.targetAmount
              : null,
          categories: planCategories,
          categoryShares: resolvedShares.shares,
          actualsByCategory: empActualsMap,
        });

        const computed = computeNpsMetrics(empNps, thresholds);
        if (
          !computed.hasAnyData &&
          !planSummary.hasAnyData &&
          kpiValues.size === 0 &&
          motivationsTotal === 0
        ) {
          continue;
        }

        rawPoints.push({
          periodMonth: month,
          snapshotDate: pickedSnap.snapshotDate,
          label: pickedSnap.label,
          isMonthlySummary: pickedSnap.isMonthlySummary,
          isCurrentMonth: month === currentKyivMonth,
          npsData: empNps,
          npsComputed: computed,
          planCompletionPercent: planSummary.totalCompletionPercent,
          planTotalAmount: planSummary.totalPlanAmount,
          planActualAmount: planSummary.totalActualAmount,
          planTone: planSummary.tone,
          kpiValues,
          motivationsTotal,
          motivationsAchieved,
        });
      }
    }

    // Розрахунок помісячних дельт відносно попереднього місяця з даними
    let prevNps: number | null = null;
    let prevLoyalty: number | null = null;
    let prevResponse: number | null = null;
    let prevPlan: number | null = null;

    return rawPoints.map((pt) => {
      const curNps = pt.npsComputed.effectiveNpsPercent;
      const curLoyalty = pt.npsComputed.effectiveLoyaltySharePercent;
      const curResponse = pt.npsComputed.effectiveResponseSharePercent;
      const curPlan = pt.planCompletionPercent;

      const npsDelta =
        curNps !== null && prevNps !== null
          ? Math.round((curNps - prevNps) * 100) / 100
          : null;
      const loyaltyDelta =
        curLoyalty !== null && prevLoyalty !== null
          ? Math.round((curLoyalty - prevLoyalty) * 100) / 100
          : null;
      const responseDelta =
        curResponse !== null && prevResponse !== null
          ? Math.round((curResponse - prevResponse) * 100) / 100
          : null;
      const planDelta =
        curPlan !== null && prevPlan !== null
          ? Math.round((curPlan - prevPlan) * 100) / 100
          : null;

      if (curNps !== null) prevNps = curNps;
      if (curLoyalty !== null) prevLoyalty = curLoyalty;
      if (curResponse !== null) prevResponse = curResponse;
      if (curPlan !== null) prevPlan = curPlan;

      return {
        ...pt,
        npsDelta,
        loyaltyDelta,
        responseDelta,
        planDelta,
      };
    });
  }, [
    effectiveScope,
    networkNpsEntries,
    snapshots,
    npsBySnapshot,
    valuesBySnapshot,
    motivationsBySnapshot,
    storePlans,
    storePlanByStoreMonth,
    allocationsByStoreMonth,
    planActualsBySnapshot,
    storeWeightAggByStoreMonth,
    storeActualsAggBySnapshot,
    planCategories,
    monthlyPlanShares,
    employees,
    employeeById,
    ownStoreId,
    currentKyivMonth,
    thresholds,
  ]);

  const isStoreOrEmployeeScope =
    effectiveScope.startsWith("store:") ||
    effectiveScope.startsWith("employee:");

  // Усі активні KPI-показники для магазину чи працівника (щоб в історії було видно повну картину по місяцях)
  const historyKpiMetrics = React.useMemo(() => {
    const active = metrics.filter((m) => m.isActive);
    if (effectiveScope.startsWith("store:")) {
      return active.filter((m) => m.scope === "store" || m.scope === "both");
    }
    if (effectiveScope.startsWith("employee:")) {
      return active.filter((m) => m.scope === "employee" || m.scope === "both");
    }
    return [];
  }, [metrics, effectiveScope]);

  const chartMetricDefs = React.useMemo(() => {
    const list: Array<{
      key: string;
      label: string;
      unit: string;
      threshold: number | null;
      higherIsBetter: boolean;
      getValue: (pt: MonthlyHistoryPoint) => number | null;
    }> = [
      {
        key: "nps",
        label: "NPS",
        unit: "%",
        threshold: thresholds.minNpsPercent,
        higherIsBetter: true,
        getValue: (pt) => pt.npsComputed.effectiveNpsPercent,
      },
      {
        key: "loyalty",
        label: "Доля ПЛ",
        unit: "%",
        threshold: thresholds.minLoyaltySharePercent,
        higherIsBetter: true,
        getValue: (pt) => pt.npsComputed.effectiveLoyaltySharePercent,
      },
      {
        key: "response",
        label: "Проникнення",
        unit: "%",
        threshold: thresholds.minResponseSharePercent,
        higherIsBetter: true,
        getValue: (pt) => pt.npsComputed.effectiveResponseSharePercent,
      },
    ];

    if (isStoreOrEmployeeScope) {
      list.push({
        key: "plan",
        label: "Виконання плану",
        unit: "%",
        threshold: 100,
        higherIsBetter: true,
        getValue: (pt) => pt.planCompletionPercent,
      });
    }

    for (const metric of historyKpiMetrics) {
      list.push({
        key: metric.id,
        label: metric.name,
        unit: metric.unit,
        threshold: null,
        higherIsBetter: metric.higherIsBetter,
        getValue: (pt) => pt.kpiValues.get(metric.id) ?? null,
      });
    }

    return list;
  }, [thresholds, isStoreOrEmployeeScope, historyKpiMetrics]);

  const activeMetricDef = React.useMemo(() => {
    return (
      chartMetricDefs.find((m) => m.key === selectedChartMetric) ??
      chartMetricDefs[0]
    );
  }, [chartMetricDefs, selectedChartMetric]);

  // Розрахунок координат SVG-графіка
  const chartGeometry = React.useMemo(() => {
    const width = 760;
    const height = 240;
    const padLeft = 52;
    const padRight = 32;
    const padTop = 30;
    const padBottom = 38;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const plotted = historyPoints.map((pt, idx) => {
      const val = activeMetricDef.getValue(pt);
      const x =
        historyPoints.length === 1
          ? padLeft + plotW / 2
          : padLeft + (idx / (historyPoints.length - 1)) * plotW;
      return { pt, val, x };
    });

    const numericVals = plotted
      .map((p) => p.val)
      .filter((v): v is number => v !== null);

    const domainVals = [...numericVals];
    if (activeMetricDef.threshold !== null) {
      domainVals.push(activeMetricDef.threshold);
    }

    let minVal = domainVals.length > 0 ? Math.min(...domainVals) : 0;
    let maxVal = domainVals.length > 0 ? Math.max(...domainVals) : 100;

    if (Math.abs(maxVal - minVal) < 1e-6) {
      minVal = minVal - 5;
      maxVal = maxVal + 5;
    } else {
      const pad = (maxVal - minVal) * 0.18;
      minVal -= pad;
      maxVal += pad;
    }

    if (activeMetricDef.unit === "%") {
      if (Math.min(...(numericVals.length ? numericVals : [0])) >= 0) {
        minVal = Math.max(0, Math.floor(minVal / 5) * 5);
      }
      if (Math.max(...(numericVals.length ? numericVals : [100])) <= 100) {
        maxVal = Math.min(100, Math.ceil(maxVal / 5) * 5);
      }
      if (maxVal - minVal < 5) {
        minVal = Math.max(0, maxVal - 10);
      }
    }

    const toY = (v: number) =>
      padTop + ((maxVal - v) / (maxVal - minVal)) * plotH;

    const gridTicks = [0, 0.333, 0.666, 1].map((t) => {
      const val = maxVal - t * (maxVal - minVal);
      return {
        val: Math.round(val * 10) / 10,
        y: padTop + t * plotH,
      };
    });

    const validDots = plotted
      .filter((p): p is typeof p & { val: number } => p.val !== null)
      .map((p) => ({
        ...p,
        y: toY(p.val),
        pass:
          activeMetricDef.threshold !== null
            ? p.val >= activeMetricDef.threshold
            : null,
      }));

    const linePath =
      validDots.length >= 2
        ? validDots
            .map((d, i) => `${i === 0 ? "M" : "L"} ${d.x.toFixed(1)} ${d.y.toFixed(1)}`)
            .join(" ")
        : "";

    const areaPath =
      validDots.length >= 2
        ? `${linePath} L ${validDots[validDots.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${validDots[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
        : "";

    const thresholdY =
      activeMetricDef.threshold !== null ? toY(activeMetricDef.threshold) : null;

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      plotted,
      validDots,
      gridTicks,
      linePath,
      areaPath,
      thresholdY,
    };
  }, [historyPoints, activeMetricDef]);

  const targetStoreIdForClick = effectiveScope.startsWith("store:")
    ? effectiveScope.slice(6)
    : null;

  const tableRowsNewestFirst = React.useMemo(
    () => [...historyPoints].reverse(),
    [historyPoints]
  );

  // Стан повного архівного перегляду обраного місяця прямо всередині «Історії» (read-only)
  const defaultArchiveMonth = React.useMemo(() => {
    if (initialArchiveMonth) return initialArchiveMonth;
    if (settings.closedMonths.length > 0) return settings.closedMonths[0];
    return null;
  }, [initialArchiveMonth, settings.closedMonths]);

  const [selectedArchiveMonthState, setSelectedArchiveMonthState] =
    React.useState<string | null>(defaultArchiveMonth);
  const [archiveStoreIdState, setArchiveStoreIdState] = React.useState<string>(
    () => {
      if (ownStoreId && stores.some((s) => s.id === ownStoreId)) {
        return ownStoreId;
      }
      return stores[0]?.id ?? "";
    }
  );

  const activeArchiveMonth = React.useMemo(() => {
    if (selectedArchiveMonthState === null) return null;
    if (historyPoints.some((p) => p.periodMonth === selectedArchiveMonthState)) {
      return selectedArchiveMonthState;
    }
    if (
      settings.closedMonths.includes(selectedArchiveMonthState) &&
      (snapshots.some((s) => s.periodMonth === selectedArchiveMonthState) ||
        storePlans.some((p) => p.periodMonth === selectedArchiveMonthState))
    ) {
      return selectedArchiveMonthState;
    }
    return null;
  }, [
    selectedArchiveMonthState,
    historyPoints,
    settings.closedMonths,
    snapshots,
    storePlans,
  ]);

  const archiveStoreId = React.useMemo(() => {
    if (!isAdmin) {
      return ownStoreId ?? stores[0]?.id ?? "";
    }
    if (effectiveScope.startsWith("store:")) {
      return effectiveScope.slice(6);
    }
    if (archiveStoreIdState && stores.some((s) => s.id === archiveStoreIdState)) {
      return archiveStoreIdState;
    }
    if (ownStoreId && stores.some((s) => s.id === ownStoreId)) {
      return ownStoreId;
    }
    return stores[0]?.id ?? "";
  }, [isAdmin, ownStoreId, stores, effectiveScope, archiveStoreIdState]);

  const archiveStoreDetail = React.useMemo(() => {
    if (!activeArchiveMonth || !archiveStoreId) return null;
    const store = stores.find((s) => s.id === archiveStoreId) ?? null;
    if (!store) return null;

    const monthSnaps = snapshots.filter(
      (s) => s.storeId === archiveStoreId && s.periodMonth === activeArchiveMonth
    );
    const snap = pickDefaultSnapshotForMonth(monthSnaps);
    const storePlan = storePlanByStoreMonth.get(
      `${archiveStoreId}::${activeArchiveMonth}`
    );
    const resolvedShares = resolveStoreCategoryShares(
      planCategories,
      storePlan,
      monthlyPlanShares,
      activeArchiveMonth
    );
    const storeEmps = employees.filter((e) => e.storeId === archiveStoreId);
    const storeAllocs =
      allocationsByStoreMonth.get(`${archiveStoreId}::${activeArchiveMonth}`) ??
      [];
    const snapActuals = snap ? (planActualsBySnapshot.get(snap.id) ?? []) : [];
    const resolvedActuals = resolveStorePlanActualsByCategory(
      snapActuals,
      planCategories,
      snap ? storeActualsAggBySnapshot.get(snap.id) : undefined
    );
    const isMonthClosed = closedMonthsSet.has(activeArchiveMonth);
    const planSummary = computeSalesPlanSummary({
      totalPlanAmount: storePlan?.totalPlanAmount ?? null,
      categories: planCategories,
      categoryShares: resolvedShares.shares,
      actualsByCategory: resolvedActuals.totalByCategory,
      hideZeroCategories: isMonthClosed,
    });

    const dashboard = computeStoreSalesDashboard({
      periodMonth: activeArchiveMonth,
      snapshotDate: snap?.snapshotDate ?? `${activeArchiveMonth}-01`,
      todayIsoDate,
      isClosedMonth: isMonthClosed,
      storePlan,
      categories: planCategories,
      categoryShares: resolvedShares.shares,
      employees: storeEmps,
      allocations: storeAllocs,
      snapshotActuals: snapActuals,
      salaryConfig: settings.salaryConfig,
      storeWeightAggregate: storeWeightAggByStoreMonth.get(
        `${archiveStoreId}::${activeArchiveMonth}`
      ),
      storeAggregatedActuals: snap
        ? storeActualsAggBySnapshot.get(snap.id)
        : undefined,
    });

    const snapNps = snap ? (npsBySnapshot.get(snap.id) ?? []) : [];
    const storeNpsEntry = snapNps.find((n) => n.employeeId === null);

    const storeActiveMetrics = metrics.filter(
      (m) => m.isActive && (m.scope === "store" || m.scope === "both")
    );
    const snapVals = snap ? (valuesBySnapshot.get(snap.id) ?? []) : [];
    const storeKpis = storeActiveMetrics
      .map((metric) => {
        const val = snapVals.find(
          (v) => v.employeeId === null && v.metricId === metric.id
        );
        return { metric, val };
      })
      .filter((item) => item.val !== undefined);

    const allMots = snap ? (motivationsBySnapshot.get(snap.id) ?? []) : [];
    const visibleMots = isEmployee
      ? allMots.filter(
          (m) => m.employeeId === null || m.employeeId === currentUserId
        )
      : allMots;

    return {
      store,
      snapshot: snap,
      storePlan,
      resolvedShares,
      planSummary,
      dashboard,
      storeNpsEntry,
      storeKpis,
      motivations: visibleMots,
      isMonthClosed,
    };
  }, [
    activeArchiveMonth,
    archiveStoreId,
    stores,
    snapshots,
    storePlanByStoreMonth,
    planCategories,
    monthlyPlanShares,
    employees,
    allocationsByStoreMonth,
    planActualsBySnapshot,
    storeActualsAggBySnapshot,
    closedMonthsSet,
    todayIsoDate,
    settings.salaryConfig,
    storeWeightAggByStoreMonth,
    npsBySnapshot,
    metrics,
    valuesBySnapshot,
    motivationsBySnapshot,
    isEmployee,
    currentUserId,
  ]);

  const archiveMotivationEntriesByBoardId = React.useMemo(() => {
    const map = new Map<string, RatingMotivationEntry[]>();
    for (const entry of motivationEntries) {
      const list = map.get(entry.boardId) ?? [];
      list.push(entry);
      map.set(entry.boardId, list);
    }
    return map;
  }, [motivationEntries]);

  const archiveMotivationBoards = React.useMemo(() => {
    if (!activeArchiveMonth) return [];
    const date = pickCanonicalMotivationSliceDate(
      motivationBoards,
      activeArchiveMonth,
      archiveStoreDetail?.snapshot?.snapshotDate ?? null,
      true
    );
    if (!date) return [];
    return motivationBoards
      .filter(
        (b) => b.periodMonth === activeArchiveMonth && b.snapshotDate === date
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [motivationBoards, activeArchiveMonth, archiveStoreDetail]);

  const archiveStoreEmployeeIds = React.useMemo(() => {
    if (!archiveStoreId) return new Set<string>();
    return new Set(
      employees.filter((e) => e.storeId === archiveStoreId).map((e) => e.id)
    );
  }, [employees, archiveStoreId]);

  // Усі місяці, присутні в базі історії (для адмін-очистки: по одному, за період, або все)
  const allDeletableMonths = React.useMemo(() => {
    const set = new Set<string>();
    for (const m of settings.closedMonths) set.add(m);
    for (const s of snapshots) set.add(s.periodMonth);
    for (const n of networkNpsEntries) set.add(n.periodMonth);
    for (const b of motivationBoards) set.add(b.periodMonth);
    for (const p of motivationPrograms) set.add(p.periodMonth);
    for (const sp of storePlans) set.add(sp.periodMonth);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [
    settings.closedMonths,
    snapshots,
    networkNpsEntries,
    motivationBoards,
    motivationPrograms,
    storePlans,
  ]);

  const [cleanupDialogOpen, setCleanupDialogOpen] = React.useState(false);
  const [cleanupMode, setCleanupMode] = React.useState<
    "single" | "range" | "all"
  >("single");
  const [cleanupSingleMonth, setCleanupSingleMonth] = React.useState("");
  const [cleanupFromMonth, setCleanupFromMonth] = React.useState("");
  const [cleanupToMonth, setCleanupToMonth] = React.useState("");
  const [cleanupIncludeOpenCurrent, setCleanupIncludeOpenCurrent] =
    React.useState(false);
  const [cleanupError, setCleanupError] = React.useState<string | null>(null);
  const [isCleaningUp, setIsCleaningUp] = React.useState(false);

  const [confirmRowDeleteMonth, setConfirmRowDeleteMonth] = React.useState<
    string | null
  >(null);
  const [busyRowDeleteMonth, setBusyRowDeleteMonth] = React.useState<
    string | null
  >(null);

  const allowPdfExport = canGeneratePdf(currentUserRole);
  const [pdfPayload, setPdfPayload] = React.useState<RatingsPdfPayload | null>(
    null
  );
  const [isExportingExcel, setIsExportingExcel] = React.useState(false);

  const currentScopeLabel = React.useMemo(
    () =>
      scopeOptions.find((o) => o.value === effectiveScope)?.label ??
      "Історія показників",
    [scopeOptions, effectiveScope]
  );

  const handleOpenHistorySummaryPdf = () => {
    if (!allowPdfExport) return;
    setPdfPayload({
      kind: "history_summary",
      scopeLabel: currentScopeLabel,
      metrics: historyKpiMetrics,
      rows: tableRowsNewestFirst.map((pt) => {
        const kpiByMetricId: Record<string, number | null> = {};
        for (const m of historyKpiMetrics) {
          kpiByMetricId[m.id] = pt.kpiValues.get(m.id) ?? null;
        }
        return {
          periodMonth: pt.periodMonth,
          isClosed: closedMonthsSet.has(pt.periodMonth),
          snapshotLabel: pt.label || null,
          planPercent: pt.planCompletionPercent,
          planTone: pt.planTone,
          planActual: pt.planActualAmount,
          planTarget: pt.planTotalAmount,
          npsComputed: pt.npsComputed,
          kpiByMetricId,
          motivationsSummary:
            pt.motivationsTotal > 0
              ? `${pt.motivationsAchieved}/${pt.motivationsTotal}`
              : null,
        };
      }),
    });
  };

  const handleExportArchivePlanExcel = async () => {
    if (!allowPdfExport || !archiveStoreDetail || isExportingExcel) return;
    setIsExportingExcel(true);
    try {
      await downloadStoreSalesPlanExcel({
        storeName: archiveStoreDetail.store.storeName,
        snapshotLabel: archiveStoreDetail.isMonthClosed
          ? "Архів"
          : archiveStoreDetail.snapshot?.label,
        dashboard: archiveStoreDetail.dashboard,
        salaryConfig: settings.salaryConfig,
      });
    } catch (err) {
      onFeedback?.({
        status: "error",
        message:
          err instanceof Error
            ? `Не вдалося сформувати Excel: ${err.message}`
            : "Не вдалося сформувати Excel-файл.",
      });
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleOpenArchiveStoreNpsPdf = () => {
    if (!allowPdfExport || !archiveStoreDetail || !activeArchiveMonth) return;
    const snapNps = archiveStoreDetail.snapshot
      ? (npsBySnapshot.get(archiveStoreDetail.snapshot.id) ?? [])
      : [];
    const storeEmps = employees.filter(
      (e) => e.storeId === archiveStoreDetail.store.id
    );
    setPdfPayload({
      kind: "store_nps",
      storeName: archiveStoreDetail.store.storeName,
      periodMonth: activeArchiveMonth,
      sliceLabel: archiveStoreDetail.isMonthClosed
        ? "Закритий архів"
        : (archiveStoreDetail.snapshot?.label ?? formatPeriodMonthUk(activeArchiveMonth)),
      thresholds,
      storeEntry: archiveStoreDetail.storeNpsEntry,
      storeComputed: computeNpsMetrics(archiveStoreDetail.storeNpsEntry, thresholds),
      employeeRows: storeEmps.map((emp) => {
        const entry = snapNps.find((n) => n.employeeId === emp.id);
        return {
          displayName: emp.displayName,
          positionName: emp.positionName,
          entry,
          computed: computeNpsMetrics(entry, thresholds),
        };
      }),
    });
  };

  const handleOpenArchiveStorePlanPdf = () => {
    if (!allowPdfExport || !archiveStoreDetail || !activeArchiveMonth) return;
    setPdfPayload({
      kind: "store_plan",
      storeName: archiveStoreDetail.store.storeName,
      periodMonth: activeArchiveMonth,
      sliceLabel: archiveStoreDetail.isMonthClosed
        ? "Закритий архів"
        : (archiveStoreDetail.snapshot?.label ?? formatPeriodMonthUk(activeArchiveMonth)),
      dashboard: archiveStoreDetail.dashboard,
      isArchived: archiveStoreDetail.isMonthClosed,
      planNotes: archiveStoreDetail.storePlan?.notes,
    });
  };

  const handleOpenArchiveStoreKpiPdf = () => {
    if (!allowPdfExport || !archiveStoreDetail || !activeArchiveMonth) return;
    const empMetrics = metrics.filter(
      (m) => m.isActive && (m.scope === "employee" || m.scope === "both")
    );
    const snapVals = archiveStoreDetail.snapshot
      ? (valuesBySnapshot.get(archiveStoreDetail.snapshot.id) ?? [])
      : [];
    const storeEmps = employees.filter(
      (e) => e.storeId === archiveStoreDetail.store.id
    );
    setPdfPayload({
      kind: "store_kpi",
      storeName: archiveStoreDetail.store.storeName,
      periodMonth: activeArchiveMonth,
      sliceLabel: archiveStoreDetail.isMonthClosed
        ? "Закритий архів"
        : (archiveStoreDetail.snapshot?.label ?? formatPeriodMonthUk(activeArchiveMonth)),
      storeKpis: archiveStoreDetail.storeKpis.map(({ metric, val }) => ({
        metric,
        actualValue: val ? val.actualValue : null,
        targetValue: val ? val.targetValue : null,
        completionPercent:
          val && metric.hasTarget && val.targetValue !== null
            ? calculateTargetCompletionPercent(
                val.actualValue,
                val.targetValue,
                metric.higherIsBetter
              )
            : null,
        deltaText: null,
      })),
      employeeMetrics: empMetrics,
      employeeRows: storeEmps.map((emp) => {
        const kpiByMetricId: Record<string, number | null> = {};
        for (const m of empMetrics) {
          const found = snapVals.find(
            (v) => v.employeeId === emp.id && v.metricId === m.id
          );
          kpiByMetricId[m.id] = found ? found.actualValue : null;
        }
        return { displayName: emp.displayName, kpiByMetricId };
      }),
    });
  };

  const handleOpenArchiveStoreMotivationsPdf = () => {
    if (!allowPdfExport || !archiveStoreDetail || !activeArchiveMonth) return;
    const snapNps = archiveStoreDetail.snapshot
      ? (npsBySnapshot.get(archiveStoreDetail.snapshot.id) ?? [])
      : [];
    const monthPrograms = motivationPrograms.filter(
      (p) =>
        p.periodMonth === activeArchiveMonth &&
        (p.scope === "network" || p.storeId === archiveStoreDetail.store.id)
    );
    setPdfPayload({
      kind: "store_motivations",
      storeName: archiveStoreDetail.store.storeName,
      storeId: archiveStoreDetail.store.id,
      periodMonth: activeArchiveMonth,
      sliceLabel: archiveStoreDetail.isMonthClosed
        ? "Закритий архів"
        : (archiveStoreDetail.snapshot?.label ?? formatPeriodMonthUk(activeArchiveMonth)),
      programs: monthPrograms,
      logs: motivationProgramLogs,
      boards: archiveMotivationBoards,
      entriesByBoardId: Object.fromEntries(
        archiveMotivationEntriesByBoardId.entries()
      ),
      legacyMotivations: archiveStoreDetail.motivations,
      stores,
      employees,
      planCategories,
      salaryTaxPercent: settings.salaryConfig.taxPercent,
      storeDashboard: archiveStoreDetail.dashboard,
      storeNpsEntry: archiveStoreDetail.storeNpsEntry,
      storeEmployeeNpsEntries: snapNps.filter((n) => n.employeeId !== null),
      npsThresholds: thresholds,
    });
  };

  const handleOpenArchiveNetworkMotivationsPdf = () => {
    if (!allowPdfExport || !activeArchiveMonth) return;
    const monthPrograms = motivationPrograms.filter(
      (p) => p.periodMonth === activeArchiveMonth
    );
    setPdfPayload({
      kind: "network_motivations",
      periodMonth: activeArchiveMonth,
      sliceLabel: closedMonthsSet.has(activeArchiveMonth)
        ? "Закритий архів"
        : formatPeriodMonthUk(activeArchiveMonth),
      programs: monthPrograms,
      logs: motivationProgramLogs,
      boards: archiveMotivationBoards,
      entriesByBoardId: Object.fromEntries(
        archiveMotivationEntriesByBoardId.entries()
      ),
      stores,
      employees,
      planCategories,
      salaryTaxPercent: settings.salaryConfig.taxPercent,
    });
  };

  const handleOpenCleanupDialog = (nextOpen: boolean) => {
    setCleanupDialogOpen(nextOpen);
    if (!nextOpen) return;
    setCleanupError(null);
    setCleanupMode("single");
    setCleanupIncludeOpenCurrent(false);
    const newest = allDeletableMonths[0] ?? "";
    const oldest = allDeletableMonths[allDeletableMonths.length - 1] ?? newest;
    setCleanupSingleMonth(newest);
    setCleanupFromMonth(oldest);
    setCleanupToMonth(newest);
  };

  const monthsMatchedForCleanup = React.useMemo(() => {
    if (cleanupMode === "single") {
      return cleanupSingleMonth && allDeletableMonths.includes(cleanupSingleMonth)
        ? [cleanupSingleMonth]
        : [];
    }
    if (cleanupMode === "range") {
      if (!cleanupFromMonth || !cleanupToMonth) return [];
      const from =
        cleanupFromMonth <= cleanupToMonth ? cleanupFromMonth : cleanupToMonth;
      const to =
        cleanupFromMonth <= cleanupToMonth ? cleanupToMonth : cleanupFromMonth;
      return allDeletableMonths.filter((m) => m >= from && m <= to);
    }
    // all
    if (cleanupIncludeOpenCurrent) return allDeletableMonths;
    const onlyHistory = allDeletableMonths.filter(
      (m) => closedMonthsSet.has(m) || m < currentKyivMonth
    );
    return onlyHistory.length > 0 ? onlyHistory : allDeletableMonths;
  }, [
    cleanupMode,
    cleanupSingleMonth,
    cleanupFromMonth,
    cleanupToMonth,
    cleanupIncludeOpenCurrent,
    allDeletableMonths,
    closedMonthsSet,
    currentKyivMonth,
  ]);

  const handleConfirmCleanupDialog = async () => {
    if (monthsMatchedForCleanup.length === 0) {
      setCleanupError("Немає місяців, що відповідають обраному фільтру.");
      return;
    }
    setCleanupError(null);
    setIsCleaningUp(true);
    try {
      const res = await deleteHistoryMonthsAction({
        months: monthsMatchedForCleanup,
      });
      if (res.status === "error") {
        setCleanupError(res.message);
        return;
      }
      if (
        selectedArchiveMonthState &&
        monthsMatchedForCleanup.includes(selectedArchiveMonthState)
      ) {
        setSelectedArchiveMonthState(null);
      }
      setCleanupDialogOpen(false);
      onFeedback?.(res);
    } finally {
      setIsCleaningUp(false);
    }
  };

  const handleDeleteSingleRowMonth = async (periodMonth: string) => {
    setBusyRowDeleteMonth(periodMonth);
    try {
      const res = await deleteHistoryMonthsAction({ months: [periodMonth] });
      if (res.status === "success" && selectedArchiveMonthState === periodMonth) {
        setSelectedArchiveMonthState(null);
      }
      setConfirmRowDeleteMonth(null);
      onFeedback?.(res);
    } finally {
      setBusyRowDeleteMonth(null);
    }
  };

  const cleanupMonthOptions = React.useMemo(
    () =>
      allDeletableMonths.map((m) => ({
        value: m,
        label: `${formatPeriodMonthUk(m)}${closedMonthsSet.has(m) ? " (архів)" : ""}`,
      })),
    [allDeletableMonths, closedMonthsSet]
  );

  return (
    <div className="space-y-5">
      {/* Панель вибору об'єкта динаміки */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-3.5 py-3 shadow-xs dark:shadow-black/20">
        <div className="flex items-center gap-2">
          {effectiveScope.startsWith("net:") ? (
            <Globe2 className="h-4 w-4 text-primary" />
          ) : effectiveScope.startsWith("employee:") ? (
            <User className="h-4 w-4 text-primary" />
          ) : (
            <Store className="h-4 w-4 text-primary" />
          )}
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Історія показників по місяцях
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Підсумки всіх показників за кожен місяць (для поточного місяця —
              найсвіжіший зріз).
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
          {scopeOptions.length > 1 ? (
            <AppSelect
              ariaLabel="Об'єкт для перегляду історії"
              size="sm"
              value={effectiveScope}
              onValueChange={setSelectedScopeState}
              className="w-full sm:w-64"
              options={scopeOptions}
            />
          ) : null}

          {allowPdfExport && tableRowsNewestFirst.length > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="bg-card"
              onClick={handleOpenHistorySummaryPdf}
              title="Згенерувати PDF помісячної історії показників"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>PDF історії</span>
            </Button>
          ) : null}

          {isAdmin && allDeletableMonths.length > 0 ? (
            <Dialog
              open={cleanupDialogOpen}
              onOpenChange={handleOpenCleanupDialog}
            >
              <DialogTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="bg-card text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Очистити історію</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-base">
                    <Trash2 className="h-4 w-4 text-destructive" />
                    <span>Очищення історії показників</span>
                  </DialogTitle>
                  <DialogDescription>
                    Видаляє зрізи, NPS, плани, факти та мотивації за обрані
                    місяці без можливості відновлення.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-1">
                  {cleanupError && (
                    <Alert variant="destructive">
                      <AlertTriangle className="h-4 w-4" />
                      <AlertDescription>{cleanupError}</AlertDescription>
                    </Alert>
                  )}

                  {/* Режим видалення: по одному / за період / повне */}
                  <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/40 p-1 text-xs">
                    {(
                      [
                        { id: "single", label: "Один місяць" },
                        { id: "range", label: "За період" },
                        { id: "all", label: "Очистити все" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setCleanupMode(tab.id);
                          setCleanupError(null);
                        }}
                        className={cn(
                          "rounded-md px-2 py-1.5 font-medium transition-colors",
                          cleanupMode === tab.id
                            ? "bg-card text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {cleanupMode === "single" && (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Оберіть місяць</Label>
                      <AppSelect
                        value={cleanupSingleMonth}
                        onValueChange={setCleanupSingleMonth}
                        options={cleanupMonthOptions}
                        size="sm"
                      />
                    </div>
                  )}

                  {cleanupMode === "range" && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label className="text-xs">З місяця</Label>
                        <AppSelect
                          value={cleanupFromMonth}
                          onValueChange={setCleanupFromMonth}
                          options={cleanupMonthOptions}
                          size="sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">По місяць</Label>
                        <AppSelect
                          value={cleanupToMonth}
                          onValueChange={setCleanupToMonth}
                          options={cleanupMonthOptions}
                          size="sm"
                        />
                      </div>
                    </div>
                  )}

                  {cleanupMode === "all" && (
                    <div className="space-y-2 rounded-lg border border-border bg-muted/25 p-3 text-xs">
                      <p className="text-muted-foreground">
                        За замовчуванням очищуються всі закриті та минулі місяці
                        історії.
                      </p>
                      <label className="flex cursor-pointer items-center gap-2 text-foreground">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded border-border accent-destructive"
                          checked={cleanupIncludeOpenCurrent}
                          onChange={(e) =>
                            setCleanupIncludeOpenCurrent(e.target.checked)
                          }
                        />
                        <span>
                          Включити також поточний відкритий місяць (повна очистка)
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Прев'ю того, що саме буде видалено */}
                  <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs">
                    {monthsMatchedForCleanup.length === 0 ? (
                      <p className="text-muted-foreground">
                        Немає місяців для видалення за обраним критерієм.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        <p className="font-semibold text-destructive">
                          Буде назавжди видалено місяців:{" "}
                          {monthsMatchedForCleanup.length}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {monthsMatchedForCleanup.map((m) => (
                            <Badge
                              key={m}
                              variant="outline"
                              className="border-destructive/35 bg-card text-[11px]"
                            >
                              {formatPeriodMonthUk(m)}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCleanupDialogOpen(false)}
                    disabled={isCleaningUp}
                  >
                    Скасувати
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={
                      isCleaningUp || monthsMatchedForCleanup.length === 0
                    }
                    onClick={() => void handleConfirmCleanupDialog()}
                  >
                    {isCleaningUp ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                    <span>
                      Видалити ({monthsMatchedForCleanup.length} міс.)
                    </span>
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : null}
        </div>
      </section>

      {historyPoints.length === 0 ? (
        <section className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center shadow-sm">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <History className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-foreground">
            Історії показників поки немає
          </p>
          <p className="max-w-md text-xs text-muted-foreground">
            {isEmployee
              ? "Коли з'являться ваші результати або підсумки магазину, тут відобразиться історія по місяцях."
              : "Створіть зрізи та імпортуйте дані — після закриття місяців тут збережеться історія всіх показників."}
          </p>
        </section>
      ) : (
        <>
          {/* Візуальний графік тренду */}
          <section className="space-y-3 rounded-xl border border-border bg-card p-3.5 shadow-sm sm:p-4 dark:shadow-black/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {chartMetricDefs.map((m) => {
                  const isActive = m.key === activeMetricDef.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setSelectedChartMetric(m.key)}
                      className={cn(
                        "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                        isActive
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              {activeMetricDef.threshold !== null ? (
                <span className="text-[11px] font-medium text-muted-foreground">
                  Пунктир: мінімальний поріг ≥ {activeMetricDef.threshold}%
                </span>
              ) : null}
            </div>

            {chartGeometry.validDots.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
                Немає заповнених значень для показника «{activeMetricDef.label}»
                в обраній історії.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <svg
                  viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                  className="h-auto min-w-[420px] w-full select-none"
                  role="img"
                  aria-label={`Графік динаміки ${activeMetricDef.label}`}
                >
                  <defs>
                    <linearGradient
                      id="ratingsHistoryArea"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="currentColor"
                        stopOpacity="0.16"
                      />
                      <stop
                        offset="100%"
                        stopColor="currentColor"
                        stopOpacity="0.01"
                      />
                    </linearGradient>
                  </defs>

                  {/* Горизонтальна сітка */}
                  {chartGeometry.gridTicks.map((tick, idx) => (
                    <g key={idx}>
                      <line
                        x1={chartGeometry.padLeft}
                        x2={chartGeometry.width - chartGeometry.padRight}
                        y1={tick.y}
                        y2={tick.y}
                        className="stroke-border"
                        strokeWidth={1}
                        strokeOpacity={0.7}
                      />
                      <text
                        x={chartGeometry.padLeft - 8}
                        y={tick.y + 3.5}
                        textAnchor="end"
                        className="fill-muted-foreground text-[10px] tabular-nums"
                      >
                        {formatRatingValue(tick.val, activeMetricDef.unit)}
                      </text>
                    </g>
                  ))}

                  {/* Лінія мінімального порогу */}
                  {chartGeometry.thresholdY !== null ? (
                    <g>
                      <line
                        x1={chartGeometry.padLeft}
                        x2={chartGeometry.width - chartGeometry.padRight}
                        y1={chartGeometry.thresholdY}
                        y2={chartGeometry.thresholdY}
                        stroke="#f59e0b"
                        strokeWidth={1.5}
                        strokeDasharray="5 4"
                        strokeOpacity={0.85}
                      />
                      <text
                        x={chartGeometry.width - chartGeometry.padRight}
                        y={chartGeometry.thresholdY - 5}
                        textAnchor="end"
                        fill="#f59e0b"
                        className="text-[10px] font-semibold"
                      >
                        Поріг ≥ {activeMetricDef.threshold}%
                      </text>
                    </g>
                  ) : null}

                  {/* Площа та лінія тренду */}
                  {chartGeometry.areaPath ? (
                    <path
                      d={chartGeometry.areaPath}
                      fill="url(#ratingsHistoryArea)"
                      className="text-primary"
                    />
                  ) : null}
                  {chartGeometry.linePath ? (
                    <path
                      d={chartGeometry.linePath}
                      fill="none"
                      className="stroke-primary"
                      strokeWidth={2.25}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : null}

                  {/* Точки та значення */}
                  {chartGeometry.validDots.map((dot) => {
                    const fill =
                      dot.pass === true
                        ? "#10b981"
                        : dot.pass === false
                          ? "#f43f5e"
                          : "currentColor";
                    return (
                      <g
                        key={dot.pt.periodMonth}
                        onClick={() =>
                          setSelectedArchiveMonthState(dot.pt.periodMonth)
                        }
                        className="cursor-pointer text-primary"
                      >
                        <circle
                          cx={dot.x}
                          cy={dot.y}
                          r={5.5}
                          fill={fill}
                          className="stroke-background"
                          strokeWidth={2}
                        />
                        <text
                          x={dot.x}
                          y={dot.y - 11}
                          textAnchor="middle"
                          className={cn(
                            "text-[11px] font-semibold tabular-nums",
                            dot.pass === true &&
                              "fill-emerald-700 dark:fill-emerald-400",
                            dot.pass === false &&
                              "fill-rose-700 dark:fill-rose-400",
                            dot.pass === null && "fill-foreground"
                          )}
                        >
                          {formatRatingValue(dot.val, activeMetricDef.unit)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Підписи місяців по осі X */}
                  {chartGeometry.plotted.map((p) => (
                    <text
                      key={p.pt.periodMonth}
                      x={p.x}
                      y={chartGeometry.height - 12}
                      textAnchor="middle"
                      onClick={() =>
                        setSelectedArchiveMonthState(p.pt.periodMonth)
                      }
                      className="cursor-pointer fill-muted-foreground text-[11px] font-medium hover:fill-foreground"
                    >
                      {formatShortMonthUk(p.pt.periodMonth)}
                    </text>
                  ))}
                </svg>
              </div>
            )}

            {historyPoints.length === 1 ? (
              <p className="text-center text-[11px] text-muted-foreground">
                Поки є дані за 1 місяць — щойно додадуться наступні місячні
                підсумки, тут побудується лінія тренду.
              </p>
            ) : null}
          </section>

          {/* Таблиця історії по місяцях */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <h3 className="text-base font-semibold text-foreground">
                Помісячна історія ({tableRowsNewestFirst.length})
              </h3>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm dark:shadow-black/30">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr>
                      <th className="min-w-[180px] border-b border-r border-border border-r-border/70 bg-muted/60 px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground">
                        Місяць
                      </th>
                      <th className="min-w-[125px] border-b border-r border-border border-r-border/70 bg-muted/60 px-2.5 py-2.5 text-right text-xs font-semibold text-muted-foreground">
                        NPS %
                      </th>
                      <th className="min-w-[125px] border-b border-r border-border border-r-border/70 bg-muted/60 px-2.5 py-2.5 text-right text-xs font-semibold text-muted-foreground">
                        Доля ПЛ %
                      </th>
                      <th className="min-w-[125px] border-b border-r border-border border-r-border/70 bg-muted/60 px-2.5 py-2.5 text-right text-xs font-semibold text-muted-foreground last:border-r-0">
                        Проникнення %
                      </th>
                      {isStoreOrEmployeeScope ? (
                        <th className="min-w-[140px] border-b border-r border-border border-r-border/70 bg-muted/60 px-2.5 py-2.5 text-right text-xs font-semibold text-muted-foreground last:border-r-0">
                          План %
                        </th>
                      ) : null}
                      {historyKpiMetrics.map((metric) => (
                        <th
                          key={metric.id}
                          className="min-w-[115px] border-b border-r border-border border-r-border/70 bg-muted/60 px-3 py-2.5 text-right text-xs font-semibold text-muted-foreground last:border-r-0"
                        >
                          {metric.name}
                        </th>
                      ))}
                      {isStoreOrEmployeeScope ? (
                        <th className="min-w-[115px] border-b border-border bg-muted/60 px-3 py-2.5 text-right text-xs font-semibold text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Award className="h-3 w-3" />
                            <span>Мотивації</span>
                          </span>
                        </th>
                      ) : null}
                      {isAdmin ? (
                        <th className="w-24 border-b border-l border-border bg-muted/60 px-2 py-2.5 text-center text-xs font-semibold text-muted-foreground">
                          Дії
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/80">
                    {tableRowsNewestFirst.map((pt) => {
                      const responseDenom =
                        thresholds.responseShareBase === "loyalty_checks"
                          ? pt.npsData?.loyaltyChecks
                          : pt.npsData?.totalChecks;
                      const isClosed = closedMonthsSet.has(pt.periodMonth);
                      const isSelectedArchive =
                        activeArchiveMonth === pt.periodMonth;
                      return (
                        <tr
                          key={pt.periodMonth}
                          className={cn(
                            "transition-colors hover:bg-accent/45",
                            isSelectedArchive && "bg-primary/[0.06]"
                          )}
                        >
                          <td className="border-r border-border/70 px-3 py-2.5 align-middle">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedArchiveMonthState(
                                    isSelectedArchive ? null : pt.periodMonth
                                  )
                                }
                                className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                                title="Відкрити детальний архівний звіт за цей місяць"
                              >
                                <span>
                                  {formatPeriodMonthUk(pt.periodMonth)}
                                </span>
                                <Eye className="h-3.5 w-3.5 opacity-70" />
                              </button>
                              {isClosed ? (
                                <Badge
                                  variant="outline"
                                  className="h-4 gap-0.5 border-emerald-500/35 bg-emerald-500/10 px-1.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                                >
                                  <Lock className="h-2.5 w-2.5" />
                                  <span>Архів</span>
                                </Badge>
                              ) : pt.isMonthlySummary ? (
                                <Badge
                                  variant="outline"
                                  className="h-4 gap-0.5 border-emerald-500/35 bg-emerald-500/10 px-1.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                                >
                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                  <span>Підсумок</span>
                                </Badge>
                              ) : pt.isCurrentMonth ? (
                                <Badge
                                  variant="outline"
                                  className="h-4 gap-0.5 border-amber-500/35 bg-amber-500/10 px-1.5 text-[10px] font-medium text-amber-700 dark:text-amber-300"
                                >
                                  <Clock className="h-2.5 w-2.5" />
                                  <span>Відкритий</span>
                                </Badge>
                              ) : (
                                <Badge
                                  variant="secondary"
                                  className="h-4 px-1.5 text-[10px] font-normal"
                                >
                                  Відкритий
                                </Badge>
                              )}
                              {!isClosed ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenMonth(
                                      pt.periodMonth,
                                      targetStoreIdForClick
                                    )
                                  }
                                  className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/10"
                                  title="Перейти до редагування відкритого місяця"
                                >
                                  <span>У роботу</span>
                                  <ArrowUpRight className="h-3 w-3" />
                                </button>
                              ) : null}
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                              {pt.label} · {formatDateUk(pt.snapshotDate)}
                            </p>
                          </td>

                          <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle">
                            <div className="flex flex-col items-end gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <SmallDelta delta={pt.npsDelta} />
                                <NpsMetricCell
                                  percent={pt.npsComputed.effectiveNpsPercent}
                                  pass={pt.npsComputed.npsPass}
                                />
                              </div>
                              {pt.npsComputed.totalResponses !== null ? (
                                <span className="text-[10px] tabular-nums text-muted-foreground">
                                  {pt.npsData?.promotersCount ?? 0} /{" "}
                                  {pt.npsData?.passivesCount ?? 0} /{" "}
                                  {pt.npsData?.detractorsCount ?? 0}
                                </span>
                              ) : null}
                            </div>
                          </td>

                          <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle">
                            <div className="flex flex-col items-end gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <SmallDelta delta={pt.loyaltyDelta} />
                                <NpsMetricCell
                                  percent={
                                    pt.npsComputed.effectiveLoyaltySharePercent
                                  }
                                  pass={pt.npsComputed.loyaltyPass}
                                />
                              </div>
                              {pt.npsData?.loyaltyChecks !== null &&
                              pt.npsData?.loyaltyChecks !== undefined &&
                              pt.npsData?.totalChecks !== null &&
                              pt.npsData?.totalChecks !== undefined ? (
                                <span className="text-[10px] tabular-nums text-muted-foreground">
                                  {pt.npsData.loyaltyChecks} /{" "}
                                  {pt.npsData.totalChecks}
                                </span>
                              ) : null}
                            </div>
                          </td>

                          <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle last:border-r-0">
                            <div className="flex flex-col items-end gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <SmallDelta delta={pt.responseDelta} />
                                <NpsMetricCell
                                  percent={
                                    pt.npsComputed.effectiveResponseSharePercent
                                  }
                                  pass={pt.npsComputed.responsePass}
                                />
                              </div>
                              {pt.npsComputed.totalResponses !== null &&
                              responseDenom !== null &&
                              responseDenom !== undefined ? (
                                <span className="text-[10px] tabular-nums text-muted-foreground">
                                  {pt.npsComputed.totalResponses} /{" "}
                                  {responseDenom}
                                </span>
                              ) : null}
                            </div>
                          </td>

                          {isStoreOrEmployeeScope ? (
                            <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle last:border-r-0">
                              <div className="flex flex-col items-end gap-0.5">
                                <div className="flex items-center gap-1.5">
                                  <SmallDelta delta={pt.planDelta} />
                                  <PlanCompletionCell
                                    percent={pt.planCompletionPercent}
                                    tone={pt.planTone}
                                    actualAmount={pt.planActualAmount}
                                    planAmount={pt.planTotalAmount}
                                  />
                                </div>
                              </div>
                            </td>
                          ) : null}

                          {historyKpiMetrics.map((metric) => {
                            const val = pt.kpiValues.get(metric.id);
                            return (
                              <td
                                key={metric.id}
                                className="border-r border-border/70 px-3 py-2.5 text-right font-semibold tabular-nums last:border-r-0"
                              >
                                {val !== undefined
                                  ? formatRatingValue(val, metric.unit)
                                  : "—"}
                              </td>
                            );
                          })}
                          {isStoreOrEmployeeScope ? (
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums">
                              {pt.motivationsTotal > 0 ? (
                                <span className="inline-flex items-center rounded-md border border-border bg-muted/40 px-2 py-0.5 font-medium text-foreground">
                                  {pt.motivationsAchieved} / {pt.motivationsTotal}{" "}
                                  викон.
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                          ) : null}
                          {isAdmin ? (
                            <td className="border-l border-border/70 px-2 py-2 text-center whitespace-nowrap">
                              {confirmRowDeleteMonth === pt.periodMonth ? (
                                <div className="inline-flex items-center gap-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="destructive"
                                    className="h-6 px-2 text-[11px]"
                                    disabled={busyRowDeleteMonth === pt.periodMonth}
                                    onClick={() =>
                                      void handleDeleteSingleRowMonth(
                                        pt.periodMonth
                                      )
                                    }
                                  >
                                    {busyRowDeleteMonth === pt.periodMonth ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      "Так"
                                    )}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-1.5 text-[11px]"
                                    disabled={busyRowDeleteMonth === pt.periodMonth}
                                    onClick={() => setConfirmRowDeleteMonth(null)}
                                  >
                                    Ні
                                  </Button>
                                </div>
                              ) : (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                  onClick={() =>
                                    setConfirmRowDeleteMonth(pt.periodMonth)
                                  }
                                  title={`Видалити місяць «${formatPeriodMonthUk(pt.periodMonth)}» з історії`}
                                  aria-label={`Видалити місяць ${formatPeriodMonthUk(pt.periodMonth)}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Повний архівний звіт обраного місяця (тільки для перегляду: план, УТ/Бопіс, ЗП, NPS, KPI, мотивації) */}
          {archiveStoreDetail && activeArchiveMonth ? (
            <section className="space-y-4 rounded-xl border border-primary/25 bg-card p-3.5 shadow-sm sm:p-4 dark:shadow-black/30">
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border/80 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Archive className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-semibold text-foreground sm:text-base">
                    Детальний звіт за{" "}
                    {formatPeriodMonthUk(activeArchiveMonth)} —{" "}
                    {archiveStoreDetail.store.storeName}
                  </h3>
                  {archiveStoreDetail.isMonthClosed ? (
                    <Badge
                      variant="outline"
                      className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                    >
                      <Lock className="h-3 w-3" />
                      <span>Закрито в архів · тільки перегляд</span>
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[11px] font-normal">
                      Попередній перегляд
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {isAdmin && stores.length > 1 ? (
                    <div className="flex flex-wrap items-center gap-1">
                      {stores.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setArchiveStoreIdState(st.id)}
                          className={cn(
                            "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                            st.id === archiveStoreDetail.store.id
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"
                          )}
                        >
                          {st.storeName}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground"
                    onClick={() => setSelectedArchiveMonthState(null)}
                    aria-label="Сховати детальний звіт"
                    title="Сховати детальний звіт"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* 1. NPS магазину в архіві */}
              {archiveStoreDetail.storeNpsEntry ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-muted-foreground">
                      NPS та програма лояльності
                    </p>
                    {allowPdfExport ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 bg-card px-2 text-xs"
                        onClick={handleOpenArchiveStoreNpsPdf}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </Button>
                    ) : null}
                  </div>
                  <NpsSummaryCards
                    entry={archiveStoreDetail.storeNpsEntry}
                    thresholds={thresholds}
                    compact
                  />
                </div>
              ) : null}

              {/* 2. Повна таблиця виконання плану, УТ/Бопіс та підсумкової ЗП (read-only) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Виконання плану, УТ / Бопіс та ЗП
                  </p>
                  {allowPdfExport ? (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 bg-card px-2 text-xs"
                        disabled={isExportingExcel}
                        onClick={() => void handleExportArchivePlanExcel()}
                      >
                        {isExportingExcel ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                        )}
                        <span>Excel</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 bg-card px-2 text-xs"
                        onClick={handleOpenArchiveStorePlanPdf}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </Button>
                    </div>
                  ) : null}
                </div>
                <StorePlanBoard
                  dashboard={archiveStoreDetail.dashboard}
                  summary={archiveStoreDetail.planSummary}
                  currentUserId={currentUserId}
                  currentUserRole={currentUserRole}
                  canSeeColleagues={canSeeArchiveColleagues}
                  todayIsoDate={todayIsoDate}
                  isArchived={true}
                  isCustomShares={archiveStoreDetail.resolvedShares.isCustom}
                  planNotes={archiveStoreDetail.storePlan?.notes}
                />
              </div>

              {/* 3. Інші KPI магазину */}
              {archiveStoreDetail.storeKpis.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-muted-foreground">
                      Інші показники (KPI)
                    </p>
                    {allowPdfExport ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 bg-card px-2 text-xs"
                        onClick={handleOpenArchiveStoreKpiPdf}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </Button>
                    ) : null}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {archiveStoreDetail.storeKpis.map(({ metric, val }) => (
                      <div
                        key={metric.id}
                        className="rounded-lg border border-border/80 bg-muted/20 px-3 py-2"
                      >
                        <p className="text-[11px] text-muted-foreground">
                          {metric.name}
                        </p>
                        <p className="mt-0.5 text-base font-bold tabular-nums text-foreground">
                          {formatRatingValue(val!.actualValue, metric.unit)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* 4. Підсумки додаткових мотивацій (конструктор + мережеві + локальні) */}
              {allowPdfExport &&
              activeArchiveMonth &&
              (motivationPrograms.some(
                (p) =>
                  p.periodMonth === activeArchiveMonth &&
                  (p.scope === "network" ||
                    p.storeId === archiveStoreDetail.store.id)
              ) ||
                archiveMotivationBoards.length > 0 ||
                archiveStoreDetail.motivations.length > 0) ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Додаткові мотивації (архів)
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 bg-card px-2 text-xs"
                    onClick={handleOpenArchiveStoreMotivationsPdf}
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>PDF мотивацій</span>
                  </Button>
                </div>
              ) : null}

              {activeArchiveMonth &&
              motivationPrograms.some(
                (p) =>
                  p.periodMonth === activeArchiveMonth &&
                  (p.scope === "network" ||
                    p.storeId === archiveStoreDetail.store.id)
              ) ? (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Програми додаткових мотивацій (архів)
                  </p>
                  <MotivationProgramsSection
                    viewMode={
                      isEmployee || effectiveScope.startsWith("employee:")
                        ? "personal"
                        : "store"
                    }
                    currentUserId={
                      effectiveScope.startsWith("employee:")
                        ? effectiveScope.slice(9)
                        : currentUserId
                    }
                    currentUserRole={currentUserRole}
                    ownStoreId={ownStoreId}
                    activeStoreId={archiveStoreDetail.store.id}
                    periodMonth={activeArchiveMonth}
                    programs={motivationPrograms}
                    logs={motivationProgramLogs}
                    stores={stores}
                    employees={employees}
                    planCategories={planCategories}
                    salaryTaxPercent={settings.salaryConfig.taxPercent}
                    storeSalesDashboard={archiveStoreDetail.dashboard}
                    readOnly
                  />
                </div>
              ) : null}

              {archiveMotivationBoards.length > 0 ? (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Додаткові мережеві мотивації (архів)
                  </p>
                  {isEmployee || effectiveScope.startsWith("employee:") ? (
                    <PersonalMotivationsCards
                      boards={archiveMotivationBoards}
                      entriesByBoardId={archiveMotivationEntriesByBoardId}
                      employeeId={
                        effectiveScope.startsWith("employee:")
                          ? effectiveScope.slice(9)
                          : currentUserId
                      }
                      ownStoreId={archiveStoreId}
                    />
                  ) : (
                    <StoreMotivationsBoard
                      boards={archiveMotivationBoards}
                      entriesByBoardId={archiveMotivationEntriesByBoardId}
                      storeId={archiveStoreDetail.store.id}
                      storeEmployeeIds={archiveStoreEmployeeIds}
                    />
                  )}
                </div>
              ) : null}

              {archiveStoreDetail.motivations.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Локальні мотивації ({archiveStoreDetail.motivations.length})
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {archiveStoreDetail.motivations.map((mot) => {
                      const emp = mot.employeeId
                        ? employeeById.get(mot.employeeId)
                        : null;
                      return (
                        <div
                          key={mot.id}
                          className="rounded-lg border border-border/80 bg-muted/15 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-foreground">
                              {mot.title}
                            </span>
                            <Badge variant="outline" className="text-[10px]">
                              {RATING_MOTIVATION_STATUS_LABELS[mot.status]}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {emp ? emp.displayName : "Магазин"}
                            {mot.rewardText ? ` · ${mot.rewardText}` : ""}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Повний мережевий архів додаткових мотивацій (для адміна на мережевому зрізі) */}
          {isAdmin &&
          effectiveScope.startsWith("net:") &&
          activeArchiveMonth &&
          archiveMotivationBoards.length > 0 ? (
            <section className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-sm dark:shadow-black/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-semibold text-foreground">
                    Архів додаткових мотивацій мережі —{" "}
                    {formatPeriodMonthUk(activeArchiveMonth)}
                  </h3>
                  <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                    {archiveMotivationBoards.length}
                  </Badge>
                </div>
                {allowPdfExport ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="bg-card"
                    onClick={handleOpenArchiveNetworkMotivationsPdf}
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>PDF</span>
                  </Button>
                ) : null}
              </div>
              <NetworkMotivationsAdminBoard
                boards={archiveMotivationBoards}
                entriesByBoardId={archiveMotivationEntriesByBoardId}
                periodMonth={activeArchiveMonth}
                snapshotDate={archiveMotivationBoards[0].snapshotDate}
                snapshotLabel={archiveMotivationBoards[0].label}
                isMonthlySummary={archiveMotivationBoards[0].isMonthlySummary}
                stores={stores}
                employees={employees}
                readOnly
              />
            </section>
          ) : null}
        </>
      )}

      {allowPdfExport ? (
        <RatingsPdfPreviewDialog
          payload={pdfPayload}
          onClose={() => setPdfPayload(null)}
          onError={(msg) => onFeedback?.({ status: "error", message: msg })}
        />
      ) : null}
    </div>
  );
}
