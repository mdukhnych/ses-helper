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
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  EyeOff,
  Globe2,
  History,
  Loader2,
  Medal,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  User,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  RATING_MOTIVATION_STATUSES,
  RATING_MOTIVATION_STATUS_LABELS,
  STORE_RATINGS_VISIBILITY_LABELS,
  STORE_RATINGS_VISIBILITY_OPTIONS,
  calculateTargetCompletionPercent,
  computeNpsMetrics,
  formatDateUk,
  formatPeriodMonthUk,
  formatRatingDelta,
  formatRatingValue,
  getKyivCurrentPeriodMonth,
  pickCanonicalNetworkSliceDate,
  pickDefaultSnapshotForMonth,
  type RatingEmployeeRef,
  type RatingMetric,
  type RatingMotivation,
  type RatingMotivationStatus,
  type RatingNetworkNpsEntry,
  type RatingNpsEntry,
  type RatingSnapshot,
  type RatingStoreRef,
  type RatingValue,
  type StoreRatingsSettings,
  type StoreRatingsVisibility,
  type UserRole,
} from "@ses-helper/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  closeRatingMonthAction,
  deleteRatingMotivationAction,
  updateRatingsVisibilityAction,
  type RatingsActionState,
} from "./actions";
import { EditNpsDialog } from "./edit-nps-dialog";
import { EditValuesDialog } from "./edit-values-dialog";
import { ImportRatingsDialog } from "./import-ratings-dialog";
import { ManageMetricsDialog } from "./manage-metrics-dialog";
import { MotivationDialog } from "./motivation-dialog";
import { NetworkNpsImportDialog } from "./network-nps-import-dialog";
import { NpsSettingsDialog } from "./nps-settings-dialog";
import { NpsMetricCell, NpsSummaryCards } from "./nps-summary-cards";
import { RatingsHistoryView } from "./ratings-history-view";
import { SnapshotDialog } from "./snapshot-dialog";

