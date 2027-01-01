"use client";

import * as React from "react";
import {
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Globe2,
  Loader2,
  Package,
  Percent,
  Search,
  Target,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import {
  DEFAULT_MOTIVATION_ITEM_KEY,
  MOTIVATION_MECHANIC_LABELS,
  MOTIVATION_METRIC_SOURCE_LABELS,
  MOTIVATION_TAX_MODE_SHORT_LABELS,
  SALARY_TIER_SHORT_LABELS,
  computeMetricRaceStandings,
  computeNetBonusEstimate,
  computePerUnitParticipantSummary,
  computeSalesTargetParticipantSummary,
  formatMotivationDateRange,
  formatNumericUk,
  formatUahAmount,
  inferSalaryTierFromPosition,
  type ComputedNpsMetrics,
  type ComputedStoreSalesDashboard,
  type MetricRaceParticipantInput,
  type MotivationMetricRaceConfig,
  type MotivationPerUnitConfig,
  type MotivationSalesTargetConfig,
  type RatingEmployeeRef,
  type RatingMotivationProgram,
  type RatingMotivationProgramLog,
  type RatingPlanCategory,
  type RatingStoreRef,
  type SalaryTier,
  type UserRole,
} from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  deleteMotivationProgramAction,
  type RatingsActionState,
} from "./actions";
import { MotivationConstructorDialog } from "./motivation-constructor-dialog";
import { MotivationSalesEntryDialog } from "./motivation-sales-entry-dialog";

function formatMetricVal(value: number | null, unit: string): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (unit === "%") return `${formatNumericUk(Math.round(value * 100) / 100)}%`;
  if (unit === "грн") return formatUahAmount(value);
  return unit
    ? `${formatNumericUk(Math.round(value * 100) / 100)} ${unit}`
    : formatNumericUk(Math.round(value * 100) / 100);
}

function resolveAutoMetricValue(
  cfg: MotivationMetricRaceConfig,
  opts: {
    empRow?: ComputedStoreSalesDashboard["employeeRows"][number];
    storeRow?: ComputedStoreSalesDashboard["storeRow"];
    nps?: ComputedNpsMetrics | null;
    manualLogs: ReadonlyArray<RatingMotivationProgramLog>;
  }
): number | null {
  if (cfg.metricSource === "manual") {
    const found = opts.manualLogs.find(
      (l) => l.itemKey === DEFAULT_MOTIVATION_ITEM_KEY
    );
    return found ? found.quantity : null;
  }

  if (cfg.metricSource === "nps_percent") {
    return opts.nps?.effectiveNpsPercent ?? null;
  }
  if (cfg.metricSource === "loyalty_share") {
    return opts.nps?.effectiveLoyaltySharePercent ?? null;
  }
  if (cfg.metricSource === "response_share") {
    return opts.nps?.effectiveResponseSharePercent ?? null;
  }

  const row = opts.empRow ?? opts.storeRow;
  if (!row) return null;

  if (cfg.metricSource === "plan_total") {
    return row.totalFactCompletionPercent;
  }
  if (cfg.metricSource === "sales_total") {
    return row.hasActual ? row.totalActualAmount : null;
  }

  const catCell = cfg.categoryId
    ? row.categories.find((c) => c.categoryId === cfg.categoryId)
    : undefined;
  if (!catCell) return null;

  if (cfg.metricSource === "category_share") {
    return catCell.actualSharePercent;
  }
  if (cfg.metricSource === "plan_category") {
    return catCell.factCompletionPercent;
  }
  if (cfg.metricSource === "sales_category") {
    return catCell.hasActual ? catCell.totalActualAmount : null;
  }

  return null;
}

function buildMetricSubtitle(
  cfg: MotivationMetricRaceConfig,
  planCategories: ReadonlyArray<RatingPlanCategory>
): string {
  const base = MOTIVATION_METRIC_SOURCE_LABELS[cfg.metricSource];
  if (cfg.categoryId) {
    const cat = planCategories.find((c) => c.id === cfg.categoryId);
    if (cat) return `${base.replace(" категорії", "")}: ${cat.name}`;
  }
  return base;
}

function MechanicIcon({ type }: { type: RatingMotivationProgram["mechanicType"] }) {
  if (type === "per_unit") return <Package className="h-3.5 w-3.5 text-primary" />;
  if (type === "metric_race") return <Percent className="h-3.5 w-3.5 text-primary" />;
  return <Target className="h-3.5 w-3.5 text-primary" />;
}

