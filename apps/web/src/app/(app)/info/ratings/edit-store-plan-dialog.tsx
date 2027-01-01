"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Loader2,
  PieChart,
  Target,
} from "lucide-react";
import {
  computeSalesPlanSummary,
  formatPeriodMonthUk,
  formatRatingValue,
  formatUahAmount,
  getActivePlanRootCategories,
  getActiveSubcategoriesByParent,
  getOrderedFactCategories,
  resolveNetworkMonthlyCategoryShares,
  resolveStoreCategoryShares,
  type RatingMonthlyPlanShares,
  type RatingPlanActual,
  type RatingPlanCategory,
  type RatingSnapshot,
  type RatingStorePlan,
  type RatingStoreRef,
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
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  saveStorePlansAndActualsAction,
  type RatingsActionState,
  type StorePlanAndActualInput,
} from "./actions";

interface EditStorePlanDialogProps {
  periodMonth: string;
  snapshotDate?: string;
  sliceLabel?: string;
  stores: RatingStoreRef[];
  /** Якщо передано — редагуємо 1 конкретний магазин (із опцією індивідуальних часток); інакше — пакетно всі підключені магазини. */
  singleStoreId?: string | null;
  snapshotsByStoreId?: Map<string, RatingSnapshot>;
  planCategories: RatingPlanCategory[];
  monthlyPlanShares: RatingMonthlyPlanShares[];
  storePlans: RatingStorePlan[];
  planActuals: RatingPlanActual[];
  closedMonths?: readonly string[];
  allowMonthChange?: boolean;
  trigger?: React.ReactNode;
  onSuccess: (
    state: RatingsActionState,
    meta?: { periodMonth: string }
  ) => void;
}

interface StoreDraft {
  totalPlan: string;
  useCustomShares: boolean;
  customShares: Record<string, string>;
  actuals: Record<string, string>;
}

