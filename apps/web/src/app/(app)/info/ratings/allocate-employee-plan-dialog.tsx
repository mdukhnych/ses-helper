"use client";

import * as React from "react";
import { Calculator, Loader2, Target, Users } from "lucide-react";
import {
  EMPLOYMENT_RATE_PRESETS,
  SALARY_TIER_LABELS,
  SALARY_TIER_SHORT_LABELS,
  computeEmployeePlanTargets,
  computeSalesPlanSummary,
  formatPeriodMonthUk,
  formatRatingValue,
  formatUahAmount,
  getActivePlanRootCategories,
  getOrderedFactCategories,
  inferSalaryTierFromPosition,
  resolveStoreCategoryShares,
  type RatingEmployeePlanAllocation,
  type RatingEmployeeRef,
  type RatingMonthlyPlanShares,
  type RatingPlanActual,
  type RatingPlanCategory,
  type RatingSnapshot,
  type RatingStorePlan,
  type SalaryTier,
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
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  saveEmployeePlanActualsAction,
  saveEmployeePlanAllocationsAction,
  type RatingsActionState,
} from "./actions";

interface AllocateEmployeePlanDialogProps {
  storeId: string;
  storeName: string;
  periodMonth: string;
  snapshot: RatingSnapshot;
  storeEmployees: RatingEmployeeRef[];
  planCategories: RatingPlanCategory[];
  monthlyPlanShares: RatingMonthlyPlanShares[];
  storePlan?: RatingStorePlan;
  allocations: RatingEmployeePlanAllocation[];
  snapshotPlanActuals: RatingPlanActual[];
  initialTab?: "allocate" | "actuals";
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
}

interface AllocationDraft {
  employmentRate: string;
  workingDays: string;
  manualPlanAmount: string;
  salaryTier: "auto" | SalaryTier;
  isPartTime: boolean;
}

interface ChannelAmountDraft {
  ut: string;
  bopis: string;
}