function PerUnitRatesDrawer({
  items,
  taxMode,
}: {
  items: MotivationPerUnitConfig["items"];
  taxMode: RatingMotivationProgram["taxMode"];
}) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");

  const filtered = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((it) => it.modelName.toLowerCase().includes(needle));
  }, [items, q]);

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
      >
        {open ? (
          <ChevronUp className="h-3.5 w-3.5" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" />
        )}
        <span>
          {open
            ? "Сховати перелік моделей"
            : `Перелік моделей та ставок (${items.length})`}
        </span>
      </button>

      {open && (
        <div className="space-y-2 rounded-lg border border-border/80 bg-muted/20 p-2.5">
          {items.length > 6 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Пошук моделі..."
                className="h-7 pl-7 text-xs"
              />
            </div>
          )}
          <div className="max-h-56 divide-y divide-border/50 overflow-y-auto text-xs">
            {filtered.map((it) => (
              <div
                key={it.key}
                className="flex items-center justify-between gap-2 py-1"
              >
                <span className="truncate text-foreground">{it.modelName}</span>
                <span className="shrink-0 font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatUahAmount(it.bonusAmount)}
                </span>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground">
            *Премії вказані {MOTIVATION_TAX_MODE_SHORT_LABELS[taxMode]}
          </p>
        </div>
      )}
    </div>
  );
}

interface MotivationProgramsSectionProps {
  viewMode: "network" | "store" | "personal";
  currentUserId: string;
  currentUserRole: UserRole;
  ownStoreId: string | null;
  activeStoreId?: string | null;
  periodMonth: string;
  programs: RatingMotivationProgram[];
  logs: RatingMotivationProgramLog[];
  stores: RatingStoreRef[];
  employees: RatingEmployeeRef[];
  planCategories: RatingPlanCategory[];
  salaryTaxPercent: number;
  storeSalesDashboard?: ComputedStoreSalesDashboard | null;
  storeNpsComputed?: ComputedNpsMetrics | null;
  employeeNpsById?: Map<string, ComputedNpsMetrics>;
  readOnly?: boolean;
  onFeedback?: (state: RatingsActionState) => void;
}