interface RatingsViewProps {
  currentUserId: string;
  currentUserRole: UserRole;
  ownStoreId: string | null;
  pageTitle: string;
  isSectionHidden?: boolean;
  settings: StoreRatingsSettings;
  stores: RatingStoreRef[];
  employees: RatingEmployeeRef[];
  metrics: RatingMetric[];
  snapshots: RatingSnapshot[];
  values: RatingValue[];
  motivations: RatingMotivation[];
  npsEntries: RatingNpsEntry[];
  networkNpsEntries: RatingNetworkNpsEntry[];
}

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
  pageTitle,
  isSectionHidden = false,
  settings,
  stores,
  employees,
  metrics,
  snapshots,
  values,
  motivations,
  npsEntries,
  networkNpsEntries,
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

    return Array.from(map.values()).sort((a, b) => {
      const mCmp = b.periodMonth.localeCompare(a.periodMonth);
      if (mCmp !== 0) return mCmp;
      return b.snapshotDate.localeCompare(a.snapshotDate);
    });
  }, [snapshots, networkNpsEntries]);

  // Початковий стан для не-адміна та drill-down для адміна (підтримує глибокі посилання з глобального пошуку)
  const defaultNonAdminStoreId = React.useMemo(() => {
    if (ownStoreId && stores.some((s) => s.id === ownStoreId)) {
      return ownStoreId;
    }
    return stores[0]?.id ?? "";
  }, [ownStoreId, stores]);

  const initialDrilldownStoreId = React.useMemo(() => {
    if (isAdmin && urlStoreId && stores.some((s) => s.id === urlStoreId)) {
      return urlStoreId;
    }
    return null;
  }, [isAdmin, urlStoreId, stores]);

  const initialAdminSliceDate = React.useMemo(() => {
    if (!isAdmin || !urlSnapshotId) return "";
    const match = snapshots.find((s) => s.id === urlSnapshotId);
    return match?.snapshotDate ?? "";
  }, [isAdmin, urlSnapshotId, snapshots]);

  const [drilldownStoreIdState, setDrilldownStoreIdState] = React.useState<
    string | null
  >(initialDrilldownStoreId);
  const [selectedAdminSliceDateState, setSelectedAdminSliceDateState] =
    React.useState<string>(initialAdminSliceDate);
  const [adminTab, setAdminTab] = React.useState<"slice" | "history">("slice");
  const [viewTab, setViewTab] = React.useState<"store" | "network" | "history">(
    "store"
  );
  const [confirmCloseMonth, setConfirmCloseMonth] = React.useState(false);
  const [isClosingMonth, setIsClosingMonth] = React.useState(false);

  const isHistoryView = isAdmin ? adminTab === "history" : viewTab === "history";
  const currentKyivMonth = React.useMemo(() => getKyivCurrentPeriodMonth(), []);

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
        set.add(sl.periodMonth);
      }
    } else {
      const source = viewTab === "network" ? snapshots : storeSnapshots;
      for (const s of source) {
        set.add(s.periodMonth);
      }
      if (viewTab === "network" || canSeeNetworkTab) {
        for (const net of networkNpsEntries) {
          set.add(net.periodMonth);
        }
      }
    }
    if (set.size === 0) {
      set.add(getKyivCurrentPeriodMonth());
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [
    isAdmin,
    adminSlices,
    viewTab,
    snapshots,
    storeSnapshots,
    networkNpsEntries,
    canSeeNetworkTab,
  ]);

  const [selectedMonthState, setSelectedMonthState] = React.useState<string>(
    urlMonth ?? ""
  );

  const effectiveMonth = React.useMemo(() => {
    if (selectedMonthState && availableMonths.includes(selectedMonthState)) {
      return selectedMonthState;
    }
    return availableMonths[0] ?? getKyivCurrentPeriodMonth();
  }, [selectedMonthState, availableMonths]);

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
        columnKey === "nps_response"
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
        hasAnyValue: valMap.size > 0 || npsComputed.hasAnyData,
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
    settings.npsThresholds,
    employeeById,
    empSortMetricId,
    empSortDir,
  ]);

  // Особисті показники та мотивації для поточного працівника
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
  const [netStoreSortKey, setNetStoreSortKey] = React.useState<string>("nps");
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
        npsComputed: computeNpsMetrics(netEntry, settings.npsThresholds),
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

        rows.push({
          rowKey: `registered:${storeId}`,
          storeId,
          storeName: storeById.get(storeId)?.storeName ?? "Магазин",
          linkedStoreName: storeById.get(storeId)?.storeName ?? null,
          regionName: "",
          subtitle: `${snap.label} · ${formatDateUk(snap.snapshotDate)}`,
          values: valMap,
          npsData: npsEntry,
          npsComputed: computeNpsMetrics(npsEntry, settings.npsThresholds),
        });
      }
    }

    const getSortNumber = (
      row: UnifiedNetworkStoreRow,
      key: string
    ): number | undefined => {
      if (key === "nps") return row.npsComputed.effectiveNpsPercent ?? undefined;
      if (key === "nps_loyalty")
        return row.npsComputed.effectiveLoyaltySharePercent ?? undefined;
      if (key === "nps_response")
        return row.npsComputed.effectiveResponseSharePercent ?? undefined;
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
    settings.npsThresholds,
    storeById,
    netStoreSortKey,
    netStoreSortDir,
  ]);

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
    }> = [];

    for (const [storeId, snap] of networkCanonicalSnapshotByStore.entries()) {
      const snapVals = valuesBySnapshot.get(snap.id) ?? [];
      const snapNps = npsBySnapshot.get(snap.id) ?? [];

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

      for (const empId of empIds) {
        const emp = employeeById.get(empId);
        const npsEntry = snapNps.find((n) => n.employeeId === empId);
        rows.push({
          employeeId: empId,
          displayName: emp?.displayName ?? "Працівник",
          positionName: emp?.positionName ?? null,
          storeId,
          storeName: storeById.get(storeId)?.storeName ?? "Магазин",
          values: byEmp.get(empId) ?? new Map<string, RatingValue>(),
          npsEntry,
          npsComputed: computeNpsMetrics(npsEntry, settings.npsThresholds),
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
    settings.npsThresholds,
    employeeById,
    storeById,
    netEmpSortKey,
    netEmpSortDir,
  ]);

  /* ============================================================================
   * Інтерактивні стани (feedback, зміна видимості, видалення мотивації)
   * ============================================================================ */
  const [feedback, setFeedback] = React.useState<RatingsActionState | null>(
    null
  );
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
      setFeedback(res);
    } finally {
      setIsClosingMonth(false);
    }
  };

  const handleOpenMonthFromHistory = (
    periodMonth: string,
    storeId?: string | null
  ) => {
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
                <button
                  type="button"
                  role="tab"
                  aria-selected={adminTab === "slice"}
                  onClick={() => setAdminTab("slice")}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                    adminTab === "slice"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Globe2 className="h-3.5 w-3.5" />
                  <span>Огляд зрізу</span>
                </button>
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

            {!isHistoryView ? (
              <>
                <AppSelect
                  ariaLabel="Звітний місяць"
                  size="sm"
                  value={effectiveMonth}
                  onValueChange={(nextMonth) => {
                    setSelectedMonthState(nextMonth);
                    setSelectedAdminSliceDateState("");
                    setSelectedSnapshotState("");
                    setDrilldownStoreIdState(null);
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
          stores={stores}
          employees={employees}
          metrics={metrics}
          snapshots={snapshots}
          values={values}
          motivations={motivations}
          npsEntries={npsEntries}
          networkNpsEntries={networkNpsEntries}
          thresholds={settings.npsThresholds}
          onOpenMonth={handleOpenMonthFromHistory}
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
      ) : isAdmin && !effectiveAdminSlice ? (
        <section className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <Trophy className="h-6 w-6" />
          </div>
          <div className="max-w-md space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              Зрізів за {formatPeriodMonthUk(effectiveMonth)} поки немає
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Створіть спільний зріз по мережі — після цього відкриються
              автоімпорт NPS + ПЛ для всіх магазинів, налаштування порогів та
              внесення показників продавців і мотивацій.
            </p>
          </div>
          <div className="pt-1">
            <SnapshotDialog
              mode="create"
              storesCount={stores.length}
              defaultMonth={effectiveMonth}
              hasPreviousSnapshots={adminSlices.length > 0}
              onSuccess={handleAdminSliceChangeSuccess}
            />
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

                {previousSnapshot ? (
                  <span className="text-[11px] text-muted-foreground">
                    Дельта ↑/↓ порівняно з «{previousSnapshot.label}»
                  </span>
                ) : null}
              </div>
            )}

            {/* Блок 1: NPS та програма лояльності магазину */}
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Trophy className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-base font-semibold text-foreground">
                    NPS та програма лояльності
                    {selectedStore ? ` — ${selectedStore.storeName}` : ""}
                  </h2>
                  {selectedStoreNetworkRank ? (
                    <button
                      type="button"
                      onClick={() =>
                        isAdmin
                          ? setDrilldownStoreIdState(null)
                          : setViewTab("network")
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/8 px-2 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/15"
                      title="Перейти до рейтингу всієї мережі"
                    >
                      <Globe2 className="h-3 w-3" />
                      <span>
                        Мережа (NPS): #{selectedStoreNetworkRank.rank} з{" "}
                        {selectedStoreNetworkRank.total}
                      </span>
                    </button>
                  ) : null}
                </div>

                {isAdmin && selectedStore ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <NpsSettingsDialog
                      thresholds={settings.npsThresholds}
                      onSuccess={setFeedback}
                    />
                    <EditNpsDialog
                      snapshot={effectiveSnapshot}
                      storeName={selectedStore.storeName}
                      storeEmployees={storeEmployees}
                      currentNpsEntries={currentSnapshotNpsEntries}
                      thresholds={settings.npsThresholds}
                      initialTab="store"
                      onSuccess={setFeedback}
                    />
                  </div>
                ) : null}
              </div>

              <NpsSummaryCards
                entry={storeNpsEntry}
                previousEntry={prevStoreNpsEntry}
                thresholds={settings.npsThresholds}
              />
            </section>

            {/* Блок 1Б: Інші показники магазину (KPI) */}
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-base font-semibold text-foreground">
                    Інші показники магазину
                  </h2>
                </div>

                {canEditOwnStoreData && selectedStore ? (
                  <div className="flex flex-wrap items-center gap-2">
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
                  </div>
                ) : null}
              </div>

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
            </section>

            {/* Блок 2 (тільки для працівника): Мої особисті показники, NPS та мотивації */}
            {isEmployee ? (
              <section className="space-y-3 rounded-xl border border-primary/25 bg-primary/[0.03] p-3.5 sm:p-4 dark:bg-primary/[0.06]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-primary" />
                    <h2 className="text-base font-semibold text-foreground">
                      Мої особисті показники, NPS та мотивації
                    </h2>
                  </div>
                  <Badge variant="outline" className="text-[11px]">
                    {ownEmployeeRow?.displayName ?? "Мій результат"}
                  </Badge>
                </div>

                <NpsSummaryCards
                  entry={ownEmployeeRow?.npsEntry}
                  previousEntry={ownEmployeeRow?.prevNpsEntry}
                  thresholds={settings.npsThresholds}
                  compact
                />

                {employeeMetrics.length > 0 ? (
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {employeeMetrics.map((metric) => (
                      <KpiCard
                        key={metric.id}
                        metric={metric}
                        value={ownEmployeeRow?.values.get(metric.id)}
                        previousValue={ownEmployeeRow?.prevValues.get(metric.id)}
                        compact
                      />
                    ))}
                  </div>
                ) : null}

                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Award className="h-3.5 w-3.5 text-primary" />
                    <span>
                      Мої результати мотивацій ({ownPersonalMotivations.length})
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
              </section>
            ) : null}

            {/* Блок 3: Рейтинг і показники працівників магазину */}
            {canSeeStoreColleagues ? (
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <h2 className="text-base font-semibold text-foreground">
                      Рейтинг працівників магазину ({storeEmployeeRows.length})
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Мобільний вибір метрики сортування */}
                    <div className="w-44 md:hidden">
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
                  </div>
                </div>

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
                                  <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle last:border-r-0">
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
              </section>
            ) : null}

            {/* Блок 4: Результати мотивацій (магазин; для admin/store також мотивації всіх продавців) */}
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-base font-semibold text-foreground">
                    {isEmployee
                      ? `Мотивації магазину (${storeLevelMotivations.length})`
                      : `Результати мотивацій (${filteredAllMotivations.length})`}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isEmployee && currentMotivations.length > 0 ? (
                    <>
                      <AppSelect
                        ariaLabel="Фільтр мотивацій за отримувачем"
                        size="sm"
                        value={motEmployeeFilter}
                        onValueChange={setMotEmployeeFilter}
                        className="w-44"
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
                        className="w-36"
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

                  {canEditOwnStoreData ? (
                    <MotivationDialog
                      mode="create"
                      snapshotId={effectiveSnapshot.id}
                      storeEmployees={storeEmployees}
                      defaultEmployeeId={
                        motEmployeeFilter !== "all" &&
                        motEmployeeFilter !== "store"
                          ? motEmployeeFilter
                          : null
                      }
                      onSuccess={setFeedback}
                    />
                  ) : null}
                </div>
              </div>

              {(() => {
                const visibleMotivations = isEmployee
                  ? storeLevelMotivations
                  : filteredAllMotivations;

                if (visibleMotivations.length === 0) {
                  return (
                    <p className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-xs text-muted-foreground">
                      {isEmployee
                        ? "Загальних мотивацій магазину в цьому зрізі поки немає."
                        : "Результатів мотивацій за обраним фільтром поки немає."}
                    </p>
                  );
                }

                return (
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
                );
              })()}
            </section>
          </div>
        )
      ) : (
        /* ====================================================================
         * ВКЛАДКА 2 / ГОЛОВНИЙ ЕКРАН АДМІНА: ОГЛЯД МЕРЕЖІ ЗА ЗРІЗОМ
         * ==================================================================== */
        <div className="space-y-6">
          {/* Мета-панель мережевого зрізу + кнопка «Закрити місяць» */}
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
                {adminMonthSlices.length === 1 &&
                effectiveAdminSlice.isMonthlySummary ? (
                  <Badge
                    variant="outline"
                    className="h-6 gap-1 border-emerald-500/35 bg-emerald-500/10 px-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Місяць закрито</span>
                  </Badge>
                ) : confirmCloseMonth ? (
                  <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1">
                    <span className="text-[11px] font-medium text-foreground">
                      Зафіксувати як підсумок
                      {adminMonthSlices.length > 1
                        ? ` і видалити проміжних зрізів: ${adminMonthSlices.length - 1}`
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
                        "Підтвердити"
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
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1.5 bg-card text-xs"
                    onClick={() => setConfirmCloseMonth(true)}
                    title="Зафіксувати цей зріз як підсумок місяця та видалити проміжні тижневі зрізи"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>Закрити місяць</span>
                  </Button>
                )}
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
            </div>
          )}

          {/* Блок NPS та рейтингу мережі (тільки NPS-кнопки: Автоімпорт NPS + ПЛ, Пороги NPS) */}
          <section className="space-y-3">
            {isAdmin && effectiveAdminSlice ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Globe2 className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-base font-semibold text-foreground">
                    NPS та програма лояльності мережі
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <NpsSettingsDialog
                    thresholds={settings.npsThresholds}
                    onSuccess={setFeedback}
                  />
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
                </div>
              </div>
            ) : null}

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
                натисніть <strong className="text-foreground">«Автоімпорт NPS + ПЛ»</strong>{" "}
                вище або відкрийте підключений магазин у таблиці нижче для
                внесення продавців і мотивацій.
              </div>
            ) : null}
          </section>

          {/* Таблиця 1: Рейтинг магазинів мережі */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-muted-foreground" />
                <h2 className="text-base font-semibold text-foreground">
                  Рейтинг магазинів мережі ({networkStoreRows.length})
                </h2>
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
              </div>
            </div>

            {networkStoreRows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
                За {formatPeriodMonthUk(effectiveMonth)} ще немає зрізів по
                магазинах.
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm dark:shadow-black/30">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr>
                        <th className="w-12 border-b border-r border-border border-r-border/70 bg-muted/60 px-2.5 py-2.5 text-center text-xs font-semibold text-muted-foreground">
                          #
                        </th>
                        <th className="min-w-[200px] border-b border-r border-border border-r-border/70 bg-muted/60 px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground">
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
                            ["nps", "NPS %"],
                            ["nps_loyalty", "Доля ПЛ %"],
                            ["nps_response", "Проникнення %"],
                          ] as const
                        ).map(([colKey, colLabel]) => {
                          const isActive = netStoreSortKey === colKey;
                          return (
                            <th
                              key={colKey}
                              className="min-w-[115px] border-b border-r border-border border-r-border/70 bg-muted/60 px-2.5 py-2.5 text-right text-xs font-semibold text-muted-foreground last:border-r-0"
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
                                  "inline-flex items-center justify-end gap-1 hover:text-foreground",
                                  isActive && "text-foreground"
                                )}
                              >
                                <span>{colLabel}</span>
                                {isActive ? (
                                  netStoreSortDir === "asc" ? (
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
                        {storeMetrics.map((metric) => {
                          const isActive = netStoreSortKey === metric.id;
                          return (
                            <th
                              key={metric.id}
                              className="min-w-[120px] border-b border-r border-border border-r-border/70 bg-muted/60 px-3 py-2.5 text-right text-xs font-semibold text-muted-foreground last:border-r-0"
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
                                  "inline-flex items-center justify-end gap-1 hover:text-foreground",
                                  isActive && "text-foreground"
                                )}
                              >
                                <span>{metric.name}</span>
                                {isActive ? (
                                  netStoreSortDir === "asc" ? (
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
                      {networkStoreRows.map((row, idx) => {
                        const isOwnStore =
                          row.storeId !== null && row.storeId === ownStoreId;
                        return (
                          <tr
                            key={row.rowKey}
                            className={cn(
                              "transition-colors hover:bg-accent/45",
                              isOwnStore && "bg-primary/8"
                            )}
                          >
                            <td className="border-r border-border/70 px-2.5 py-2.5 text-center align-middle">
                              <RankBadge rank={idx + 1} />
                            </td>
                            <td className="border-r border-border/70 px-3 py-2.5 align-middle">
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
                            <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle">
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
                            <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle">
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
                            <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle last:border-r-0">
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
                                  className="border-r border-border/70 px-3 py-2.5 text-right font-semibold tabular-nums last:border-r-0"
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
          </section>

          {/* Таблиця 2: Загальний рейтинг працівників усієї мережі */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Medal className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-base font-semibold text-foreground">
                Рейтинг працівників усієї мережі ({networkEmployeeRows.length})
              </h2>
            </div>

            {networkEmployeeRows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
                Показники працівників по мережі за{" "}
                {formatPeriodMonthUk(effectiveMonth)} ще не внесено.
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm dark:shadow-black/30">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr>
                        <th className="w-12 border-b border-r border-border border-r-border/70 bg-muted/60 px-2.5 py-2.5 text-center text-xs font-semibold text-muted-foreground">
                          #
                        </th>
                        <th className="min-w-[180px] border-b border-r border-border border-r-border/70 bg-muted/60 px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground">
                          Працівник
                        </th>
                        <th className="min-w-[140px] border-b border-r border-border border-r-border/70 bg-muted/60 px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground">
                          Магазин
                        </th>
                        {(
                          [
                            ["nps", "NPS %"],
                            ["nps_loyalty", "Доля ПЛ %"],
                            ["nps_response", "Відгуки %"],
                          ] as const
                        ).map(([colKey, colLabel]) => {
                          const isActive = netEmpSortKey === colKey;
                          return (
                            <th
                              key={colKey}
                              className="min-w-[110px] border-b border-r border-border border-r-border/70 bg-muted/60 px-2.5 py-2.5 text-right text-xs font-semibold text-muted-foreground last:border-r-0"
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
                              className="min-w-[120px] border-b border-r border-border border-r-border/70 bg-muted/60 px-3 py-2.5 text-right text-xs font-semibold text-muted-foreground last:border-r-0"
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
                    <tbody className="divide-y divide-border/80">
                      {networkEmployeeRows.map((row, idx) => {
                        const isMe = row.employeeId === currentUserId;
                        return (
                          <tr
                            key={`${row.storeId}-${row.employeeId}`}
                            className={cn(
                              "transition-colors hover:bg-accent/45",
                              isMe && "bg-primary/8"
                            )}
                          >
                            <td className="border-r border-border/70 px-2.5 py-2.5 text-center align-middle">
                              <RankBadge rank={idx + 1} />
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
                            <td className="border-r border-border/70 px-3 py-2.5 align-middle">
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
                            <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle">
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
                            <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle">
                              <NpsMetricCell
                                percent={
                                  row.npsComputed.effectiveLoyaltySharePercent
                                }
                                pass={row.npsComputed.loyaltyPass}
                              />
                            </td>
                            <td className="border-r border-border/70 px-2.5 py-2.5 text-right align-middle last:border-r-0">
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
                                  className="border-r border-border/70 px-3 py-2.5 text-right font-semibold tabular-nums last:border-r-0"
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
          </section>
        </div>
      )}
    </div>
  );
}