function parseNonNegNumber(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/\u00a0/g, "")
    .replace(/\s+/g, "")
    .replace(/грн\.?/gi, "")
    .replace(/₴/g, "")
    .replace(",", ".");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function AllocateEmployeePlanDialog({
  storeId,
  storeName,
  periodMonth,
  snapshot,
  storeEmployees,
  planCategories,
  monthlyPlanShares,
  storePlan,
  allocations,
  snapshotPlanActuals,
  initialTab = "allocate",
  trigger,
  onSuccess,
}: AllocateEmployeePlanDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [tab, setTab] = React.useState<"allocate" | "actuals">(initialTab);
  const [allocDrafts, setAllocDrafts] = React.useState<
    Record<string, AllocationDraft>
  >({});
  const [actualDrafts, setActualDrafts] = React.useState<
    Record<string, Record<string, ChannelAmountDraft>>
  >({});
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Планові (кореневі) категорії — для вкладки розподілу плану
  const activeCategories = React.useMemo(
    () => getActivePlanRootCategories(planCategories),
    [planCategories]
  );

  // Усі активні факт-категорії (включно з підкатегоріями оплати на кшталт «Смартфони преміум»)
  const factCategories = React.useMemo(
    () => getOrderedFactCategories(planCategories),
    [planCategories]
  );

  const categoryNameById = React.useMemo(
    () => new Map(planCategories.map((c) => [c.id, c.name])),
    [planCategories]
  );

  const resolvedShares = React.useMemo(
    () =>
      resolveStoreCategoryShares(
        planCategories,
        storePlan,
        monthlyPlanShares,
        periodMonth
      ),
    [planCategories, storePlan, monthlyPlanShares, periodMonth]
  );

  const storeTotalPlan = storePlan?.totalPlanAmount ?? 0;

  const initDrafts = React.useCallback(() => {
    const nextAlloc: Record<string, AllocationDraft> = {};
    const allocByEmp = new Map(
      allocations
        .filter((a) => a.storeId === storeId && a.periodMonth === periodMonth)
        .map((a) => [a.employeeId, a])
    );

    for (const emp of storeEmployees) {
      const existing = allocByEmp.get(emp.id);
      const profileRate =
        emp.employmentRate !== undefined &&
        Number.isFinite(emp.employmentRate) &&
        emp.employmentRate > 0
          ? emp.employmentRate
          : 1;
      nextAlloc[emp.id] = {
        employmentRate: existing
          ? String(existing.employmentRate)
          : String(profileRate),
        workingDays: existing ? String(existing.workingDays) : "",
        manualPlanAmount:
          existing && existing.manualPlanAmount !== null
            ? String(Math.round(existing.manualPlanAmount))
            : "",
        salaryTier: existing?.salaryTier ?? "auto",
        isPartTime:
          existing?.isPartTime !== undefined && existing.isPartTime !== null
            ? Boolean(existing.isPartTime)
            : Boolean(emp.isPartTime),
      };
    }

    const nextActuals: Record<string, Record<string, ChannelAmountDraft>> = {};
    for (const emp of storeEmployees) {
      const empMap: Record<string, ChannelAmountDraft> = {};
      for (const act of snapshotPlanActuals) {
        if (act.employeeId === emp.id) {
          empMap[act.categoryId] = {
            ut: act.actualAmount > 0 ? String(Math.round(act.actualAmount)) : "",
            bopis:
              act.bopisAmount > 0 ? String(Math.round(act.bopisAmount)) : "",
          };
        }
      }
      nextActuals[emp.id] = empMap;
    }

    setAllocDrafts(nextAlloc);
    setActualDrafts(nextActuals);
    setTab(initialTab);
    setErrorMessage(null);
  }, [
    allocations,
    storeId,
    periodMonth,
    storeEmployees,
    snapshotPlanActuals,
    initialTab,
  ]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      initDrafts();
    }
  };

  // Живий розрахунок персональних планів за формулою Вага = Дні × Ставка
  const liveTargets = React.useMemo(() => {
    const parsed = storeEmployees.map((emp) => {
      const d = allocDrafts[emp.id];
      const rate = parseNonNegNumber(d?.employmentRate ?? "1") ?? 1;
      const days = parseNonNegNumber(d?.workingDays ?? "0") ?? 0;
      const manual = parseNonNegNumber(d?.manualPlanAmount ?? "");
      return {
        employeeId: emp.id,
        employmentRate: Math.min(2, rate),
        workingDays: Math.min(31, days),
        manualPlanAmount: manual,
      };
    });

    return computeEmployeePlanTargets({
      storeTotalPlan,
      employeeIds: storeEmployees.map((e) => e.id),
      allocations: parsed,
    });
  }, [storeEmployees, allocDrafts, storeTotalPlan]);

  const totalDistributedPlan = React.useMemo(() => {
    let sum = 0;
    for (const target of liveTargets.values()) {
      sum += target.targetAmount;
    }
    return Math.round(sum);
  }, [liveTargets]);

  const totalWeightSum = React.useMemo(() => {
    let sum = 0;
    for (const target of liveTargets.values()) {
      if (!target.isManual) sum += target.weight;
    }
    return Math.round(sum * 100) / 100;
  }, [liveTargets]);

  // Жива сума по магазину у вкладці «Факт працівників: УТ та Бопіс»
  const liveStoreTotals = React.useMemo(() => {
    const utByCat = new Map<string, number>();
    const bopisByCat = new Map<string, number>();
    let totalUt = 0;
    let totalBopis = 0;

    for (const emp of storeEmployees) {
      const empMap = actualDrafts[emp.id] ?? {};
      for (const cat of factCategories) {
        const ch = empMap[cat.id];
        const ut = parseNonNegNumber(ch?.ut ?? "") ?? 0;
        const bopis = parseNonNegNumber(ch?.bopis ?? "") ?? 0;
        utByCat.set(cat.id, (utByCat.get(cat.id) ?? 0) + ut);
        bopisByCat.set(cat.id, (bopisByCat.get(cat.id) ?? 0) + bopis);
        totalUt += ut;
        totalBopis += bopis;
      }
    }

    const total = totalUt + totalBopis;
    const storePct =
      storeTotalPlan > 0
        ? Math.round((total / storeTotalPlan) * 10000) / 100
        : null;

    return { utByCat, bopisByCat, totalUt, totalBopis, total, storePct };
  }, [storeEmployees, actualDrafts, factCategories, storeTotalPlan]);

  const handleSetAllDays = (daysValue: string) => {
    setAllocDrafts((prev) => {
      const next = { ...prev };
      for (const emp of storeEmployees) {
        next[emp.id] = {
          ...(next[emp.id] ?? {
            employmentRate: String(emp.employmentRate ?? 1),
            workingDays: "",
            manualPlanAmount: "",
            salaryTier: "auto",
            isPartTime: Boolean(emp.isPartTime),
          }),
          workingDays: daysValue,
        };
      }
      return next;
    });
  };

  const handleSaveAllocations = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const payload = storeEmployees.map((emp) => {
        const d = allocDrafts[emp.id];
        return {
          employeeId: emp.id,
          employmentRate:
            parseNonNegNumber(d?.employmentRate ?? String(emp.employmentRate ?? 1)) ??
            (emp.employmentRate ?? 1),
          workingDays: parseNonNegNumber(d?.workingDays ?? "0") ?? 0,
          manualPlanAmount: parseNonNegNumber(d?.manualPlanAmount ?? ""),
          salaryTier:
            d?.salaryTier && d.salaryTier !== "auto" ? d.salaryTier : null,
          isPartTime: Boolean(d?.isPartTime ?? emp.isPartTime),
        };
      });

      const res = await saveEmployeePlanAllocationsAction({
        storeId,
        periodMonth,
        allocations: payload,
      });

      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }

      setOpen(false);
      onSuccess(res);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveActuals = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const entries: Array<{
        employeeId: string;
        categoryId: string;
        actualAmount: number | null;
        bopisAmount: number | null;
      }> = [];

      for (const emp of storeEmployees) {
        const empMap = actualDrafts[emp.id] ?? {};
        for (const cat of factCategories) {
          const ch = empMap[cat.id];
          entries.push({
            employeeId: emp.id,
            categoryId: cat.id,
            actualAmount: parseNonNegNumber(ch?.ut ?? ""),
            bopisAmount: parseNonNegNumber(ch?.bopis ?? ""),
          });
        }
      }

      const res = await saveEmployeePlanActualsAction({
        snapshotId: snapshot.id,
        entries,
      });

      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }

      setOpen(false);
      onSuccess(res);
    } finally {
      setIsSubmitting(false);
    }
  };

  const rateOptions = React.useMemo(
    () =>
      EMPLOYMENT_RATE_PRESETS.map((p) => ({
        value: String(p.value),
        label: p.label,
      })),
    []
  );

  const updateChannelDraft = (
    empId: string,
    catId: string,
    field: "ut" | "bopis",
    value: string
  ) => {
    setActualDrafts((prev) => ({
      ...prev,
      [empId]: {
        ...(prev[empId] ?? {}),
        [catId]: {
          ut: prev[empId]?.[catId]?.ut ?? "",
          bopis: prev[empId]?.[catId]?.bopis ?? "",
          [field]: value,
        },
      },
    }));
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <Calculator className="h-3.5 w-3.5" />
            <span>План і ставки працівників</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-primary" />
            <span>
              План і факт працівників — {storeName} (
              {formatPeriodMonthUk(periodMonth)})
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Розподіліть план за днями та ставкою або внесіть факт продажів по
            каналах <strong className="text-foreground">УТ</strong> та{" "}
            <strong className="text-foreground">Бопіс</strong> — факт магазину й
            ЗП перерахуються автоматично.
          </DialogDescription>
        </DialogHeader>

        {/* Перемикач вкладок */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-5 py-2.5">
          <div
            role="tablist"
            className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "allocate"}
              onClick={() => setTab("allocate")}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                tab === "allocate"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>Розподіл плану (дні, ставка, посада)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "actuals"}
              onClick={() => setTab("actuals")}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                tab === "actuals"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Target className="h-3.5 w-3.5" />
              <span>Факт: УТ та Бопіс ({snapshot.label})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">План магазину:</span>
            <Badge variant="secondary" className="font-semibold tabular-nums">
              {storeTotalPlan > 0
                ? formatUahAmount(storeTotalPlan)
                : "Не задано"}
            </Badge>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {errorMessage}
              </AlertDescription>
            </Alert>
          ) : null}

          {storeEmployees.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              У цьому магазині ще немає прив&apos;язаних працівників.
            </p>
          ) : tab === "allocate" ? (
            <>
              {/* Швидкі пресети робочих днів */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/15 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-muted-foreground">
                    Поставити всім роб. дні:
                  </span>
                  {["20", "21", "22", "23"].map((days) => (
                    <Button
                      key={days}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 bg-card px-2 text-[11px] tabular-nums"
                      onClick={() => handleSetAllDays(days)}
                    >
                      {days} дн.
                    </Button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 tabular-nums text-muted-foreground">
                  <span>
                    Сумарна вага:{" "}
                    <strong className="text-foreground">{totalWeightSum}</strong>
                  </span>
                  <span>
                    Розподілено:{" "}
                    <strong className="text-foreground">
                      {formatUahAmount(totalDistributedPlan)}
                    </strong>
                  </span>
                </div>
              </div>

              {storeTotalPlan <= 0 ? (
                <Alert>
                  <AlertDescription className="text-xs">
                    Адміністратор ще не задав загальний план магазину за{" "}
                    {formatPeriodMonthUk(periodMonth)}. Ви вже можете вказати
                    ставку, посаду та робочі дні працівників — щойно з&apos;явиться
                    план магазину, персональні суми розрахуються автоматично.
                  </AlertDescription>
                </Alert>
              ) : null}

              <div className="overflow-hidden rounded-xl border border-border">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-muted/60">
                        <th className="min-w-[160px] border-b border-r border-border px-3 py-2 font-semibold text-muted-foreground">
                          Працівник
                        </th>
                        <th className="w-32 border-b border-r border-border px-2 py-2 font-semibold text-muted-foreground">
                          Посада (ЗП)
                        </th>
                        <th className="w-36 border-b border-r border-border px-2 py-2 font-semibold text-muted-foreground">
                          Зайнятість
                        </th>
                        <th
                          className="w-20 border-b border-r border-border px-2 py-2 text-center font-semibold text-muted-foreground"
                          title="Парт-таймер: фіксований коефіцієнт ДЗП K = 1,0 без 0,8–1,1"
                        >
                          ПТ (K=1)
                        </th>
                        <th className="w-24 border-b border-r border-border px-2 py-2 text-right font-semibold text-muted-foreground">
                          Роб. дні
                        </th>
                        <th className="min-w-[120px] border-b border-r border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                          Особистий план
                        </th>
                        {activeCategories.map((cat) => (
                          <th
                            key={cat.id}
                            className="min-w-[92px] max-w-[115px] border-b border-r border-border px-2 py-2 text-right font-semibold leading-tight text-muted-foreground whitespace-normal"
                          >
                            <div>{cat.name}</div>
                            <div className="mt-0.5 text-[10px] font-normal">
                              {resolvedShares.shares[cat.id] ??
                                cat.defaultSharePercent}
                              %
                            </div>
                          </th>
                        ))}
                        <th className="w-28 border-b border-border px-2 py-2 text-right font-semibold text-muted-foreground">
                          Вручну (грн)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {storeEmployees.map((emp) => {
                        const d = allocDrafts[emp.id] ?? {
                          employmentRate: String(emp.employmentRate ?? 1),
                          workingDays: "",
                          manualPlanAmount: "",
                          salaryTier: "auto" as const,
                          isPartTime: Boolean(emp.isPartTime),
                        };
                        const target = liveTargets.get(emp.id);
                        const inferredTier = inferSalaryTierFromPosition(
                          emp.positionName
                        );

                        return (
                          <tr key={emp.id}>
                            <td className="border-r border-border/60 px-3 py-2">
                              <div className="font-medium text-foreground">
                                {emp.displayName}
                              </div>
                              {emp.positionName ? (
                                <div className="text-[10px] text-muted-foreground">
                                  {emp.positionName}
                                </div>
                              ) : null}
                            </td>
                            <td className="border-r border-border/60 px-2 py-1.5">
                              <AppSelect
                                ariaLabel={`Тарифна група ${emp.displayName}`}
                                size="sm"
                                value={d.salaryTier}
                                onValueChange={(v) =>
                                  setAllocDrafts((prev) => ({
                                    ...prev,
                                    [emp.id]: {
                                      ...d,
                                      salaryTier: v as "auto" | SalaryTier,
                                    },
                                  }))
                                }
                                className="h-7 w-full text-[11px]"
                                options={[
                                  {
                                    value: "auto",
                                    label: `Авто (${SALARY_TIER_SHORT_LABELS[inferredTier]})`,
                                  },
                                  {
                                    value: "senior",
                                    label: SALARY_TIER_LABELS.senior,
                                  },
                                  {
                                    value: "seller",
                                    label: SALARY_TIER_LABELS.seller,
                                  },
                                  {
                                    value: "dm",
                                    label: SALARY_TIER_LABELS.dm,
                                  },
                                ]}
                              />
                            </td>
                            <td className="border-r border-border/60 px-2 py-1.5">
                              <AppSelect
                                ariaLabel={`Зайнятість ${emp.displayName}`}
                                size="sm"
                                value={d.employmentRate}
                                onValueChange={(v) =>
                                  setAllocDrafts((prev) => ({
                                    ...prev,
                                    [emp.id]: { ...d, employmentRate: v },
                                  }))
                                }
                                className="h-7 w-full text-[11px]"
                                options={rateOptions}
                              />
                            </td>
                            <td className="border-r border-border/60 px-2 py-1.5 text-center">
                              <label
                                className="inline-flex cursor-pointer items-center justify-center gap-1"
                                title="Парт-таймер: фіксований коефіцієнт ДЗП K = 1,0"
                              >
                                <input
                                  type="checkbox"
                                  checked={d.isPartTime}
                                  onChange={(e) =>
                                    setAllocDrafts((prev) => ({
                                      ...prev,
                                      [emp.id]: {
                                        ...d,
                                        isPartTime: e.target.checked,
                                      },
                                    }))
                                  }
                                  aria-label={`Парт-таймер (K=1) ${emp.displayName}`}
                                  className="h-3.5 w-3.5 rounded border-input accent-primary"
                                />
                              </label>
                            </td>
                            <td className="border-r border-border/60 px-2 py-1.5">
                              <Input
                                aria-label={`Робочі дні ${emp.displayName}`}
                                inputMode="decimal"
                                value={d.workingDays}
                                onChange={(e) =>
                                  setAllocDrafts((prev) => ({
                                    ...prev,
                                    [emp.id]: {
                                      ...d,
                                      workingDays: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="0"
                                className="h-7 px-2 text-right text-xs font-semibold tabular-nums"
                              />
                            </td>
                            <td className="border-r border-border/60 px-2.5 py-2 text-right tabular-nums">
                              <div className="font-semibold text-foreground">
                                {target && target.targetAmount > 0
                                  ? formatUahAmount(target.targetAmount)
                                  : "—"}
                              </div>
                              {target && target.sharePercent > 0 ? (
                                <div className="text-[10px] text-muted-foreground">
                                  {formatRatingValue(target.sharePercent, "%")}
                                  {target.isManual ? " (вручну)" : ""}
                                </div>
                              ) : null}
                            </td>
                            {activeCategories.map((cat) => {
                              const share =
                                resolvedShares.shares[cat.id] ??
                                cat.defaultSharePercent;
                              const catTarget =
                                target && target.targetAmount > 0
                                  ? Math.round(
                                      target.targetAmount * (share / 100)
                                    )
                                  : null;
                              return (
                                <td
                                  key={cat.id}
                                  className="border-r border-border/60 px-2 py-2 text-right tabular-nums text-muted-foreground"
                                >
                                  {catTarget !== null
                                    ? formatUahAmount(catTarget)
                                    : "—"}
                                </td>
                              );
                            })}
                            <td className="px-2 py-1.5">
                              <Input
                                aria-label={`Ручний план ${emp.displayName}`}
                                inputMode="decimal"
                                value={d.manualPlanAmount}
                                onChange={(e) =>
                                  setAllocDrafts((prev) => ({
                                    ...prev,
                                    [emp.id]: {
                                      ...d,
                                      manualPlanAmount: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="авто"
                                className="h-7 px-2 text-right text-xs tabular-nums"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            /* Вкладка 2: Внесення факту працівників (УТ та Бопіс) по категоріях */
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/15 px-3.5 py-2 text-xs text-muted-foreground">
                <span>
                  Вносьте <strong className="text-foreground">Факт УТ</strong> і{" "}
                  <strong className="text-foreground">Факт Бопіс</strong> окремо
                  — сума магазину й ЗП оновляться автоматично.
                </span>
                <span className="tabular-nums">
                  Сума магазину:{" "}
                  <strong className="text-foreground">
                    {formatUahAmount(liveStoreTotals.total)}
                  </strong>
                  {liveStoreTotals.storePct !== null ? (
                    <span className="ml-1 font-semibold text-foreground">
                      ({formatRatingValue(liveStoreTotals.storePct, "%")})
                    </span>
                  ) : null}
                </span>
              </div>

              <div className="overflow-hidden rounded-xl border border-border">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr>
                        <th
                          rowSpan={2}
                          className="min-w-[155px] border-b border-r border-border bg-muted/70 px-3 py-2 font-semibold text-muted-foreground"
                        >
                          Працівник
                        </th>
                        <th
                          colSpan={factCategories.length}
                          className="border-b border-r border-border bg-emerald-500/12 px-2 py-1.5 text-center font-semibold text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200"
                        >
                          Факт УТ, грн
                        </th>
                        <th
                          colSpan={factCategories.length}
                          className="border-b border-r border-border bg-amber-500/12 px-2 py-1.5 text-center font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                        >
                          Факт Бопіс, грн
                        </th>
                        <th
                          rowSpan={2}
                          className="min-w-[115px] border-b border-border bg-muted/70 px-2.5 py-2 text-right font-semibold text-muted-foreground"
                        >
                          Разом / %
                        </th>
                      </tr>
                      <tr>
                        {factCategories.map((cat) => {
                          const parentName = cat.parentCategoryId
                            ? categoryNameById.get(cat.parentCategoryId)
                            : null;
                          return (
                            <th
                              key={`ut-${cat.id}`}
                              className="min-w-[104px] max-w-[128px] border-b border-r border-border bg-emerald-500/[0.06] px-2 py-1.5 text-right font-medium leading-tight text-muted-foreground whitespace-normal"
                              title={
                                parentName
                                  ? `${cat.name} (сумується у план «${parentName}»)`
                                  : cat.name
                              }
                            >
                              <div>{cat.name}</div>
                              {parentName ? (
                                <div className="mt-0.5 text-[10px] font-normal text-sky-700 dark:text-sky-300">
                                  у план «{parentName}»
                                </div>
                              ) : null}
                            </th>
                          );
                        })}
                        {factCategories.map((cat) => {
                          const parentName = cat.parentCategoryId
                            ? categoryNameById.get(cat.parentCategoryId)
                            : null;
                          return (
                            <th
                              key={`bp-${cat.id}`}
                              className="min-w-[100px] max-w-[124px] border-b border-r border-border bg-amber-500/[0.06] px-2 py-1.5 text-right font-medium leading-tight text-muted-foreground whitespace-normal"
                              title={
                                parentName
                                  ? `${cat.name} (сумується у план «${parentName}»)`
                                  : cat.name
                              }
                            >
                              <div>{cat.name}</div>
                              {parentName ? (
                                <div className="mt-0.5 text-[10px] font-normal text-sky-700 dark:text-sky-300">
                                  у план «{parentName}»
                                </div>
                              ) : null}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {storeEmployees.map((emp) => {
                        const target = liveTargets.get(emp.id);
                        const empMap = actualDrafts[emp.id] ?? {};
                        const totalByCat = new Map<string, number>();
                        let hasRowVal = false;
                        for (const cat of factCategories) {
                          const ut = parseNonNegNumber(empMap[cat.id]?.ut ?? "");
                          const bp = parseNonNegNumber(
                            empMap[cat.id]?.bopis ?? ""
                          );
                          if (ut !== null || bp !== null) {
                            hasRowVal = true;
                            totalByCat.set(cat.id, (ut ?? 0) + (bp ?? 0));
                          }
                        }
                        const summary = computeSalesPlanSummary({
                          totalPlanAmount:
                            target && target.targetAmount > 0
                              ? target.targetAmount
                              : null,
                          categories: planCategories,
                          categoryShares: resolvedShares.shares,
                          actualsByCategory: totalByCat,
                        });

                        return (
                          <tr key={emp.id}>
                            <td className="border-r border-border/60 px-3 py-2">
                              <div className="font-medium text-foreground">
                                {emp.displayName}
                              </div>
                              <div className="text-[10px] tabular-nums text-muted-foreground">
                                План:{" "}
                                {target && target.targetAmount > 0
                                  ? formatUahAmount(target.targetAmount)
                                  : "—"}
                              </div>
                            </td>
                            {factCategories.map((cat) => (
                              <td
                                key={`uti-${cat.id}`}
                                className="border-r border-border/60 px-1.5 py-1.5"
                              >
                                <Input
                                  aria-label={`Факт УТ ${cat.name} ${emp.displayName}`}
                                  inputMode="decimal"
                                  value={empMap[cat.id]?.ut ?? ""}
                                  onChange={(e) =>
                                    updateChannelDraft(
                                      emp.id,
                                      cat.id,
                                      "ut",
                                      e.target.value
                                    )
                                  }
                                  placeholder="0"
                                  className="h-7 px-2 text-right text-xs tabular-nums"
                                />
                              </td>
                            ))}
                            {factCategories.map((cat) => (
                              <td
                                key={`bpi-${cat.id}`}
                                className="border-r border-border/60 px-1.5 py-1.5"
                              >
                                <Input
                                  aria-label={`Факт Бопіс ${cat.name} ${emp.displayName}`}
                                  inputMode="decimal"
                                  value={empMap[cat.id]?.bopis ?? ""}
                                  onChange={(e) =>
                                    updateChannelDraft(
                                      emp.id,
                                      cat.id,
                                      "bopis",
                                      e.target.value
                                    )
                                  }
                                  placeholder="0"
                                  className="h-7 px-2 text-right text-xs tabular-nums"
                                />
                              </td>
                            ))}
                            <td className="px-2.5 py-2 text-right tabular-nums">
                              <div className="font-semibold text-foreground">
                                {hasRowVal
                                  ? formatUahAmount(summary.totalActualAmount)
                                  : "—"}
                              </div>
                              {summary.totalCompletionPercent !== null ? (
                                <div
                                  className={cn(
                                    "text-[10px] font-semibold",
                                    summary.tone === "good" &&
                                      "text-emerald-600 dark:text-emerald-400",
                                    summary.tone === "warn" &&
                                      "text-amber-600 dark:text-amber-400",
                                    summary.tone === "bad" &&
                                      "text-rose-600 dark:text-rose-400"
                                  )}
                                >
                                  {formatRatingValue(
                                    summary.totalCompletionPercent,
                                    "%"
                                  )}
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}

                      {/* Живий підсумковий рядок по магазину */}
                      <tr className="border-t-2 border-border bg-muted/45 font-semibold">
                        <td className="border-r border-border/60 px-3 py-2 text-foreground">
                          Магазин (сума)
                        </td>
                        {factCategories.map((cat) => (
                          <td
                            key={`uts-${cat.id}`}
                            className="border-r border-border/60 px-2 py-2 text-right tabular-nums text-foreground"
                          >
                            {formatUahAmount(
                              liveStoreTotals.utByCat.get(cat.id) ?? 0
                            )}
                          </td>
                        ))}
                        {factCategories.map((cat) => (
                          <td
                            key={`bps-${cat.id}`}
                            className="border-r border-border/60 px-2 py-2 text-right tabular-nums text-foreground"
                          >
                            {formatUahAmount(
                              liveStoreTotals.bopisByCat.get(cat.id) ?? 0
                            )}
                          </td>
                        ))}
                        <td className="px-2.5 py-2 text-right tabular-nums">
                          <div className="font-bold text-foreground">
                            {formatUahAmount(liveStoreTotals.total)}
                          </div>
                          {liveStoreTotals.storePct !== null ? (
                            <div className="text-[10px] font-semibold text-muted-foreground">
                              {formatRatingValue(liveStoreTotals.storePct, "%")}
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-5 py-3">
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
            disabled={isSubmitting || storeEmployees.length === 0}
            onClick={() =>
              void (tab === "allocate"
                ? handleSaveAllocations()
                : handleSaveActuals())
            }
          >
            {isSubmitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : null}
            <span>
              {tab === "allocate" ? "Зберегти розподіл" : "Зберегти факт"}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