export function MotivationProgramsSection({
  viewMode,
  currentUserId,
  currentUserRole,
  ownStoreId,
  activeStoreId = null,
  periodMonth,
  programs,
  logs,
  stores,
  employees,
  planCategories,
  salaryTaxPercent,
  storeSalesDashboard = null,
  storeNpsComputed = null,
  employeeNpsById,
  readOnly = false,
  onFeedback,
}: MotivationProgramsSectionProps) {
  const isAdmin = currentUserRole === "admin";
  const isStore = currentUserRole === "store";
  const isEmployee = currentUserRole === "employee";

  const [scopeFilter, setScopeFilter] = React.useState<"all" | "network" | "store">(
    "all"
  );
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const storeById = React.useMemo(
    () => new Map(stores.map((s) => [s.id, s])),
    [stores]
  );

  const targetStoreId = activeStoreId ?? ownStoreId ?? null;

  const storeEmployees = React.useMemo(() => {
    if (!targetStoreId) return [];
    return employees.filter((e) => e.storeId === targetStoreId && e.isActive);
  }, [employees, targetStoreId]);

  const currentUserTier = React.useMemo<SalaryTier | null>(() => {
    if (isStore) return "dm";
    const me = employees.find((e) => e.id === currentUserId);
    if (!me) return null;
    const dashRow = storeSalesDashboard?.employeeRows.find(
      (r) => r.employeeId === currentUserId
    );
    return dashRow?.salaryTier ?? inferSalaryTierFromPosition(me.positionName);
  }, [isStore, employees, currentUserId, storeSalesDashboard]);

  // Фільтруємо програми за звітним місяцем і контекстом екрану
  const visiblePrograms = React.useMemo(() => {
    return programs
      .filter((p) => p.periodMonth === periodMonth)
      .filter((p) => {
        if (viewMode === "network") {
          if (scopeFilter === "network") return p.scope === "network";
          if (scopeFilter === "store") return p.scope === "store";
          return true;
        }
        if (p.scope === "store" && p.storeId !== targetStoreId) return false;
        if (viewMode === "personal") {
          if (!p.isActive) return false;
          if (currentUserTier && !p.participantTiers.includes(currentUserTier)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [programs, periodMonth, viewMode, scopeFilter, targetStoreId, currentUserTier]);

  const logsByProgramId = React.useMemo(() => {
    const map = new Map<string, RatingMotivationProgramLog[]>();
    for (const l of logs) {
      const list = map.get(l.programId) ?? [];
      list.push(l);
      map.set(l.programId, list);
    }
    return map;
  }, [logs]);

  const getEmployeeTier = React.useCallback(
    (emp: RatingEmployeeRef): SalaryTier => {
      const dashRow = storeSalesDashboard?.employeeRows.find(
        (r) => r.employeeId === emp.id
      );
      return dashRow?.salaryTier ?? inferSalaryTierFromPosition(emp.positionName);
    },
    [storeSalesDashboard]
  );

  // Розрахунок рейтингу `metric_race` по поточному магазину
  const computeRaceForStore = React.useCallback(
    (program: RatingMotivationProgram) => {
      const cfg = program.config as MotivationMetricRaceConfig;
      const progLogs = (logsByProgramId.get(program.id) ?? []).filter(
        (l) => !targetStoreId || l.storeId === targetStoreId
      );

      const participants: MetricRaceParticipantInput[] = [];
      const includesDm = program.participantTiers.includes("dm");

      // Працівники магазину відповідних тарифних груп
      for (const emp of storeEmployees) {
        const tier = getEmployeeTier(emp);
        if (!program.participantTiers.includes(tier)) continue;
        const empRow = storeSalesDashboard?.employeeRows.find(
          (r) => r.employeeId === emp.id
        );
        const empLogs = progLogs.filter((l) => l.employeeId === emp.id);
        const val = resolveAutoMetricValue(cfg, {
          empRow,
          nps: employeeNpsById?.get(emp.id) ?? null,
          manualLogs: empLogs,
        });
        participants.push({
          participantId: emp.id,
          displayName: emp.displayName,
          tier,
          metricValue: val,
        });
      }

      // Якщо бере участь ДМ і серед працівників немає окремого акаунта з посадою ДМ — додаємо сам магазин (профіль store = ДМ)
      const hasDmEmp = participants.some((p) => p.tier === "dm");
      if (includesDm && !hasDmEmp && targetStoreId) {
        const stName = storeById.get(targetStoreId)?.storeName ?? "Директор (ДМ)";
        const storeLogs = progLogs.filter((l) => l.employeeId === null);
        const val = resolveAutoMetricValue(cfg, {
          storeRow: storeSalesDashboard?.storeRow,
          nps: storeNpsComputed,
          manualLogs: storeLogs,
        });
        participants.push({
          participantId: "__store__",
          displayName: `${stName} (ДМ)`,
          tier: "dm",
          metricValue: val,
        });
      }

      return computeMetricRaceStandings(cfg, participants);
    },
    [
      logsByProgramId,
      targetStoreId,
      storeEmployees,
      getEmployeeTier,
      storeSalesDashboard,
      employeeNpsById,
      storeById,
      storeNpsComputed,
    ]
  );

  // Сумарний підрахунок зароблених премій для особистої картки (`personal`) або магазину (`store`)
  const totals = React.useMemo(() => {
    let netSum = 0;
    let grossSum = 0;

    for (const program of visiblePrograms) {
      const progLogs = logsByProgramId.get(program.id) ?? [];
      let earned = 0;

      if (viewMode === "personal") {
        const myLogs = progLogs.filter(
          (l) =>
            l.employeeId === currentUserId &&
            (!targetStoreId || l.storeId === targetStoreId)
        );
        if (program.mechanicType === "per_unit") {
          earned = computePerUnitParticipantSummary(
            program.config as MotivationPerUnitConfig,
            myLogs
          ).totalBonus;
        } else if (program.mechanicType === "sales_target") {
          earned = computeSalesTargetParticipantSummary(
            program.config as MotivationSalesTargetConfig,
            myLogs
          ).earnedBonus;
        } else {
          const race = computeRaceForStore(program);
          const myRow = race.rows.find((r) => r.participantId === currentUserId);
          earned = myRow?.earnedBonus ?? 0;
        }
      } else if (viewMode === "store" && targetStoreId) {
        const storeLogs = progLogs.filter((l) => l.storeId === targetStoreId);
        if (program.mechanicType === "per_unit") {
          const cfg = program.config as MotivationPerUnitConfig;
          const byEmp = new Map<string, RatingMotivationProgramLog[]>();
          for (const l of storeLogs) {
            const k = l.employeeId ?? "__store__";
            const arr = byEmp.get(k) ?? [];
            arr.push(l);
            byEmp.set(k, arr);
          }
          for (const arr of byEmp.values()) {
            earned += computePerUnitParticipantSummary(cfg, arr).totalBonus;
          }
        } else if (program.mechanicType === "sales_target") {
          const cfg = program.config as MotivationSalesTargetConfig;
          const byEmp = new Map<string, RatingMotivationProgramLog[]>();
          for (const l of storeLogs) {
            const k = l.employeeId ?? "__store__";
            const arr = byEmp.get(k) ?? [];
            arr.push(l);
            byEmp.set(k, arr);
          }
          for (const arr of byEmp.values()) {
            earned += computeSalesTargetParticipantSummary(cfg, arr).earnedBonus;
          }
        } else {
          const race = computeRaceForStore(program);
          earned = race.rows.reduce((s, r) => s + r.earnedBonus, 0);
        }
      }

      if (program.taxMode === "net") netSum += earned;
      else grossSum += earned;
    }

    return {
      netSum: Math.round(netSum * 100) / 100,
      grossSum: Math.round(grossSum * 100) / 100,
      combinedEstimatedNet:
        Math.round(
          (netSum +
            computeNetBonusEstimate(grossSum, "gross", salaryTaxPercent)) *
            100
        ) / 100,
    };
  }, [
    visiblePrograms,
    logsByProgramId,
    viewMode,
    currentUserId,
    targetStoreId,
    computeRaceForStore,
    salaryTaxPercent,
  ]);

  const canManageProgram = (program: RatingMotivationProgram) => {
    if (readOnly) return false;
    if (isAdmin) return true;
    return (
      isStore && program.scope === "store" && program.storeId === ownStoreId
    );
  };

  const handleDelete = async (program: RatingMotivationProgram) => {
    if (!window.confirm(`Видалити мотивацію «${program.title}»?`)) return;
    setDeletingId(program.id);
    try {
      const res = await deleteMotivationProgramAction(program.id);
      onFeedback?.(res);
    } finally {
      setDeletingId(null);
    }
  };

  if (visiblePrograms.length === 0) {
    if (viewMode === "personal") return null;
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-xs text-muted-foreground">
        Активних програм конструктора мотивацій за цей місяць поки немає.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Фільтр області дії для адміна на огляді мережі */}
      {viewMode === "network" && (
        <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
          {(
            [
              {
                id: "all",
                label: `Усі (${programs.filter((p) => p.periodMonth === periodMonth).length})`,
              },
              {
                id: "network",
                label: `Мережеві (${programs.filter((p) => p.periodMonth === periodMonth && p.scope === "network").length})`,
              },
              {
                id: "store",
                label: `Внутрішні магазинів (${programs.filter((p) => p.periodMonth === periodMonth && p.scope === "store").length})`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setScopeFilter(t.id)}
              className={cn(
                "rounded-md px-2.5 py-1 transition-colors",
                scopeFilter === t.id
                  ? "bg-card font-medium text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* Зведений підсумок премій (окремо від ДЗП!) */}
      {(viewMode === "personal" || viewMode === "store") &&
        (totals.netSum > 0 || totals.grossSum > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/8 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="font-semibold text-foreground">
                {viewMode === "personal"
                  ? "Мої зароблені премії за додатковими мотиваціями:"
                  : "Разом премій по магазину за додатковими мотиваціями:"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {totals.netSum > 0 && (
                <Badge
                  variant="outline"
                  className="border-emerald-500/40 bg-card px-2 py-0.5 text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-300"
                >
                  {formatUahAmount(totals.netSum)} (після податків)
                </Badge>
              )}
              {totals.grossSum > 0 && (
                <Badge
                  variant="outline"
                  className="border-amber-500/40 bg-card px-2 py-0.5 text-xs font-bold tabular-nums text-amber-700 dark:text-amber-300"
                >
                  {formatUahAmount(totals.grossSum)} (до податків ≈{" "}
                  {formatUahAmount(
                    computeNetBonusEstimate(
                      totals.grossSum,
                      "gross",
                      salaryTaxPercent
                    )
                  )}{" "}
                  чистими)
                </Badge>
              )}
            </div>
          </div>
        )}

      {/* Картки програм */}
      <div
        className={cn(
          "grid gap-3",
          viewMode === "personal" ? "sm:grid-cols-2" : "grid-cols-1"
        )}
      >
        {visiblePrograms.map((program) => {
          const dateRange = formatMotivationDateRange(
            program.startsAt,
            program.endsAt
          );
          const progLogs = logsByProgramId.get(program.id) ?? [];
          const storeName = program.storeId
            ? storeById.get(program.storeId)?.storeName
            : null;

          const eligibleStoreEmployees = storeEmployees.filter((e) =>
            program.participantTiers.includes(getEmployeeTier(e))
          );
          const includeDmStoreOption =
            program.participantTiers.includes("dm") &&
            !eligibleStoreEmployees.some((e) => getEmployeeTier(e) === "dm");

          const isManualEntryProgram =
            program.mechanicType === "per_unit" ||
            program.mechanicType === "sales_target" ||
            (program.mechanicType === "metric_race" &&
              (program.config as MotivationMetricRaceConfig).metricSource ===
                "manual");

          return (
            <article
              key={program.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-3.5 shadow-xs dark:shadow-black/20"
            >
              {/* Шапка картки */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <MechanicIcon type={program.mechanicType} />
                      <h3 className="text-sm font-semibold text-foreground">
                        {program.title}
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <Badge variant="outline" className="gap-1 px-1.5 py-0 text-[10px] font-normal">
                        {program.scope === "network" ? (
                          <>
                            <Globe2 className="h-2.5 w-2.5" />
                            <span>Уся мережа</span>
                          </>
                        ) : (
                          <>
                            <Building2 className="h-2.5 w-2.5" />
                            <span>{storeName ?? "Внутрішня магазину"}</span>
                          </>
                        )}
                      </Badge>

                      <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px] font-normal">
                        <Users className="h-2.5 w-2.5" />
                        <span>
                          {program.participantTiers
                            .map((t) => SALARY_TIER_SHORT_LABELS[t])
                            .join(" · ")}
                        </span>
                      </Badge>

                      {dateRange && (
                        <Badge variant="outline" className="gap-1 px-1.5 py-0 text-[10px] font-normal">
                          <Calendar className="h-2.5 w-2.5" />
                          <span>{dateRange}</span>
                        </Badge>
                      )}

                      <Badge
                        variant="outline"
                        className={cn(
                          "px-1.5 py-0 text-[10px] font-normal",
                          program.taxMode === "net"
                            ? "border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
                            : "border-amber-500/35 text-amber-700 dark:text-amber-300"
                        )}
                      >
                        {MOTIVATION_TAX_MODE_SHORT_LABELS[program.taxMode]}
                      </Badge>
                    </div>
                  </div>

                  {/* Кнопки дій */}
                  <div className="flex flex-wrap items-center gap-1">
                    {!readOnly &&
                      isManualEntryProgram &&
                      targetStoreId &&
                      (viewMode === "personal" ? (
                        program.allowEmployeeSelfEntry ? (
                          <MotivationSalesEntryDialog
                            program={program}
                            storeId={targetStoreId}
                            lockedEmployeeId={currentUserId}
                            storeEmployees={eligibleStoreEmployees}
                            existingLogs={progLogs}
                            salaryTaxPercent={salaryTaxPercent}
                            onSuccess={(res) => onFeedback?.(res)}
                          />
                        ) : null
                      ) : viewMode === "store" &&
                        (isAdmin || isStore) &&
                        (eligibleStoreEmployees.length > 0 ||
                          includeDmStoreOption) ? (
                        <MotivationSalesEntryDialog
                          program={program}
                          storeId={targetStoreId}
                          storeEmployees={eligibleStoreEmployees}
                          includeStoreDmOption={includeDmStoreOption}
                          existingLogs={progLogs}
                          salaryTaxPercent={salaryTaxPercent}
                          onSuccess={(res) => onFeedback?.(res)}
                        />
                      ) : null)}

                    {canManageProgram(program) && (
                      <>
                        <MotivationConstructorDialog
                          mode="edit"
                          currentUserRole={currentUserRole}
                          ownStoreId={ownStoreId}
                          periodMonth={periodMonth}
                          stores={stores}
                          planCategories={planCategories}
                          program={program}
                          onSuccess={(res) => onFeedback?.(res)}
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          disabled={deletingId === program.id}
                          onClick={() => void handleDelete(program)}
                          title="Видалити мотивацію"
                        >
                          {deletingId === program.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {program.description && (
                  <p className="text-xs text-muted-foreground">
                    {program.description}
                  </p>
                )}
              </div>

              {/* Тіло картки залежно від механіки та режиму перегляду */}
              {program.mechanicType === "per_unit" && (() => {
                const cfg = program.config as MotivationPerUnitConfig;

                if (viewMode === "personal") {
                  const myLogs = progLogs.filter(
                    (l) =>
                      l.employeeId === currentUserId &&
                      (!targetStoreId || l.storeId === targetStoreId)
                  );
                  const summary = computePerUnitParticipantSummary(cfg, myLogs);
                  const soldItems = summary.breakdown.filter((b) => b.quantity > 0);
                  return (
                    <div className="space-y-2.5 border-t border-border/60 pt-2.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <span className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatUahAmount(summary.totalBonus)}
                          </span>
                          {program.taxMode === "gross" && summary.totalBonus > 0 && (
                            <span className="ml-1.5 text-[11px] text-muted-foreground">
                              (≈{" "}
                              {formatUahAmount(
                                computeNetBonusEstimate(
                                  summary.totalBonus,
                                  "gross",
                                  salaryTaxPercent
                                )
                              )}{" "}
                              чистими)
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">
                          Продано:{" "}
                          <strong className="text-foreground">
                            {formatNumericUk(summary.totalUnits)} шт
                          </strong>
                        </span>
                      </div>

                      {soldItems.length > 0 && (
                        <div className="space-y-1 rounded-lg bg-muted/30 p-2 text-[11px]">
                          {soldItems.map((it) => (
                            <div
                              key={it.key}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="truncate text-foreground">
                                {it.modelName} × {formatNumericUk(it.quantity)} шт
                              </span>
                              <span className="shrink-0 font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                +{formatUahAmount(it.subtotal)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <PerUnitRatesDrawer
                        items={cfg.items}
                        taxMode={program.taxMode}
                      />
                    </div>
                  );
                }

                // Store або Network огляд
                const scopedLogs =
                  viewMode === "store" && targetStoreId
                    ? progLogs.filter((l) => l.storeId === targetStoreId)
                    : progLogs;

                const rows: Array<{
                  key: string;
                  name: string;
                  storeLabel?: string;
                  employeeId: string | null;
                  storeId: string;
                  summary: ReturnType<typeof computePerUnitParticipantSummary>;
                }> = [];

                if (viewMode === "store" && targetStoreId) {
                  for (const emp of eligibleStoreEmployees) {
                    const eLogs = scopedLogs.filter(
                      (l) => l.employeeId === emp.id
                    );
                    rows.push({
                      key: emp.id,
                      name: emp.displayName,
                      employeeId: emp.id,
                      storeId: targetStoreId,
                      summary: computePerUnitParticipantSummary(cfg, eLogs),
                    });
                  }
                  if (includeDmStoreOption) {
                    const sLogs = scopedLogs.filter((l) => l.employeeId === null);
                    rows.push({
                      key: "__store__",
                      name: "Директор / Магазин",
                      employeeId: null,
                      storeId: targetStoreId,
                      summary: computePerUnitParticipantSummary(cfg, sLogs),
                    });
                  }
                } else {
                  // Network: групуємо за фактичними логами по магазинах
                  const byStore = new Map<string, RatingMotivationProgramLog[]>();
                  for (const l of scopedLogs) {
                    const arr = byStore.get(l.storeId) ?? [];
                    arr.push(l);
                    byStore.set(l.storeId, arr);
                  }
                  for (const [stId, sLogs] of byStore.entries()) {
                    rows.push({
                      key: stId,
                      name: storeById.get(stId)?.storeName ?? "Магазин",
                      employeeId: null,
                      storeId: stId,
                      summary: computePerUnitParticipantSummary(cfg, sLogs),
                    });
                  }
                }

                rows.sort((a, b) => b.summary.totalBonus - a.summary.totalBonus);
                const grandUnits = rows.reduce((s, r) => s + r.summary.totalUnits, 0);
                const grandBonus = rows.reduce((s, r) => s + r.summary.totalBonus, 0);

                return (
                  <div className="space-y-2.5 border-t border-border/60 pt-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">
                        Позицій у переліку:{" "}
                        <strong className="text-foreground">
                          {cfg.items.length}
                        </strong>{" "}
                        · Продано:{" "}
                        <strong className="text-foreground">
                          {formatNumericUk(grandUnits)} шт
                        </strong>
                      </span>
                      <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        Разом премій: {formatUahAmount(grandBonus)}
                      </span>
                    </div>

                    {rows.length > 0 && !isEmployee && (
                      <div className="overflow-x-auto rounded-lg border border-border/80">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-muted/60 text-muted-foreground">
                              <th className="px-2.5 py-1.5 font-medium">
                                {viewMode === "network" ? "Магазин" : "Учасник"}
                              </th>
                              <th className="px-2.5 py-1.5 text-right font-medium">
                                Продано шт
                              </th>
                              <th className="px-2.5 py-1.5 text-right font-medium">
                                Премія ({MOTIVATION_TAX_MODE_SHORT_LABELS[program.taxMode]})
                              </th>
                              {!readOnly && viewMode === "store" && (isAdmin || isStore) && (
                                <th className="w-10 px-2 py-1.5" />
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60">
                            {rows.map((r) => (
                              <tr key={r.key} className="hover:bg-accent/30">
                                <td className="px-2.5 py-1.5 font-medium text-foreground">
                                  {r.name}
                                  {r.summary.breakdown.some((b) => b.quantity > 0) && (
                                    <p className="text-[10px] font-normal text-muted-foreground">
                                      {r.summary.breakdown
                                        .filter((b) => b.quantity > 0)
                                        .map(
                                          (b) =>
                                            `${b.modelName} ×${formatNumericUk(b.quantity)}`
                                        )
                                        .join(", ")}
                                    </p>
                                  )}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                  {formatNumericUk(r.summary.totalUnits)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                  {formatUahAmount(r.summary.totalBonus)}
                                </td>
                                {!readOnly &&
                                  viewMode === "store" &&
                                  targetStoreId &&
                                  (isAdmin || isStore) && (
                                    <td className="px-2 py-1.5 text-right">
                                      <MotivationSalesEntryDialog
                                        program={program}
                                        storeId={targetStoreId}
                                        defaultEmployeeId={r.employeeId ?? "__store__"}
                                        storeEmployees={eligibleStoreEmployees}
                                        includeStoreDmOption={includeDmStoreOption}
                                        existingLogs={progLogs}
                                        salaryTaxPercent={salaryTaxPercent}
                                        trigger={
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            className="h-6 px-1.5 text-[11px]"
                                          >
                                            + / −
                                          </Button>
                                        }
                                        onSuccess={(res) => onFeedback?.(res)}
                                      />
                                    </td>
                                  )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <PerUnitRatesDrawer
                      items={cfg.items}
                      taxMode={program.taxMode}
                    />
                  </div>
                );
              })()}

              {/* Механіка 2: Конкурс / поріг за часткою чи показником (metric_race) */}
              {program.mechanicType === "metric_race" && (() => {
                const cfg = program.config as MotivationMetricRaceConfig;
                const metricSubtitle = buildMetricSubtitle(cfg, planCategories);

                if (viewMode === "network") {
                  return (
                    <div className="space-y-1.5 border-t border-border/60 pt-2.5 text-xs text-muted-foreground">
                      <p>
                        Показник:{" "}
                        <strong className="text-foreground">{metricSubtitle}</strong>
                      </p>
                      {cfg.winMode === "threshold" ? (
                        <p>
                          Умова:{" "}
                          <strong className="text-foreground">
                            ≥ {cfg.thresholdValue ?? "—"}
                            {cfg.metricSource === "manual" ? cfg.manualUnit : "%"}
                          </strong>{" "}
                          →{" "}
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {cfg.thresholdBonusAmount
                              ? formatUahAmount(cfg.thresholdBonusAmount)
                              : cfg.thresholdRewardText || "Приз"}
                          </strong>
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {cfg.prizes.map((pr) => (
                            <Badge key={pr.place} variant="outline" className="text-[11px]">
                              {pr.place} місце:{" "}
                              {pr.bonusAmount ? formatUahAmount(pr.bonusAmount) : ""}
                              {pr.bonusAmount && pr.rewardText ? " · " : ""}
                              {pr.rewardText}
                            </Badge>
                          ))}
                        </div>
                      )}
                      {cfg.minQualificationText && (
                        <p className="text-[11px]">
                          Додаткова умова: {cfg.minQualificationText}
                        </p>
                      )}
                    </div>
                  );
                }

                const race = computeRaceForStore(program);

                if (viewMode === "personal") {
                  const myRow = race.rows.find(
                    (r) => r.participantId === currentUserId
                  );
                  return (
                    <div className="space-y-2 border-t border-border/60 pt-2.5 text-xs">
                      <p className="text-muted-foreground">{metricSubtitle}</p>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-lg font-bold tabular-nums text-foreground">
                          {formatMetricVal(myRow?.metricValue ?? null, race.unitLabel)}
                        </span>
                        {myRow?.rank && (
                          <Badge
                            variant={myRow.isWinner ? "default" : "secondary"}
                            className={cn(
                              myRow.isWinner && "bg-emerald-600 text-white"
                            )}
                          >
                            Місце #{myRow.rank} з {race.totalParticipants}
                          </Badge>
                        )}
                      </div>

                      {myRow?.isWinner ? (
                        <div className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>
                            Призова зона
                            {myRow.earnedBonus > 0
                              ? ` · +${formatUahAmount(myRow.earnedBonus)}`
                              : ""}
                            {myRow.rewardText ? ` · ${myRow.rewardText}` : ""}
                          </span>
                        </div>
                      ) : race.cutoffValue !== null ? (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">
                          {cfg.winMode === "threshold"
                            ? `Поріг перемоги: ≥ ${formatMetricVal(race.cutoffValue, race.unitLabel)}`
                            : `Поточний орієнтир призового місця: ${formatMetricVal(race.cutoffValue, race.unitLabel)}`}
                        </p>
                      ) : null}

                      {cfg.minQualificationText && (
                        <p className="text-[11px] text-muted-foreground">
                          Умова: {cfg.minQualificationText}
                        </p>
                      )}
                    </div>
                  );
                }

                // Store view: повна таблиця учасників магазину (прихована для employee)
                return (
                  <div className="space-y-2 border-t border-border/60 pt-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-muted-foreground">
                        Показник:{" "}
                        <strong className="text-foreground">{metricSubtitle}</strong>
                      </span>
                      {cfg.winMode === "threshold" && cfg.thresholdValue !== null && (
                        <Badge variant="outline" className="text-[11px]">
                          Поріг: ≥ {formatMetricVal(cfg.thresholdValue, race.unitLabel)}
                          {cfg.thresholdBonusAmount
                            ? ` → ${formatUahAmount(cfg.thresholdBonusAmount)}`
                            : ""}
                        </Badge>
                      )}
                    </div>

                    {!isEmployee && race.rows.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-border/80">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-muted/60 text-muted-foreground">
                              <th className="w-12 px-2 py-1.5 text-center font-medium">
                                #
                              </th>
                              <th className="px-2.5 py-1.5 font-medium">Учасник</th>
                              <th className="px-2.5 py-1.5 text-right font-medium">
                                Показник
                              </th>
                              <th className="px-2.5 py-1.5 text-right font-medium">
                                Приз / премія
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60">
                            {race.rows.map((row) => (
                              <tr
                                key={row.participantId}
                                className={cn(
                                  "hover:bg-accent/30",
                                  row.isWinner && "bg-emerald-500/8"
                                )}
                              >
                                <td className="px-2 py-1.5 text-center font-semibold">
                                  {row.rank ? `#${row.rank}` : "—"}
                                </td>
                                <td className="px-2.5 py-1.5 font-medium text-foreground">
                                  {row.displayName}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums">
                                  {formatMetricVal(row.metricValue, race.unitLabel)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                                  {row.isWinner
                                    ? [
                                        row.earnedBonus > 0
                                          ? formatUahAmount(row.earnedBonus)
                                          : "",
                                        row.rewardText,
                                      ]
                                        .filter(Boolean)
                                        .join(" · ") || "Призер"
                                    : "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Механіка 3: Ціль за продаж (sales_target) */}
              {program.mechanicType === "sales_target" && (() => {
                const cfg = program.config as MotivationSalesTargetConfig;

                if (viewMode === "personal") {
                  const myLogs = progLogs.filter(
                    (l) =>
                      l.employeeId === currentUserId &&
                      (!targetStoreId || l.storeId === targetStoreId)
                  );
                  const summary = computeSalesTargetParticipantSummary(cfg, myLogs);
                  return (
                    <div className="space-y-2 border-t border-border/60 pt-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-foreground">
                          {cfg.itemName}
                        </span>
                        <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatUahAmount(summary.earnedBonus)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>
                          Факт:{" "}
                          <strong className="text-foreground">
                            {formatNumericUk(summary.currentValue)} {cfg.unitLabel}
                          </strong>
                          {cfg.targetValue > 0
                            ? ` з ${formatNumericUk(cfg.targetValue)} ${cfg.unitLabel}`
                            : ""}
                        </span>
                        {cfg.targetValue > 0 && (
                          <span className="font-semibold tabular-nums text-foreground">
                            {formatNumericUk(summary.progressPercent)}%
                          </span>
                        )}
                      </div>

                      {cfg.targetValue > 0 && (
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              summary.achieved ? "bg-emerald-500" : "bg-primary"
                            )}
                            style={{
                              width: `${Math.min(100, summary.progressPercent)}%`,
                            }}
                          />
                        </div>
                      )}

                      <p className="text-[11px] text-muted-foreground">
                        {cfg.rewardMode === "per_unit_bonus"
                          ? `Ставка: ${formatUahAmount(cfg.bonusAmount)} за 1 ${cfg.unitLabel}`
                          : `Премія при виконанні цілі: ${formatUahAmount(cfg.bonusAmount)}`}
                        {cfg.rewardText ? ` · ${cfg.rewardText}` : ""}
                      </p>
                    </div>
                  );
                }

                // Store / Network view
                const scopedLogs =
                  viewMode === "store" && targetStoreId
                    ? progLogs.filter((l) => l.storeId === targetStoreId)
                    : progLogs;

                const storeRows =
                  viewMode === "store" && targetStoreId
                    ? [
                        ...eligibleStoreEmployees.map((emp) => ({
                          key: emp.id,
                          name: emp.displayName,
                          employeeId: emp.id as string | null,
                          summary: computeSalesTargetParticipantSummary(
                            cfg,
                            scopedLogs.filter((l) => l.employeeId === emp.id)
                          ),
                        })),
                        ...(includeDmStoreOption
                          ? [
                              {
                                key: "__store__",
                                name: "Директор / Магазин",
                                employeeId: null as string | null,
                                summary: computeSalesTargetParticipantSummary(
                                  cfg,
                                  scopedLogs.filter((l) => l.employeeId === null)
                                ),
                              },
                            ]
                          : []),
                      ]
                    : [];

                return (
                  <div className="space-y-2 border-t border-border/60 pt-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                      <span>
                        Позиція:{" "}
                        <strong className="text-foreground">{cfg.itemName}</strong> ·{" "}
                        {cfg.rewardMode === "per_unit_bonus"
                          ? `${formatUahAmount(cfg.bonusAmount)} / ${cfg.unitLabel}`
                          : `Ціль ${formatNumericUk(cfg.targetValue)} ${cfg.unitLabel} → ${formatUahAmount(cfg.bonusAmount)}`}
                      </span>
                      {cfg.rewardText && <span>Приз: {cfg.rewardText}</span>}
                    </div>

                    {!isEmployee && storeRows.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-border/80">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-muted/60 text-muted-foreground">
                              <th className="px-2.5 py-1.5 font-medium">Учасник</th>
                              <th className="px-2.5 py-1.5 text-right font-medium">
                                Факт ({cfg.unitLabel})
                              </th>
                              <th className="px-2.5 py-1.5 text-right font-medium">
                                Прогрес
                              </th>
                              <th className="px-2.5 py-1.5 text-right font-medium">
                                Премія
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60">
                            {storeRows.map((r) => (
                              <tr
                                key={r.key}
                                className={cn(
                                  "hover:bg-accent/30",
                                  r.summary.achieved && "bg-emerald-500/8"
                                )}
                              >
                                <td className="px-2.5 py-1.5 font-medium text-foreground">
                                  {r.name}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                  {formatNumericUk(r.summary.currentValue)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                  {cfg.targetValue > 0
                                    ? `${formatNumericUk(r.summary.progressPercent)}%`
                                    : "—"}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                  {formatUahAmount(r.summary.earnedBonus)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Нижній підпис типу */}
              <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                <span>{MOTIVATION_MECHANIC_LABELS[program.mechanicType]}</span>
                {program.allowEmployeeSelfEntry && isManualEntryProgram && (
                  <span>Самовнесення увімкнено</span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
