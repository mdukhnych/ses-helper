"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Award,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  Globe2,
  History,
  Loader2,
  Medal,
  Store,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  User,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import {
  RATING_MOTIVATION_STATUSES,
  RATING_MOTIVATION_STATUS_LABELS,
  STORE_RATINGS_VISIBILITY_LABELS,
  STORE_RATINGS_VISIBILITY_OPTIONS,
  buildEmployeePlanActualsTotalMap,
  calculateTargetCompletionPercent,
  canGeneratePdf,
  computeEmployeePlanTargets,
  computeNpsMetrics,
  computeOverallStoreRating,
  computeSalesPlanSummary,
  computeStoreSalesDashboard,
  formatDateUk,
  formatNumericUk,
  formatPeriodMonthUk,
  formatRatingDelta,
  formatRatingValue,
  formatUahAmount,
  getActivePlanRootCategories,
  getKyivCurrentPeriodMonth,
  getKyivTodayIsoDate,
  getNextSuggestedOpenMonth,
  getPlanCompletionTone,
  pickCanonicalMotivationSliceDate,
  pickCanonicalNetworkSliceDate,
  pickDefaultSnapshotForMonth,
  resolveNetworkMonthlyCategoryShares,
  resolveStoreCategoryShares,
  resolveStorePlanActualsByCategory,
  type ComputedEmployeePlanTarget,
  type ComputedNpsMetrics,
  type ComputedOverallStoreRating,
  type ComputedSalesPlanSummary,
  type RatingEmployeePlanAllocation,
  type RatingEmployeeRef,
  type RatingMetric,
  type RatingMonthlyPlanShares,
  type RatingMotivation,
  type RatingMotivationBoard,
  type RatingMotivationEntry,
  type RatingMotivationProgram,
  type RatingMotivationProgramLog,
  type RatingMotivationStatus,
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
  type StoreRatingsVisibility,
  type StoreSnapshotActualsAggregate,
  type UserRole,
} from "@ses-helper/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppSelect } from "@/components/ui/select";
import { type RatingsPdfPayload } from "@/lib/pdf/ratings-pdf";
import { downloadStoreSalesPlanExcel } from "@/lib/ratings/sales-plan-excel-export";
import { cn } from "@/lib/utils";
import {
  closeRatingMonthAction,
  deleteRatingMotivationAction,
  updateRatingsVisibilityAction,
  type RatingsActionState,
} from "./actions";
import { AllocateEmployeePlanDialog } from "./allocate-employee-plan-dialog";
import {
  CollapsibleRatingSection,
  useCollapsibleSectionsState,
} from "./collapsible-section";
import { EditNpsDialog } from "./edit-nps-dialog";
import { EditStorePlanDialog } from "./edit-store-plan-dialog";
import { EditValuesDialog } from "./edit-values-dialog";
import { ImportMotivationsDialog } from "./import-motivations-dialog";
import { ImportRatingsDialog } from "./import-ratings-dialog";
import { ImportSalesPlanDialog } from "./import-sales-plan-dialog";
import { ManageMetricsDialog } from "./manage-metrics-dialog";
import { ManageMotivationBoardDialog } from "./manage-motivation-board-dialog";
import { ManagePlanCategoriesDialog } from "./manage-plan-categories-dialog";
import { MotivationConstructorDialog } from "./motivation-constructor-dialog";
import { MotivationDialog } from "./motivation-dialog";
import { MotivationProgramsSection } from "./motivation-programs-section";
import {
  NetworkMotivationsAdminBoard,
  PersonalMotivationsCards,
  StoreMotivationsBoard,
} from "./network-motivations-section";
import { NetworkNpsImportDialog } from "./network-nps-import-dialog";
import { NpsSettingsDialog } from "./nps-settings-dialog";
import { NpsMetricCell, NpsSummaryCards } from "./nps-summary-cards";
import { OverallRatingSettingsDialog } from "./overall-rating-settings-dialog";
import { PlanCompletionCell, PlanSummaryBlock } from "./plan-summary-block";
import { RatingsHistoryView } from "./ratings-history-view";
import { RatingsPdfPreviewDialog } from "./ratings-pdf-preview-dialog";
import { SalarySettingsDialog } from "./salary-settings-dialog";
import { SnapshotDialog } from "./snapshot-dialog";
import { StorePlanBoard } from "./store-plan-board";

interface RatingsViewProps {
  currentUserId: string;
  currentUserRole: UserRole;
  ownStoreId: string | null;
  todayIsoDate?: string;
  pageTitle: string;
  isSectionHidden?: boolean;
  settings: StoreRatingsSettings;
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
}

const NETWORK_SECTION_KEYS = [
  "net_nps",
  "net_plan",
  "net_kpi",
  "net_stores",
  "net_employees",
  "net_motivations",
] as const;

const STORE_SECTION_KEYS = [
  "store_nps",
  "store_plan",
  "store_kpi",
  "store_personal",
  "store_employees",
  "store_motivations",
] as const;

const DEFAULT_SECTION_OPEN_STATE: Record<string, boolean> = {
  // На огляді мережі всі блоки згорнуті за замовчуванням — користувач розгортає потрібні
  net_nps: false,
  net_plan: false,
  net_kpi: false,
  net_stores: false,
  net_employees: false,
  net_motivations: false,
  // На сторінці конкретного магазину блоки розгорнуті за замовчуванням, але кожен можна згорнути
  store_nps: true,
  store_plan: true,
  store_kpi: true,
  store_personal: true,
  store_employees: true,
  store_motivations: true,
  // Якщо адмін дозволив бачити колег — за замовчуванням показуємо повну таблицю магазину (працівник може перемкнути на «Лише я»)
  emp_show_store_table_v2: true,
};

function MotivationStatusBadge({ status }: { status: RatingMotivationStatus }) {
  if (status === "achieved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        <span>{RATING_MOTIVATION_STATUS_LABELS.achieved}</span>
      </span>
    );
  }
  if (status === "not_achieved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
        <XCircle className="h-3 w-3" />
        <span>{RATING_MOTIVATION_STATUS_LABELS.not_achieved}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
      <Clock className="h-3 w-3" />
      <span>{RATING_MOTIVATION_STATUS_LABELS.in_progress}</span>
    </span>
  );
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-400/20 text-xs font-bold text-amber-700 dark:text-amber-300">
        1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-400/20 text-xs font-bold text-slate-700 dark:text-slate-300">
        2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-orange-400/20 text-xs font-bold text-orange-700 dark:text-orange-300">
        3
      </span>
    );
  }
  return (
    <span className="inline-flex h-6 w-6 items-center justify-center text-xs font-medium tabular-nums text-muted-foreground">
      {rank}
    </span>
  );
}