function parseMoney(raw: string): number | null {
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

export function EditStorePlanDialog({
  periodMonth,
  snapshotDate,
  sliceLabel,
  stores,
  singleStoreId = null,
  snapshotsByStoreId,
  planCategories,
  monthlyPlanShares,
  storePlans,
  planActuals,
  closedMonths = [],
  allowMonthChange = true,
  trigger,
  onSuccess,
}: EditStorePlanDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [selectedMonth, setSelectedMonth] = React.useState(periodMonth);
  const [monthlyShareDrafts, setMonthlyShareDrafts] = React.useState<
    Record<string, string>
  >({});
  const [drafts, setDrafts] = React.useState<Record<string, StoreDraft>>({});
  const [includeManualActuals, setIncludeManualActuals] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const isSelectedMonthClosed = closedMonths.includes(selectedMonth);
  const isSameAsActiveSliceMonth = selectedMonth === periodMonth;

  // Планові (кореневі) категорії — лише для них задаються частки (%) плану (сума 100%)
  const activeCategories = React.useMemo(
    () => getActivePlanRootCategories(planCategories),
    [planCategories]
  );

  const subsByParent = React.useMemo(
    () => getActiveSubcategoriesByParent(planCategories),
    [planCategories]
  );

  // Усі активні факт-категорії (використовуються, лише якщо ввімкнено ручний ввід факту магазину)
  const factCategories = React.useMemo(
    () => getOrderedFactCategories(planCategories),
    [planCategories]
  );

  const categoryNameById = React.useMemo(
    () => new Map(planCategories.map((c) => [c.id, c.name])),
    [planCategories]
  );

  const networkMonthlyShares = React.useMemo(
    () =>
      resolveNetworkMonthlyCategoryShares(
        planCategories,
        monthlyPlanShares,
        selectedMonth
      ),
    [planCategories, monthlyPlanShares, selectedMonth]
  );

  const previousConfiguredMonthly = React.useMemo(() => {
    return (
      monthlyPlanShares
        .filter((m) => m.periodMonth < selectedMonth)
        .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth))[0] ?? null
    );
  }, [monthlyPlanShares, selectedMonth]);

  const targetStores = React.useMemo(
    () =>
      singleStoreId ? stores.filter((s) => s.id === singleStoreId) : stores,
    [stores, singleStoreId]
  );

  const initDraftsForMonth = React.useCallback(
    (month: string) => {
      const next: Record<string, StoreDraft> = {};
      const useActiveSnapshots = month === periodMonth && snapshotsByStoreId;
      const monthSharesResolved = resolveNetworkMonthlyCategoryShares(
        planCategories,
        monthlyPlanShares,
        month
      );
      const nextMonthlyShareDrafts: Record<string, string> = {};
      for (const cat of activeCategories) {
        nextMonthlyShareDrafts[cat.id] = String(
          monthSharesResolved.shares[cat.id] ?? 0
        );
      }
      setMonthlyShareDrafts(nextMonthlyShareDrafts);

      let foundAnyOfficialActual = false;

      for (const st of targetStores) {
        const plan = storePlans.find(
          (p) => p.storeId === st.id && p.periodMonth === month
        );
        const resolved = resolveStoreCategoryShares(
          planCategories,
          plan,
          monthlyPlanShares,
          month
        );
        const snap = useActiveSnapshots
          ? snapshotsByStoreId.get(st.id)
          : undefined;

        const actuals: Record<string, string> = {};
        if (snap) {
          for (const act of planActuals) {
            if (act.snapshotId === snap.id && act.employeeId === null) {
              actuals[act.categoryId] = String(Math.round(act.actualAmount));
              foundAnyOfficialActual = true;
            }
          }
        }

        const customShares: Record<string, string> = {};
        for (const cat of activeCategories) {
          customShares[cat.id] = String(
            resolved.shares[cat.id] ?? cat.defaultSharePercent
          );
        }

        next[st.id] = {
          totalPlan:
            plan && plan.totalPlanAmount > 0
              ? String(Math.round(plan.totalPlanAmount))
              : "",
          useCustomShares: resolved.isCustom,
          customShares,
          actuals,
        };
      }
      setDrafts(next);
      setIncludeManualActuals(foundAnyOfficialActual);
      setErrorMessage(null);
    },
    [
      targetStores,
      storePlans,
      periodMonth,
      planCategories,
      monthlyPlanShares,
      snapshotsByStoreId,
      planActuals,
      activeCategories,
    ]
  );

  const effectiveMonthlySharesMap = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const cat of activeCategories) {
      const raw =
        monthlyShareDrafts[cat.id] ??
        String(networkMonthlyShares.shares[cat.id] ?? 0);
      const val = Number(raw.trim().replace(",", "."));
      map[cat.id] =
        Number.isFinite(val) && val >= 0 && val <= 100
          ? Math.round(val * 100) / 100
          : 0;
    }
    return map;
  }, [activeCategories, monthlyShareDrafts, networkMonthlyShares.shares]);

  const monthlySharesSum = React.useMemo(
    () =>
      Math.round(
        Object.values(effectiveMonthlySharesMap).reduce((a, b) => a + b, 0) *
          100
      ) / 100,
    [effectiveMonthlySharesMap]
  );

  const hasMonthlySharesChanges = React.useMemo(() => {
    if (activeCategories.length === 0) return false;
    if (networkMonthlyShares.source !== "monthly") return true;
    return activeCategories.some((cat) => {
      const saved = networkMonthlyShares.shares[cat.id] ?? 0;
      const cur = effectiveMonthlySharesMap[cat.id] ?? 0;
      return Math.abs(saved - cur) > 1e-6;
    });
  }, [activeCategories, networkMonthlyShares, effectiveMonthlySharesMap]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setSelectedMonth(periodMonth);
      initDraftsForMonth(periodMonth);
    }
  };

  const handleMonthChange = (nextMonth: string) => {
    setSelectedMonth(nextMonth);
    if (/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(nextMonth)) {
      initDraftsForMonth(nextMonth);
    }
  };

  const handleCopySharesFromPrevious = () => {
    if (!previousConfiguredMonthly) return;
    const next: Record<string, string> = {};
    for (const cat of activeCategories) {
      next[cat.id] = String(
        previousConfiguredMonthly.categoryShares[cat.id] ??
          cat.defaultSharePercent
      );
    }
    setMonthlyShareDrafts(next);
  };

  const updateStoreDraft = (storeId: string, patch: Partial<StoreDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [storeId]: {
        ...(prev[storeId] ?? {
          totalPlan: "",
          useCustomShares: false,
          customShares: {},
          actuals: {},
        }),
        ...patch,
      },
    }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSelectedMonthClosed) {
      setErrorMessage(
        `Місяць «${formatPeriodMonthUk(selectedMonth)}» вже закрито в архів. Оберіть відкритий робочий місяць.`
      );
      return;
    }
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const entries: StorePlanAndActualInput[] = targetStores.map((st) => {
        const d = drafts[st.id];
        const parsedPlan = parseMoney(d?.totalPlan ?? "");

        let categoryShares: Record<string, number> | null = null;
        if (d?.useCustomShares) {
          categoryShares = {};
          for (const cat of activeCategories) {
            const val = Number(
              (d.customShares[cat.id] ?? "0").trim().replace(",", ".")
            );
            categoryShares[cat.id] =
              Number.isFinite(val) && val >= 0 && val <= 100 ? val : 0;
          }
        }

        const snap = isSameAsActiveSliceMonth
          ? snapshotsByStoreId?.get(st.id)
          : undefined;

        let actualsByCategory: Record<string, number | null> | undefined;
        if (includeManualActuals) {
          const map: Record<string, number | null> = {};
          let hasAnyActualInput = false;
          for (const cat of factCategories) {
            const parsed = parseMoney(d?.actuals[cat.id] ?? "");
            map[cat.id] = parsed;
            if (parsed !== null) hasAnyActualInput = true;
          }
          if (snap || hasAnyActualInput) {
            actualsByCategory = map;
          }
        }

        return {
          storeId: st.id,
          totalPlanAmount: parsedPlan,
          clearPlan: parsedPlan === null,
          categoryShares,
          snapshotId: snap?.id ?? null,
          actualsByCategory,
        };
      });

      const res = await saveStorePlansAndActualsAction({
        periodMonth: selectedMonth,
        snapshotDate: isSameAsActiveSliceMonth ? snapshotDate : undefined,
        entries,
        monthlyCategoryShares: hasMonthlySharesChanges
          ? effectiveMonthlySharesMap
          : undefined,
      });

      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }

      setOpen(false);
      onSuccess(res, { periodMonth: selectedMonth });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSingle = targetStores.length === 1 && singleStoreId !== null;
  const singleStore = isSingle ? targetStores[0] : null;
  const singleDraft = singleStore ? drafts[singleStore.id] : undefined;

  const singleSharesMap = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const cat of activeCategories) {
      if (singleDraft?.useCustomShares) {
        const v = Number(
          (singleDraft.customShares[cat.id] ?? "0").trim().replace(",", ".")
        );
        map[cat.id] = Number.isFinite(v) ? v : 0;
      } else {
        map[cat.id] = effectiveMonthlySharesMap[cat.id] ?? 0;
      }
    }
    return map;
  }, [activeCategories, singleDraft, effectiveMonthlySharesMap]);

  const singleShareSum = React.useMemo(
    () =>
      Math.round(
        Object.values(singleSharesMap).reduce((acc, v) => acc + v, 0) * 100
      ) / 100,
    [singleSharesMap]
  );

  const singleSummary = React.useMemo(() => {
    if (!singleDraft) return null;
    const actualMap = new Map<string, number>();
    if (includeManualActuals) {
      for (const cat of factCategories) {
        const val = parseMoney(singleDraft.actuals[cat.id] ?? "");
        if (val !== null) actualMap.set(cat.id, val);
      }
    }
    return computeSalesPlanSummary({
      totalPlanAmount: parseMoney(singleDraft.totalPlan),
      categories: planCategories,
      categoryShares: singleSharesMap,
      actualsByCategory: actualMap,
    });
  }, [
    singleDraft,
    includeManualActuals,
    factCategories,
    planCategories,
    singleSharesMap,
  ]);

  const isMonthlySumExact100 = Math.abs(monthlySharesSum - 100) < 0.01;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <Target className="h-3.5 w-3.5" />
            <span>План і частки</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent
        className={cn(
          "flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0",
          isSingle ? "sm:max-w-2xl" : "sm:max-w-5xl"
        )}
      >
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Target className="h-4 w-4 text-primary" />
            <span>
              {singleStore
                ? `План і частки на місяць — ${singleStore.storeName}`
                : "План і частки на місяць по підключених магазинах"}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Оберіть робочий місяць, задайте частки категорій плану (діють на всі
            магазини мережі) та суму плану в гривнях — календарні дні та суми по
            категоріях розрахуються автоматично.
          </DialogDescription>
        </DialogHeader>

        <form
          id="store-plan-form"
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4"
        >
          {/* 1. Робочий місяць */}
          {allowMonthChange ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/20 px-3.5 py-2.5">
              <div className="space-y-0.5">
                <Label
                  htmlFor="store-plan-working-month"
                  className="text-xs font-semibold text-foreground"
                >
                  Робочий місяць плану
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Якщо місяць новий, система автоматично відкриє його для всіх
                  підключених магазинів.
                </p>
              </div>
              <Input
                id="store-plan-working-month"
                type="month"
                value={selectedMonth}
                onChange={(e) => handleMonthChange(e.target.value)}
                className="h-8 w-44 bg-card text-xs font-semibold"
                required
              />
            </div>
          ) : null}

          {isSelectedMonthClosed ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                Місяць «{formatPeriodMonthUk(selectedMonth)}» вже закрито в
                архів («Історія»). Оберіть інший відкритий робочий місяць.
              </AlertDescription>
            </Alert>
          ) : null}

          {/* 2. Частки категорій плану на обраний місяць (тільки планові категорії, повні назви) */}
          {activeCategories.length > 0 &&
          (!isSingle || !singleDraft?.useCustomShares) ? (
            <div className="space-y-2.5 rounded-xl border border-border bg-muted/15 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <PieChart className="h-3.5 w-3.5 text-primary" />
                    <span>
                      Частки категорій на {formatPeriodMonthUk(selectedMonth)}{" "}
                      (% для всіх магазинів)
                    </span>
                  </span>
                  {networkMonthlyShares.source === "monthly" ? (
                    <Badge
                      variant="outline"
                      className="h-5 border-emerald-500/35 bg-emerald-500/8 px-1.5 text-[10px] font-normal text-emerald-700 dark:text-emerald-300"
                    >
                      Задано на місяць
                    </Badge>
                  ) : networkMonthlyShares.source === "inherited_monthly" &&
                    networkMonthlyShares.sourceMonth ? (
                    <Badge
                      variant="outline"
                      className="h-5 border-sky-500/35 bg-sky-500/8 px-1.5 text-[10px] font-normal text-sky-700 dark:text-sky-300"
                    >
                      З {formatPeriodMonthUk(networkMonthlyShares.sourceMonth)}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {previousConfiguredMonthly ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 gap-1 bg-card px-2 text-[11px]"
                      onClick={handleCopySharesFromPrevious}
                    >
                      <Copy className="h-3 w-3" />
                      <span>
                        З{" "}
                        {formatPeriodMonthUk(
                          previousConfiguredMonthly.periodMonth
                        )}
                      </span>
                    </Button>
                  ) : null}

                  <Badge
                    variant="outline"
                    className={cn(
                      "gap-1 text-[11px] tabular-nums",
                      isMonthlySumExact100
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-amber-500/45 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                    )}
                  >
                    {isMonthlySumExact100 ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <AlertTriangle className="h-3 w-3" />
                    )}
                    <span>
                      Сума: {formatRatingValue(monthlySharesSum, "%")}
                    </span>
                  </Badge>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                {activeCategories.map((cat) => {
                  const includedSubs = subsByParent.get(cat.id) ?? [];
                  return (
                    <div
                      key={cat.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <div className="min-w-0">
                        <Label
                          htmlFor={`plan-mshare-${cat.id}`}
                          className="block text-xs font-medium leading-tight text-foreground"
                        >
                          {cat.name}
                        </Label>
                        {includedSubs.length > 0 ? (
                          <p
                            className="mt-0.5 text-[10px] leading-tight text-muted-foreground"
                            title={`Включає у виконання плану: ${includedSubs.map((s) => s.name).join(", ")}`}
                          >
                            вкл. {includedSubs.map((s) => s.name).join(", ")}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Input
                          id={`plan-mshare-${cat.id}`}
                          inputMode="decimal"
                          value={monthlyShareDrafts[cat.id] ?? "0"}
                          onChange={(e) =>
                            setMonthlyShareDrafts((prev) => ({
                              ...prev,
                              [cat.id]: e.target.value,
                            }))
                          }
                          className="h-7 w-16 px-1.5 text-right text-xs font-semibold tabular-nums"
                        />
                        <span className="text-[11px] text-muted-foreground">
                          %
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {errorMessage}
              </AlertDescription>
            </Alert>
          ) : null}

          {/* 3. Сума плану в грн (один магазин або пакетно по мережі) */}
          {activeCategories.length === 0 ? (
            <Alert>
              <AlertDescription className="text-xs">
                Немає активних категорій плану. Додайте їх у «Категорії плану».
              </AlertDescription>
            </Alert>
          ) : isSingle && singleStore && singleDraft ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="single-store-plan" className="text-xs">
                    Загальний місячний план (грн)
                  </Label>
                  <Input
                    id="single-store-plan"
                    inputMode="decimal"
                    value={singleDraft.totalPlan}
                    onChange={(e) =>
                      updateStoreDraft(singleStore.id, {
                        totalPlan: e.target.value,
                      })
                    }
                    placeholder="Напр.: 6711148"
                    className="font-semibold tabular-nums"
                  />
                </div>

                <div className="flex items-end pb-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
                    <input
                      type="checkbox"
                      checked={singleDraft.useCustomShares}
                      onChange={(e) =>
                        updateStoreDraft(singleStore.id, {
                          useCustomShares: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-input accent-primary"
                    />
                    <span>Індивідуальні частки саме для цього магазину</span>
                  </label>
                </div>
              </div>

              {singleDraft.useCustomShares &&
              Math.abs(singleShareSum - 100) > 0.01 ? (
                <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Сума індивідуальних часток:{" "}
                    <strong>{formatRatingValue(singleShareSum, "%")}</strong>{" "}
                    (рекомендовано 100%).
                  </span>
                </div>
              ) : null}

              {/* Таблиця розподілу плану по планових категоріях */}
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-muted/60">
                      <th className="border-b border-r border-border px-3 py-2 font-semibold text-muted-foreground">
                        Категорія плану
                      </th>
                      <th className="w-28 border-b border-r border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                        Частка %
                      </th>
                      <th className="w-40 border-b border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                        План (авто)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {activeCategories.map((cat) => {
                      const calc = singleSummary?.categories.find(
                        (c) => c.categoryId === cat.id
                      );
                      const includedSubs = subsByParent.get(cat.id) ?? [];
                      return (
                        <tr key={cat.id}>
                          <td className="border-r border-border/60 px-3 py-2 font-medium text-foreground">
                            <div>{cat.name}</div>
                            {includedSubs.length > 0 ? (
                              <div className="text-[10px] font-normal text-muted-foreground">
                                У виконання плану сумується:{" "}
                                {includedSubs.map((s) => s.name).join(", ")}
                              </div>
                            ) : null}
                          </td>
                          <td className="border-r border-border/60 px-2 py-1.5 text-right tabular-nums">
                            {singleDraft.useCustomShares ? (
                              <Input
                                inputMode="decimal"
                                value={singleDraft.customShares[cat.id] ?? ""}
                                onChange={(e) =>
                                  updateStoreDraft(singleStore.id, {
                                    customShares: {
                                      ...singleDraft.customShares,
                                      [cat.id]: e.target.value,
                                    },
                                  })
                                }
                                className="h-7 px-2 text-right text-xs tabular-nums"
                              />
                            ) : (
                              <span className="text-muted-foreground">
                                {formatRatingValue(
                                  effectiveMonthlySharesMap[cat.id] ?? 0,
                                  "%"
                                )}
                              </span>
                            )}
                          </td>
                          <td className="px-2.5 py-2 text-right font-semibold tabular-nums text-foreground">
                            {formatUahAmount(calc?.planAmount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {singleSummary ? (
                    <tfoot>
                      <tr className="bg-muted/35 font-semibold">
                        <td className="border-t border-r border-border px-3 py-2 text-foreground">
                          Разом
                        </td>
                        <td className="border-t border-r border-border px-2.5 py-2 text-right tabular-nums text-muted-foreground">
                          {formatRatingValue(singleShareSum, "%")}
                        </td>
                        <td className="border-t border-border px-2.5 py-2 text-right tabular-nums text-foreground">
                          {formatUahAmount(singleSummary.totalPlanAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  ) : null}
                </table>
              </div>

              {/* Опціональний ручний факт магазину (прихований за замовчуванням, бо факт береться із «Факт: УТ / Бопіс») */}
              <div className="space-y-2.5 rounded-xl border border-border/80 bg-muted/10 p-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
                  <input
                    type="checkbox"
                    checked={includeManualActuals}
                    onChange={(e) => setIncludeManualActuals(e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary"
                  />
                  <span>
                    Внести офіційний факт магазину вручну
                    {isSameAsActiveSliceMonth && sliceLabel
                      ? ` (у зріз «${sliceLabel}»)`
                      : ""}
                    <span className="ml-1 text-[11px] opacity-80">
                      — зазвичай не потрібно, бо факт автоматично сумується з
                      «Факт: УТ / Бопіс»
                    </span>
                  </span>
                </label>

                {includeManualActuals ? (
                  <div className="overflow-hidden rounded-lg border border-border bg-card">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="bg-muted/50">
                          <th className="border-b border-r border-border px-3 py-1.5 font-semibold text-muted-foreground">
                            Категорія / підкатегорія
                          </th>
                          <th className="w-44 border-b border-border px-2.5 py-1.5 text-right font-semibold text-muted-foreground">
                            Факт у зрізі (грн)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {factCategories.map((cat) => {
                          const parentName = cat.parentCategoryId
                            ? categoryNameById.get(cat.parentCategoryId)
                            : null;
                          return (
                            <tr
                              key={cat.id}
                              className={cn(parentName && "bg-muted/15")}
                            >
                              <td className="border-r border-border/60 px-3 py-1.5 font-medium text-foreground">
                                <div className={cn(parentName && "pl-3")}>
                                  <span>{cat.name}</span>
                                  {parentName ? (
                                    <span className="ml-1.5 text-[10px] font-normal text-sky-700 dark:text-sky-300">
                                      (у план «{parentName}»)
                                    </span>
                                  ) : null}
                                </div>
                              </td>
                              <td className="px-2 py-1.5">
                                <Input
                                  inputMode="decimal"
                                  value={singleDraft.actuals[cat.id] ?? ""}
                                  onChange={(e) =>
                                    updateStoreDraft(singleStore.id, {
                                      actuals: {
                                        ...singleDraft.actuals,
                                        [cat.id]: e.target.value,
                                      },
                                    })
                                  }
                                  placeholder="0"
                                  className="h-7 px-2 text-right text-xs tabular-nums"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            /* Пакетне редагування плану по всіх підключених магазинах */
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-border">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-muted/60">
                        <th className="min-w-[160px] border-b border-r border-border px-3 py-2 font-semibold text-muted-foreground">
                          Магазин
                        </th>
                        <th className="min-w-[145px] border-b border-r border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                          План місяця (грн)
                        </th>
                        {!includeManualActuals
                          ? activeCategories.map((cat) => (
                              <th
                                key={cat.id}
                                className="min-w-[118px] border-b border-r border-border px-2.5 py-2 text-right font-semibold leading-tight text-muted-foreground whitespace-normal last:border-r-0"
                              >
                                <div>{cat.name}</div>
                                <div className="mt-0.5 text-[10px] font-normal">
                                  авто ({effectiveMonthlySharesMap[cat.id] ?? 0}
                                  %)
                                </div>
                              </th>
                            ))
                          : factCategories.map((cat) => {
                              const parentName = cat.parentCategoryId
                                ? categoryNameById.get(cat.parentCategoryId)
                                : null;
                              return (
                                <th
                                  key={cat.id}
                                  className="min-w-[118px] max-w-[140px] border-b border-r border-border px-2.5 py-2 text-right font-semibold leading-tight text-muted-foreground whitespace-normal"
                                >
                                  <div>{cat.name}</div>
                                  <div className="mt-0.5 text-[10px] font-normal">
                                    {parentName
                                      ? `у план «${parentName}»`
                                      : `факт (${effectiveMonthlySharesMap[cat.id] ?? 0}%)`}
                                  </div>
                                </th>
                              );
                            })}
                        {includeManualActuals ? (
                          <th className="min-w-[90px] border-b border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                            Викон. %
                          </th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {targetStores.map((st) => {
                        const d = drafts[st.id];
                        const plan = storePlans.find(
                          (p) =>
                            p.storeId === st.id &&
                            p.periodMonth === selectedMonth
                        );
                        const hasStoreCustom =
                          plan !== undefined &&
                          activeCategories.some((cat) =>
                            Object.prototype.hasOwnProperty.call(
                              plan.categoryShares,
                              cat.id
                            )
                          );
                        const rowShares = hasStoreCustom
                          ? resolveStoreCategoryShares(
                              planCategories,
                              plan,
                              monthlyPlanShares,
                              selectedMonth
                            ).shares
                          : effectiveMonthlySharesMap;
                        const actualMap = new Map<string, number>();
                        if (includeManualActuals) {
                          for (const cat of factCategories) {
                            const val = parseMoney(d?.actuals[cat.id] ?? "");
                            if (val !== null) actualMap.set(cat.id, val);
                          }
                        }
                        const calc = computeSalesPlanSummary({
                          totalPlanAmount: parseMoney(d?.totalPlan ?? ""),
                          categories: planCategories,
                          categoryShares: rowShares,
                          actualsByCategory: actualMap,
                        });

                        return (
                          <tr key={st.id}>
                            <td className="border-r border-border/60 px-3 py-2 font-medium text-foreground">
                              {st.storeName}
                            </td>
                            <td className="border-r border-border/60 px-2 py-1.5">
                              <Input
                                inputMode="decimal"
                                value={d?.totalPlan ?? ""}
                                onChange={(e) =>
                                  updateStoreDraft(st.id, {
                                    totalPlan: e.target.value,
                                  })
                                }
                                placeholder="0"
                                className="h-7 px-2 text-right text-xs font-semibold tabular-nums"
                              />
                            </td>
                            {!includeManualActuals
                              ? activeCategories.map((cat) => {
                                  const catCalc = calc.categories.find(
                                    (c) => c.categoryId === cat.id
                                  );
                                  return (
                                    <td
                                      key={cat.id}
                                      className="border-r border-border/60 px-2.5 py-2 text-right tabular-nums text-muted-foreground last:border-r-0"
                                    >
                                      {formatUahAmount(catCalc?.planAmount)}
                                    </td>
                                  );
                                })
                              : factCategories.map((cat) => (
                                  <td
                                    key={cat.id}
                                    className="border-r border-border/60 px-2 py-1.5"
                                  >
                                    <Input
                                      inputMode="decimal"
                                      value={d?.actuals[cat.id] ?? ""}
                                      onChange={(e) =>
                                        updateStoreDraft(st.id, {
                                          actuals: {
                                            ...(d?.actuals ?? {}),
                                            [cat.id]: e.target.value,
                                          },
                                        })
                                      }
                                      placeholder="0"
                                      className="h-7 px-2 text-right text-xs tabular-nums"
                                    />
                                  </td>
                                ))}
                            {includeManualActuals ? (
                              <td className="px-2.5 py-2 text-right font-semibold tabular-nums">
                                {formatRatingValue(
                                  calc.totalCompletionPercent,
                                  "%"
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

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
                <input
                  type="checkbox"
                  checked={includeManualActuals}
                  onChange={(e) => setIncludeManualActuals(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-primary"
                />
                <span>
                  Також внести офіційний факт магазинів вручну (зазвичай
                  рахується автоматично з факту продавців)
                </span>
              </label>
            </div>
          )}
        </form>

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
            type="submit"
            form="store-plan-form"
            size="sm"
            disabled={
              isSubmitting ||
              activeCategories.length === 0 ||
              isSelectedMonthClosed
            }
          >
            {isSubmitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : null}
            <span>Зберегти</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