function KpiCard({
  metric,
  value,
  previousValue,
  compact = false,
}: {
  metric: RatingMetric;
  value?: RatingValue;
  previousValue?: RatingValue;
  compact?: boolean;
}) {
  const completion =
    value && metric.hasTarget
      ? calculateTargetCompletionPercent(
          value.actualValue,
          value.targetValue,
          metric.higherIsBetter
        )
      : null;

  const delta =
    value && previousValue
      ? Math.round((value.actualValue - previousValue.actualValue) * 100) / 100
      : null;

  const isDeltaPositive =
    delta !== null && delta !== 0
      ? metric.higherIsBetter
        ? delta > 0
        : delta < 0
      : null;

  const barColor =
    completion === null
      ? "bg-primary"
      : completion >= 100
        ? "bg-emerald-500"
        : completion >= 80
          ? "bg-amber-500"
          : "bg-rose-500";

  const badgeColor =
    completion === null
      ? ""
      : completion >= 100
        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
        : completion >= 80
          ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
          : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300";

  return (
    <div
      className={cn(
        "flex flex-col justify-between rounded-xl border border-border bg-card shadow-xs transition-colors dark:shadow-black/20",
        compact ? "p-3" : "p-3.5"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          {metric.name}
        </span>
        {completion !== null ? (
          <span
            className={cn(
              "shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
              badgeColor
            )}
          >
            {completion}%
          </span>
        ) : null}
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span
          className={cn(
            "font-bold tracking-tight tabular-nums text-foreground",
            compact ? "text-lg" : "text-2xl"
          )}
        >
          {value ? formatRatingValue(value.actualValue, metric.unit) : "—"}
        </span>

        {delta !== null && Math.abs(delta) > 1e-9 ? (
          <span
            title="Зміна відносно попереднього зрізу"
            className={cn(
              "inline-flex items-center gap-0.5 text-xs font-medium tabular-nums",
              isDeltaPositive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            )}
          >
            {delta > 0 ? (
              <TrendingUp className="h-3.5 w-3.5" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5" />
            )}
            <span>{formatRatingDelta(delta, metric.unit)}</span>
          </span>
        ) : null}
      </div>

      {value && metric.hasTarget && value.targetValue !== null ? (
        <div className="mt-2.5 space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full transition-all", barColor)}
              style={{
                width: `${Math.min(100, Math.max(4, completion ?? 0))}%`,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>План</span>
            <span className="font-medium tabular-nums">
              {formatRatingValue(value.targetValue, metric.unit)}
            </span>
          </div>
        </div>
      ) : null}

      {value?.comment ? (
        <p className="mt-2 line-clamp-2 text-[11px] text-muted-foreground">
          {value.comment}
        </p>
      ) : null}
    </div>
  );
}

export function RatingsView({
  currentUserId,
  currentUserRole,
  ownStoreId,
  todayIsoDate,
  pageTitle,
  isSectionHidden = false,
  settings,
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
}: RatingsViewProps) {
  const searchParams = useSearchParams();
  const urlStoreId = searchParams.get("store");
  const urlMonth = searchParams.get("month");
  const urlSnapshotId = searchParams.get("snapshot");

  const isAdmin = currentUserRole === "admin";
  const isEmployee = currentUserRole === "employee";
  const canSeeNetworkTab = isAdmin || settings.colleagueVisibility === "network";
  const canSeeStoreColleagues =
    isAdmin ||
    currentUserRole === "store" ||
    settings.colleagueVisibility === "store" ||
    settings.colleagueVisibility === "network";

  const activeMetrics = React.useMemo(
    () => metrics.filter((m) => m.isActive),
    [metrics]
  );
  const storeMetrics = React.useMemo(
    () => activeMetrics.filter((m) => m.scope === "store" || m.scope === "both"),
    [activeMetrics]
  );
  const employeeMetrics = React.useMemo(
    () =>
      activeMetrics.filter((m) => m.scope === "employee" || m.scope === "both"),
    [activeMetrics]
  );

  // Уніфіковані спільні зрізи по мережі (для адміна — групування за periodMonth + snapshotDate)
  const adminSlices = React.useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        periodMonth: string;
        snapshotDate: string;
        label: string;
        isMonthlySummary: boolean;
        notes: string;
        snapshotsByStoreId: Map<string, RatingSnapshot>;
      }
    >();

    for (const snap of snapshots) {
      const key = `${snap.periodMonth}::${snap.snapshotDate}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          periodMonth: snap.periodMonth,
          snapshotDate: snap.snapshotDate,
          label: snap.label,
          isMonthlySummary: snap.isMonthlySummary,
          notes: snap.notes,
          snapshotsByStoreId: new Map([[snap.storeId, snap]]),
        });
      } else {
        existing.snapshotsByStoreId.set(snap.storeId, snap);
        if (snap.isMonthlySummary && !existing.isMonthlySummary) {
          existing.isMonthlySummary = true;
        }
        if (!existing.notes && snap.notes) {
          existing.notes = snap.notes;
        }
      }
    }

    for (const net of networkNpsEntries) {
      const key = `${net.periodMonth}::${net.snapshotDate}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          periodMonth: net.periodMonth,
          snapshotDate: net.snapshotDate,
          label:
            net.label || formatDateUk(net.snapshotDate) || net.snapshotDate,
          isMonthlySummary: net.isMonthlySummary,
          notes: "",
          snapshotsByStoreId: new Map(),
        });
      } else if (net.isMonthlySummary && !existing.isMonthlySummary) {
        existing.isMonthlySummary = true;
      }
    }

    for (const board of motivationBoards) {
      const key = `${board.periodMonth}::${board.snapshotDate}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          periodMonth: board.periodMonth,
          snapshotDate: board.snapshotDate,
          label:
            board.label || formatDateUk(board.snapshotDate) || board.snapshotDate,
          isMonthlySummary: board.isMonthlySummary,
          notes: "",
          snapshotsByStoreId: new Map(),
        });
      } else if (board.isMonthlySummary && !existing.isMonthlySummary) {
        existing.isMonthlySummary = true;
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const mCmp = b.periodMonth.localeCompare(a.periodMonth);
      if (mCmp !== 0) return mCmp;
      return b.snapshotDate.localeCompare(a.snapshotDate);
    });
  }, [snapshots, networkNpsEntries, motivationBoards]);

  // Початковий стан для не-адміна та drill-down для адміна (підтримує глибокі посилання з глобального пошуку)
  const defaultNonAdminStoreId = React.useMemo(() => {
    if (ownStoreId && stores.some((s) => s.id === ownStoreId)) {
      return ownStoreId;
    }
    return stores[0]?.id ?? "";
  }, [ownStoreId, stores]);

  const hasOwnAssignedStore =
    ownStoreId !== null && stores.some((s) => s.id === ownStoreId);

  const initialDrilldownStoreId = React.useMemo(() => {
    if (!isAdmin) return null;
    if (urlStoreId && stores.some((s) => s.id === urlStoreId)) {
      return urlStoreId;
    }
    if (hasOwnAssignedStore && ownStoreId) {
      return ownStoreId;
    }
    return null;
  }, [isAdmin, urlStoreId, stores, hasOwnAssignedStore, ownStoreId]);

  const initialAdminSliceDate = React.useMemo(() => {
    if (!isAdmin || !urlSnapshotId) return "";
    const match = snapshots.find((s) => s.id === urlSnapshotId);
    return match?.snapshotDate ?? "";
  }, [isAdmin, urlSnapshotId, snapshots]);

  const effectiveTodayIsoDate = React.useMemo(
    () => todayIsoDate || getKyivTodayIsoDate(),
    [todayIsoDate]
  );
  const closedMonthsSet = React.useMemo(
    () => new Set(settings.closedMonths),
    [settings.closedMonths]
  );
  const urlPointsToClosedMonth = Boolean(
    urlMonth && closedMonthsSet.has(urlMonth)
  );
  const nextSuggestedOpenMonth = React.useMemo(
    () =>
      getNextSuggestedOpenMonth(settings.closedMonths, effectiveTodayIsoDate),
    [settings.closedMonths, effectiveTodayIsoDate]
  );

  const [drilldownStoreIdState, setDrilldownStoreIdState] = React.useState<
    string | null
  >(initialDrilldownStoreId);
  const [selectedAdminSliceDateState, setSelectedAdminSliceDateState] =
    React.useState<string>(initialAdminSliceDate);
  const [adminTab, setAdminTab] = React.useState<"slice" | "history">(
    urlPointsToClosedMonth ? "history" : "slice"
  );
  const [viewTab, setViewTab] = React.useState<"store" | "network" | "history">(
    urlPointsToClosedMonth ? "history" : "store"
  );
  const [confirmCloseMonth, setConfirmCloseMonth] = React.useState(false);
  const [isClosingMonth, setIsClosingMonth] = React.useState(false);

  const isHistoryView = isAdmin ? adminTab === "history" : viewTab === "history";
  const currentKyivMonth = React.useMemo(
    () => effectiveTodayIsoDate.slice(0, 7) || getKyivCurrentPeriodMonth(),
    [effectiveTodayIsoDate]
  );

  const drilldownStoreId = React.useMemo(() => {
    if (!isAdmin || !drilldownStoreIdState) return null;
    return stores.some((s) => s.id === drilldownStoreIdState)
      ? drilldownStoreIdState
      : null;
  }, [isAdmin, drilldownStoreIdState, stores]);

  const activeView: "store" | "network" = isAdmin
    ? drilldownStoreId
      ? "store"
      : "network"
    : viewTab === "network"
      ? "network"
      : "store";

  const effectiveStoreId = isAdmin
    ? (drilldownStoreId ?? "")
    : (ownStoreId ?? defaultNonAdminStoreId);

  const canEditOwnStoreData =
    isAdmin ||
    (currentUserRole === "store" &&
      ownStoreId !== null &&
      effectiveStoreId === ownStoreId);

  const selectedStore = React.useMemo(
    () => stores.find((s) => s.id === effectiveStoreId) ?? null,
    [stores, effectiveStoreId]
  );

  // Доступні місяці
  const storeSnapshots = React.useMemo(
    () => snapshots.filter((s) => s.storeId === effectiveStoreId),
    [snapshots, effectiveStoreId]
  );

  const availableMonths = React.useMemo(() => {
    const set = new Set<string>();
    if (isAdmin) {
      for (const sl of adminSlices) {
        if (!closedMonthsSet.has(sl.periodMonth)) {
          set.add(sl.periodMonth);
        }
      }
      for (const sp of storePlans) {
        if (!closedMonthsSet.has(sp.periodMonth)) {
          set.add(sp.periodMonth);
        }
      }
    } else {
      const source = viewTab === "network" ? snapshots : storeSnapshots;
      for (const s of source) {
        if (!closedMonthsSet.has(s.periodMonth)) {
          set.add(s.periodMonth);
        }
      }
      if (viewTab === "network" || canSeeNetworkTab) {
        for (const net of networkNpsEntries) {
          if (!closedMonthsSet.has(net.periodMonth)) {
            set.add(net.periodMonth);
          }
        }
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [
    isAdmin,
    adminSlices,
    storePlans,
    viewTab,
    snapshots,
    storeSnapshots,
    networkNpsEntries,
    canSeeNetworkTab,
    closedMonthsSet,
  ]);

  const hasOpenWorkingMonth = availableMonths.length > 0;

  const [selectedMonthState, setSelectedMonthState] = React.useState<string>(
    urlMonth && !closedMonthsSet.has(urlMonth) ? urlMonth : ""
  );

  const effectiveMonth = React.useMemo(() => {
    if (selectedMonthState && availableMonths.includes(selectedMonthState)) {
      return selectedMonthState;
    }
    return availableMonths[0] ?? nextSuggestedOpenMonth;
  }, [selectedMonthState, availableMonths, nextSuggestedOpenMonth]);

  // Спільні зрізи адміна за обраний місяць
  const adminMonthSlices = React.useMemo(
    () =>
      adminSlices
        .filter((sl) => sl.periodMonth === effectiveMonth)
        .sort((a, b) => b.snapshotDate.localeCompare(a.snapshotDate)),
    [adminSlices, effectiveMonth]
  );

  const effectiveAdminSlice = React.useMemo(() => {
    if (selectedAdminSliceDateState) {
      const match = adminMonthSlices.find(
        (sl) => sl.snapshotDate === selectedAdminSliceDateState
      );
      if (match) return match;
    }
    const summary = adminMonthSlices.find((sl) => sl.isMonthlySummary);
    return summary ?? adminMonthSlices[0] ?? null;
  }, [selectedAdminSliceDateState, adminMonthSlices]);

  // Зрізи обраного магазину за обраний місяць (для не-адміна: за минулі місяці — лише підсумок місяця)
  const monthSnapshots = React.useMemo(() => {
    const allInMonth = storeSnapshots
      .filter((s) => s.periodMonth === effectiveMonth)
      .sort((a, b) => {
        const dateCmp = b.snapshotDate.localeCompare(a.snapshotDate);
        if (dateCmp !== 0) return dateCmp;
        return b.createdAt.localeCompare(a.createdAt);
      });

    if (!isAdmin && effectiveMonth < currentKyivMonth && allInMonth.length > 1) {
      const canonical = pickDefaultSnapshotForMonth(allInMonth);
      return canonical ? [canonical] : allInMonth;
    }

    return allInMonth;
  }, [storeSnapshots, effectiveMonth, isAdmin, currentKyivMonth]);

  const [selectedSnapshotState, setSelectedSnapshotState] =
    React.useState<string>(urlSnapshotId ?? "");

  const effectiveSnapshot = React.useMemo(() => {
    if (isAdmin) {
      if (!effectiveAdminSlice || !drilldownStoreId) return null;
      return effectiveAdminSlice.snapshotsByStoreId.get(drilldownStoreId) ?? null;
    }
    if (selectedSnapshotState) {
      const match = monthSnapshots.find((s) => s.id === selectedSnapshotState);
      if (match) return match;
    }
    return pickDefaultSnapshotForMonth(monthSnapshots);
  }, [
    isAdmin,
    effectiveAdminSlice,
    drilldownStoreId,
    selectedSnapshotState,
    monthSnapshots,
  ]);

  // Попередній хронологічний зріз цього магазину (для розрахунку дельти ↑ / ↓)
  const previousSnapshot = React.useMemo(() => {
    if (!effectiveSnapshot) return null;
    const sortedAll = [...storeSnapshots].sort((a, b) => {
      const dateCmp = b.snapshotDate.localeCompare(a.snapshotDate);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
    const idx = sortedAll.findIndex((s) => s.id === effectiveSnapshot.id);
    if (idx < 0 || idx + 1 >= sortedAll.length) return null;
    return sortedAll[idx + 1];
  }, [effectiveSnapshot, storeSnapshots]);

  // Індекс значень по зрізах
  const valuesBySnapshot = React.useMemo(() => {
    const map = new Map<string, RatingValue[]>();
    for (const v of values) {
      const arr = map.get(v.snapshotId) ?? [];
      arr.push(v);
      map.set(v.snapshotId, arr);
    }
    return map;
  }, [values]);

  const currentSnapshotValues = React.useMemo(
    () =>
      effectiveSnapshot
        ? (valuesBySnapshot.get(effectiveSnapshot.id) ?? [])
        : [],
    [effectiveSnapshot, valuesBySnapshot]
  );

  const previousSnapshotValues = React.useMemo(
    () =>
      previousSnapshot
        ? (valuesBySnapshot.get(previousSnapshot.id) ?? [])
        : [],
    [previousSnapshot, valuesBySnapshot]
  );

  const storeValueMap = React.useMemo(() => {
    const map = new Map<string, RatingValue>();
    for (const v of currentSnapshotValues) {
      if (v.employeeId === null) map.set(v.metricId, v);
    }
    return map;
  }, [currentSnapshotValues]);

  const prevStoreValueMap = React.useMemo(() => {
    const map = new Map<string, RatingValue>();
    for (const v of previousSnapshotValues) {
      if (v.employeeId === null) map.set(v.metricId, v);
    }
    return map;
  }, [previousSnapshotValues]);

  const npsBySnapshot = React.useMemo(() => {
    const map = new Map<string, RatingNpsEntry[]>();
    for (const entry of npsEntries) {
      const arr = map.get(entry.snapshotId) ?? [];
      arr.push(entry);
      map.set(entry.snapshotId, arr);
    }
    return map;
  }, [npsEntries]);

  const currentSnapshotNpsEntries = React.useMemo(
    () =>
      effectiveSnapshot
        ? (npsBySnapshot.get(effectiveSnapshot.id) ?? [])
        : [],
    [effectiveSnapshot, npsBySnapshot]
  );

  const previousSnapshotNpsEntries = React.useMemo(
    () =>
      previousSnapshot
        ? (npsBySnapshot.get(previousSnapshot.id) ?? [])
        : [],
    [previousSnapshot, npsBySnapshot]
  );

  const storeNpsEntry = React.useMemo(
    () => currentSnapshotNpsEntries.find((e) => e.employeeId === null),
    [currentSnapshotNpsEntries]
  );

  const storeNpsComputed = React.useMemo(
    () => computeNpsMetrics(storeNpsEntry, settings.npsThresholds),
    [storeNpsEntry, settings.npsThresholds]
  );

  const prevStoreNpsEntry = React.useMemo(
    () => previousSnapshotNpsEntries.find((e) => e.employeeId === null),
    [previousSnapshotNpsEntries]
  );

  const currentMotivations = React.useMemo(
    () =>
      effectiveSnapshot
        ? motivations.filter((m) => m.snapshotId === effectiveSnapshot.id)
        : [],
    [effectiveSnapshot, motivations]
  );

  const motivationEntriesByBoardId = React.useMemo(() => {
    const map = new Map<string, RatingMotivationEntry[]>();
    for (const entry of motivationEntries) {
      const list = map.get(entry.boardId) ?? [];
      list.push(entry);
      map.set(entry.boardId, list);
    }
    return map;
  }, [motivationEntries]);

  const activeMotivationSliceDate = React.useMemo(
    () =>
      pickCanonicalMotivationSliceDate(
        motivationBoards,
        effectiveMonth,
        activeView === "network"
          ? effectiveAdminSlice?.snapshotDate
          : effectiveSnapshot?.snapshotDate
      ),
    [
      motivationBoards,
      effectiveMonth,
      activeView,
      effectiveAdminSlice,
      effectiveSnapshot,
    ]
  );

  const activeMotivationBoards = React.useMemo(() => {
    if (!activeMotivationSliceDate) return [];
    return motivationBoards
      .filter(
        (b) =>
          b.periodMonth === effectiveMonth &&
          b.snapshotDate === activeMotivationSliceDate
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [motivationBoards, effectiveMonth, activeMotivationSliceDate]);

  const activeStoreEmployeeIds = React.useMemo(
    () => new Set(employees.filter((e) => e.storeId === effectiveStoreId).map((e) => e.id)),
    [employees, effectiveStoreId]
  );

  const activeStoreNetworkMotivationsCount = React.useMemo(() => {
    if (!effectiveStoreId || activeMotivationBoards.length === 0) return 0;
    let count = 0;
    for (const b of activeMotivationBoards) {
      const list = motivationEntriesByBoardId.get(b.id) ?? [];
      if (b.audience === "store") {
        if (list.some((e) => e.storeId === effectiveStoreId)) count += 1;
      } else if (b.audience === "dm") {
        if (
          (!isEmployee || b.visibleToEmployees) &&
          list.some((e) => e.storeId === effectiveStoreId)
        ) {
          count += 1;
        }
      } else if (!isEmployee) {
        if (
          list.some(
            (e) =>
              e.storeId === effectiveStoreId ||
              (e.employeeId !== null && activeStoreEmployeeIds.has(e.employeeId))
          )
        ) {
          count += 1;
        }
      }
    }
    return count;
  }, [
    effectiveStoreId,
    activeMotivationBoards,
    motivationEntriesByBoardId,
    isEmployee,
    activeStoreEmployeeIds,
  ]);

  const hasPersonalNetworkMotivations = React.useMemo(() => {
    if (activeMotivationBoards.length === 0) return false;
    return activeMotivationBoards.some((b) => {
      const list = motivationEntriesByBoardId.get(b.id) ?? [];
      if (b.audience === "employee") {
        return list.some((e) => e.employeeId === currentUserId);
      }
      if (b.audience === "dm" && !b.visibleToEmployees) {
        return false;
      }
      return ownStoreId !== null && list.some((e) => e.storeId === ownStoreId);
    });
  }, [activeMotivationBoards, motivationEntriesByBoardId, currentUserId, ownStoreId]);

  const activeNetworkProgramsCount = React.useMemo(
    () => motivationPrograms.filter((p) => p.periodMonth === effectiveMonth).length,
    [motivationPrograms, effectiveMonth]
  );

  const activeStoreProgramsCount = React.useMemo(
    () =>
      motivationPrograms.filter(
        (p) =>
          p.periodMonth === effectiveMonth &&
          (p.scope === "network" || p.storeId === effectiveStoreId)
      ).length,
    [motivationPrograms, effectiveMonth, effectiveStoreId]
  );

  const storeEmployeeNpsById = React.useMemo(() => {
    const map = new Map<string, ComputedNpsMetrics>();
    for (const entry of currentSnapshotNpsEntries) {
      if (!entry.employeeId) continue;
      map.set(
        entry.employeeId,
        computeNpsMetrics(entry, settings.npsThresholds)
      );
    }
    return map;
  }, [currentSnapshotNpsEntries, settings.npsThresholds]);

  const storeEmployees = React.useMemo(
    () => employees.filter((e) => e.storeId === effectiveStoreId),
    [employees, effectiveStoreId]
  );

  const employeeById = React.useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );
  const storeById = React.useMemo(
    () => new Map(stores.map((s) => [s.id, s])),
    [stores]
  );

  // Індекси модуля «Виконання плану»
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

  const currentStorePlan = React.useMemo(
    () =>
      effectiveStoreId
        ? storePlanByStoreMonth.get(`${effectiveStoreId}::${effectiveMonth}`)
        : undefined,
    [storePlanByStoreMonth, effectiveStoreId, effectiveMonth]
  );

  const activeMonthNetworkShares = React.useMemo(
    () =>
      resolveNetworkMonthlyCategoryShares(
        planCategories,
        monthlyPlanShares,
        effectiveMonth
      ),
    [planCategories, monthlyPlanShares, effectiveMonth]
  );

  const activeMonthSharesLabel = React.useMemo(() => {
    const activeCats = getActivePlanRootCategories(planCategories);
    if (activeCats.length === 0) return "";
    return activeCats
      .map((c) => `${activeMonthNetworkShares.shares[c.id] ?? c.defaultSharePercent}%`)
      .join(" / ");
  }, [planCategories, activeMonthNetworkShares]);

  const currentStoreShares = React.useMemo(
    () =>
      resolveStoreCategoryShares(
        planCategories,
        currentStorePlan,
        monthlyPlanShares,
        effectiveMonth
      ),
    [planCategories, currentStorePlan, monthlyPlanShares, effectiveMonth]
  );

  const currentSnapshotPlanActuals = React.useMemo(
    () =>
      effectiveSnapshot
        ? (planActualsBySnapshot.get(effectiveSnapshot.id) ?? [])
        : [],
    [effectiveSnapshot, planActualsBySnapshot]
  );

  const previousSnapshotPlanActuals = React.useMemo(
    () =>
      previousSnapshot
        ? (planActualsBySnapshot.get(previousSnapshot.id) ?? [])
        : [],
    [previousSnapshot, planActualsBySnapshot]
  );

  const storePlanSummary = React.useMemo(() => {
    const resolvedActuals = resolveStorePlanActualsByCategory(
      currentSnapshotPlanActuals,
      planCategories,
      effectiveSnapshot
        ? storeActualsAggBySnapshot.get(effectiveSnapshot.id)
        : undefined
    );
    return computeSalesPlanSummary({
      totalPlanAmount: currentStorePlan?.totalPlanAmount ?? null,
      categories: planCategories,
      categoryShares: currentStoreShares.shares,
      actualsByCategory: resolvedActuals.totalByCategory,
    });
  }, [
    currentStorePlan,
    planCategories,
    currentStoreShares,
    currentSnapshotPlanActuals,
    effectiveSnapshot,
    storeActualsAggBySnapshot,
  ]);

  const prevStorePlanSummary = React.useMemo(() => {
    if (!previousSnapshot || !effectiveStoreId) return undefined;
    const prevPlan = storePlanByStoreMonth.get(
      `${effectiveStoreId}::${previousSnapshot.periodMonth}`
    );
    const prevShares = resolveStoreCategoryShares(
      planCategories,
      prevPlan,
      monthlyPlanShares,
      previousSnapshot.periodMonth
    );
    const prevResolvedActuals = resolveStorePlanActualsByCategory(
      previousSnapshotPlanActuals,
      planCategories,
      storeActualsAggBySnapshot.get(previousSnapshot.id)
    );
    return computeSalesPlanSummary({
      totalPlanAmount: prevPlan?.totalPlanAmount ?? null,
      categories: planCategories,
      categoryShares: prevShares.shares,
      actualsByCategory: prevResolvedActuals.totalByCategory,
    });
  }, [
    previousSnapshot,
    effectiveStoreId,
    storePlanByStoreMonth,
    planCategories,
    monthlyPlanShares,
    previousSnapshotPlanActuals,
    storeActualsAggBySnapshot,
  ]);

  const currentStoreAllocations = React.useMemo(
    () =>
      effectiveStoreId
        ? (allocationsByStoreMonth.get(
            `${effectiveStoreId}::${effectiveMonth}`
          ) ?? [])
        : [],
    [allocationsByStoreMonth, effectiveStoreId, effectiveMonth]
  );

  // Повний дашборд плану, факту (УТ + Бопіс), денного плану (100% / 110%), прогнозу й ЗП
  // Кількість днів місяця, відпрацьовані дні (на ранок сьогодні = сьогодні - 1) і залишок рахуються автоматично
  const storeSalesDashboard = React.useMemo(() => {
    if (!effectiveSnapshot) return null;
    return computeStoreSalesDashboard({
      periodMonth: effectiveMonth,
      snapshotDate: effectiveSnapshot.snapshotDate,
      todayIsoDate: effectiveTodayIsoDate,
      isClosedMonth: closedMonthsSet.has(effectiveMonth),
      storePlan: currentStorePlan,
      categories: planCategories,
      categoryShares: currentStoreShares.shares,
      employees: storeEmployees,
      allocations: currentStoreAllocations,
      snapshotActuals: currentSnapshotPlanActuals,
      salaryConfig: settings.salaryConfig,
      storeWeightAggregate: effectiveStoreId
        ? storeWeightAggByStoreMonth.get(
            `${effectiveStoreId}::${effectiveMonth}`
          )
        : undefined,
      storeAggregatedActuals: storeActualsAggBySnapshot.get(
        effectiveSnapshot.id
      ),
    });
  }, [
    effectiveSnapshot,
    effectiveMonth,
    effectiveTodayIsoDate,
    closedMonthsSet,
    effectiveStoreId,
    currentStorePlan,
    planCategories,
    currentStoreShares.shares,
    storeEmployees,
    currentStoreAllocations,
    currentSnapshotPlanActuals,
    settings.salaryConfig,
    storeWeightAggByStoreMonth,
    storeActualsAggBySnapshot,
  ]);

  const ownSalaryRow = React.useMemo(
    () =>
      storeSalesDashboard?.employeeRows.find(
        (r) => r.employeeId === currentUserId
      ) ?? null,
    [storeSalesDashboard, currentUserId]
  );

  const employeeDefaultRateMap = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const e of employees) {
      if (e.employmentRate !== undefined) {
        map.set(e.id, e.employmentRate);
      }
    }
    return map;
  }, [employees]);

  const currentStoreEmployeeTargets = React.useMemo(
    () =>
      computeEmployeePlanTargets({
        storeTotalPlan: currentStorePlan?.totalPlanAmount ?? 0,
        employeeIds: storeEmployees.map((e) => e.id),
        allocations: currentStoreAllocations,
        defaultRateByEmployeeId: employeeDefaultRateMap,
        storeWeightAggregate: effectiveStoreId
          ? storeWeightAggByStoreMonth.get(
              `${effectiveStoreId}::${effectiveMonth}`
            )
          : undefined,
      }),
    [
      currentStorePlan,
      storeEmployees,
      currentStoreAllocations,
      employeeDefaultRateMap,
      effectiveStoreId,
      effectiveMonth,
      storeWeightAggByStoreMonth,
    ]
  );

  const previousStoreEmployeeTargets = React.useMemo(() => {
    if (!previousSnapshot || !effectiveStoreId) return null;
    if (previousSnapshot.periodMonth === effectiveMonth) {
      return currentStoreEmployeeTargets;
    }
    const prevPlan = storePlanByStoreMonth.get(
      `${effectiveStoreId}::${previousSnapshot.periodMonth}`
    );
    const prevAllocs =
      allocationsByStoreMonth.get(
        `${effectiveStoreId}::${previousSnapshot.periodMonth}`
      ) ?? [];
    return computeEmployeePlanTargets({
      storeTotalPlan: prevPlan?.totalPlanAmount ?? 0,
      employeeIds: storeEmployees.map((e) => e.id),
      allocations: prevAllocs,
      defaultRateByEmployeeId: employeeDefaultRateMap,
      storeWeightAggregate: storeWeightAggByStoreMonth.get(
        `${effectiveStoreId}::${previousSnapshot.periodMonth}`
      ),
    });
  }, [
    previousSnapshot,
    effectiveStoreId,
    effectiveMonth,
    currentStoreEmployeeTargets,
    storePlanByStoreMonth,
    allocationsByStoreMonth,
    storeEmployees,
    employeeDefaultRateMap,
    storeWeightAggByStoreMonth,
  ]);

  // Сортування таблиці працівників магазину
  const [empSortMetricId, setEmpSortMetricId] = React.useState<string>("nps");
  const [empSortDir, setEmpSortDir] = React.useState<"asc" | "desc">("desc");

  const handleToggleEmpSort = (columnKey: string) => {
    if (empSortMetricId === columnKey) {
      setEmpSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setEmpSortMetricId(columnKey);
      if (columnKey === "name") {
        setEmpSortDir("asc");
      } else if (
        columnKey === "nps" ||
        columnKey === "nps_loyalty" ||
        columnKey === "nps_response" ||
        columnKey === "plan"
      ) {
        setEmpSortDir("desc");
      } else {
        const metric = employeeMetrics.find((m) => m.id === columnKey);
        setEmpSortDir(metric && !metric.higherIsBetter ? "asc" : "desc");
      }
    }
  };

  // Рядки рейтингу працівників поточного магазину
  const storeEmployeeRows = React.useMemo(() => {
    const empIdsSet = new Set<string>(storeEmployees.map((e) => e.id));
    for (const v of currentSnapshotValues) {
      if (v.employeeId) empIdsSet.add(v.employeeId);
    }
    for (const n of currentSnapshotNpsEntries) {
      if (n.employeeId) empIdsSet.add(n.employeeId);
    }
    for (const a of currentStoreAllocations) {
      empIdsSet.add(a.employeeId);
    }
    for (const act of currentSnapshotPlanActuals) {
      if (act.employeeId) empIdsSet.add(act.employeeId);
    }

    const prevPlanForMonth =
      previousSnapshot && effectiveStoreId
        ? storePlanByStoreMonth.get(
            `${effectiveStoreId}::${previousSnapshot.periodMonth}`
          )
        : undefined;
    const prevShares = previousSnapshot
      ? resolveStoreCategoryShares(
          planCategories,
          prevPlanForMonth,
          monthlyPlanShares,
          previousSnapshot.periodMonth
        )
      : null;

    const rows = Array.from(empIdsSet).map((empId) => {
      const emp = employeeById.get(empId);
      const valMap = new Map<string, RatingValue>();
      for (const v of currentSnapshotValues) {
        if (v.employeeId === empId) valMap.set(v.metricId, v);
      }
      const prevMap = new Map<string, RatingValue>();
      for (const v of previousSnapshotValues) {
        if (v.employeeId === empId) prevMap.set(v.metricId, v);
      }
      const npsEntry = currentSnapshotNpsEntries.find(
        (n) => n.employeeId === empId
      );
      const prevNpsEntry = previousSnapshotNpsEntries.find(
        (n) => n.employeeId === empId
      );
      const npsComputed = computeNpsMetrics(npsEntry, settings.npsThresholds);

      const planTarget: ComputedEmployeePlanTarget | undefined =
        currentStoreEmployeeTargets.get(empId);
      const planSummary = computeSalesPlanSummary({
        totalPlanAmount:
          planTarget && planTarget.targetAmount > 0
            ? planTarget.targetAmount
            : null,
        categories: planCategories,
        categoryShares: currentStoreShares.shares,
        actualsByCategory: buildEmployeePlanActualsTotalMap(
          currentSnapshotPlanActuals,
          empId
        ),
      });

      const prevPlanTarget = previousStoreEmployeeTargets?.get(empId);
      const prevPlanSummary =
        previousSnapshot && prevShares
          ? computeSalesPlanSummary({
              totalPlanAmount:
                prevPlanTarget && prevPlanTarget.targetAmount > 0
                  ? prevPlanTarget.targetAmount
                  : null,
              categories: planCategories,
              categoryShares: prevShares.shares,
              actualsByCategory: buildEmployeePlanActualsTotalMap(
                previousSnapshotPlanActuals,
                empId
              ),
            })
          : undefined;

      return {
        employeeId: empId,
        displayName: emp?.displayName ?? "Працівник",
        positionName: emp?.positionName ?? null,
        isActive: emp?.isActive ?? true,
        values: valMap,
        prevValues: prevMap,
        npsEntry,
        prevNpsEntry,
        npsComputed,
        planTarget,
        planSummary,
        prevPlanSummary,
        hasAnyValue:
          valMap.size > 0 || npsComputed.hasAnyData || planSummary.hasAnyData,
      };
    });

    const getSortNumber = (
      row: (typeof rows)[number],
      key: string
    ): number | undefined => {
      if (key === "nps") return row.npsComputed.effectiveNpsPercent ?? undefined;
      if (key === "nps_loyalty")
        return row.npsComputed.effectiveLoyaltySharePercent ?? undefined;
      if (key === "nps_response")
        return row.npsComputed.effectiveResponseSharePercent ?? undefined;
      if (key === "plan")
        return row.planSummary.totalCompletionPercent ?? undefined;
      return row.values.get(key)?.actualValue;
    };

    return [...rows].sort((a, b) => {
      if (empSortMetricId === "name") {
        const cmp = a.displayName.localeCompare(b.displayName, "uk");
        return empSortDir === "asc" ? cmp : -cmp;
      }
      const valA = getSortNumber(a, empSortMetricId);
      const valB = getSortNumber(b, empSortMetricId);
      if (valA === undefined && valB === undefined) {
        return a.displayName.localeCompare(b.displayName, "uk");
      }
      if (valA === undefined) return 1;
      if (valB === undefined) return -1;
      const cmp = valA - valB;
      if (cmp !== 0) return empSortDir === "asc" ? cmp : -cmp;
      return a.displayName.localeCompare(b.displayName, "uk");
    });
  }, [
    storeEmployees,
    currentSnapshotValues,
    previousSnapshotValues,
    currentSnapshotNpsEntries,
    previousSnapshotNpsEntries,
    currentStoreAllocations,
    currentSnapshotPlanActuals,
    previousSnapshotPlanActuals,
    previousSnapshot,
    effectiveStoreId,
    storePlanByStoreMonth,
    planCategories,
    monthlyPlanShares,
    currentStoreShares,
    currentStoreEmployeeTargets,
    previousStoreEmployeeTargets,
    settings.npsThresholds,
    employeeById,
    empSortMetricId,
    empSortDir,
  ]);

  // Особисті показники та мотивації для поточного працівника (або адміна, який одночасно є працівником цього магазину)
  const hasOwnEmployeeInStore =
    effectiveStoreId !== "" &&
    ownStoreId !== null &&
    effectiveStoreId === ownStoreId &&
    employeeById.has(currentUserId);
  const showPersonalBlock = isEmployee || hasOwnEmployeeInStore;

  const ownEmployeeRow = React.useMemo(
    () => storeEmployeeRows.find((r) => r.employeeId === currentUserId) ?? null,
    [storeEmployeeRows, currentUserId]
  );

  const ownPersonalMotivations = React.useMemo(
    () => currentMotivations.filter((m) => m.employeeId === currentUserId),
    [currentMotivations, currentUserId]
  );

  const storeLevelMotivations = React.useMemo(
    () => currentMotivations.filter((m) => m.employeeId === null),
    [currentMotivations]
  );

  // Фільтр мотивацій (для admin / store)
  const [motStatusFilter, setMotStatusFilter] = React.useState<string>("all");
  const [motEmployeeFilter, setMotEmployeeFilter] =
    React.useState<string>("all");

  const filteredAllMotivations = React.useMemo(() => {
    return currentMotivations.filter((m) => {
      if (motStatusFilter !== "all" && m.status !== motStatusFilter) {
        return false;
      }
      if (motEmployeeFilter === "store" && m.employeeId !== null) {
        return false;
      }
      if (
        motEmployeeFilter !== "all" &&
        motEmployeeFilter !== "store" &&
        m.employeeId !== motEmployeeFilter
      ) {
        return false;
      }
      return true;
    });
  }, [currentMotivations, motStatusFilter, motEmployeeFilter]);

  /* ============================================================================
   * Огляд мережі (головний екран для admin; вкладка «Рейтинг мережі» для store/employee)
   * ============================================================================ */
  const [netStoreSortKey, setNetStoreSortKey] = React.useState<string>("overall");
  const [netStoreSortDir, setNetStoreSortDir] = React.useState<"asc" | "desc">(
    "desc"
  );
  const [netEmpSortKey, setNetEmpSortKey] = React.useState<string>("nps");
  const [netEmpSortDir, setNetEmpSortDir] = React.useState<"asc" | "desc">(
    "desc"
  );
  const [selectedNetworkSliceDateState, setSelectedNetworkSliceDateState] =
    React.useState<string>("");
  const [networkRegionFilter, setNetworkRegionFilter] =
    React.useState<string>("all");
  const [networkOnlyConnected, setNetworkOnlyConnected] = React.useState(false);

  const activePlanRootCategories = React.useMemo(
    () => getActivePlanRootCategories(planCategories),
    [planCategories]
  );

  const networkCanonicalSnapshotByStore = React.useMemo(() => {
    if (isAdmin) {
      return effectiveAdminSlice?.snapshotsByStoreId ?? new Map<string, RatingSnapshot>();
    }
    const byStore = new Map<string, RatingSnapshot[]>();
    for (const snap of snapshots) {
      if (snap.periodMonth !== effectiveMonth) continue;
      const arr = byStore.get(snap.storeId) ?? [];
      arr.push(snap);
      byStore.set(snap.storeId, arr);
    }
    const result = new Map<string, RatingSnapshot>();
    for (const [storeId, list] of byStore.entries()) {
      const picked = pickDefaultSnapshotForMonth(list);
      if (picked) result.set(storeId, picked);
    }
    return result;
  }, [isAdmin, effectiveAdminSlice, snapshots, effectiveMonth]);

  // Імпортовані мережеві звіти NPS + ПЛ за обраний місяць
  const networkMonthEntries = React.useMemo(
    () => networkNpsEntries.filter((e) => e.periodMonth === effectiveMonth),
    [networkNpsEntries, effectiveMonth]
  );

  const networkSliceDatesMeta = React.useMemo(() => {
    const byDate = new Map<
      string,
      { snapshotDate: string; label: string; isMonthlySummary: boolean }
    >();
    for (const entry of networkMonthEntries) {
      const prev = byDate.get(entry.snapshotDate);
      if (!prev) {
        byDate.set(entry.snapshotDate, {
          snapshotDate: entry.snapshotDate,
          label: entry.label || formatDateUk(entry.snapshotDate) || entry.snapshotDate,
          isMonthlySummary: entry.isMonthlySummary,
        });
      } else if (entry.isMonthlySummary && !prev.isMonthlySummary) {
        prev.isMonthlySummary = true;
      }
    }
    return Array.from(byDate.values()).sort((a, b) =>
      b.snapshotDate.localeCompare(a.snapshotDate)
    );
  }, [networkMonthEntries]);

  const effectiveNetworkSliceDate = React.useMemo(() => {
    if (isAdmin) {
      return effectiveAdminSlice?.snapshotDate ?? null;
    }
    if (
      selectedNetworkSliceDateState &&
      networkSliceDatesMeta.some(
        (d) => d.snapshotDate === selectedNetworkSliceDateState
      )
    ) {
      return selectedNetworkSliceDateState;
    }
    return pickCanonicalNetworkSliceDate(networkMonthEntries);
  }, [
    isAdmin,
    effectiveAdminSlice,
    selectedNetworkSliceDateState,
    networkSliceDatesMeta,
    networkMonthEntries,
  ]);

  const activeNetworkSliceMeta = React.useMemo(
    () =>
      networkSliceDatesMeta.find(
        (d) => d.snapshotDate === effectiveNetworkSliceDate
      ) ?? null,
    [networkSliceDatesMeta, effectiveNetworkSliceDate]
  );

  const activeNetworkSliceEntries = React.useMemo(
    () =>
      effectiveNetworkSliceDate
        ? networkMonthEntries
            .filter((e) => e.snapshotDate === effectiveNetworkSliceDate)
            .sort((a, b) => a.sortOrder - b.sortOrder)
        : [],
    [networkMonthEntries, effectiveNetworkSliceDate]
  );

  const networkTotalBenchmark = React.useMemo(() => {
    const entry = activeNetworkSliceEntries.find(
      (e) => e.rowKind === "network"
    );
    if (!entry) return null;
    return {
      entry,
      computed: computeNpsMetrics(entry, settings.npsThresholds),
    };
  }, [activeNetworkSliceEntries, settings.npsThresholds]);

  const networkRegionBenchmarks = React.useMemo(() => {
    const storeCountsByRegion = new Map<string, number>();
    for (const entry of activeNetworkSliceEntries) {
      if (entry.rowKind === "store" && entry.regionName) {
        storeCountsByRegion.set(
          entry.regionName,
          (storeCountsByRegion.get(entry.regionName) ?? 0) + 1
        );
      }
    }
    return activeNetworkSliceEntries
      .filter((e) => e.rowKind === "region")
      .map((entry) => ({
        entry,
        storeCount: storeCountsByRegion.get(entry.storeName) ?? 0,
        computed: computeNpsMetrics(entry, settings.npsThresholds),
      }));
  }, [activeNetworkSliceEntries, settings.npsThresholds]);

  const effectiveRegionFilter = React.useMemo(() => {
    if (networkRegionFilter === "all") return "all";
    const exists = networkRegionBenchmarks.some(
      (r) => r.entry.storeName === networkRegionFilter
    );
    return exists ? networkRegionFilter : "all";
  }, [networkRegionFilter, networkRegionBenchmarks]);

  const networkImportedStoreRows = React.useMemo(
    () => activeNetworkSliceEntries.filter((e) => e.rowKind === "store"),
    [activeNetworkSliceEntries]
  );

  // Місце поточного обраного магазину в рейтингу мережі за NPS (для компактного бейджа на вкладці «Магазин»)
  const selectedStoreNetworkRank = React.useMemo(() => {
    if (
      !canSeeNetworkTab ||
      !selectedStore ||
      networkImportedStoreRows.length === 0
    ) {
      return null;
    }
    const ranked = [...networkImportedStoreRows]
      .map((entry) => ({
        entry,
        computed: computeNpsMetrics(entry, settings.npsThresholds),
      }))
      .sort((a, b) => {
        const npsA = a.computed.effectiveNpsPercent ?? -999;
        const npsB = b.computed.effectiveNpsPercent ?? -999;
        if (npsB !== npsA) return npsB - npsA;
        const respA = a.computed.effectiveResponseSharePercent ?? -999;
        const respB = b.computed.effectiveResponseSharePercent ?? -999;
        return respB - respA;
      });
    const idx = ranked.findIndex((r) => r.entry.storeId === selectedStore.id);
    if (idx < 0) return null;
    return {
      rank: idx + 1,
      total: ranked.length,
      regionName: ranked[idx].entry.regionName,
    };
  }, [
    canSeeNetworkTab,
    selectedStore,
    networkImportedStoreRows,
    settings.npsThresholds,
  ]);

  const networkStoreRows = React.useMemo(() => {
    type UnifiedNetworkStoreRow = {
      rowKey: string;
      storeId: string | null;
      storeName: string;
      linkedStoreName: string | null;
      regionName: string;
      subtitle: string;
      values: Map<string, RatingValue>;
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
      planSummary: ComputedSalesPlanSummary | null;
      overallRating: ComputedOverallStoreRating;
    };

    const computeStorePlanForRow = (
      storeId: string | null,
      linkedSnap?: RatingSnapshot
    ): ComputedSalesPlanSummary | null => {
      if (!storeId) return null;
      const storePlan = storePlanByStoreMonth.get(
        `${storeId}::${effectiveMonth}`
      );
      const resolvedShares = resolveStoreCategoryShares(
        planCategories,
        storePlan,
        monthlyPlanShares,
        effectiveMonth
      );
      const snapActuals = linkedSnap
        ? (planActualsBySnapshot.get(linkedSnap.id) ?? [])
        : [];
      const resolvedStoreActuals = resolveStorePlanActualsByCategory(
        snapActuals,
        planCategories
      );
      const summary = computeSalesPlanSummary({
        totalPlanAmount: storePlan?.totalPlanAmount ?? null,
        categories: planCategories,
        categoryShares: resolvedShares.shares,
        actualsByCategory: resolvedStoreActuals.totalByCategory,
      });
      return summary.hasAnyData ? summary : null;
    };

    const rows: UnifiedNetworkStoreRow[] = [];
    const coveredRegisteredStoreIds = new Set<string>();

    // 1. Усі магазини з імпортованого мережевого звіту (29 магазинів)
    for (const netEntry of networkImportedStoreRows) {
      if (
        effectiveRegionFilter !== "all" &&
        netEntry.regionName !== effectiveRegionFilter
      ) {
        continue;
      }

      const linkedSnap = netEntry.storeId
        ? networkCanonicalSnapshotByStore.get(netEntry.storeId)
        : undefined;
      if (netEntry.storeId) {
        coveredRegisteredStoreIds.add(netEntry.storeId);
      }

      const valMap = new Map<string, RatingValue>();
      if (linkedSnap) {
        for (const v of valuesBySnapshot.get(linkedSnap.id) ?? []) {
          if (v.employeeId === null) valMap.set(v.metricId, v);
        }
      }

      const linkedStoreName = netEntry.storeId
        ? (storeById.get(netEntry.storeId)?.storeName ?? null)
        : null;

      const npsComputed = computeNpsMetrics(netEntry, settings.npsThresholds);
      const planSummary = computeStorePlanForRow(netEntry.storeId, linkedSnap);
      const overallRating = computeOverallStoreRating({
        planSummary,
        planRootCategories: activePlanRootCategories,
        npsComputed,
        npsThresholds: settings.npsThresholds,
        config: settings.overallRatingConfig,
      });

      rows.push({
        rowKey: netEntry.canonicalKey,
        storeId: netEntry.storeId,
        storeName: netEntry.storeName,
        linkedStoreName,
        regionName: netEntry.regionName,
        subtitle: linkedSnap
          ? `${linkedSnap.label} · ${formatDateUk(linkedSnap.snapshotDate)}`
          : `${netEntry.label || "Звіт мережі"} · ${formatDateUk(netEntry.snapshotDate)}`,
        values: valMap,
        npsData: netEntry,
        npsComputed,
        planSummary,
        overallRating,
      });
    }

    // 2. Підключені магазини зі зрізами за цей місяць, яких ще немає в імпортованому мережевому звіті
    if (effectiveRegionFilter === "all") {
      for (const [storeId, snap] of networkCanonicalSnapshotByStore.entries()) {
        if (coveredRegisteredStoreIds.has(storeId)) continue;
        const snapVals = valuesBySnapshot.get(snap.id) ?? [];
        const valMap = new Map<string, RatingValue>();
        for (const v of snapVals) {
          if (v.employeeId === null) valMap.set(v.metricId, v);
        }
        const npsEntry =
          (npsBySnapshot.get(snap.id) ?? []).find(
            (n) => n.employeeId === null
          ) ?? null;

        const npsComputed = computeNpsMetrics(npsEntry, settings.npsThresholds);
        const planSummary = computeStorePlanForRow(storeId, snap);
        const overallRating = computeOverallStoreRating({
          planSummary,
          planRootCategories: activePlanRootCategories,
          npsComputed,
          npsThresholds: settings.npsThresholds,
          config: settings.overallRatingConfig,
        });

        rows.push({
          rowKey: `registered:${storeId}`,
          storeId,
          storeName: storeById.get(storeId)?.storeName ?? "Магазин",
          linkedStoreName: storeById.get(storeId)?.storeName ?? null,
          regionName: "",
          subtitle: `${snap.label} · ${formatDateUk(snap.snapshotDate)}`,
          values: valMap,
          npsData: npsEntry,
          npsComputed,
          planSummary,
          overallRating,
        });
      }
    }

    const getSortNumber = (
      row: UnifiedNetworkStoreRow,
      key: string
    ): number | undefined => {
      if (key === "overall") return row.overallRating.score ?? undefined;
      if (key === "nps") return row.npsComputed.effectiveNpsPercent ?? undefined;
      if (key === "nps_loyalty")
        return row.npsComputed.effectiveLoyaltySharePercent ?? undefined;
      if (key === "nps_response")
        return row.npsComputed.effectiveResponseSharePercent ?? undefined;
      if (key === "plan")
        return row.planSummary?.totalCompletionPercent ?? undefined;
      if (key.startsWith("plan_cat:")) {
        const catId = key.slice("plan_cat:".length);
        return (
          row.planSummary?.categories.find((c) => c.categoryId === catId)
            ?.completionPercent ?? undefined
        );
      }
      return row.values.get(key)?.actualValue;
    };

    return rows.sort((a, b) => {
      if (netStoreSortKey === "name") {
        const cmp = a.storeName.localeCompare(b.storeName, "uk");
        return netStoreSortDir === "asc" ? cmp : -cmp;
      }
      const valA = getSortNumber(a, netStoreSortKey);
      const valB = getSortNumber(b, netStoreSortKey);
      if (valA === undefined && valB === undefined) {
        const npsA = a.npsComputed.effectiveNpsPercent;
        const npsB = b.npsComputed.effectiveNpsPercent;
        if (npsA !== null && npsB !== null && npsA !== npsB) {
          return npsB - npsA;
        }
        return a.storeName.localeCompare(b.storeName, "uk");
      }
      if (valA === undefined) return 1;
      if (valB === undefined) return -1;
      const cmp = valA - valB;
      if (cmp !== 0) return netStoreSortDir === "asc" ? cmp : -cmp;
      return a.storeName.localeCompare(b.storeName, "uk");
    });
  }, [
    networkImportedStoreRows,
    effectiveRegionFilter,
    networkCanonicalSnapshotByStore,
    valuesBySnapshot,
    npsBySnapshot,
    storePlanByStoreMonth,
    effectiveMonth,
    planCategories,
    activePlanRootCategories,
    monthlyPlanShares,
    planActualsBySnapshot,
    settings.npsThresholds,
    settings.overallRatingConfig,
    storeById,
    netStoreSortKey,
    netStoreSortDir,
  ]);

  const connectedNetworkRowsCount = React.useMemo(
    () => networkStoreRows.filter((r) => r.storeId !== null).length,
    [networkStoreRows]
  );

  const visibleNetworkStoreRows = React.useMemo(
    () =>
      networkOnlyConnected
        ? networkStoreRows.filter((r) => r.storeId !== null)
        : networkStoreRows,
    [networkOnlyConnected, networkStoreRows]
  );

  // Зведений підсумок виконання плану по підключених магазинах за поточний зріз
  const networkPlanSummary = React.useMemo(() => {
    const activeCats = getActivePlanRootCategories(planCategories);

    let totalPlan = 0;
    let totalActual = 0;
    let storesWithPlan = 0;
    let storesWithActual = 0;

    const catAgg = new Map<
      string,
      { name: string; plan: number; actual: number; hasActual: boolean }
    >();
    for (const c of activeCats) {
      catAgg.set(c.id, { name: c.name, plan: 0, actual: 0, hasActual: false });
    }

    const storeBreakdown: Array<{
      storeId: string;
      storeName: string;
      totalPlan: number | null;
      totalActual: number | null;
      percent: number | null;
      tone: ReturnType<typeof getPlanCompletionTone>;
      hasSnapshot: boolean;
    }> = [];

    for (const st of stores) {
      const sp = storePlanByStoreMonth.get(`${st.id}::${effectiveMonth}`);
      const snap = networkCanonicalSnapshotByStore.get(st.id);
      const snapActuals = snap ? (planActualsBySnapshot.get(snap.id) ?? []) : [];
      const resolvedShares = resolveStoreCategoryShares(
        planCategories,
        sp,
        monthlyPlanShares,
        effectiveMonth
      );
      const resolvedStoreActuals = resolveStorePlanActualsByCategory(
        snapActuals,
        planCategories
      );
      const summary = computeSalesPlanSummary({
        totalPlanAmount: sp?.totalPlanAmount ?? null,
        categories: planCategories,
        categoryShares: resolvedShares.shares,
        actualsByCategory: resolvedStoreActuals.totalByCategory,
      });

      storeBreakdown.push({
        storeId: st.id,
        storeName: st.storeName,
        totalPlan: summary.totalPlanAmount,
        totalActual: summary.totalActualAmount,
        percent: summary.totalCompletionPercent,
        tone: summary.tone,
        hasSnapshot: Boolean(snap),
      });

      if (summary.hasPlan && summary.totalPlanAmount !== null) {
        totalPlan += summary.totalPlanAmount;
        storesWithPlan += 1;
      }
      if (summary.hasActuals && summary.totalActualAmount !== null) {
        totalActual += summary.totalActualAmount;
        storesWithActual += 1;
      }
      for (const item of summary.categories) {
        const entry = catAgg.get(item.categoryId);
        if (!entry) continue;
        if (item.planAmount !== null) entry.plan += item.planAmount;
        if (item.actualAmount !== null) {
          entry.actual += item.actualAmount;
          entry.hasActual = true;
        }
      }
    }

    const hasAny = storesWithPlan > 0 || storesWithActual > 0;
    const completionPercent =
      totalPlan > 0 && storesWithActual > 0
        ? Math.round((totalActual / totalPlan) * 10000) / 100
        : null;

    return {
      hasAny,
      totalPlan: storesWithPlan > 0 ? Math.round(totalPlan) : null,
      totalActual: storesWithActual > 0 ? Math.round(totalActual) : null,
      completionPercent,
      tone: getPlanCompletionTone(completionPercent),
      storesWithPlan,
      totalConnectedStores: stores.length,
      storeBreakdown,
      categories: activeCats.map((cat) => {
        const a = catAgg.get(cat.id)!;
        const pct =
          a.plan > 0 && a.hasActual
            ? Math.round((a.actual / a.plan) * 10000) / 100
            : null;
        return {
          categoryId: cat.id,
          name: cat.name,
          plan: a.plan > 0 ? Math.round(a.plan) : null,
          actual: a.hasActual ? Math.round(a.actual) : null,
          percent: pct,
          tone: getPlanCompletionTone(pct),
        };
      }),
    };
  }, [
    stores,
    planCategories,
    monthlyPlanShares,
    storePlanByStoreMonth,
    effectiveMonth,
    networkCanonicalSnapshotByStore,
    planActualsBySnapshot,
  ]);

  // Зведені додаткові KPI по підключених магазинах (для згортаного блоку «Інші показники (KPI) мережі»)
  const networkKpiSummary = React.useMemo(() => {
    return storeMetrics.map((metric) => {
      const entries: Array<{
        storeId: string;
        storeName: string;
        actualValue: number;
        targetValue: number | null;
      }> = [];

      for (const st of stores) {
        const snap = networkCanonicalSnapshotByStore.get(st.id);
        if (!snap) continue;
        const val = (valuesBySnapshot.get(snap.id) ?? []).find(
          (v) => v.employeeId === null && v.metricId === metric.id
        );
        if (!val) continue;
        entries.push({
          storeId: st.id,
          storeName: st.storeName,
          actualValue: val.actualValue,
          targetValue: val.targetValue,
        });
      }

      const isAverageMetric =
        metric.unit.trim() === "%" ||
        /середн|avg|бали|бал|рейтинг|індекс|частк|конверс/i.test(metric.name);

      if (entries.length === 0) {
        return {
          metric,
          isAverageMetric,
          storesCount: 0,
          headlineValue: null as number | null,
          secondaryAverage: null as number | null,
          targetValue: null as number | null,
          completionPercent: null as number | null,
          leader: null as { storeName: string; value: number } | null,
        };
      }

      const sumActual = entries.reduce((acc, e) => acc + e.actualValue, 0);
      const avgActual = Math.round((sumActual / entries.length) * 100) / 100;
      const headlineValue = isAverageMetric
        ? avgActual
        : Math.round(sumActual * 100) / 100;

      const withTarget = entries.filter(
        (e): e is typeof e & { targetValue: number } =>
          e.targetValue !== null && Number.isFinite(e.targetValue)
      );
      const targetValue =
        metric.hasTarget && withTarget.length > 0
          ? isAverageMetric
            ? Math.round(
                (withTarget.reduce((acc, e) => acc + e.targetValue, 0) /
                  withTarget.length) *
                  100
              ) / 100
            : Math.round(
                withTarget.reduce((acc, e) => acc + e.targetValue, 0) * 100
              ) / 100
          : null;

      const completionPercent =
        targetValue !== null
          ? calculateTargetCompletionPercent(
              headlineValue,
              targetValue,
              metric.higherIsBetter
            )
          : null;

      const sorted = [...entries].sort((a, b) =>
        metric.higherIsBetter
          ? b.actualValue - a.actualValue
          : a.actualValue - b.actualValue
      );
      const top = sorted[0];

      return {
        metric,
        isAverageMetric,
        storesCount: entries.length,
        headlineValue,
        secondaryAverage: isAverageMetric ? null : avgActual,
        targetValue,
        completionPercent,
        leader: top
          ? { storeName: top.storeName, value: top.actualValue }
          : null,
      };
    });
  }, [storeMetrics, stores, networkCanonicalSnapshotByStore, valuesBySnapshot]);

  const networkEmployeeRows = React.useMemo(() => {
    const rows: Array<{
      employeeId: string;
      displayName: string;
      positionName: string | null;
      storeId: string;
      storeName: string;
      values: Map<string, RatingValue>;
      npsEntry?: RatingNpsEntry;
      npsComputed: ReturnType<typeof computeNpsMetrics>;
      planSummary: ComputedSalesPlanSummary;
    }> = [];

    for (const [storeId, snap] of networkCanonicalSnapshotByStore.entries()) {
      const snapVals = valuesBySnapshot.get(snap.id) ?? [];
      const snapNps = npsBySnapshot.get(snap.id) ?? [];
      const snapPlanActuals = planActualsBySnapshot.get(snap.id) ?? [];
      const sp = storePlanByStoreMonth.get(`${storeId}::${effectiveMonth}`);
      const resolvedShares = resolveStoreCategoryShares(
        planCategories,
        sp,
        monthlyPlanShares,
        effectiveMonth
      );
      const storeAllocs =
        allocationsByStoreMonth.get(`${storeId}::${effectiveMonth}`) ?? [];
      const storeEmpIds = employees
        .filter((e) => e.storeId === storeId)
        .map((e) => e.id);
      const empTargets = computeEmployeePlanTargets({
        storeTotalPlan: sp?.totalPlanAmount ?? 0,
        employeeIds: storeEmpIds,
        allocations: storeAllocs,
        defaultRateByEmployeeId: employeeDefaultRateMap,
      });

      const byEmp = new Map<string, Map<string, RatingValue>>();
      for (const v of snapVals) {
        if (!v.employeeId) continue;
        const m = byEmp.get(v.employeeId) ?? new Map<string, RatingValue>();
        m.set(v.metricId, v);
        byEmp.set(v.employeeId, m);
      }

      const empIds = new Set<string>(byEmp.keys());
      for (const n of snapNps) {
        if (n.employeeId) empIds.add(n.employeeId);
      }
      for (const act of snapPlanActuals) {
        if (act.employeeId) empIds.add(act.employeeId);
      }
      for (const [empId, target] of empTargets.entries()) {
        if (target.targetAmount > 0) empIds.add(empId);
      }

      for (const empId of empIds) {
        const emp = employeeById.get(empId);
        const npsEntry = snapNps.find((n) => n.employeeId === empId);
        const target = empTargets.get(empId);
        const planSummary = computeSalesPlanSummary({
          totalPlanAmount:
            target && target.targetAmount > 0 ? target.targetAmount : null,
          categories: planCategories,
          categoryShares: resolvedShares.shares,
          actualsByCategory: buildEmployeePlanActualsTotalMap(
            snapPlanActuals,
            empId
          ),
        });
        rows.push({
          employeeId: empId,
          displayName: emp?.displayName ?? "Працівник",
          positionName: emp?.positionName ?? null,
          storeId,
          storeName: storeById.get(storeId)?.storeName ?? "Магазин",
          values: byEmp.get(empId) ?? new Map<string, RatingValue>(),
          npsEntry,
          npsComputed: computeNpsMetrics(npsEntry, settings.npsThresholds),
          planSummary,
        });
      }
    }

    const getSortNumber = (
      row: (typeof rows)[number],
      key: string
    ): number | undefined => {
      if (key === "nps") return row.npsComputed.effectiveNpsPercent ?? undefined;
      if (key === "nps_loyalty")
        return row.npsComputed.effectiveLoyaltySharePercent ?? undefined;
      if (key === "nps_response")
        return row.npsComputed.effectiveResponseSharePercent ?? undefined;
      if (key === "plan")
        return row.planSummary.totalCompletionPercent ?? undefined;
      return row.values.get(key)?.actualValue;
    };

    return rows.sort((a, b) => {
      if (netEmpSortKey === "name") {
        const cmp = a.displayName.localeCompare(b.displayName, "uk");
        return netEmpSortDir === "asc" ? cmp : -cmp;
      }
      const valA = getSortNumber(a, netEmpSortKey);
      const valB = getSortNumber(b, netEmpSortKey);
      if (valA === undefined && valB === undefined) {
        return a.displayName.localeCompare(b.displayName, "uk");
      }
      if (valA === undefined) return 1;
      if (valB === undefined) return -1;
      const cmp = valA - valB;
      if (cmp !== 0) return netEmpSortDir === "asc" ? cmp : -cmp;
      return a.displayName.localeCompare(b.displayName, "uk");
    });
  }, [
    networkCanonicalSnapshotByStore,
    valuesBySnapshot,
    npsBySnapshot,
    planActualsBySnapshot,
    storePlanByStoreMonth,
    allocationsByStoreMonth,
    effectiveMonth,
    planCategories,
    monthlyPlanShares,
    employees,
    employeeDefaultRateMap,
    settings.npsThresholds,
    employeeById,
    storeById,
    netEmpSortKey,
    netEmpSortDir,
  ]);

  /* ============================================================================
   * Інтерактивні стани (згортання секцій, feedback, видимість, видалення мотивації)
   * ============================================================================ */
  const sections = useCollapsibleSectionsState(DEFAULT_SECTION_OPEN_STATE);
  const anyNetworkSectionOpen = NETWORK_SECTION_KEYS.some((k) =>
    sections.isOpen(k)
  );
  const anyStoreSectionOpen = STORE_SECTION_KEYS.some((k) =>
    sections.isOpen(k)
  );
  // Для працівника: якщо адмін дозволив видимість колег — за замовчуванням показуємо повну таблицю магазину (з опцією перемкнути на «Лише я»)
  const showEmployeeStoreTable = sections.isOpen("emp_show_store_table_v2");
  const effectiveShowColleagues = isEmployee
    ? canSeeStoreColleagues && showEmployeeStoreTable
    : canSeeStoreColleagues;

  const [feedback, setFeedback] = React.useState<RatingsActionState | null>(
    null
  );
  const allowPdfExport = canGeneratePdf(currentUserRole);
  const [pdfPayload, setPdfPayload] = React.useState<RatingsPdfPayload | null>(
    null
  );
  const [isExportingExcel, setIsExportingExcel] = React.useState(false);

  const motivationEntriesRecord = React.useMemo(
    () => Object.fromEntries(motivationEntriesByBoardId.entries()),
    [motivationEntriesByBoardId]
  );

  const activeSliceLabel = React.useMemo(() => {
    if (effectiveSnapshot) {
      return `${effectiveSnapshot.label} (${formatDateUk(effectiveSnapshot.snapshotDate)})`;
    }
    if (effectiveAdminSlice) {
      return `${effectiveAdminSlice.label} (${formatDateUk(effectiveAdminSlice.snapshotDate)})`;
    }
    if (activeNetworkSliceMeta) {
      return `${activeNetworkSliceMeta.label} (${formatDateUk(activeNetworkSliceMeta.snapshotDate)})`;
    }
    return formatPeriodMonthUk(effectiveMonth);
  }, [
    effectiveSnapshot,
    effectiveAdminSlice,
    activeNetworkSliceMeta,
    effectiveMonth,
  ]);

  const handleExportStorePlanExcel = async () => {
    if (!allowPdfExport || !selectedStore || !storeSalesDashboard || isExportingExcel) {
      return;
    }
    setIsExportingExcel(true);
    try {
      await downloadStoreSalesPlanExcel({
        storeName: selectedStore.storeName,
        snapshotLabel: effectiveSnapshot?.label,
        dashboard: storeSalesDashboard,
        salaryConfig: settings.salaryConfig,
      });
    } catch (err) {
      setFeedback({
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

  const handleOpenStoreNpsPdf = () => {
    if (!allowPdfExport || !selectedStore) return;
    const empNpsRows = storeEmployeeRows.map((row) => ({
      displayName: row.displayName,
      positionName: row.positionName,
      entry: row.npsEntry,
      computed: row.npsComputed,
    }));
    setPdfPayload({
      kind: "store_nps",
      storeName: selectedStore.storeName,
      periodMonth: effectiveMonth,
      sliceLabel: activeSliceLabel,
      thresholds: settings.npsThresholds,
      storeEntry: storeNpsEntry,
      storeComputed: storeNpsComputed,
      employeeRows: empNpsRows,
    });
  };

  const handleOpenStorePlanPdf = () => {
    if (!allowPdfExport || !selectedStore || !storeSalesDashboard) return;
    setPdfPayload({
      kind: "store_plan",
      storeName: selectedStore.storeName,
      periodMonth: effectiveMonth,
      sliceLabel: activeSliceLabel,
      dashboard: storeSalesDashboard,
      planNotes: currentStorePlan?.notes,
    });
  };

  const handleOpenStoreKpiPdf = () => {
    if (!allowPdfExport || !selectedStore) return;
    const storeKpis = storeMetrics.map((metric) => {
      const val = storeValueMap.get(metric.id);
      const prevVal = prevStoreValueMap.get(metric.id);
      const completionPercent =
        val && metric.hasTarget && val.targetValue !== null
          ? calculateTargetCompletionPercent(
              val.actualValue,
              val.targetValue,
              metric.higherIsBetter
            )
          : null;
      const delta =
        val && prevVal ? val.actualValue - prevVal.actualValue : null;
      return {
        metric,
        actualValue: val ? val.actualValue : null,
        targetValue: val ? val.targetValue : null,
        completionPercent,
        deltaText:
          delta !== null && Math.abs(delta) > 1e-9
            ? formatRatingDelta(delta, metric.unit)
            : null,
      };
    });
    const empRowsForKpi = storeEmployeeRows.map((row) => {
      const kpiByMetricId: Record<string, number | null> = {};
      for (const m of employeeMetrics) {
        kpiByMetricId[m.id] = row.values.get(m.id)?.actualValue ?? null;
      }
      return { displayName: row.displayName, kpiByMetricId };
    });
    setPdfPayload({
      kind: "store_kpi",
      storeName: selectedStore.storeName,
      periodMonth: effectiveMonth,
      sliceLabel: activeSliceLabel,
      storeKpis,
      employeeMetrics,
      employeeRows: empRowsForKpi,
    });
  };

  const handleOpenStoreEmployeesPdf = () => {
    if (!allowPdfExport || !selectedStore) return;
    const sortLabel =
      empSortMetricId === "nps"
        ? "NPS %"
        : empSortMetricId === "nps_loyalty"
          ? "Доля ПЛ %"
          : empSortMetricId === "nps_response"
            ? "Проникнення %"
            : empSortMetricId === "plan"
              ? "План %"
              : empSortMetricId === "name"
                ? "За алфавітом"
                : (employeeMetrics.find((m) => m.id === empSortMetricId)?.name ??
                  "Показник");
    setPdfPayload({
      kind: "store_employees",
      storeName: selectedStore.storeName,
      periodMonth: effectiveMonth,
      sliceLabel: activeSliceLabel,
      sortLabel,
      employeeMetrics,
      rows: storeEmployeeRows.map((row) => {
        const kpiByMetricId: Record<string, number | null> = {};
        for (const m of employeeMetrics) {
          kpiByMetricId[m.id] = row.values.get(m.id)?.actualValue ?? null;
        }
        return {
          displayName: row.displayName,
          positionName: row.positionName,
          planPercent: row.planSummary.totalCompletionPercent,
          planTone: row.planSummary.tone,
          npsComputed: row.npsComputed,
          kpiByMetricId,
        };
      }),
    });
  };

  const handleOpenStoreMotivationsPdf = () => {
    if (!allowPdfExport || !selectedStore) return;
    const storePrograms = motivationPrograms.filter(
      (p) =>
        p.isActive &&
        p.periodMonth === effectiveMonth &&
        (p.scope === "network" || p.storeId === selectedStore.id)
    );
    setPdfPayload({
      kind: "store_motivations",
      storeName: selectedStore.storeName,
      storeId: selectedStore.id,
      periodMonth: effectiveMonth,
      sliceLabel: activeSliceLabel,
      programs: storePrograms,
      logs: motivationProgramLogs,
      boards: activeMotivationBoards,
      entriesByBoardId: motivationEntriesRecord,
      legacyMotivations: filteredAllMotivations,
      stores,
      employees,
      planCategories,
      salaryTaxPercent: settings.salaryConfig.taxPercent,
      storeDashboard: storeSalesDashboard,
      storeNpsEntry,
      storeEmployeeNpsEntries: currentSnapshotNpsEntries.filter(
        (n) => n.employeeId !== null
      ),
      npsThresholds: settings.npsThresholds,
    });
  };

  const handleOpenNetworkNpsPdf = () => {
    if (!allowPdfExport) return;
    const rankedStores = [...networkImportedStoreRows]
      .map((entry) => ({
        entry,
        computed: computeNpsMetrics(entry, settings.npsThresholds),
      }))
      .sort((a, b) => {
        const npsA = a.computed.effectiveNpsPercent ?? -999;
        const npsB = b.computed.effectiveNpsPercent ?? -999;
        if (npsB !== npsA) return npsB - npsA;
        return a.entry.storeName.localeCompare(b.entry.storeName, "uk");
      });
    setPdfPayload({
      kind: "network_nps",
      periodMonth: effectiveMonth,
      sliceLabel: activeSliceLabel,
      thresholds: settings.npsThresholds,
      totalRow: networkTotalBenchmark,
      regionRows: networkRegionBenchmarks.map((r) => ({
        entry: r.entry,
        computed: r.computed,
      })),
      storeRows: rankedStores,
    });
  };

  const handleOpenNetworkPlanPdf = () => {
    if (!allowPdfExport) return;
    const storeRows = networkStoreRows
      .filter((r) => r.storeId !== null && r.planSummary !== null)
      .map((r) => ({
        storeName: r.linkedStoreName || r.storeName,
        regionName: r.regionName || null,
        totalPlan: r.planSummary?.totalPlanAmount ?? null,
        totalActual: r.planSummary?.totalActualAmount ?? null,
        totalPercent: r.planSummary?.totalCompletionPercent ?? null,
        totalTone: r.planSummary?.tone ?? getPlanCompletionTone(null),
        categories: (r.planSummary?.categories ?? []).map((c) => ({
          categoryId: c.categoryId,
          name: c.name,
          plan: c.planAmount,
          actual: c.actualAmount,
          percent: c.completionPercent,
          tone: c.tone,
        })),
      }));
    setPdfPayload({
      kind: "network_plan",
      periodMonth: effectiveMonth,
      sliceLabel: activeSliceLabel,
      sharesLabel: activeMonthSharesLabel || null,
      totalPlan: networkPlanSummary.totalPlan ?? 0,
      totalActual: networkPlanSummary.totalActual,
      totalPercent: networkPlanSummary.completionPercent,
      totalTone: networkPlanSummary.tone,
      storesWithPlan: networkPlanSummary.storesWithPlan,
      totalConnectedStores: networkPlanSummary.totalConnectedStores,
      categorySummaries: networkPlanSummary.categories.map((c) => ({
        categoryId: c.categoryId,
        name: c.name,
        sharePercent: activeMonthNetworkShares.shares[c.categoryId] ?? 0,
        plan: c.plan ?? 0,
        actual: c.actual,
        percent: c.percent,
        tone: c.tone,
      })),
      storeRows,
    });
  };

  const handleOpenNetworkKpiPdf = () => {
    if (!allowPdfExport) return;
    const storeMatrix = stores.map((st) => {
      const snap = networkCanonicalSnapshotByStore.get(st.id);
      const vals = snap ? (valuesBySnapshot.get(snap.id) ?? []) : [];
      const valuesByMetricId: Record<string, number | null> = {};
      for (const m of storeMetrics) {
        const found = vals.find((v) => v.employeeId === null && v.metricId === m.id);
        valuesByMetricId[m.id] = found ? found.actualValue : null;
      }
      return { storeName: st.storeName, valuesByMetricId };
    });
    setPdfPayload({
      kind: "network_kpi",
      periodMonth: effectiveMonth,
      sliceLabel: activeSliceLabel,
      items: networkKpiSummary.map((item) => ({
        ...item,
        totalStores: stores.length,
      })),
      storeMatrix,
    });
  };

  const handleOpenNetworkStoresPdf = () => {
    if (!allowPdfExport) return;
    const filterParts: string[] = [
      networkOnlyConnected
        ? `Підключені (${visibleNetworkStoreRows.length})`
        : `Усі (${visibleNetworkStoreRows.length})`,
    ];
    if (effectiveRegionFilter !== "all") {
      filterParts.push(effectiveRegionFilter);
    }
    const sortLabel =
      netStoreSortKey === "overall"
        ? "Загальний рейтинг"
        : netStoreSortKey === "plan"
          ? "План (Оборот)"
          : netStoreSortKey === "nps"
            ? "NPS %"
            : netStoreSortKey === "nps_loyalty"
              ? "Доля ПЛ %"
              : netStoreSortKey === "nps_response"
                ? "Проникнення %"
                : netStoreSortKey === "name"
                  ? "Назва"
                  : netStoreSortKey.startsWith("plan_cat:")
                    ? (activePlanRootCategories.find(
                        (c) => c.id === netStoreSortKey.slice(9)
                      )?.name ?? "Категорія плану")
                    : (storeMetrics.find((m) => m.id === netStoreSortKey)?.name ??
                      "KPI");
    setPdfPayload({
      kind: "network_stores",
      periodMonth: effectiveMonth,
      sliceLabel: activeSliceLabel,
      filterLabel: filterParts.join(" · "),
      sortLabel,
      planCategories: activePlanRootCategories,
      storeMetrics,
      rows: visibleNetworkStoreRows.map((r) => {
        const kpiByMetricId: Record<string, number | null> = {};
        for (const m of storeMetrics) {
          kpiByMetricId[m.id] = r.values.get(m.id)?.actualValue ?? null;
        }
        return {
          storeName: r.storeName,
          regionName: r.regionName || null,
          isConnected: r.storeId !== null,
          overallScore: r.overallRating.score,
          overallTone: r.overallRating.tone,
          planPercent: r.planSummary?.totalCompletionPercent ?? null,
          planTone: r.planSummary?.tone ?? getPlanCompletionTone(null),
          planActual: r.planSummary?.totalActualAmount ?? null,
          planTarget: r.planSummary?.totalPlanAmount ?? null,
          planCategories: activePlanRootCategories.map((cat) => {
            const c = r.planSummary?.categories.find(
              (x) => x.categoryId === cat.id
            );
            return {
              categoryId: cat.id,
              percent: c?.completionPercent ?? null,
              tone: c?.tone ?? getPlanCompletionTone(null),
              actual: c?.actualAmount ?? null,
              plan: c?.planAmount ?? null,
            };
          }),
          npsComputed: r.npsComputed,
          kpiByMetricId,
        };
      }),
    });
  };

  const handleOpenNetworkEmployeesPdf = () => {
    if (!allowPdfExport) return;
    const sortLabel =
      netEmpSortKey === "plan"
        ? "План %"
        : netEmpSortKey === "nps"
          ? "NPS %"
          : netEmpSortKey === "nps_loyalty"
            ? "Доля ПЛ %"
            : netEmpSortKey === "nps_response"
              ? "Проникнення %"
              : netEmpSortKey === "name"
                ? "Працівник"
                : (employeeMetrics.find((m) => m.id === netEmpSortKey)?.name ??
                  "KPI");
    setPdfPayload({
      kind: "network_employees",
      periodMonth: effectiveMonth,
      sliceLabel: activeSliceLabel,
      sortLabel,
      employeeMetrics,
      rows: networkEmployeeRows.map((r) => {
        const kpiByMetricId: Record<string, number | null> = {};
        for (const m of employeeMetrics) {
          kpiByMetricId[m.id] = r.values.get(m.id)?.actualValue ?? null;
        }
        return {
          displayName: r.displayName,
          positionName: r.positionName,
          storeName: r.storeName,
          planPercent: r.planSummary.totalCompletionPercent,
          planTone: r.planSummary.tone,
          npsComputed: r.npsComputed,
          kpiByMetricId,
        };
      }),
    });
  };

  const handleOpenNetworkMotivationsPdf = () => {
    if (!allowPdfExport) return;
    const monthPrograms = motivationPrograms.filter(
      (p) => p.isActive && p.periodMonth === effectiveMonth
    );
    setPdfPayload({
      kind: "network_motivations",
      periodMonth: effectiveMonth,
      sliceLabel: activeSliceLabel,
      programs: monthPrograms,
      logs: motivationProgramLogs,
      boards: activeMotivationBoards,
      entriesByBoardId: motivationEntriesRecord,
      stores,
      employees,
      planCategories,
      salaryTaxPercent: settings.salaryConfig.taxPercent,
    });
  };
  const [isUpdatingVisibility, setIsUpdatingVisibility] = React.useState(false);
  const [confirmDeleteMotId, setConfirmDeleteMotId] = React.useState<
    string | null
  >(null);
  const [busyMotId, setBusyMotId] = React.useState<string | null>(null);

  const handleVisibilityChange = async (next: string) => {
    const mode = next as StoreRatingsVisibility;
    if (mode === settings.colleagueVisibility || isUpdatingVisibility) return;
    setIsUpdatingVisibility(true);
    try {
      const res = await updateRatingsVisibilityAction(mode);
      setFeedback(res);
    } finally {
      setIsUpdatingVisibility(false);
    }
  };

  const handleDeleteMotivation = async (motId: string) => {
    if (busyMotId) return;
    setBusyMotId(motId);
    try {
      const res = await deleteRatingMotivationAction(motId);
      setConfirmDeleteMotId(null);
      setFeedback(res);
    } finally {
      setBusyMotId(null);
    }
  };

  const handleAdminSliceChangeSuccess = (
    res: RatingsActionState,
    meta?: { periodMonth: string; snapshotDate: string; deleted?: boolean }
  ) => {
    setFeedback(res);
    setConfirmCloseMonth(false);
    if (meta?.deleted) {
      setSelectedAdminSliceDateState("");
      setDrilldownStoreIdState(null);
      return;
    }
    if (meta) {
      setSelectedMonthState(meta.periodMonth);
      setSelectedAdminSliceDateState(meta.snapshotDate);
      setAdminTab("slice");
    }
  };

  const handleCloseMonth = async () => {
    if (!effectiveAdminSlice || isClosingMonth) return;
    setIsClosingMonth(true);
    try {
      const res = await closeRatingMonthAction(
        effectiveAdminSlice.periodMonth,
        effectiveAdminSlice.snapshotDate
      );
      setConfirmCloseMonth(false);
      if (res.status === "success") {
        setSelectedMonthState("");
        setSelectedAdminSliceDateState("");
        setSelectedSnapshotState("");
      }
      setFeedback(res);
    } finally {
      setIsClosingMonth(false);
    }
  };

  const handlePlanSaveSuccess = (
    res: RatingsActionState,
    meta?: { periodMonth: string }
  ) => {
    setFeedback(res);
    setConfirmCloseMonth(false);
    if (meta?.periodMonth) {
      setSelectedMonthState(meta.periodMonth);
      setSelectedAdminSliceDateState("");
      setSelectedSnapshotState("");
      setAdminTab("slice");
    }
  };

  const handleOpenMonthFromHistory = (
    periodMonth: string,
    storeId?: string | null
  ) => {
    if (closedMonthsSet.has(periodMonth)) {
      return;
    }
    setSelectedMonthState(periodMonth);
    setSelectedAdminSliceDateState("");
    setSelectedSnapshotState("");
    setConfirmCloseMonth(false);
    if (isAdmin) {
      setAdminTab("slice");
      setDrilldownStoreIdState(storeId ?? null);
    } else {
      setViewTab("store");
    }
  };

  const renderCloseMonthControl = () => {
    if (!isAdmin || !effectiveAdminSlice) return null;
    if (closedMonthsSet.has(effectiveAdminSlice.periodMonth)) return null;

    if (confirmCloseMonth) {
      return (
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/10 px-2.5 py-1">
          <span className="text-[11px] font-medium text-foreground">
            Закрити «{formatPeriodMonthUk(effectiveAdminSlice.periodMonth)}» в
            архів без можливості редагування
            {adminMonthSlices.length > 1
              ? ` (очиститься проміжних зрізів: ${adminMonthSlices.length - 1})`
              : ""}
            ?
          </span>
          <Button
            type="button"
            size="sm"
            className="h-6 px-2 text-xs"
            disabled={isClosingMonth}
            onClick={() => void handleCloseMonth()}
          >
            {isClosingMonth ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              "Закрити"
            )}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 px-1.5 text-xs"
            disabled={isClosingMonth}
            onClick={() => setConfirmCloseMonth(false)}
          >
            Скасувати
          </Button>
        </div>
      );
    }

    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7 gap-1.5 border-amber-500/40 bg-card text-xs text-foreground hover:border-amber-500/70 hover:bg-amber-500/10"
        onClick={() => setConfirmCloseMonth(true)}
        title="Закрити місяць, перенести дані в «Історію» без можливості редагування та підготувати новий робочий місяць"
      >
        <Archive className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
        <span>Закрити місяць</span>
      </Button>
    );
  };

  const handleNetworkImportSuccess = (
    res: RatingsActionState,
    meta?: { periodMonth: string; snapshotDate: string }
  ) => {
    setFeedback(res);
    if (meta) {
      setSelectedMonthState(meta.periodMonth);
      setSelectedAdminSliceDateState(meta.snapshotDate);
      setSelectedNetworkSliceDateState(meta.snapshotDate);
    }
  };

  // Опції селектів
  const visibilityOptions = React.useMemo(
    () =>
      STORE_RATINGS_VISIBILITY_OPTIONS.map((opt) => ({
        value: opt,
        label: STORE_RATINGS_VISIBILITY_LABELS[opt],
      })),
    []
  );

  const monthOptions = React.useMemo(
    () =>
      availableMonths.map((m) => ({
        value: m,
        label: formatPeriodMonthUk(m),
      })),
    [availableMonths]
  );

  const adminSliceOptions = React.useMemo(
    () =>
      adminMonthSlices.map((s) => ({
        value: s.snapshotDate,
        label: s.isMonthlySummary ? `★ ${s.label}` : s.label,
        hint: formatDateUk(s.snapshotDate) ?? s.snapshotDate,
      })),
    [adminMonthSlices]
  );

  const snapshotOptions = React.useMemo(
    () =>
      monthSnapshots.map((s) => ({
        value: s.id,
        label: s.isMonthlySummary ? `★ ${s.label}` : s.label,
        hint: formatDateUk(s.snapshotDate) ?? s.snapshotDate,
      })),
    [monthSnapshots]
  );

  // Працівник без прив'язки до магазину
  if (!isAdmin && !ownStoreId) {
    return (
      <div className="space-y-4 animate-page-enter">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
          {pageTitle}
        </h1>
        <section className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <Store className="h-6 w-6" />
          </div>
          <div className="max-w-md space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              Магазин ще не призначено
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Ваш обліковий запис ще не прив&apos;язано до магазину. Зверніться
              до адміністратора, щоб бачити показники та мотивації.
            </p>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-page-enter">
      {/* 1. Шапка сторінки */}
      <section className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
            {pageTitle}
          </h1>
          {selectedStore && !isAdmin ? (
            <Badge variant="secondary" className="hidden sm:inline-flex">
              {selectedStore.storeName}
            </Badge>
          ) : null}
          {isAdmin && isSectionHidden ? (
            <Badge
              variant="outline"
              className="shrink-0 gap-1 text-muted-foreground"
              title="Цей розділ приховано від працівників і магазинів"
            >
              <EyeOff className="h-3 w-3" />
              <span>Приховано</span>
            </Badge>
          ) : null}
        </div>

        {isAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <SalarySettingsDialog
              salaryConfig={settings.salaryConfig}
              planCategories={planCategories}
              onSuccess={setFeedback}
            />
            <NpsSettingsDialog
              thresholds={settings.npsThresholds}
              onSuccess={setFeedback}
            />
            <ManagePlanCategoriesDialog
              categories={planCategories}
              onFeedback={setFeedback}
            />
            <ManageMetricsDialog metrics={metrics} onFeedback={setFeedback} />
            <SnapshotDialog
              mode="create"
              storesCount={stores.length}
              defaultMonth={effectiveMonth}
              hasPreviousSnapshots={adminSlices.length > 0}
              onSuccess={handleAdminSliceChangeSuccess}
            />
          </div>
        ) : null}
      </section>

      {feedback?.message ? (
        <Alert
          variant={feedback.status === "error" ? "destructive" : "default"}
          className="animate-card-enter"
        >
          <div className="flex items-center justify-between gap-2">
            <AlertDescription className="text-xs sm:text-sm">
              {feedback.message}
            </AlertDescription>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Сховати повідомлення"
              className="rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </Alert>
      ) : null}

      {/* 2. Панель фільтрів (для admin: Огляд/Динаміка + місяць + спільний зріз + видимість; для store/employee: Магазин/Динаміка/Мережа + місяць + зріз) */}
      <section className="rounded-xl border border-border bg-card p-2.5 shadow-sm sm:px-3.5 dark:shadow-black/30 animate-card-enter">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <div
                role="tablist"
                aria-label="Режим перегляду рейтингів"
                className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
              >
                {hasOwnAssignedStore ? (
                  <>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={
                        adminTab === "slice" && drilldownStoreId !== null
                      }
                      onClick={() => {
                        setAdminTab("slice");
                        setDrilldownStoreIdState(
                          drilldownStoreId ?? ownStoreId ?? stores[0]?.id ?? null
                        );
                      }}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                        adminTab === "slice" && drilldownStoreId !== null
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Store className="h-3.5 w-3.5" />
                      <span>Мій магазин</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={
                        adminTab === "slice" && drilldownStoreId === null
                      }
                      onClick={() => {
                        setAdminTab("slice");
                        setDrilldownStoreIdState(null);
                      }}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                        adminTab === "slice" && drilldownStoreId === null
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Globe2 className="h-3.5 w-3.5" />
                      <span>Огляд мережі</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={
                        adminTab === "slice" && drilldownStoreId === null
                      }
                      onClick={() => {
                        setAdminTab("slice");
                        setDrilldownStoreIdState(null);
                      }}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                        adminTab === "slice" && drilldownStoreId === null
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Globe2 className="h-3.5 w-3.5" />
                      <span>Огляд мережі</span>
                    </button>
                    {stores.length > 0 ? (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={
                          adminTab === "slice" && drilldownStoreId !== null
                        }
                        onClick={() => {
                          setAdminTab("slice");
                          setDrilldownStoreIdState(
                            drilldownStoreId ?? stores[0]?.id ?? null
                          );
                        }}
                        className={cn(
                          "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                          adminTab === "slice" && drilldownStoreId !== null
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Store className="h-3.5 w-3.5" />
                        <span>Магазин</span>
                      </button>
                    ) : null}
                  </>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={adminTab === "history"}
                  onClick={() => setAdminTab("history")}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                    adminTab === "history"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <History className="h-3.5 w-3.5" />
                  <span>Історія</span>
                  {settings.closedMonths.length > 0 ? (
                    <Badge
                      variant="secondary"
                      className="h-4 px-1 text-[10px] tabular-nums"
                    >
                      {settings.closedMonths.length}
                    </Badge>
                  ) : null}
                </button>
              </div>
            ) : (
              <div
                role="tablist"
                aria-label="Режим перегляду рейтингів"
                className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewTab === "store"}
                  onClick={() => setViewTab("store")}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                    viewTab === "store"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Store className="h-3.5 w-3.5" />
                  <span>Магазин</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewTab === "history"}
                  onClick={() => setViewTab("history")}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                    viewTab === "history"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <History className="h-3.5 w-3.5" />
                  <span>Історія</span>
                  {settings.closedMonths.length > 0 ? (
                    <Badge
                      variant="secondary"
                      className="h-4 px-1 text-[10px] tabular-nums"
                    >
                      {settings.closedMonths.length}
                    </Badge>
                  ) : null}
                </button>
                {canSeeNetworkTab ? (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewTab === "network"}
                    onClick={() => setViewTab("network")}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                      viewTab === "network"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Globe2 className="h-3.5 w-3.5" />
                    <span>Рейтинг мережі</span>
                  </button>
                ) : null}
              </div>
            )}

            {!isHistoryView && hasOpenWorkingMonth ? (
              <>
                <AppSelect
                  ariaLabel="Звітний місяць"
                  size="sm"
                  value={effectiveMonth}
                  onValueChange={(nextMonth) => {
                    setSelectedMonthState(nextMonth);
                    setSelectedAdminSliceDateState("");
                    setSelectedSnapshotState("");
                    setConfirmCloseMonth(false);
                  }}
                  className="w-full sm:w-44"
                  options={monthOptions}
                />

                {isAdmin && adminMonthSlices.length > 0 ? (
                  <div className="flex w-full items-center gap-1.5 sm:w-auto">
                    <AppSelect
                      ariaLabel="Зріз по мережі"
                      size="sm"
                      value={effectiveAdminSlice?.snapshotDate ?? ""}
                      onValueChange={(nextDate) => {
                        setSelectedAdminSliceDateState(nextDate);
                        setConfirmCloseMonth(false);
                      }}
                      className="min-w-0 flex-1 sm:w-56"
                      options={adminSliceOptions}
                    />
                    {effectiveAdminSlice ? (
                      <SnapshotDialog
                        mode="edit"
                        storesCount={stores.length}
                        slice={{
                          periodMonth: effectiveAdminSlice.periodMonth,
                          snapshotDate: effectiveAdminSlice.snapshotDate,
                          label: effectiveAdminSlice.label,
                          isMonthlySummary:
                            effectiveAdminSlice.isMonthlySummary,
                          notes: effectiveAdminSlice.notes,
                        }}
                        onSuccess={handleAdminSliceChangeSuccess}
                      />
                    ) : null}
                  </div>
                ) : null}

                {!isAdmin && viewTab === "store" && monthSnapshots.length > 1 ? (
                  <AppSelect
                    ariaLabel="Зріз показників"
                    size="sm"
                    value={effectiveSnapshot?.id ?? ""}
                    onValueChange={setSelectedSnapshotState}
                    className="w-full sm:w-56"
                    options={snapshotOptions}
                  />
                ) : null}
              </>
            ) : null}
          </div>

          {isAdmin ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-2 lg:border-t-0 lg:pt-0">
              <span className="text-xs text-muted-foreground">
                Видимість інших:
              </span>
              <div className="w-full sm:w-60">
                <AppSelect
                  ariaLabel="Режим видимості рейтингів колег і мережі"
                  size="sm"
                  value={settings.colleagueVisibility}
                  onValueChange={(v) => void handleVisibilityChange(v)}
                  disabled={isUpdatingVisibility}
                  className="w-full"
                  options={visibilityOptions}
                />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* ====================================================================
       * ГОЛОВНИЙ КОНТЕНТ
       * ==================================================================== */}
      {isHistoryView ? (
        <RatingsHistoryView
          currentUserId={currentUserId}
          currentUserRole={currentUserRole}
          ownStoreId={ownStoreId}
          todayIsoDate={effectiveTodayIsoDate}
          stores={stores}
          employees={employees}
          metrics={metrics}
          snapshots={snapshots}
          values={values}
          motivations={motivations}
          motivationBoards={motivationBoards}
          motivationEntries={motivationEntries}
          motivationPrograms={motivationPrograms}
          motivationProgramLogs={motivationProgramLogs}
          npsEntries={npsEntries}
          networkNpsEntries={networkNpsEntries}
          planCategories={planCategories}
          monthlyPlanShares={monthlyPlanShares}
          storePlans={storePlans}
          employeePlanAllocations={employeePlanAllocations}
          planActuals={planActuals}
          storeWeightAggregates={storeWeightAggregates}
          storeActualsAggregates={storeActualsAggregates}
          settings={settings}
          thresholds={settings.npsThresholds}
          initialArchiveMonth={urlPointsToClosedMonth ? (urlMonth ?? null) : null}
          onOpenMonth={handleOpenMonthFromHistory}
          onFeedback={setFeedback}
        />
      ) : isAdmin && stores.length === 0 ? (
        <section className="rounded-xl border border-dashed border-border bg-card p-12 text-center shadow-sm">
          <p className="text-sm font-medium text-foreground">
            У системі ще немає жодного магазину
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Створіть обліковий запис із роллю «Магазин» у розділі «Користувачі».
          </p>
        </section>
      ) : !hasOpenWorkingMonth || (isAdmin && !effectiveAdminSlice) ? (
        <section className="flex flex-col items-center justify-center gap-3.5 rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            {settings.closedMonths.length > 0 ? (
              <Archive className="h-6 w-6 text-primary" />
            ) : (
              <Trophy className="h-6 w-6" />
            )}
          </div>
          <div className="max-w-lg space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              {settings.closedMonths.length > 0
                ? "Попередній місяць закрито в архів"
                : `Робочий місяць ${formatPeriodMonthUk(effectiveMonth)} ще не відкрито`}
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {isAdmin
                ? `Оберіть новий робочий місяць (наприклад, ${formatPeriodMonthUk(nextSuggestedOpenMonth)}) та внесіть план — звітність, розподіл по продавцях і автоматичний підрахунок днів відкриються одразу.`
                : "Адміністратор ще готує план на новий робочий місяць. Попередні закриті місяці доступні у вкладці «Історія»."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {isAdmin ? (
              <>
                <ImportSalesPlanDialog
                  periodMonth={nextSuggestedOpenMonth}
                  stores={stores}
                  storeReportAliases={settings.storeReportAliases}
                  planCategories={planCategories}
                  monthlyPlanShares={monthlyPlanShares}
                  storePlans={storePlans}
                  closedMonths={settings.closedMonths}
                  trigger={
                    <Button type="button" size="sm">
                      <Target className="h-3.5 w-3.5" />
                      <span>
                        Імпорт плану на{" "}
                        {formatPeriodMonthUk(nextSuggestedOpenMonth)} (Excel)
                      </span>
                    </Button>
                  }
                  onSuccess={handlePlanSaveSuccess}
                />
                <EditStorePlanDialog
                  periodMonth={nextSuggestedOpenMonth}
                  stores={stores}
                  planCategories={planCategories}
                  monthlyPlanShares={monthlyPlanShares}
                  storePlans={storePlans}
                  planActuals={planActuals}
                  closedMonths={settings.closedMonths}
                  trigger={
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="bg-card"
                    >
                      <span>Внести план вручну</span>
                    </Button>
                  }
                  onSuccess={handlePlanSaveSuccess}
                />
                <SnapshotDialog
                  mode="create"
                  storesCount={stores.length}
                  defaultMonth={nextSuggestedOpenMonth}
                  hasPreviousSnapshots={adminSlices.length > 0}
                  onSuccess={handleAdminSliceChangeSuccess}
                />
              </>
            ) : null}
            {settings.closedMonths.length > 0 ? (
              <Button
                type="button"
                size="sm"
                variant={isAdmin ? "ghost" : "default"}
                className="gap-1.5"
                onClick={() =>
                  isAdmin ? setAdminTab("history") : setViewTab("history")
                }
              >
                <History className="h-3.5 w-3.5" />
                <span>
                  Переглянути «Історію» ({settings.closedMonths.length})
                </span>
              </Button>
            ) : null}
          </div>
        </section>
      ) : activeView === "store" ? (
        !effectiveSnapshot ? (
          <section className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
              <Trophy className="h-6 w-6" />
            </div>
            <div className="max-w-md space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                Зрізів за {formatPeriodMonthUk(effectiveMonth)} поки немає
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {isAdmin
                  ? "Для цього магазину в обраному зрізі ще немає запису (можливо, акаунт магазину додали після створення зрізу)."
                  : "Адміністратор ще не додав зрізи показників за цей період."}
              </p>
            </div>
            {isAdmin ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDrilldownStoreIdState(null)}
                className="gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>До огляду мережі</span>
              </Button>
            ) : null}
          </section>
        ) : (
          <div className="space-y-5">
            {/* Панель навігації (для admin — повернення до мережі + швидке перемикання магазинів) або мета-рядок зрізу */}
            {isAdmin && selectedStore ? (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-xs dark:shadow-black/20">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDrilldownStoreIdState(null)}
                    className="h-7 gap-1.5 px-2.5 text-xs"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>До огляду мережі</span>
                  </Button>

                  <div className="flex flex-wrap items-center gap-1">
                    {stores.map((st) => {
                      const isCurrent = st.id === selectedStore.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setDrilldownStoreIdState(st.id)}
                          className={cn(
                            "rounded-md border px-2 py-1 text-xs font-medium transition-colors",
                            isCurrent
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"
                          )}
                        >
                          {st.storeName}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" />
                  <span className="font-semibold text-foreground">
                    {effectiveSnapshot.label}
                  </span>
                  <span>({formatDateUk(effectiveSnapshot.snapshotDate)})</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 bg-card px-2 text-xs"
                    onClick={() =>
                      sections.setMany(
                        STORE_SECTION_KEYS,
                        !anyStoreSectionOpen
                      )
                    }
                  >
                    {anyStoreSectionOpen ? (
                      <>
                        <ChevronsDownUp className="h-3.5 w-3.5" />
                        <span>Згорнути все</span>
                      </>
                    ) : (
                      <>
                        <ChevronsUpDown className="h-3.5 w-3.5" />
                        <span>Розгорнути все</span>
                      </>
                    )}
                  </Button>
                  {renderCloseMonthControl()}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/25 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="font-semibold text-foreground">
                    {effectiveSnapshot.label}
                  </span>
                  <span className="text-muted-foreground">
                    ({formatDateUk(effectiveSnapshot.snapshotDate)})
                  </span>
                  {effectiveSnapshot.isMonthlySummary ? (
                    <Badge className="h-5 gap-1 bg-amber-500/15 px-1.5 text-[11px] font-medium text-amber-700 hover:bg-amber-500/15 dark:text-amber-300">
                      <Trophy className="h-3 w-3" />
                      <span>Підсумок місяця</span>
                    </Badge>
                  ) : null}
                  {effectiveSnapshot.notes ? (
                    <span className="text-muted-foreground">
                      · {effectiveSnapshot.notes}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isEmployee && canSeeStoreColleagues ? (
                    <div
                      role="tablist"
                      aria-label="Режим відображення таблиці магазину"
                      className="inline-flex rounded-lg border border-border bg-card p-0.5"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={!showEmployeeStoreTable}
                        onClick={() =>
                          sections.setMany(["emp_show_store_table_v2"], false)
                        }
                        className={cn(
                          "inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors",
                          !showEmployeeStoreTable
                            ? "bg-primary text-primary-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <User className="h-3 w-3" />
                        <span>Лише я</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={showEmployeeStoreTable}
                        onClick={() =>
                          sections.setMany(["emp_show_store_table_v2"], true)
                        }
                        className={cn(
                          "inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors",
                          showEmployeeStoreTable
                            ? "bg-primary text-primary-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Users className="h-3 w-3" />
                        <span>Уся таблиця магазину</span>
                      </button>
                    </div>
                  ) : null}
                  {previousSnapshot ? (
                    <span className="text-[11px] text-muted-foreground">
                      Дельта ↑/↓ порівняно з «{previousSnapshot.label}»
                    </span>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 bg-card px-2 text-xs"
                    onClick={() =>
                      sections.setMany(
                        STORE_SECTION_KEYS,
                        !anyStoreSectionOpen
                      )
                    }
                  >
                    {anyStoreSectionOpen ? (
                      <>
                        <ChevronsDownUp className="h-3.5 w-3.5" />
                        <span>Згорнути все</span>
                      </>
                    ) : (
                      <>
                        <ChevronsUpDown className="h-3.5 w-3.5" />
                        <span>Розгорнути все</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* Блок 0 (для працівника або адміна, який працює в цьому магазині — найперший на екрані): Мої особисті показники, план та ЗП */}
            {showPersonalBlock ? (
              <CollapsibleRatingSection
                icon={<User className="h-4 w-4 text-primary" />}
                title="Мої особисті показники, план та ЗП"
                badge={
                  <Badge variant="outline" className="text-[11px]">
                    {ownEmployeeRow?.displayName ?? "Мій результат"}
                  </Badge>
                }
                isOpen={sections.isOpen("store_personal")}
                onToggle={() => sections.toggle("store_personal")}
                className="border-primary/30 bg-primary/[0.03] dark:bg-primary/[0.06]"
                summary={
                  ownEmployeeRow ? (
                    <>
                      {ownEmployeeRow.npsComputed.effectiveNpsPercent !== null ? (
                        <span className="rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                          NPS:{" "}
                          {formatRatingValue(
                            ownEmployeeRow.npsComputed.effectiveNpsPercent,
                            "%"
                          )}
                        </span>
                      ) : null}
                      {ownEmployeeRow.planSummary.totalCompletionPercent !==
                      null ? (
                        <span className="rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                          План:{" "}
                          {formatRatingValue(
                            ownEmployeeRow.planSummary.totalCompletionPercent,
                            "%"
                          )}
                        </span>
                      ) : null}
                      {ownSalaryRow && ownSalaryRow.factNetSalary !== null ? (
                        <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                          ЗП: {formatUahAmount(ownSalaryRow.factNetSalary)}
                        </span>
                      ) : null}
                    </>
                  ) : null
                }
              >
                <div className="space-y-3">
                  <NpsSummaryCards
                    entry={ownEmployeeRow?.npsEntry}
                    previousEntry={ownEmployeeRow?.prevNpsEntry}
                    thresholds={settings.npsThresholds}
                    compact
                  />

                  {ownEmployeeRow &&
                  (ownEmployeeRow.planSummary.hasAnyData ||
                    storePlanSummary.hasPlan) ? (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <Target className="h-3.5 w-3.5 text-primary" />
                          <span>Мій особистий план продажів</span>
                        </span>
                        {ownEmployeeRow.planTarget &&
                        ownEmployeeRow.planTarget.targetAmount > 0 ? (
                          <span className="text-[11px] font-normal text-muted-foreground">
                            {ownEmployeeRow.planTarget.isManual
                              ? `Індивідуальний план (${formatRatingValue(ownEmployeeRow.planTarget.sharePercent, "%")} магазину)`
                              : `Ставка ${String(ownEmployeeRow.planTarget.employmentRate).replace(".", ",")} · ${ownEmployeeRow.planTarget.workingDays} роб. дн. · ${formatRatingValue(ownEmployeeRow.planTarget.sharePercent, "%")} плану магазину`}
                          </span>
                        ) : null}
                      </div>
                      <PlanSummaryBlock
                        summary={ownEmployeeRow.planSummary}
                        previousSummary={ownEmployeeRow.prevPlanSummary}
                        isCustomShares={currentStoreShares.isCustom}
                        compact
                      />
                      {ownSalaryRow &&
                      (ownSalaryRow.factNetSalary !== null ||
                        ownSalaryRow.forecastNetSalary !== null) ? (
                        <div className="grid gap-2 pt-1 sm:grid-cols-2">
                          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] px-3 py-2">
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                                <Wallet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span>Факт ЗП чистими</span>
                              </span>
                              {ownSalaryRow.hasActual ? (
                                <p className="text-[11px] tabular-nums text-muted-foreground">
                                  УТ: {formatUahAmount(ownSalaryRow.totalUtAmount)}
                                  {ownSalaryRow.totalBopisAmount > 0
                                    ? ` · Бопіс: ${formatUahAmount(ownSalaryRow.totalBopisAmount)}`
                                    : ""}
                                </p>
                              ) : null}
                            </div>
                            <span className="text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatUahAmount(ownSalaryRow.factNetSalary)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between rounded-xl border border-border bg-card px-3 py-2">
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                                <TrendingUp className="h-3.5 w-3.5 text-primary" />
                                <span>Прогноз ЗП чистими</span>
                              </span>
                              {ownSalaryRow.totalForecastCompletionPercent !==
                              null ? (
                                <p className="text-[11px] tabular-nums text-muted-foreground">
                                  Прогноз плану:{" "}
                                  <strong className="font-semibold text-foreground">
                                    {formatRatingValue(
                                      ownSalaryRow.totalForecastCompletionPercent,
                                      "%"
                                    )}
                                  </strong>
                                </p>
                              ) : null}
                            </div>
                            <span className="text-base font-bold tabular-nums text-foreground">
                              {formatUahAmount(ownSalaryRow.forecastNetSalary)}
                            </span>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {employeeMetrics.length > 0 ? (
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                      {employeeMetrics.map((metric) => (
                        <KpiCard
                          key={metric.id}
                          metric={metric}
                          value={ownEmployeeRow?.values.get(metric.id)}
                          previousValue={ownEmployeeRow?.prevValues.get(
                            metric.id
                          )}
                          compact
                        />
                      ))}
                    </div>
                  ) : null}

                  <div className="space-y-3 pt-1">
                    <MotivationProgramsSection
                      viewMode="personal"
                      currentUserId={currentUserId}
                      currentUserRole={currentUserRole}
                      ownStoreId={ownStoreId}
                      activeStoreId={ownStoreId}
                      periodMonth={effectiveMonth}
                      programs={motivationPrograms}
                      logs={motivationProgramLogs}
                      stores={stores}
                      employees={employees}
                      planCategories={planCategories}
                      salaryTaxPercent={settings.salaryConfig.taxPercent}
                      storeSalesDashboard={storeSalesDashboard}
                      storeNpsComputed={storeNpsComputed}
                      employeeNpsById={storeEmployeeNpsById}
                      onFeedback={setFeedback}
                    />

                    <PersonalMotivationsCards
                      boards={activeMotivationBoards}
                      entriesByBoardId={motivationEntriesByBoardId}
                      employeeId={currentUserId}
                      ownStoreId={ownStoreId}
                    />

                    {(ownPersonalMotivations.length > 0 ||
                      (!hasPersonalNetworkMotivations &&
                        activeStoreProgramsCount === 0)) && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <Award className="h-3.5 w-3.5 text-primary" />
                          <span>
                            {hasPersonalNetworkMotivations ||
                            activeStoreProgramsCount > 0
                              ? `Архівні текстові мотивації (${ownPersonalMotivations.length})`
                              : `Мої результати мотивацій (${ownPersonalMotivations.length})`}
                          </span>
                        </div>

                        {ownPersonalMotivations.length === 0 ? (
                          <p className="rounded-lg border border-dashed border-border bg-card/70 px-3 py-4 text-center text-xs text-muted-foreground">
                            Особистих результатів мотивацій у цьому зрізі поки немає.
                          </p>
                        ) : (
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {ownPersonalMotivations.map((mot) => (
                              <div
                                key={mot.id}
                                className="rounded-xl border border-border bg-card p-3 shadow-xs"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-sm font-semibold text-foreground">
                                    {mot.title}
                                  </span>
                                  <MotivationStatusBadge status={mot.status} />
                                </div>
                                {mot.rewardText ? (
                                  <p className="mt-1.5 text-base font-bold text-emerald-700 dark:text-emerald-400">
                                    {mot.rewardText}
                                  </p>
                                ) : null}
                                {mot.progressText ? (
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    Прогрес:{" "}
                                    <strong className="font-medium text-foreground">
                                      {mot.progressText}
                                    </strong>
                                  </p>
                                ) : null}
                                {mot.comment ? (
                                  <p className="mt-1 text-[11px] text-muted-foreground">
                                    {mot.comment}
                                  </p>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </CollapsibleRatingSection>
            ) : null}

            {/* Блок 1: NPS та програма лояльності магазину */}
            <CollapsibleRatingSection
              icon={<Trophy className="h-4 w-4" />}
              title={`NPS та програма лояльності${selectedStore ? ` — ${selectedStore.storeName}` : ""}`}
              isOpen={sections.isOpen("store_nps")}
              onToggle={() => sections.toggle("store_nps")}
              summary={
                storeNpsComputed.hasAnyData ? (
                  <>
                    <span
                      className={cn(
                        "rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                        storeNpsComputed.npsPass === true
                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : storeNpsComputed.npsPass === false
                            ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                            : "border-border bg-muted/40 text-foreground"
                      )}
                    >
                      NPS:{" "}
                      {formatRatingValue(
                        storeNpsComputed.effectiveNpsPercent,
                        "%"
                      )}
                    </span>
                    <span
                      className={cn(
                        "rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                        storeNpsComputed.loyaltyPass === true
                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : storeNpsComputed.loyaltyPass === false
                            ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                            : "border-border bg-muted/40 text-foreground"
                      )}
                    >
                      ПЛ:{" "}
                      {formatRatingValue(
                        storeNpsComputed.effectiveLoyaltySharePercent,
                        "%"
                      )}
                    </span>
                    <span
                      className={cn(
                        "rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                        storeNpsComputed.responsePass === true
                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : storeNpsComputed.responsePass === false
                            ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                            : "border-border bg-muted/40 text-foreground"
                      )}
                    >
                      Відг:{" "}
                      {formatRatingValue(
                        storeNpsComputed.effectiveResponseSharePercent,
                        "%"
                      )}
                    </span>
                  </>
                ) : (
                  <span>Дані ще не внесено</span>
                )
              }
              actions={
                <>
                  {selectedStoreNetworkRank ? (
                    <button
                      type="button"
                      onClick={() =>
                        isAdmin
                          ? setDrilldownStoreIdState(null)
                          : setViewTab("network")
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-primary/30 bg-primary/8 px-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
                      title="Перейти до рейтингу всієї мережі"
                    >
                      <Globe2 className="h-3.5 w-3.5" />
                      <span>
                        Мережа: #{selectedStoreNetworkRank.rank} з{" "}
                        {selectedStoreNetworkRank.total}
                      </span>
                    </button>
                  ) : null}
                  {isAdmin && selectedStore ? (
                    <EditNpsDialog
                      snapshot={effectiveSnapshot}
                      storeName={selectedStore.storeName}
                      storeEmployees={storeEmployees}
                      currentNpsEntries={currentSnapshotNpsEntries}
                      thresholds={settings.npsThresholds}
                      initialTab="store"
                      onSuccess={setFeedback}
                    />
                  ) : null}
                  {allowPdfExport && selectedStore ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="bg-card"
                      onClick={handleOpenStoreNpsPdf}
                      title="Згенерувати PDF-звіт по NPS магазину та працівників"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>PDF</span>
                    </Button>
                  ) : null}
                </>
              }
            >
              <NpsSummaryCards
                entry={storeNpsEntry}
                previousEntry={prevStoreNpsEntry}
                thresholds={settings.npsThresholds}
              />
            </CollapsibleRatingSection>

            {/* Блок 1А: Виконання плану продажів магазину */}
            <CollapsibleRatingSection
              icon={<Target className="h-4 w-4" />}
              title={`Виконання плану${selectedStore ? ` — ${selectedStore.storeName}` : ""}`}
              badge={
                <>
                  <Badge variant="outline" className="text-[11px] font-normal">
                    {formatPeriodMonthUk(effectiveMonth)}
                  </Badge>
                  {activeMonthSharesLabel && !currentStoreShares.isCustom ? (
                    <Badge
                      variant="secondary"
                      className="hidden text-[10px] font-normal tabular-nums sm:inline-flex"
                    >
                      {activeMonthSharesLabel}
                    </Badge>
                  ) : null}
                </>
              }
              isOpen={sections.isOpen("store_plan")}
              onToggle={() => sections.toggle("store_plan")}
              summary={
                storePlanSummary.hasAnyData ? (
                  <>
                    {storePlanSummary.totalCompletionPercent !== null ? (
                      <span
                        className={cn(
                          "rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                          storePlanSummary.tone === "good" &&
                            "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                          storePlanSummary.tone === "warn" &&
                            "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                          storePlanSummary.tone === "bad" &&
                            "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                        )}
                      >
                        {formatRatingValue(
                          storePlanSummary.totalCompletionPercent,
                          "%"
                        )}
                      </span>
                    ) : null}
                    <span className="tabular-nums">
                      {storePlanSummary.totalActualAmount !== null
                        ? `${formatUahAmount(storePlanSummary.totalActualAmount)} / `
                        : "План: "}
                      {formatUahAmount(storePlanSummary.totalPlanAmount)}
                    </span>
                  </>
                ) : (
                  <span>План ще не задано</span>
                )
              }
              actions={
                selectedStore ? (
                  <>
                    {isAdmin ? (
                      <EditStorePlanDialog
                        periodMonth={effectiveMonth}
                        snapshotDate={effectiveSnapshot.snapshotDate}
                        sliceLabel={effectiveSnapshot.label}
                        stores={stores}
                        singleStoreId={selectedStore.id}
                        snapshotsByStoreId={
                          new Map([[selectedStore.id, effectiveSnapshot]])
                        }
                        planCategories={planCategories}
                        monthlyPlanShares={monthlyPlanShares}
                        storePlans={storePlans}
                        planActuals={planActuals}
                        closedMonths={settings.closedMonths}
                        onSuccess={handlePlanSaveSuccess}
                      />
                    ) : null}
                    {canEditOwnStoreData ? (
                      <>
                        <AllocateEmployeePlanDialog
                          storeId={selectedStore.id}
                          storeName={selectedStore.storeName}
                          periodMonth={effectiveMonth}
                          snapshot={effectiveSnapshot}
                          storeEmployees={storeEmployees}
                          planCategories={planCategories}
                          monthlyPlanShares={monthlyPlanShares}
                          storePlan={currentStorePlan}
                          allocations={currentStoreAllocations}
                          snapshotPlanActuals={currentSnapshotPlanActuals}
                          initialTab="allocate"
                          onSuccess={setFeedback}
                        />
                        <AllocateEmployeePlanDialog
                          storeId={selectedStore.id}
                          storeName={selectedStore.storeName}
                          periodMonth={effectiveMonth}
                          snapshot={effectiveSnapshot}
                          storeEmployees={storeEmployees}
                          planCategories={planCategories}
                          monthlyPlanShares={monthlyPlanShares}
                          storePlan={currentStorePlan}
                          allocations={currentStoreAllocations}
                          snapshotPlanActuals={currentSnapshotPlanActuals}
                          initialTab="actuals"
                          trigger={
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="bg-card"
                            >
                              <Target className="h-3.5 w-3.5" />
                              <span>Факт: УТ / Бопіс</span>
                            </Button>
                          }
                          onSuccess={setFeedback}
                        />
                      </>
                    ) : null}
                    {allowPdfExport && storeSalesDashboard ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="bg-card"
                          disabled={isExportingExcel}
                          onClick={() => void handleExportStorePlanExcel()}
                          title="Завантажити таблицю показників продавців в Excel (.xlsx) із формулами"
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
                          className="bg-card"
                          onClick={handleOpenStorePlanPdf}
                          title="Згенерувати PDF по виконанню плану та ЗП"
                        >
                          <FileDown className="h-3.5 w-3.5" />
                          <span>PDF</span>
                        </Button>
                      </>
                    ) : null}
                  </>
                ) : null
              }
            >
              {storeSalesDashboard ? (
                <StorePlanBoard
                  dashboard={storeSalesDashboard}
                  summary={storePlanSummary}
                  previousSummary={prevStorePlanSummary}
                  currentUserId={currentUserId}
                  currentUserRole={currentUserRole}
                  canSeeColleagues={effectiveShowColleagues}
                  todayIsoDate={effectiveTodayIsoDate}
                  isCustomShares={currentStoreShares.isCustom}
                  planNotes={currentStorePlan?.notes}
                />
              ) : (
                <PlanSummaryBlock
                  summary={storePlanSummary}
                  previousSummary={prevStorePlanSummary}
                  subtitle={currentStorePlan?.notes || undefined}
                  isCustomShares={currentStoreShares.isCustom}
                />
              )}
            </CollapsibleRatingSection>

            {/* Блок 1Б: Інші показники магазину (KPI) */}
            <CollapsibleRatingSection
              icon={<Store className="h-4 w-4" />}
              title="Інші показники магазину"
              badge={
                <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                  {storeMetrics.length}
                </Badge>
              }
              isOpen={sections.isOpen("store_kpi")}
              onToggle={() => sections.toggle("store_kpi")}
              summary={(() => {
                const filled = storeMetrics
                  .map((m) => ({ m, v: storeValueMap.get(m.id) }))
                  .filter((x) => x.v !== undefined);
                if (filled.length === 0) return <span>Дані ще не внесено</span>;
                return (
                  <>
                    {filled.slice(0, 3).map(({ m, v }) => (
                      <span
                        key={m.id}
                        className="rounded-md border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] tabular-nums text-foreground"
                      >
                        {m.name}:{" "}
                        <strong>
                          {formatRatingValue(v!.actualValue, m.unit)}
                        </strong>
                      </span>
                    ))}
                  </>
                );
              })()}
              actions={
                selectedStore ? (
                  <>
                    {canEditOwnStoreData ? (
                      <>
                        <ImportRatingsDialog
                          snapshot={effectiveSnapshot}
                          storeName={selectedStore.storeName}
                          metrics={metrics}
                          storeEmployees={storeEmployees}
                          npsThresholds={settings.npsThresholds}
                          allowStoreNpsEdit={isAdmin}
                          onSuccess={setFeedback}
                        />
                        <EditValuesDialog
                          snapshot={effectiveSnapshot}
                          metrics={metrics}
                          storeEmployees={storeEmployees}
                          currentValues={currentSnapshotValues}
                          initialTab="store"
                          onSuccess={setFeedback}
                        />
                      </>
                    ) : null}
                    {allowPdfExport ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="bg-card"
                        onClick={handleOpenStoreKpiPdf}
                        title="Згенерувати PDF по інших показниках (KPI) магазину"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </Button>
                    ) : null}
                  </>
                ) : null
              }
            >
              {storeMetrics.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-xs text-muted-foreground">
                  Немає інших активних показників магазину.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {storeMetrics.map((metric) => (
                    <KpiCard
                      key={metric.id}
                      metric={metric}
                      value={storeValueMap.get(metric.id)}
                      previousValue={prevStoreValueMap.get(metric.id)}
                    />
                  ))}
                </div>
              )}
            </CollapsibleRatingSection>

            {/* Блок 3: Рейтинг і показники працівників магазину */}
            {effectiveShowColleagues ? (
              <CollapsibleRatingSection
                icon={<Users className="h-4 w-4" />}
                title="Рейтинг працівників магазину"
                badge={
                  <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                    {storeEmployeeRows.length}
                  </Badge>
                }
                isOpen={sections.isOpen("store_employees")}
                onToggle={() => sections.toggle("store_employees")}
                summary={
                  storeEmployeeRows[0] && storeEmployeeRows[0].hasAnyValue ? (
                    <span>
                      Топ:{" "}
                      <strong className="text-foreground">
                        {storeEmployeeRows[0].displayName}
                      </strong>
                    </span>
                  ) : null
                }
                actions={
                  <>
                    {/* Мобільний вибір метрики сортування */}
                    <div className="w-40 md:hidden">
                      <AppSelect
                        ariaLabel="Сортувати працівників за"
                        size="sm"
                        value={empSortMetricId}
                        onValueChange={(val) => handleToggleEmpSort(val)}
                        className="w-full"
                        options={[
                          { value: "nps", label: "NPS %" },
                          { value: "nps_loyalty", label: "Доля ПЛ %" },
                          { value: "nps_response", label: "Доля відгуків %" },
                          { value: "plan", label: "Виконання плану %" },
                          { value: "name", label: "За алфавітом" },
                          ...employeeMetrics.map((m) => ({
                            value: m.id,
                            label: m.name,
                          })),
                        ]}
                      />
                    </div>

                    {canEditOwnStoreData && selectedStore ? (
                      <>
                        <EditNpsDialog
                          snapshot={effectiveSnapshot}
                          storeName={selectedStore.storeName}
                          storeEmployees={storeEmployees}
                          currentNpsEntries={currentSnapshotNpsEntries}
                          thresholds={settings.npsThresholds}
                          initialTab="employees"
                          allowStoreEdit={isAdmin}
                          trigger={
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="bg-card"
                            >
                              <Trophy className="h-3.5 w-3.5" />
                              <span>NPS працівників</span>
                            </Button>
                          }
                          onSuccess={setFeedback}
                        />
                        <EditValuesDialog
                          snapshot={effectiveSnapshot}
                          metrics={metrics}
                          storeEmployees={storeEmployees}
                          currentValues={currentSnapshotValues}
                          initialTab="employees"
                          trigger={
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="bg-card"
                            >
                              <Users className="h-3.5 w-3.5" />
                              <span>Матриця KPI</span>
                            </Button>
                          }
                          onSuccess={setFeedback}
                        />
                      </>
                    ) : null}
                    {allowPdfExport && selectedStore ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="bg-card"
                        onClick={handleOpenStoreEmployeesPdf}
                        title="Згенерувати PDF рейтингу працівників магазину"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </Button>
                    ) : null}
                  </>
                }
              >

                {storeEmployeeRows.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
                    За цим магазином ще немає працівників або даних у зрізі.
                  </p>
                ) : (
                  <>
                    {/* Десктопна сортована таблиця з розділювачами колонок */}
                    <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-sm md:block dark:shadow-black/30">
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-sm">
                          <thead>
                            <tr>
                              <th className="w-12 border-b border-r border-border border-r-border/70 bg-muted/60 px-2.5 py-2.5 text-center text-xs font-semibold text-muted-foreground">
                                #
                              </th>
                              <th className="min-w-[190px] border-b border-r border-border border-r-border/70 bg-muted/60 px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground">
                                <button
                                  type="button"
                                  onClick={() => handleToggleEmpSort("name")}
                                  className={cn(
                                    "inline-flex items-center gap-1 hover:text-foreground",
                                    empSortMetricId === "name" &&
                                      "text-foreground"
                                  )}
                                >
                                  <span>Працівник</span>
                                  {empSortMetricId === "name" ? (
                                    empSortDir === "asc" ? (
                                      <ArrowUp className="h-3.5 w-3.5" />
                                    ) : (
                                      <ArrowDown className="h-3.5 w-3.5" />
                                    )
                                  ) : (
                                    <ArrowUpDown className="h-3 w-3 opacity-50" />
                                  )}
                                </button>
                              </th>
                              {(
                                [
                                  ["nps", `NPS (≥${settings.npsThresholds.minNpsPercent}%)`],
                                  ["nps_loyalty", `Доля ПЛ (≥${settings.npsThresholds.minLoyaltySharePercent}%)`],
                                  ["nps_response", `Відгуки (≥${settings.npsThresholds.minResponseSharePercent}%)`],
                                  ["plan", "План %"],
                                ] as const
                              ).map(([colKey, colLabel]) => {
                                const isActive = empSortMetricId === colKey;
                                return (
                                  <th
                                    key={colKey}
                                    className="min-w-[115px] border-b border-r border-border border-r-border/70 bg-muted/60 px-2.5 py-2.5 text-right text-xs font-semibold text-muted-foreground last:border-r-0"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleEmpSort(colKey)
                                      }
                                      className={cn(
                                        "inline-flex items-center justify-end gap-1 hover:text-foreground",
                                        isActive && "text-foreground"
                                      )}
                                    >
                                      <span>{colLabel}</span>
                                      {isActive ? (
                                        empSortDir === "asc" ? (
                                          <ArrowUp className="h-3.5 w-3.5" />
                                        ) : (
                                          <ArrowDown className="h-3.5 w-3.5" />
                                        )
                                      ) : (
                                        <ArrowUpDown className="h-3 w-3 opacity-50" />
                                      )}
                                    </button>
                                  </th>
                                );
                              })}
                              {employeeMetrics.map((metric) => {
                                const isActive = empSortMetricId === metric.id;
                                return (
                                  <th
                                    key={metric.id}
                                    className="min-w-[125px] border-b border-r border-border border-r-border/70 bg-muted/60 px-3 py-2.5 text-right text-xs font-semibold text-muted-foreground last:border-r-0"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleEmpSort(metric.id)
                                      }
                                      className={cn(
                                        "inline-flex items-center justify-end gap-1 hover:text-foreground",
                                        isActive && "text-foreground"
                                      )}
                                    >
                                      <span>{metric.name}</span>
                                      {isActive ? (
                                        empSortDir === "asc" ? (
                                          <ArrowUp className="h-3.5 w-3.5" />
                                        ) : (
                                          <ArrowDown className="h-3.5 w-3.5" />
                                        )
                                      ) : (
                                        <ArrowUpDown className="h-3 w-3 opacity-50" />
                                      )}
                                    </button>
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/80">
                            {storeEmployeeRows.map((row, idx) => {
                              const isMe = row.employeeId === currentUserId;
                              return (
                                <tr
                                  key={row.employeeId}
                                  className={cn(
                                    "transition-colors hover:bg-accent/45",
                                    isMe && "bg-primary/8"
                                  )}
                                >
                                  <td className="border-r border-border/70 px-2.5 py-2.5 text-center align-middle">
                                    {empSortMetricId !== "name" &&
                                    row.hasAnyValue ? (
                                      <RankBadge rank={idx + 1} />
                                    ) : (
                                      <span className="text-xs tabular-nums text-muted-foreground">
                                        {idx + 1}
                                      </span>
                                    )}
                                  </td>
                                  <td className="border-r border-border/70 px-3 py-2.5 align-middle">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-medium text-foreground">
                                        {row.displayName}
                                      </span>
                                      {isMe ? (
                                        <Badge
                                          variant="secondary"
                                          className="h-4 px-1.5 text-[10px]"
                                        >
                                          Ви
                                        </Badge>
                                      ) : null}
                                    </div>
                                    {row.positionName ? (
                                      <p className="text-[11px] text-muted-foreground">
                                        {row.positionName}
                                      </p>
                                    ) : null}
                                  </td>
                                  <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle">
                                    <NpsMetricCell
                                      percent={
                                        row.npsComputed.effectiveNpsPercent
                                      }
                                      pass={row.npsComputed.npsPass}
                                      subtitle={
                                        row.npsComputed.totalResponses !== null
                                          ? `${row.npsEntry?.promotersCount ?? 0} / ${row.npsEntry?.passivesCount ?? 0} / ${row.npsEntry?.detractorsCount ?? 0}`
                                          : undefined
                                      }
                                    />
                                  </td>
                                  <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle">
                                    <NpsMetricCell
                                      percent={
                                        row.npsComputed
                                          .effectiveLoyaltySharePercent
                                      }
                                      pass={row.npsComputed.loyaltyPass}
                                      subtitle={
                                        row.npsEntry?.loyaltyChecks !== null &&
                                        row.npsEntry?.loyaltyChecks !==
                                          undefined &&
                                        row.npsEntry?.totalChecks !== null &&
                                        row.npsEntry?.totalChecks !== undefined
                                          ? `${row.npsEntry.loyaltyChecks} / ${row.npsEntry.totalChecks}`
                                          : undefined
                                      }
                                    />
                                  </td>
                                  <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle">
                                    <NpsMetricCell
                                      percent={
                                        row.npsComputed
                                          .effectiveResponseSharePercent
                                      }
                                      pass={row.npsComputed.responsePass}
                                      subtitle={
                                        row.npsComputed.totalResponses !== null
                                          ? `${row.npsComputed.totalResponses} відг.`
                                          : undefined
                                      }
                                    />
                                  </td>
                                  <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle last:border-r-0">
                                    <PlanCompletionCell
                                      percent={
                                        row.planSummary.totalCompletionPercent
                                      }
                                      tone={row.planSummary.tone}
                                      actualAmount={
                                        row.planSummary.totalActualAmount
                                      }
                                      planAmount={
                                        row.planSummary.totalPlanAmount
                                      }
                                      categories={row.planSummary.categories}
                                    />
                                    {row.planTarget &&
                                    (row.planTarget.workingDays > 0 ||
                                      row.planTarget.isManual) ? (
                                      <div className="text-[10px] tabular-nums text-muted-foreground">
                                        {row.planTarget.isManual
                                          ? "вручну"
                                          : `${row.planTarget.workingDays} дн. × ${String(row.planTarget.employmentRate).replace(".", ",")}`}
                                      </div>
                                    ) : null}
                                  </td>
                                  {employeeMetrics.map((metric) => {
                                    const val = row.values.get(metric.id);
                                    const comp =
                                      val && metric.hasTarget
                                        ? calculateTargetCompletionPercent(
                                            val.actualValue,
                                            val.targetValue,
                                            metric.higherIsBetter
                                          )
                                        : null;
                                    return (
                                      <td
                                        key={metric.id}
                                        className="border-r border-border/70 px-3 py-2.5 text-right align-middle last:border-r-0"
                                      >
                                        {val ? (
                                          <div className="space-y-0.5">
                                            <div className="font-semibold tabular-nums text-foreground">
                                              {formatRatingValue(
                                                val.actualValue,
                                                metric.unit
                                              )}
                                            </div>
                                            {metric.hasTarget &&
                                            val.targetValue !== null ? (
                                              <div className="text-[11px] tabular-nums text-muted-foreground">
                                                план{" "}
                                                {formatRatingValue(
                                                  val.targetValue,
                                                  metric.unit
                                                )}
                                                {comp !== null ? (
                                                  <span
                                                    className={cn(
                                                      "ml-1 font-medium",
                                                      comp >= 100
                                                        ? "text-emerald-600 dark:text-emerald-400"
                                                        : comp >= 80
                                                          ? "text-amber-600 dark:text-amber-400"
                                                          : "text-rose-600 dark:text-rose-400"
                                                    )}
                                                  >
                                                    ({comp}%)
                                                  </span>
                                                ) : null}
                                              </div>
                                            ) : null}
                                          </div>
                                        ) : (
                                          <span className="text-xs text-muted-foreground">
                                            —
                                          </span>
                                        )}
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Мобільні картки працівників (< md) */}
                    <div className="space-y-2.5 md:hidden">
                      {storeEmployeeRows.map((row, idx) => {
                        const isMe = row.employeeId === currentUserId;
                        return (
                          <article
                            key={row.employeeId}
                            className={cn(
                              "rounded-xl border border-border bg-card p-3 shadow-xs",
                              isMe && "border-primary/40 bg-primary/[0.04]"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <RankBadge rank={idx + 1} />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-sm font-semibold text-foreground">
                                      {row.displayName}
                                    </span>
                                    {isMe ? (
                                      <Badge
                                        variant="secondary"
                                        className="h-4 px-1.5 text-[10px]"
                                      >
                                        Ви
                                      </Badge>
                                    ) : null}
                                  </div>
                                  {row.positionName ? (
                                    <p className="text-[11px] text-muted-foreground">
                                      {row.positionName}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                            </div>

                            <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-border/70 pt-2">
                              <div className="rounded-lg bg-muted/35 px-2 py-1.5">
                                <p className="text-[10px] text-muted-foreground">
                                  NPS
                                </p>
                                <p
                                  className={cn(
                                    "text-xs font-bold tabular-nums",
                                    row.npsComputed.npsPass === true &&
                                      "text-emerald-700 dark:text-emerald-400",
                                    row.npsComputed.npsPass === false &&
                                      "text-rose-700 dark:text-rose-400"
                                  )}
                                >
                                  {formatRatingValue(
                                    row.npsComputed.effectiveNpsPercent,
                                    "%"
                                  )}
                                </p>
                              </div>
                              <div className="rounded-lg bg-muted/35 px-2 py-1.5">
                                <p className="text-[10px] text-muted-foreground">
                                  Доля ПЛ
                                </p>
                                <p
                                  className={cn(
                                    "text-xs font-bold tabular-nums",
                                    row.npsComputed.loyaltyPass === true &&
                                      "text-emerald-700 dark:text-emerald-400",
                                    row.npsComputed.loyaltyPass === false &&
                                      "text-rose-700 dark:text-rose-400"
                                  )}
                                >
                                  {formatRatingValue(
                                    row.npsComputed
                                      .effectiveLoyaltySharePercent,
                                    "%"
                                  )}
                                </p>
                              </div>
                              <div className="rounded-lg bg-muted/35 px-2 py-1.5">
                                <p className="text-[10px] text-muted-foreground">
                                  Відгуки
                                </p>
                                <p
                                  className={cn(
                                    "text-xs font-bold tabular-nums",
                                    row.npsComputed.responsePass === true &&
                                      "text-emerald-700 dark:text-emerald-400",
                                    row.npsComputed.responsePass === false &&
                                      "text-rose-700 dark:text-rose-400"
                                  )}
                                >
                                  {formatRatingValue(
                                    row.npsComputed
                                      .effectiveResponseSharePercent,
                                    "%"
                                  )}
                                </p>
                              </div>
                            </div>

                            {row.planSummary.hasAnyData ? (
                              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-muted/35 px-2.5 py-1.5">
                                <div className="min-w-0">
                                  <p className="text-[10px] text-muted-foreground">
                                    Виконання плану
                                    {row.planTarget &&
                                    !row.planTarget.isManual &&
                                    row.planTarget.workingDays > 0
                                      ? ` · ${row.planTarget.workingDays} дн. × ${String(row.planTarget.employmentRate).replace(".", ",")}`
                                      : ""}
                                  </p>
                                  <p className="truncate text-[11px] font-medium tabular-nums text-foreground">
                                    {row.planSummary.totalActualAmount !== null
                                      ? `${formatUahAmount(row.planSummary.totalActualAmount)} / `
                                      : "План: "}
                                    {formatUahAmount(
                                      row.planSummary.totalPlanAmount
                                    )}
                                  </p>
                                </div>
                                <PlanCompletionCell
                                  percent={
                                    row.planSummary.totalCompletionPercent
                                  }
                                  tone={row.planSummary.tone}
                                  categories={row.planSummary.categories}
                                />
                              </div>
                            ) : null}

                            {employeeMetrics.length > 0 ? (
                              <div className="mt-2 grid grid-cols-2 gap-2">
                                {employeeMetrics.map((metric) => {
                                  const val = row.values.get(metric.id);
                                  return (
                                    <div
                                      key={metric.id}
                                      className="rounded-lg bg-muted/35 px-2.5 py-1.5"
                                    >
                                      <p className="truncate text-[11px] text-muted-foreground">
                                        {metric.name}
                                      </p>
                                      <p className="text-sm font-semibold tabular-nums text-foreground">
                                        {val
                                          ? formatRatingValue(
                                              val.actualValue,
                                              metric.unit
                                            )
                                          : "—"}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : null}
                          </article>
                        );
                      })}
                    </div>
                  </>
                )}
              </CollapsibleRatingSection>
            ) : null}

            {/* Блок 4: Додаткові мотивації (конструктор програм + мережеві Excel-рейтинги + архівні текстові) */}
            <CollapsibleRatingSection
              icon={<Award className="h-4 w-4" />}
              title={
                isEmployee ? "Додаткові мотивації магазину" : "Додаткові мотивації"
              }
              badge={
                <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                  {activeStoreProgramsCount +
                    activeStoreNetworkMotivationsCount +
                    (isEmployee
                      ? storeLevelMotivations.length
                      : filteredAllMotivations.length)}
                </Badge>
              }
              isOpen={sections.isOpen("store_motivations")}
              onToggle={() => sections.toggle("store_motivations")}
              summary={(() => {
                const list = isEmployee
                  ? storeLevelMotivations
                  : currentMotivations;
                const parts: string[] = [];
                if (activeStoreProgramsCount > 0) {
                  parts.push(`програм: ${activeStoreProgramsCount}`);
                }
                if (activeStoreNetworkMotivationsCount > 0) {
                  parts.push(`Excel-рейтингів: ${activeStoreNetworkMotivationsCount}`);
                }
                if (list.length > 0) {
                  const achieved = list.filter(
                    (m) => m.status === "achieved"
                  ).length;
                  parts.push(`інших: ${achieved}/${list.length}`);
                }
                if (parts.length === 0) return <span>Немає записів</span>;
                return <span>{parts.join(" · ")}</span>;
              })()}
              actions={
                <>
                  {canEditOwnStoreData && effectiveStoreId ? (
                    <MotivationConstructorDialog
                      mode="create"
                      currentUserRole={currentUserRole}
                      ownStoreId={ownStoreId}
                      defaultScope="store"
                      defaultStoreId={effectiveStoreId}
                      periodMonth={effectiveMonth}
                      stores={stores}
                      planCategories={planCategories}
                      onSuccess={setFeedback}
                    />
                  ) : null}

                  {isAdmin && effectiveSnapshot ? (
                    <ImportMotivationsDialog
                      periodMonth={effectiveSnapshot.periodMonth}
                      snapshotDate={effectiveSnapshot.snapshotDate}
                      snapshotLabel={effectiveSnapshot.label}
                      isMonthlySummary={effectiveSnapshot.isMonthlySummary}
                      stores={stores}
                      employees={employees}
                      storeReportAliases={settings.storeReportAliases}
                      onSuccess={setFeedback}
                    />
                  ) : null}

                  {!isEmployee && currentMotivations.length > 0 ? (
                    <>
                      <AppSelect
                        ariaLabel="Фільтр мотивацій за отримувачем"
                        size="sm"
                        value={motEmployeeFilter}
                        onValueChange={setMotEmployeeFilter}
                        className="w-40"
                        options={[
                          { value: "all", label: "Усі (магазин + продавці)" },
                          { value: "store", label: "Лише магазин" },
                          ...storeEmployees.map((e) => ({
                            value: e.id,
                            label: e.displayName,
                          })),
                        ]}
                      />
                      <AppSelect
                        ariaLabel="Фільтр мотивацій за статусом"
                        size="sm"
                        value={motStatusFilter}
                        onValueChange={setMotStatusFilter}
                        className="w-32"
                        options={[
                          { value: "all", label: "Усі статуси" },
                          ...RATING_MOTIVATION_STATUSES.map((st) => ({
                            value: st,
                            label: RATING_MOTIVATION_STATUS_LABELS[st],
                          })),
                        ]}
                      />
                    </>
                  ) : null}
                  {allowPdfExport && selectedStore ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="bg-card"
                      onClick={handleOpenStoreMotivationsPdf}
                      title="Згенерувати PDF по додаткових мотиваціях магазину"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>PDF</span>
                    </Button>
                  ) : null}
                </>
              }
            >
              <div className="space-y-4">
                {effectiveStoreId && activeStoreProgramsCount > 0 ? (
                  <MotivationProgramsSection
                    viewMode="store"
                    currentUserId={currentUserId}
                    currentUserRole={currentUserRole}
                    ownStoreId={ownStoreId}
                    activeStoreId={effectiveStoreId}
                    periodMonth={effectiveMonth}
                    programs={motivationPrograms}
                    logs={motivationProgramLogs}
                    stores={stores}
                    employees={employees}
                    planCategories={planCategories}
                    salaryTaxPercent={settings.salaryConfig.taxPercent}
                    storeSalesDashboard={storeSalesDashboard}
                    storeNpsComputed={storeNpsComputed}
                    employeeNpsById={storeEmployeeNpsById}
                    onFeedback={setFeedback}
                  />
                ) : null}

                {effectiveStoreId && activeStoreNetworkMotivationsCount > 0 ? (
                  <div
                    className={
                      activeStoreProgramsCount > 0
                        ? "border-t border-border/70 pt-3"
                        : undefined
                    }
                  >
                    <StoreMotivationsBoard
                      boards={activeMotivationBoards}
                      entriesByBoardId={motivationEntriesByBoardId}
                      storeId={effectiveStoreId}
                      storeEmployeeIds={activeStoreEmployeeIds}
                      storeOnly={isEmployee}
                    />
                  </div>
                ) : null}

                {(() => {
                  const visibleMotivations = isEmployee
                    ? storeLevelMotivations
                    : filteredAllMotivations;

                  if (visibleMotivations.length === 0) {
                    if (
                      activeStoreNetworkMotivationsCount > 0 ||
                      activeStoreProgramsCount > 0
                    ) {
                      return null;
                    }
                    return (
                      <p className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-xs text-muted-foreground">
                        {isEmployee
                          ? "Додаткових мотивацій магазину в цьому зрізі поки немає."
                          : "Додаткових мотивацій у цьому зрізі поки немає. Натисніть «Створити мотивацію» у шапці блоку."}
                      </p>
                    );
                  }

                  return (
                    <div className="space-y-2">
                      {(activeStoreNetworkMotivationsCount > 0 ||
                        activeStoreProgramsCount > 0) && (
                        <div className="flex items-center gap-1.5 border-t border-border/70 pt-3 text-xs font-semibold text-foreground">
                          <Award className="h-3.5 w-3.5 text-primary" />
                          <span>
                            Текстові мотивації ({visibleMotivations.length})
                          </span>
                        </div>
                      )}
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {visibleMotivations.map((mot) => {
                      const emp = mot.employeeId
                        ? employeeById.get(mot.employeeId)
                        : null;
                      const isConfirming = confirmDeleteMotId === mot.id;
                      const isBusy = busyMotId === mot.id;

                      return (
                        <article
                          key={mot.id}
                          className="flex flex-col justify-between rounded-xl border border-border bg-card p-3.5 shadow-xs dark:shadow-black/20"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <Badge
                                variant={
                                  mot.employeeId ? "secondary" : "outline"
                                }
                                className="h-5 gap-1 px-1.5 text-[11px] font-normal"
                              >
                                {mot.employeeId ? (
                                  <>
                                    <User className="h-2.5 w-2.5" />
                                    <span>{emp?.displayName ?? "Працівник"}</span>
                                  </>
                                ) : (
                                  <>
                                    <Store className="h-2.5 w-2.5" />
                                    <span>Магазин</span>
                                  </>
                                )}
                              </Badge>
                              <MotivationStatusBadge status={mot.status} />
                            </div>

                            <h3 className="text-sm font-semibold text-foreground">
                              {mot.title}
                            </h3>

                            {mot.rewardText ? (
                              <p className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                                {mot.rewardText}
                              </p>
                            ) : null}

                            {mot.progressText ? (
                              <p className="text-xs text-muted-foreground">
                                Прогрес:{" "}
                                <strong className="font-medium text-foreground">
                                  {mot.progressText}
                                </strong>
                              </p>
                            ) : null}

                            {mot.comment ? (
                              <p className="text-[11px] text-muted-foreground">
                                {mot.comment}
                              </p>
                            ) : null}
                          </div>

                          {canEditOwnStoreData ? (
                            <div className="mt-3 flex items-center justify-end gap-1 border-t border-border/70 pt-2">
                              {isConfirming ? (
                                <div className="inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/5 px-1.5 py-0.5">
                                  <span className="text-[11px] font-medium text-destructive">
                                    Видалити?
                                  </span>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="destructive"
                                    className="h-6 px-2 text-xs"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleDeleteMotivation(mot.id)
                                    }
                                  >
                                    {isBusy ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      "Так"
                                    )}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-1.5 text-xs"
                                    onClick={() => setConfirmDeleteMotId(null)}
                                  >
                                    Ні
                                  </Button>
                                </div>
                              ) : (
                                <>
                                  <MotivationDialog
                                    mode="edit"
                                    snapshotId={effectiveSnapshot.id}
                                    storeEmployees={storeEmployees}
                                    motivation={mot}
                                    onSuccess={setFeedback}
                                  />
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                    onClick={() =>
                                      setConfirmDeleteMotId(mot.id)
                                    }
                                    aria-label="Видалити мотивацію"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              )}
                            </div>
                          ) : null}
                        </article>
                      );
                    })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </CollapsibleRatingSection>
          </div>
        )
      ) : (
        /* ====================================================================
         * ВКЛАДКА 2 / ГОЛОВНИЙ ЕКРАН АДМІНА: ОГЛЯД МЕРЕЖІ ЗА ЗРІЗОМ
         * ==================================================================== */
        <div className="space-y-3.5">
          {/* Мета-панель мережевого зрізу + кнопка «Розгорнути все / Згорнути все» + «Закрити місяць» */}
          {isAdmin && effectiveAdminSlice ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/25 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="font-semibold text-foreground">
                  {effectiveAdminSlice.label}
                </span>
                <span className="text-muted-foreground">
                  ({formatDateUk(effectiveAdminSlice.snapshotDate)})
                </span>
                {effectiveAdminSlice.isMonthlySummary ? (
                  <Badge className="h-5 gap-1 bg-amber-500/15 px-1.5 text-[11px] font-medium text-amber-700 hover:bg-amber-500/15 dark:text-amber-300">
                    <Trophy className="h-3 w-3" />
                    <span>Підсумок місяця</span>
                  </Badge>
                ) : null}
                {effectiveAdminSlice.notes ? (
                  <span className="text-muted-foreground">
                    · {effectiveAdminSlice.notes}
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 bg-card px-2.5 text-xs"
                  onClick={() =>
                    sections.setMany(
                      NETWORK_SECTION_KEYS,
                      !anyNetworkSectionOpen
                    )
                  }
                >
                  {anyNetworkSectionOpen ? (
                    <>
                      <ChevronsDownUp className="h-3.5 w-3.5" />
                      <span>Згорнути все</span>
                    </>
                  ) : (
                    <>
                      <ChevronsUpDown className="h-3.5 w-3.5" />
                      <span>Розгорнути все</span>
                    </>
                  )}
                </Button>

                {renderCloseMonthControl()}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/25 px-3.5 py-2.5 text-xs text-muted-foreground">
              <div>
                Зведений рейтинг мережі за{" "}
                <strong className="text-foreground">
                  {formatPeriodMonthUk(effectiveMonth)}
                </strong>
                {activeNetworkSliceMeta ? (
                  <>
                    {" "}
                    · звіт{" "}
                    <strong className="text-foreground">
                      {activeNetworkSliceMeta.label}
                    </strong>{" "}
                    ({formatDateUk(activeNetworkSliceMeta.snapshotDate)})
                  </>
                ) : (
                  " (для кожного магазину береться «Підсумок місяця» або найсвіжіший зріз)"
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {networkSliceDatesMeta.length > 1 ? (
                  <AppSelect
                    ariaLabel="Зріз мережі"
                    size="sm"
                    value={effectiveNetworkSliceDate ?? ""}
                    onValueChange={setSelectedNetworkSliceDateState}
                    className="w-52"
                    options={networkSliceDatesMeta.map((s) => ({
                      value: s.snapshotDate,
                      label: s.isMonthlySummary ? `★ ${s.label}` : s.label,
                      hint: formatDateUk(s.snapshotDate) ?? s.snapshotDate,
                    }))}
                  />
                ) : null}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 bg-card px-2.5 text-xs text-foreground"
                  onClick={() =>
                    sections.setMany(
                      NETWORK_SECTION_KEYS,
                      !anyNetworkSectionOpen
                    )
                  }
                >
                  {anyNetworkSectionOpen ? (
                    <>
                      <ChevronsDownUp className="h-3.5 w-3.5" />
                      <span>Згорнути все</span>
                    </>
                  ) : (
                    <>
                      <ChevronsUpDown className="h-3.5 w-3.5" />
                      <span>Розгорнути все</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* Блок 1: NPS та програма лояльності мережі (згортаний) */}
          <CollapsibleRatingSection
            icon={<Globe2 className="h-4 w-4" />}
            title="NPS та програма лояльності мережі"
            badge={
              networkImportedStoreRows.length > 0 ? (
                <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                  {networkImportedStoreRows.length} маг.
                </Badge>
              ) : null
            }
            isOpen={sections.isOpen("net_nps")}
            onToggle={() => sections.toggle("net_nps")}
            summary={
              networkTotalBenchmark ? (
                <>
                  <span
                    className={cn(
                      "rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                      networkTotalBenchmark.computed.npsPass === true
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : networkTotalBenchmark.computed.npsPass === false
                          ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                          : "border-border bg-muted/40 text-foreground"
                    )}
                  >
                    NPS:{" "}
                    {formatRatingValue(
                      networkTotalBenchmark.computed.effectiveNpsPercent,
                      "%"
                    )}
                  </span>
                  <span
                    className={cn(
                      "rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                      networkTotalBenchmark.computed.loyaltyPass === true
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : networkTotalBenchmark.computed.loyaltyPass === false
                          ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                          : "border-border bg-muted/40 text-foreground"
                    )}
                  >
                    ПЛ:{" "}
                    {formatRatingValue(
                      networkTotalBenchmark.computed
                        .effectiveLoyaltySharePercent,
                      "%"
                    )}
                  </span>
                  <span
                    className={cn(
                      "rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                      networkTotalBenchmark.computed.responsePass === true
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : networkTotalBenchmark.computed.responsePass === false
                          ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                          : "border-border bg-muted/40 text-foreground"
                    )}
                  >
                    Відг:{" "}
                    {formatRatingValue(
                      networkTotalBenchmark.computed
                        .effectiveResponseSharePercent,
                      "%"
                    )}
                  </span>
                </>
              ) : (
                <span>Звіти НПС / КЛ ще не завантажено</span>
              )
            }
            actions={
              <>
                {isAdmin && effectiveAdminSlice ? (
                  <NetworkNpsImportDialog
                    slice={{
                      periodMonth: effectiveAdminSlice.periodMonth,
                      snapshotDate: effectiveAdminSlice.snapshotDate,
                      label: effectiveAdminSlice.label,
                      isMonthlySummary: effectiveAdminSlice.isMonthlySummary,
                    }}
                    stores={stores}
                    storeReportAliases={settings.storeReportAliases}
                    npsThresholds={settings.npsThresholds}
                    onSuccess={handleNetworkImportSuccess}
                  />
                ) : null}
                {allowPdfExport ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="bg-card"
                    onClick={handleOpenNetworkNpsPdf}
                    title="Згенерувати PDF по NPS та програмі лояльності мережі"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>PDF</span>
                  </Button>
                ) : null}
              </>
            }
          >

            {networkTotalBenchmark || networkRegionBenchmarks.length > 0 ? (
              <div className="space-y-3">
              {networkTotalBenchmark ? (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.04] p-3.5 shadow-xs dark:bg-amber-500/[0.07]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Globe2 className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      <h2 className="text-sm font-semibold text-foreground">
                        Загальний підсумок — {networkTotalBenchmark.entry.storeName}
                      </h2>
                      <Badge variant="outline" className="text-[11px]">
                        Магазинів: {networkImportedStoreRows.length}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">
                      {networkTotalBenchmark.entry.loyaltyChecks !== null &&
                      networkTotalBenchmark.entry.totalChecks !== null ? (
                        <span>
                          Чеки ПЛ:{" "}
                          <strong className="text-foreground">
                            {networkTotalBenchmark.entry.loyaltyChecks}
                          </strong>{" "}
                          з {networkTotalBenchmark.entry.totalChecks}
                        </span>
                      ) : null}
                      {networkTotalBenchmark.computed.totalResponses !== null ? (
                        <span>
                          Відгуки:{" "}
                          <strong className="text-foreground">
                            {networkTotalBenchmark.computed.totalResponses}
                          </strong>{" "}
                          (9–10: {networkTotalBenchmark.entry.promotersCount ?? 0} ·
                          7–8: {networkTotalBenchmark.entry.passivesCount ?? 0} ·
                          0–6: {networkTotalBenchmark.entry.detractorsCount ?? 0})
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-card px-3 py-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        NPS мережі
                      </span>
                      <NpsMetricCell
                        percent={
                          networkTotalBenchmark.computed.effectiveNpsPercent
                        }
                        pass={networkTotalBenchmark.computed.npsPass}
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-card px-3 py-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        Доля ПЛ мережі
                      </span>
                      <NpsMetricCell
                        percent={
                          networkTotalBenchmark.computed
                            .effectiveLoyaltySharePercent
                        }
                        pass={networkTotalBenchmark.computed.loyaltyPass}
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-card px-3 py-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        Проникнення мережі
                      </span>
                      <NpsMetricCell
                        percent={
                          networkTotalBenchmark.computed
                            .effectiveResponseSharePercent
                        }
                        pass={networkTotalBenchmark.computed.responsePass}
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {networkRegionBenchmarks.length > 0 ? (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => setNetworkRegionFilter("all")}
                    className={cn(
                      "flex flex-col justify-between rounded-xl border p-3 text-left transition-colors",
                      effectiveRegionFilter === "all"
                        ? "border-primary bg-primary/[0.06] shadow-xs"
                        : "border-border bg-card hover:bg-accent/40"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        Усі регіони
                      </span>
                      <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                        {networkImportedStoreRows.length}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      Показати повний рейтинг усіх магазинів мережі
                    </p>
                  </button>

                  {networkRegionBenchmarks.map(
                    ({ entry, storeCount, computed }) => {
                      const isActive =
                        effectiveRegionFilter === entry.storeName;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() =>
                            setNetworkRegionFilter(
                              isActive ? "all" : entry.storeName
                            )
                          }
                          className={cn(
                            "flex flex-col justify-between rounded-xl border p-3 text-left transition-colors",
                            isActive
                              ? "border-primary bg-primary/[0.06] shadow-xs"
                              : "border-border bg-card hover:bg-accent/40"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-foreground">
                              {entry.storeName}
                            </span>
                            {storeCount > 0 ? (
                              <Badge
                                variant="outline"
                                className="h-5 shrink-0 px-1.5 text-[10px]"
                              >
                                {storeCount}
                              </Badge>
                            ) : null}
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] tabular-nums">
                            <span>
                              NPS:{" "}
                              <strong
                                className={cn(
                                  computed.npsPass === true &&
                                    "text-emerald-700 dark:text-emerald-400",
                                  computed.npsPass === false &&
                                    "text-rose-700 dark:text-rose-400"
                                )}
                              >
                                {formatRatingValue(
                                  computed.effectiveNpsPercent,
                                  "%"
                                )}
                              </strong>
                            </span>
                            <span>
                              ПЛ:{" "}
                              <strong
                                className={cn(
                                  computed.loyaltyPass === true &&
                                    "text-emerald-700 dark:text-emerald-400",
                                  computed.loyaltyPass === false &&
                                    "text-rose-700 dark:text-rose-400"
                                )}
                              >
                                {formatRatingValue(
                                  computed.effectiveLoyaltySharePercent,
                                  "%"
                                )}
                              </strong>
                            </span>
                            <span>
                              Відг:{" "}
                              <strong
                                className={cn(
                                  computed.responsePass === true &&
                                    "text-emerald-700 dark:text-emerald-400",
                                  computed.responsePass === false &&
                                    "text-rose-700 dark:text-rose-400"
                                )}
                              >
                                {formatRatingValue(
                                  computed.effectiveResponseSharePercent,
                                  "%"
                                )}
                              </strong>
                            </span>
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>
              ) : null}
              </div>
            ) : isAdmin ? (
              <div className="rounded-xl border border-dashed border-border bg-card px-4 py-5 text-center text-xs text-muted-foreground">
                Мережеві Excel-звіти НПС і КЛ ще не завантажені в цей зріз —
                натисніть{" "}
                <strong className="text-foreground">«Автоімпорт NPS + ПЛ»</strong>{" "}
                вище або відкрийте підключений магазин у таблиці нижче для
                внесення продавців і мотивацій.
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-card px-4 py-5 text-center text-xs text-muted-foreground">
                Мережеві звіти НПС і КЛ за цей період ще не завантажено.
              </div>
            )}
          </CollapsibleRatingSection>

          {/* Блок 2: Виконання плану продажів по підключених магазинах (згортаний) */}
          {isAdmin || networkPlanSummary.hasAny ? (
            <CollapsibleRatingSection
              icon={<Target className="h-4 w-4" />}
              title="Виконання плану продажів"
              badge={
                <>
                  <Badge variant="outline" className="text-[11px] font-normal">
                    {formatPeriodMonthUk(effectiveMonth)}
                  </Badge>
                  {activeMonthSharesLabel ? (
                    <Badge
                      variant="secondary"
                      className={cn(
                        "hidden text-[10px] font-normal tabular-nums sm:inline-flex",
                        activeMonthNetworkShares.source === "monthly" &&
                          "border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      )}
                      title={
                        activeMonthNetworkShares.source === "monthly"
                          ? `Частки задано індивідуально на ${formatPeriodMonthUk(effectiveMonth)}`
                          : activeMonthNetworkShares.source ===
                                "inherited_monthly" &&
                              activeMonthNetworkShares.sourceMonth
                            ? `Частки успадковано з ${formatPeriodMonthUk(activeMonthNetworkShares.sourceMonth)}`
                            : "Частки за замовчуванням"
                      }
                    >
                      {activeMonthSharesLabel}
                    </Badge>
                  ) : null}
                </>
              }
              isOpen={sections.isOpen("net_plan")}
              onToggle={() => sections.toggle("net_plan")}
              summary={
                networkPlanSummary.hasAny ? (
                  <>
                    {networkPlanSummary.completionPercent !== null ? (
                      <span
                        className={cn(
                          "rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                          networkPlanSummary.tone === "good" &&
                            "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                          networkPlanSummary.tone === "warn" &&
                            "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                          networkPlanSummary.tone === "bad" &&
                            "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                        )}
                      >
                        {formatRatingValue(
                          networkPlanSummary.completionPercent,
                          "%"
                        )}
                      </span>
                    ) : null}
                    <span className="tabular-nums">
                      {networkPlanSummary.totalActual !== null
                        ? `${formatUahAmount(networkPlanSummary.totalActual)} / `
                        : "План: "}
                      {formatUahAmount(networkPlanSummary.totalPlan)}
                    </span>
                    <span>
                      ({networkPlanSummary.storesWithPlan}/
                      {networkPlanSummary.totalConnectedStores} маг.)
                    </span>
                  </>
                ) : (
                  <span>План ще не задано</span>
                )
              }
              actions={
                <>
                  {isAdmin && effectiveAdminSlice ? (
                    <>
                      <ImportSalesPlanDialog
                        periodMonth={effectiveAdminSlice.periodMonth}
                        snapshotDate={effectiveAdminSlice.snapshotDate}
                        sliceLabel={effectiveAdminSlice.label}
                        stores={stores}
                        storeReportAliases={settings.storeReportAliases}
                        snapshotsByStoreId={
                          effectiveAdminSlice.snapshotsByStoreId
                        }
                        planCategories={planCategories}
                        monthlyPlanShares={monthlyPlanShares}
                        storePlans={storePlans}
                        closedMonths={settings.closedMonths}
                        onSuccess={handlePlanSaveSuccess}
                      />
                      <EditStorePlanDialog
                        periodMonth={effectiveAdminSlice.periodMonth}
                        snapshotDate={effectiveAdminSlice.snapshotDate}
                        sliceLabel={effectiveAdminSlice.label}
                        stores={stores}
                        snapshotsByStoreId={
                          effectiveAdminSlice.snapshotsByStoreId
                        }
                        planCategories={planCategories}
                        monthlyPlanShares={monthlyPlanShares}
                        storePlans={storePlans}
                        planActuals={planActuals}
                        closedMonths={settings.closedMonths}
                        onSuccess={handlePlanSaveSuccess}
                      />
                    </>
                  ) : null}
                  {allowPdfExport ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="bg-card"
                      onClick={handleOpenNetworkPlanPdf}
                      title="Згенерувати PDF по виконанню плану мережі"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>PDF</span>
                    </Button>
                  ) : null}
                </>
              }
            >
              {networkPlanSummary.hasAny ? (
                <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs dark:shadow-black/20">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        Сумарний факт / план підключених магазинів (
                        {networkPlanSummary.storesWithPlan} з{" "}
                        {networkPlanSummary.totalConnectedStores})
                      </p>
                      <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
                        <span className="text-xl font-bold text-foreground">
                          {networkPlanSummary.totalActual !== null
                            ? formatUahAmount(networkPlanSummary.totalActual)
                            : "—"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          / {formatUahAmount(networkPlanSummary.totalPlan)}
                        </span>
                      </div>
                    </div>

                    <PlanCompletionCell
                      percent={networkPlanSummary.completionPercent}
                      tone={networkPlanSummary.tone}
                    />
                  </div>

                  {networkPlanSummary.categories.length > 0 ? (
                    <div
                      className={cn(
                        "mt-3 grid gap-2",
                        networkPlanSummary.categories.length >= 4
                          ? "sm:grid-cols-2 lg:grid-cols-4"
                          : "sm:grid-cols-3"
                      )}
                    >
                      {networkPlanSummary.categories.map((cat) => (
                        <div
                          key={cat.categoryId}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-foreground">
                              {cat.name}{" "}
                              <span className="text-[10px] text-muted-foreground">
                                (
                                {activeMonthNetworkShares.shares[
                                  cat.categoryId
                                ] ?? 0}
                                %)
                              </span>
                            </p>
                            <p className="truncate text-[11px] tabular-nums text-muted-foreground">
                              {cat.actual !== null
                                ? formatUahAmount(cat.actual)
                                : "—"}{" "}
                              / {formatUahAmount(cat.plan)}
                            </p>
                          </div>
                          <PlanCompletionCell
                            percent={cat.percent}
                            tone={cat.tone}
                          />
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {networkPlanSummary.storeBreakdown.length > 0 ? (
                    <div className="mt-3 border-t border-border/70 pt-3">
                      <p className="mb-2 text-[11px] font-medium text-muted-foreground">
                        {isAdmin
                          ? "По підключених магазинах — натисніть, щоб відкрити повну таблицю продавців і ЗП:"
                          : "По підключених магазинах:"}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {networkPlanSummary.storeBreakdown.map((st) => {
                          const isOwn = st.storeId === ownStoreId;
                          const canOpen = isAdmin || isOwn;
                          const content = (
                            <>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <Store className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                  <span className="truncate text-xs font-semibold text-foreground">
                                    {st.storeName}
                                  </span>
                                  {isOwn ? (
                                    <Badge
                                      variant="secondary"
                                      className="h-4 px-1.5 text-[10px]"
                                    >
                                      Мій
                                    </Badge>
                                  ) : null}
                                </div>
                                <p className="mt-0.5 truncate text-[11px] tabular-nums text-muted-foreground">
                                  {st.totalActual !== null
                                    ? formatUahAmount(st.totalActual)
                                    : "—"}{" "}
                                  / {formatUahAmount(st.totalPlan)}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <PlanCompletionCell
                                  percent={st.percent}
                                  tone={st.tone}
                                />
                                {canOpen ? (
                                  <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-primary">
                                    <span>Таблиця</span>
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  </span>
                                ) : null}
                              </div>
                            </>
                          );

                          if (canOpen) {
                            return (
                              <button
                                key={st.storeId}
                                type="button"
                                onClick={() => {
                                  if (isAdmin) {
                                    setAdminTab("slice");
                                    setDrilldownStoreIdState(st.storeId);
                                  } else {
                                    setViewTab("store");
                                  }
                                }}
                                className={cn(
                                  "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/[0.04]",
                                  isOwn
                                    ? "border-primary/30 bg-primary/[0.03]"
                                    : "border-border/70 bg-muted/15"
                                )}
                              >
                                {content}
                              </button>
                            );
                          }

                          return (
                            <div
                              key={st.storeId}
                              className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/15 px-3 py-2"
                            >
                              {content}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : isAdmin ? (
                <div className="rounded-xl border border-dashed border-border bg-card px-4 py-4 text-center text-xs text-muted-foreground">
                  Місячні плани магазинів за {formatPeriodMonthUk(effectiveMonth)}{" "}
                  ще не задано — натисніть{" "}
                  <strong className="text-foreground">«План і частки»</strong>{" "}
                  або{" "}
                  <strong className="text-foreground">«Імпорт плану (Excel)»</strong>,
                  після чого магазини зможуть розподілити план між працівниками за
                  робочими днями та ставкою.
                </div>
              ) : null}
            </CollapsibleRatingSection>
          ) : null}

          {/* Блок 3: Інші показники (KPI) по мережі (згортаний) */}
          {storeMetrics.length > 0 ? (
            <CollapsibleRatingSection
              icon={<BarChart3 className="h-4 w-4" />}
              title="Інші показники (KPI) мережі"
              badge={
                <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                  {storeMetrics.length}
                </Badge>
              }
              isOpen={sections.isOpen("net_kpi")}
              onToggle={() => sections.toggle("net_kpi")}
              summary={(() => {
                const filled = networkKpiSummary.filter(
                  (k) => k.headlineValue !== null
                );
                if (filled.length === 0) return <span>Дані ще не внесено</span>;
                return (
                  <>
                    {filled.slice(0, 3).map((item) => (
                      <span
                        key={item.metric.id}
                        className="rounded-md border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] tabular-nums text-foreground"
                      >
                        {item.metric.name}:{" "}
                        <strong>
                          {formatRatingValue(
                            item.headlineValue,
                            item.metric.unit
                          )}
                        </strong>
                      </span>
                    ))}
                  </>
                );
              })()}
              actions={
                allowPdfExport ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="bg-card"
                    onClick={handleOpenNetworkKpiPdf}
                    title="Згенерувати PDF по інших показниках (KPI) мережі"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>PDF</span>
                  </Button>
                ) : null
              }
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {networkKpiSummary.map((item) => {
                  const badgeColor =
                    item.completionPercent === null
                      ? ""
                      : item.completionPercent >= 100
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : item.completionPercent >= 80
                          ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300";

                  return (
                    <div
                      key={item.metric.id}
                      className="flex flex-col justify-between rounded-xl border border-border bg-card p-3.5 shadow-xs dark:shadow-black/20"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="block truncate text-xs font-medium text-muted-foreground">
                            {item.metric.name}
                          </span>
                          <span className="text-[10px] text-muted-foreground/80">
                            {item.isAverageMetric
                              ? "Середнє по мережі"
                              : "Сума по мережі"}
                          </span>
                        </div>
                        {item.completionPercent !== null ? (
                          <span
                            className={cn(
                              "shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                              badgeColor
                            )}
                          >
                            {item.completionPercent}%
                          </span>
                        ) : (
                          <Badge
                            variant="outline"
                            className="h-5 shrink-0 px-1.5 text-[10px] font-normal tabular-nums"
                          >
                            {item.storesCount}/{stores.length}
                          </Badge>
                        )}
                      </div>

                      <div className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-foreground">
                        {item.headlineValue !== null
                          ? formatRatingValue(
                              item.headlineValue,
                              item.metric.unit
                            )
                          : "—"}
                      </div>

                      <div className="mt-2 space-y-0.5 text-[11px] text-muted-foreground">
                        {item.secondaryAverage !== null ? (
                          <p className="tabular-nums">
                            Середнє на маг.:{" "}
                            <strong className="font-medium text-foreground">
                              {formatRatingValue(
                                item.secondaryAverage,
                                item.metric.unit
                              )}
                            </strong>
                          </p>
                        ) : null}
                        {item.targetValue !== null ? (
                          <p className="tabular-nums">
                            План:{" "}
                            <strong className="font-medium text-foreground">
                              {formatRatingValue(
                                item.targetValue,
                                item.metric.unit
                              )}
                            </strong>
                          </p>
                        ) : null}
                        {item.leader ? (
                          <p className="truncate">
                            Лідер:{" "}
                            <strong className="font-medium text-foreground">
                              {item.leader.storeName}
                            </strong>{" "}
                            (
                            {formatRatingValue(
                              item.leader.value,
                              item.metric.unit
                            )}
                            )
                          </p>
                        ) : (
                          <p>Дані по магазинах ще не внесено</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CollapsibleRatingSection>
          ) : null}

          {/* Блок 4: Рейтинг магазинів мережі (згортаний) */}
          <CollapsibleRatingSection
            icon={<Building2 className="h-4 w-4" />}
            title="Рейтинг магазинів мережі"
            badge={
              <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                {visibleNetworkStoreRows.length}
              </Badge>
            }
            isOpen={sections.isOpen("net_stores")}
            onToggle={() => sections.toggle("net_stores")}
            summary={
              networkStoreRows.length > 0 ? (
                <>
                  <span>
                    Підключено:{" "}
                    <strong className="text-foreground">{stores.length}</strong>
                  </span>
                  {networkStoreRows[0] ? (
                    <span>
                      · Топ:{" "}
                      <strong className="text-foreground">
                        {networkStoreRows[0].storeName}
                      </strong>
                    </span>
                  ) : null}
                </>
              ) : (
                <span>Немає зрізів</span>
              )
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin ? (
                  <OverallRatingSettingsDialog
                    config={settings.overallRatingConfig}
                    planCategories={planCategories}
                    npsThresholds={settings.npsThresholds}
                    onSuccess={setFeedback}
                  />
                ) : null}
                {networkStoreRows.length > connectedNetworkRowsCount &&
                connectedNetworkRowsCount > 0 ? (
                  <div
                    role="tablist"
                    aria-label="Фільтр магазинів мережі"
                    className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!networkOnlyConnected}
                      onClick={() => setNetworkOnlyConnected(false)}
                      className={cn(
                        "h-6 rounded-md px-2 text-[11px] font-medium transition-colors",
                        !networkOnlyConnected
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Усі ({networkStoreRows.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={networkOnlyConnected}
                      onClick={() => setNetworkOnlyConnected(true)}
                      className={cn(
                        "h-6 rounded-md px-2 text-[11px] font-medium transition-colors",
                        networkOnlyConnected
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Підключені ({connectedNetworkRowsCount})
                    </button>
                  </div>
                ) : null}
                {effectiveRegionFilter !== "all" ? (
                  <Badge variant="secondary" className="gap-1 text-xs">
                    <span>{effectiveRegionFilter}</span>
                    <button
                      type="button"
                      onClick={() => setNetworkRegionFilter("all")}
                      aria-label="Скинути фільтр регіону"
                      className="ml-0.5 rounded hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : null}
                {allowPdfExport ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="bg-card"
                    onClick={handleOpenNetworkStoresPdf}
                    title="Згенерувати PDF рейтингу магазинів мережі"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>PDF</span>
                  </Button>
                ) : null}
              </div>
            }
          >

            {visibleNetworkStoreRows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
                За {formatPeriodMonthUk(effectiveMonth)} ще немає зрізів по
                магазинах.
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm dark:shadow-black/30">
                <div className="max-h-[72dvh] overflow-auto">
                  <table className="w-full border-separate border-spacing-0 text-left text-sm">
                    <thead className="sticky top-0 z-20">
                      <tr>
                        <th className="sticky left-0 top-0 z-30 w-11 min-w-11 max-w-11 border-b-2 border-r border-border bg-muted px-2 py-2.5 text-center text-xs font-semibold text-muted-foreground">
                          #
                        </th>
                        <th className="sticky left-11 top-0 z-30 min-w-[205px] border-b-2 border-r border-border bg-muted px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground shadow-[2px_0_4px_-2px_rgba(0,0,0,0.2)]">
                          <button
                            type="button"
                            onClick={() => {
                              if (netStoreSortKey === "name") {
                                setNetStoreSortDir((d) =>
                                  d === "asc" ? "desc" : "asc"
                                );
                              } else {
                                setNetStoreSortKey("name");
                                setNetStoreSortDir("asc");
                              }
                            }}
                            className="inline-flex items-center gap-1 hover:text-foreground"
                          >
                            <span>Магазин</span>
                            <ArrowUpDown className="h-3 w-3 opacity-50" />
                          </button>
                        </th>
                        {(
                          [
                            ["overall", "Загальний рейтинг"],
                            ["plan", "План (Оборот)"],
                          ] as const
                        ).map(([colKey, colLabel]) => {
                          const isActive = netStoreSortKey === colKey;
                          return (
                            <th
                              key={colKey}
                              className="sticky top-0 z-20 min-w-[110px] max-w-[132px] border-b-2 border-r border-border bg-muted px-2.5 py-2 text-right text-xs font-semibold leading-tight text-muted-foreground whitespace-normal last:border-r-0"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (netStoreSortKey === colKey) {
                                    setNetStoreSortDir((d) =>
                                      d === "asc" ? "desc" : "asc"
                                    );
                                  } else {
                                    setNetStoreSortKey(colKey);
                                    setNetStoreSortDir("desc");
                                  }
                                }}
                                className={cn(
                                  "inline-flex items-center justify-end gap-1 text-right hover:text-foreground",
                                  isActive && "text-foreground"
                                )}
                              >
                                <span>{colLabel}</span>
                                {isActive ? (
                                  netStoreSortDir === "asc" ? (
                                    <ArrowUp className="h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                                  )
                                ) : (
                                  <ArrowUpDown className="h-3 w-3 shrink-0 opacity-50" />
                                )}
                              </button>
                            </th>
                          );
                        })}
                        {activePlanRootCategories.map((cat) => {
                          const colKey = `plan_cat:${cat.id}`;
                          const isActive = netStoreSortKey === colKey;
                          return (
                            <th
                              key={colKey}
                              className="sticky top-0 z-20 min-w-[112px] max-w-[138px] border-b-2 border-r border-border bg-muted px-2.5 py-2 text-right text-xs font-semibold leading-tight text-muted-foreground whitespace-normal last:border-r-0"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (netStoreSortKey === colKey) {
                                    setNetStoreSortDir((d) =>
                                      d === "asc" ? "desc" : "asc"
                                    );
                                  } else {
                                    setNetStoreSortKey(colKey);
                                    setNetStoreSortDir("desc");
                                  }
                                }}
                                className={cn(
                                  "inline-flex items-center justify-end gap-1 text-right hover:text-foreground",
                                  isActive && "text-foreground"
                                )}
                              >
                                <span>{cat.name}</span>
                                {isActive ? (
                                  netStoreSortDir === "asc" ? (
                                    <ArrowUp className="h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                                  )
                                ) : (
                                  <ArrowUpDown className="h-3 w-3 shrink-0 opacity-50" />
                                )}
                              </button>
                            </th>
                          );
                        })}
                        {(
                          [
                            ["nps", "NPS %"],
                            ["nps_loyalty", "Доля ПЛ %"],
                            ["nps_response", "Проникнення %"],
                          ] as const
                        ).map(([colKey, colLabel]) => {
                          const isActive = netStoreSortKey === colKey;
                          return (
                            <th
                              key={colKey}
                              className="sticky top-0 z-20 min-w-[112px] border-b-2 border-r border-border bg-muted px-2.5 py-2 text-right text-xs font-semibold leading-tight text-muted-foreground whitespace-normal last:border-r-0"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (netStoreSortKey === colKey) {
                                    setNetStoreSortDir((d) =>
                                      d === "asc" ? "desc" : "asc"
                                    );
                                  } else {
                                    setNetStoreSortKey(colKey);
                                    setNetStoreSortDir("desc");
                                  }
                                }}
                                className={cn(
                                  "inline-flex items-center justify-end gap-1 text-right hover:text-foreground",
                                  isActive && "text-foreground"
                                )}
                              >
                                <span>{colLabel}</span>
                                {isActive ? (
                                  netStoreSortDir === "asc" ? (
                                    <ArrowUp className="h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                                  )
                                ) : (
                                  <ArrowUpDown className="h-3 w-3 shrink-0 opacity-50" />
                                )}
                              </button>
                            </th>
                          );
                        })}
                        {storeMetrics.map((metric) => {
                          const isActive = netStoreSortKey === metric.id;
                          return (
                            <th
                              key={metric.id}
                              className="sticky top-0 z-20 min-w-[112px] border-b-2 border-r border-border bg-muted px-2.5 py-2 text-right text-xs font-semibold leading-tight text-muted-foreground whitespace-normal last:border-r-0"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (netStoreSortKey === metric.id) {
                                    setNetStoreSortDir((d) =>
                                      d === "asc" ? "desc" : "asc"
                                    );
                                  } else {
                                    setNetStoreSortKey(metric.id);
                                    setNetStoreSortDir(
                                      metric.higherIsBetter ? "desc" : "asc"
                                    );
                                  }
                                }}
                                className={cn(
                                  "inline-flex items-center justify-end gap-1 text-right hover:text-foreground",
                                  isActive && "text-foreground"
                                )}
                              >
                                <span>{metric.name}</span>
                                {isActive ? (
                                  netStoreSortDir === "asc" ? (
                                    <ArrowUp className="h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                                  )
                                ) : (
                                  <ArrowUpDown className="h-3 w-3 shrink-0 opacity-50" />
                                )}
                              </button>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleNetworkStoreRows.map((row, idx) => {
                        const isOwnStore =
                          row.storeId !== null && row.storeId === ownStoreId;
                        return (
                          <tr
                            key={row.rowKey}
                            className={cn(
                              "group transition-colors hover:bg-accent/45",
                              isOwnStore && "bg-primary/8"
                            )}
                          >
                            <td
                              className={cn(
                                "sticky left-0 z-10 w-11 min-w-11 max-w-11 border-b border-r border-border/70 px-2 py-2.5 text-center align-middle group-last:border-b-0 group-hover:bg-accent",
                                isOwnStore
                                  ? "border-l-2 border-l-primary bg-muted"
                                  : "bg-card"
                              )}
                            >
                              <RankBadge rank={idx + 1} />
                            </td>
                            <td
                              className={cn(
                                "sticky left-11 z-10 border-b border-r border-border/70 px-3 py-2.5 align-middle shadow-[2px_0_4px_-2px_rgba(0,0,0,0.16)] group-last:border-b-0 group-hover:bg-accent",
                                isOwnStore ? "bg-muted" : "bg-card"
                              )}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {isAdmin && row.storeId ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDrilldownStoreIdState(row.storeId)
                                        }
                                        className="text-left font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                                      >
                                        {row.storeName}
                                      </button>
                                    ) : (
                                      <span className="font-medium text-foreground">
                                        {row.storeName}
                                      </span>
                                    )}
                                    {isOwnStore ? (
                                      <Badge
                                        variant="secondary"
                                        className="h-4 px-1.5 text-[10px]"
                                      >
                                        Ваш магазин
                                      </Badge>
                                    ) : isAdmin && row.linkedStoreName ? (
                                      <Badge
                                        variant="outline"
                                        className="h-4 border-emerald-500/35 px-1.5 text-[10px] font-normal text-emerald-700 dark:text-emerald-300"
                                      >
                                        {row.linkedStoreName}
                                      </Badge>
                                    ) : null}
                                  </div>
                                  <p className="text-[11px] text-muted-foreground">
                                    {row.regionName ? `${row.regionName} · ` : ""}
                                    {row.subtitle}
                                  </p>
                                </div>

                                {isAdmin && row.storeId ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDrilldownStoreIdState(row.storeId)
                                    }
                                    className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-border bg-muted/40 px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                                    title="Відкрити деталі магазину, продавців та мотивації"
                                  >
                                    <span>Деталі</span>
                                    <ChevronRight className="h-3 w-3" />
                                  </button>
                                ) : null}
                              </div>
                            </td>
                            <td
                              className="border-b border-r border-border/70 px-2.5 py-2.5 text-right align-middle group-last:border-b-0"
                              title={row.overallRating.tooltipText}
                            >
                              {row.overallRating.score !== null ? (
                                <div className="space-y-0.5">
                                  <span
                                    className={cn(
                                      "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold tabular-nums",
                                      row.overallRating.tone === "good" &&
                                        "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                                      row.overallRating.tone === "warn" &&
                                        "border-amber-500/45 bg-amber-500/15 text-amber-700 dark:text-amber-300",
                                      row.overallRating.tone === "bad" &&
                                        "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                    )}
                                  >
                                    {formatNumericUk(row.overallRating.score)}
                                  </span>
                                  <div className="text-[10px] tabular-nums text-muted-foreground">
                                    {row.overallRating.usedMetricsCount}/
                                    {row.overallRating.totalConfiguredMetricsCount}{" "}
                                    пок.
                                  </div>
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  —
                                </span>
                              )}
                            </td>
                            <td className="border-b border-r border-border/70 px-2.5 py-2.5 text-right align-middle group-last:border-b-0">
                              <PlanCompletionCell
                                percent={
                                  row.planSummary?.totalCompletionPercent ??
                                  null
                                }
                                tone={row.planSummary?.tone ?? "none"}
                                actualAmount={
                                  row.planSummary?.totalActualAmount ?? null
                                }
                                planAmount={
                                  row.planSummary?.totalPlanAmount ?? null
                                }
                              />
                            </td>
                            {activePlanRootCategories.map((cat) => {
                              const catSummary =
                                row.planSummary?.categories.find(
                                  (c) => c.categoryId === cat.id
                                );
                              return (
                                <td
                                  key={`net-cat-${cat.id}`}
                                  className="border-b border-r border-border/70 px-2.5 py-2.5 text-right align-middle group-last:border-b-0"
                                >
                                  <PlanCompletionCell
                                    percent={
                                      catSummary?.completionPercent ?? null
                                    }
                                    tone={catSummary?.tone ?? "none"}
                                    actualAmount={
                                      catSummary?.actualAmount ?? null
                                    }
                                    planAmount={catSummary?.planAmount ?? null}
                                  />
                                </td>
                              );
                            })}
                            <td className="border-b border-r border-border/70 px-2.5 py-2.5 text-right align-middle group-last:border-b-0">
                              <NpsMetricCell
                                percent={row.npsComputed.effectiveNpsPercent}
                                pass={row.npsComputed.npsPass}
                                subtitle={
                                  row.npsComputed.totalResponses !== null
                                    ? `${row.npsData?.promotersCount ?? 0} / ${row.npsData?.passivesCount ?? 0} / ${row.npsData?.detractorsCount ?? 0}`
                                    : undefined
                                }
                              />
                            </td>
                            <td className="border-b border-r border-border/70 px-2.5 py-2.5 text-right align-middle group-last:border-b-0">
                              <NpsMetricCell
                                percent={
                                  row.npsComputed.effectiveLoyaltySharePercent
                                }
                                pass={row.npsComputed.loyaltyPass}
                                subtitle={
                                  row.npsData?.loyaltyChecks !== null &&
                                  row.npsData?.loyaltyChecks !== undefined &&
                                  row.npsData?.totalChecks !== null &&
                                  row.npsData?.totalChecks !== undefined
                                    ? `${row.npsData.loyaltyChecks} / ${row.npsData.totalChecks}`
                                    : undefined
                                }
                              />
                            </td>
                            <td className="border-b border-r border-border/70 px-2.5 py-2.5 text-right align-middle group-last:border-b-0 last:border-r-0">
                              <NpsMetricCell
                                percent={
                                  row.npsComputed.effectiveResponseSharePercent
                                }
                                pass={row.npsComputed.responsePass}
                                subtitle={(() => {
                                  const denom =
                                    settings.npsThresholds.responseShareBase ===
                                    "loyalty_checks"
                                      ? row.npsData?.loyaltyChecks
                                      : row.npsData?.totalChecks;
                                  return row.npsComputed.totalResponses !==
                                    null &&
                                    denom !== null &&
                                    denom !== undefined
                                    ? `${row.npsComputed.totalResponses} / ${denom}`
                                    : undefined;
                                })()}
                              />
                            </td>
                            {storeMetrics.map((metric) => {
                              const val = row.values.get(metric.id);
                              return (
                                <td
                                  key={metric.id}
                                  className="border-b border-r border-border/70 px-3 py-2.5 text-right font-semibold tabular-nums group-last:border-b-0 last:border-r-0"
                                >
                                  {val
                                    ? formatRatingValue(
                                        val.actualValue,
                                        metric.unit
                                      )
                                    : "—"}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </CollapsibleRatingSection>

          {/* Блок 5: Загальний рейтинг працівників усієї мережі (згортаний) */}
          <CollapsibleRatingSection
            icon={<Medal className="h-4 w-4" />}
            title="Рейтинг працівників усієї мережі"
            badge={
              <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                {networkEmployeeRows.length}
              </Badge>
            }
            isOpen={sections.isOpen("net_employees")}
            onToggle={() => sections.toggle("net_employees")}
            summary={
              networkEmployeeRows[0] ? (
                <span>
                  Топ:{" "}
                  <strong className="text-foreground">
                    {networkEmployeeRows[0].displayName}
                  </strong>{" "}
                  ({networkEmployeeRows[0].storeName})
                </span>
              ) : (
                <span>Показники ще не внесено</span>
              )
            }
            actions={
              allowPdfExport ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="bg-card"
                  onClick={handleOpenNetworkEmployeesPdf}
                  title="Згенерувати PDF рейтингу працівників усієї мережі"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </Button>
              ) : null
            }
          >

            {networkEmployeeRows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
                Показники працівників по мережі за{" "}
                {formatPeriodMonthUk(effectiveMonth)} ще не внесено.
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm dark:shadow-black/30">
                <div className="max-h-[72dvh] overflow-auto">
                  <table className="w-full border-separate border-spacing-0 text-left text-sm">
                    <thead className="sticky top-0 z-20">
                      <tr>
                        <th className="sticky left-0 top-0 z-30 w-11 min-w-11 max-w-11 border-b-2 border-r border-border bg-muted px-2 py-2.5 text-center text-xs font-semibold text-muted-foreground">
                          #
                        </th>
                        <th className="sticky left-11 top-0 z-30 min-w-[180px] border-b-2 border-r border-border bg-muted px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground shadow-[2px_0_4px_-2px_rgba(0,0,0,0.2)]">
                          Працівник
                        </th>
                        <th className="sticky top-0 z-20 min-w-[140px] border-b-2 border-r border-border bg-muted px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground">
                          Магазин
                        </th>
                        {(
                          [
                            ["plan", "План %"],
                            ["nps", "NPS %"],
                            ["nps_loyalty", "Доля ПЛ %"],
                            ["nps_response", "Відгуки %"],
                          ] as const
                        ).map(([colKey, colLabel]) => {
                          const isActive = netEmpSortKey === colKey;
                          return (
                            <th
                              key={colKey}
                              className="sticky top-0 z-20 min-w-[110px] border-b-2 border-r border-border bg-muted px-2.5 py-2.5 text-right text-xs font-semibold text-muted-foreground last:border-r-0"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (netEmpSortKey === colKey) {
                                    setNetEmpSortDir((d) =>
                                      d === "asc" ? "desc" : "asc"
                                    );
                                  } else {
                                    setNetEmpSortKey(colKey);
                                    setNetEmpSortDir("desc");
                                  }
                                }}
                                className={cn(
                                  "inline-flex items-center justify-end gap-1 hover:text-foreground",
                                  isActive && "text-foreground"
                                )}
                              >
                                <span>{colLabel}</span>
                                {isActive ? (
                                  netEmpSortDir === "asc" ? (
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  ) : (
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  )
                                ) : (
                                  <ArrowUpDown className="h-3 w-3 opacity-50" />
                                )}
                              </button>
                            </th>
                          );
                        })}
                        {employeeMetrics.map((metric) => {
                          const isActive = netEmpSortKey === metric.id;
                          return (
                            <th
                              key={metric.id}
                              className="sticky top-0 z-20 min-w-[120px] border-b-2 border-r border-border bg-muted px-3 py-2.5 text-right text-xs font-semibold text-muted-foreground last:border-r-0"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (netEmpSortKey === metric.id) {
                                    setNetEmpSortDir((d) =>
                                      d === "asc" ? "desc" : "asc"
                                    );
                                  } else {
                                    setNetEmpSortKey(metric.id);
                                    setNetEmpSortDir(
                                      metric.higherIsBetter ? "desc" : "asc"
                                    );
                                  }
                                }}
                                className={cn(
                                  "inline-flex items-center justify-end gap-1 hover:text-foreground",
                                  isActive && "text-foreground"
                                )}
                              >
                                <span>{metric.name}</span>
                                {isActive ? (
                                  netEmpSortDir === "asc" ? (
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  ) : (
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  )
                                ) : (
                                  <ArrowUpDown className="h-3 w-3 opacity-50" />
                                )}
                              </button>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {networkEmployeeRows.map((row, idx) => {
                        const isMe = row.employeeId === currentUserId;
                        return (
                          <tr
                            key={`${row.storeId}-${row.employeeId}`}
                            className={cn(
                              "group transition-colors hover:bg-accent/45",
                              isMe && "bg-primary/8"
                            )}
                          >
                            <td
                              className={cn(
                                "sticky left-0 z-10 w-11 min-w-11 max-w-11 border-b border-r border-border/70 px-2 py-2.5 text-center align-middle group-last:border-b-0 group-hover:bg-accent",
                                isMe
                                  ? "border-l-2 border-l-primary bg-muted"
                                  : "bg-card"
                              )}
                            >
                              <RankBadge rank={idx + 1} />
                            </td>
                            <td
                              className={cn(
                                "sticky left-11 z-10 border-b border-r border-border/70 px-3 py-2.5 align-middle shadow-[2px_0_4px_-2px_rgba(0,0,0,0.16)] group-last:border-b-0 group-hover:bg-accent",
                                isMe ? "bg-muted" : "bg-card"
                              )}
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-foreground">
                                  {row.displayName}
                                </span>
                                {isMe ? (
                                  <Badge
                                    variant="secondary"
                                    className="h-4 px-1.5 text-[10px]"
                                  >
                                    Ви
                                  </Badge>
                                ) : null}
                              </div>
                              {row.positionName ? (
                                <p className="text-[11px] text-muted-foreground">
                                  {row.positionName}
                                </p>
                              ) : null}
                            </td>
                            <td className="border-b border-r border-border/70 px-3 py-2.5 align-middle group-last:border-b-0">
                              <Badge
                                variant={
                                  row.storeId === ownStoreId
                                    ? "secondary"
                                    : "outline"
                                }
                                className="font-normal"
                              >
                                {row.storeName}
                              </Badge>
                            </td>
                            <td className="border-b border-r border-border/70 px-2.5 py-2.5 text-right align-middle group-last:border-b-0">
                              <PlanCompletionCell
                                percent={
                                  row.planSummary.totalCompletionPercent
                                }
                                tone={row.planSummary.tone}
                                actualAmount={row.planSummary.totalActualAmount}
                                planAmount={row.planSummary.totalPlanAmount}
                                categories={row.planSummary.categories}
                              />
                            </td>
                            <td className="border-b border-r border-border/70 px-2.5 py-2.5 text-right align-middle group-last:border-b-0">
                              <NpsMetricCell
                                percent={row.npsComputed.effectiveNpsPercent}
                                pass={row.npsComputed.npsPass}
                                subtitle={
                                  row.npsComputed.totalResponses !== null
                                    ? `${row.npsEntry?.promotersCount ?? 0} / ${row.npsEntry?.passivesCount ?? 0} / ${row.npsEntry?.detractorsCount ?? 0}`
                                    : undefined
                                }
                              />
                            </td>
                            <td className="border-b border-r border-border/70 px-2.5 py-2.5 text-right align-middle group-last:border-b-0">
                              <NpsMetricCell
                                percent={
                                  row.npsComputed.effectiveLoyaltySharePercent
                                }
                                pass={row.npsComputed.loyaltyPass}
                              />
                            </td>
                            <td className="border-b border-r border-border/70 px-2.5 py-2.5 text-right align-middle group-last:border-b-0 last:border-r-0">
                              <NpsMetricCell
                                percent={
                                  row.npsComputed.effectiveResponseSharePercent
                                }
                                pass={row.npsComputed.responsePass}
                              />
                            </td>
                            {employeeMetrics.map((metric) => {
                              const val = row.values.get(metric.id);
                              return (
                                <td
                                  key={metric.id}
                                  className="border-b border-r border-border/70 px-3 py-2.5 text-right font-semibold tabular-nums group-last:border-b-0 last:border-r-0"
                                >
                                  {val
                                    ? formatRatingValue(
                                        val.actualValue,
                                        metric.unit
                                      )
                                    : "—"}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </CollapsibleRatingSection>

          {/* Блок 6: Додаткові мотивації мережі (Конструктор програм + Excel-рейтинги, згортаний) */}
          {isAdmin && effectiveAdminSlice ? (
            <CollapsibleRatingSection
              icon={<Trophy className="h-4 w-4" />}
              title="Додаткові мотивації мережі"
              badge={
                <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                  {activeNetworkProgramsCount + activeMotivationBoards.length}
                </Badge>
              }
              isOpen={sections.isOpen("net_motivations")}
              onToggle={() => sections.toggle("net_motivations")}
              summary={(() => {
                const parts: string[] = [];
                if (activeNetworkProgramsCount > 0) {
                  parts.push(`конструктор: ${activeNetworkProgramsCount}`);
                }
                if (activeMotivationBoards.length > 0) {
                  parts.push(`Excel-таблиць: ${activeMotivationBoards.length}`);
                }
                if (parts.length === 0) return <span>Ще не додано</span>;
                return <span>{parts.join(" · ")}</span>;
              })()}
              actions={
                <>
                  <MotivationConstructorDialog
                    mode="create"
                    currentUserRole={currentUserRole}
                    ownStoreId={ownStoreId}
                    defaultScope="network"
                    periodMonth={effectiveAdminSlice.periodMonth}
                    stores={stores}
                    planCategories={planCategories}
                    onSuccess={setFeedback}
                  />
                  <ImportMotivationsDialog
                    periodMonth={effectiveAdminSlice.periodMonth}
                    snapshotDate={effectiveAdminSlice.snapshotDate}
                    snapshotLabel={effectiveAdminSlice.label}
                    isMonthlySummary={effectiveAdminSlice.isMonthlySummary}
                    stores={stores}
                    employees={employees}
                    storeReportAliases={settings.storeReportAliases}
                    onSuccess={setFeedback}
                  />
                  <ManageMotivationBoardDialog
                    mode="create"
                    periodMonth={effectiveAdminSlice.periodMonth}
                    snapshotDate={effectiveAdminSlice.snapshotDate}
                    snapshotLabel={effectiveAdminSlice.label}
                    isMonthlySummary={effectiveAdminSlice.isMonthlySummary}
                    stores={stores}
                    employees={employees}
                    storeReportAliases={settings.storeReportAliases}
                    templateBoards={motivationBoards}
                    entriesByBoardId={motivationEntriesByBoardId}
                    trigger={
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="bg-card"
                      >
                        <span>Таблиця (Ctrl+V)</span>
                      </Button>
                    }
                    onSuccess={setFeedback}
                  />
                  {allowPdfExport ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="bg-card"
                      onClick={handleOpenNetworkMotivationsPdf}
                      title="Згенерувати PDF по додаткових мотиваціях мережі"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>PDF</span>
                    </Button>
                  ) : null}
                </>
              }
            >
              <div className="space-y-5">
                {activeNetworkProgramsCount > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Award className="h-3.5 w-3.5 text-primary" />
                      <span>
                        Програми конструктора мотивацій ({activeNetworkProgramsCount})
                      </span>
                    </div>
                    <MotivationProgramsSection
                      viewMode="network"
                      currentUserId={currentUserId}
                      currentUserRole={currentUserRole}
                      ownStoreId={ownStoreId}
                      periodMonth={effectiveAdminSlice.periodMonth}
                      programs={motivationPrograms}
                      logs={motivationProgramLogs}
                      stores={stores}
                      employees={employees}
                      planCategories={planCategories}
                      salaryTaxPercent={settings.salaryConfig.taxPercent}
                      onFeedback={setFeedback}
                    />
                  </div>
                )}

                {(activeMotivationBoards.length > 0 ||
                  activeNetworkProgramsCount === 0) && (
                  <div
                    className={
                      activeNetworkProgramsCount > 0
                        ? "space-y-2.5 border-t border-border/70 pt-4"
                        : "space-y-2.5"
                    }
                  >
                    {activeNetworkProgramsCount > 0 && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Trophy className="h-3.5 w-3.5 text-primary" />
                        <span>
                          Імпортовані мережеві рейтинги з Excel (
                          {activeMotivationBoards.length})
                        </span>
                      </div>
                    )}
                    <NetworkMotivationsAdminBoard
                      boards={activeMotivationBoards}
                      entriesByBoardId={motivationEntriesByBoardId}
                      periodMonth={effectiveAdminSlice.periodMonth}
                      snapshotDate={effectiveAdminSlice.snapshotDate}
                      snapshotLabel={effectiveAdminSlice.label}
                      isMonthlySummary={effectiveAdminSlice.isMonthlySummary}
                      stores={stores}
                      employees={employees}
                      storeReportAliases={settings.storeReportAliases}
                      onFeedback={setFeedback}
                    />
                  </div>
                )}
              </div>
            </CollapsibleRatingSection>
          ) : null}
        </div>
      )}

      {allowPdfExport ? (
        <RatingsPdfPreviewDialog
          payload={pdfPayload}
          onClose={() => setPdfPayload(null)}
          onError={(msg) => setFeedback({ status: "error", message: msg })}
        />
      ) : null}
    </div>
  );
}
