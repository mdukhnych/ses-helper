"use client";

import * as React from "react";
import { AlertTriangle, Loader2, Pencil, Target } from "lucide-react";
import {
  computeSalesPlanSummary,
  formatPeriodMonthUk,
  formatRatingValue,
  formatUahAmount,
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
  snapshotDate: string;
  sliceLabel: string;
  stores: RatingStoreRef[];
  /** Якщо передано — редагуємо 1 конкретний магазин (із опцією індивідуальних часток); інакше — пакетно всі підключені магазини. */
  singleStoreId?: string | null;
  snapshotsByStoreId: Map<string, RatingSnapshot>;
  planCategories: RatingPlanCategory[];
  monthlyPlanShares: RatingMonthlyPlanShares[];
  storePlans: RatingStorePlan[];
  planActuals: RatingPlanActual[];
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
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
  trigger,
  onSuccess,
}: EditStorePlanDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [drafts, setDrafts] = React.useState<Record<string, StoreDraft>>({});
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const activeCategories = React.useMemo(
    () =>
      planCategories
        .filter((c) => c.isActive)
        .sort(
          (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "uk")
        ),
    [planCategories]
  );

  const networkMonthlyShares = React.useMemo(
    () =>
      resolveNetworkMonthlyCategoryShares(
        planCategories,
        monthlyPlanShares,
        periodMonth
      ),
    [planCategories, monthlyPlanShares, periodMonth]
  );

  const targetStores = React.useMemo(
    () =>
      singleStoreId ? stores.filter((s) => s.id === singleStoreId) : stores,
    [stores, singleStoreId]
  );

  const initDrafts = React.useCallback(() => {
    const next: Record<string, StoreDraft> = {};
    for (const st of targetStores) {
      const plan = storePlans.find(
        (p) => p.storeId === st.id && p.periodMonth === periodMonth
      );
      const resolved = resolveStoreCategoryShares(
        planCategories,
        plan,
        monthlyPlanShares,
        periodMonth
      );
      const snap = snapshotsByStoreId.get(st.id);

      const actuals: Record<string, string> = {};
      if (snap) {
        for (const act of planActuals) {
          if (act.snapshotId === snap.id && act.employeeId === null) {
            actuals[act.categoryId] = String(Math.round(act.actualAmount));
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
    setErrorMessage(null);
  }, [
    targetStores,
    storePlans,
    periodMonth,
    planCategories,
    monthlyPlanShares,
    snapshotsByStoreId,
    planActuals,
    activeCategories,
  ]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      initDrafts();
    }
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

        const actualsByCategory: Record<string, number | null> = {};
        for (const cat of activeCategories) {
          actualsByCategory[cat.id] = parseMoney(d?.actuals[cat.id] ?? "");
        }

        const snap = snapshotsByStoreId.get(st.id);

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
        periodMonth,
        snapshotDate,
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
        map[cat.id] =
          networkMonthlyShares.shares[cat.id] ?? cat.defaultSharePercent;
      }
    }
    return map;
  }, [activeCategories, singleDraft, networkMonthlyShares]);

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
    for (const cat of activeCategories) {
      const val = parseMoney(singleDraft.actuals[cat.id] ?? "");
      if (val !== null) actualMap.set(cat.id, val);
    }
    return computeSalesPlanSummary({
      totalPlanAmount: parseMoney(singleDraft.totalPlan),
      categories: activeCategories,
      categoryShares: singleSharesMap,
      actualsByCategory: actualMap,
    });
  }, [singleDraft, activeCategories, singleSharesMap]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <Pencil className="h-3.5 w-3.5" />
            <span>Внести план / факт</span>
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
                ? `План і факт — ${singleStore.storeName}`
                : "План і факт по підключених магазинах"}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            План задається на{" "}
            <strong className="text-foreground">
              {formatPeriodMonthUk(periodMonth)}
            </strong>{" "}
            і автоматично ділиться на категорії; факт зберігається в поточний
            зріз <strong className="text-foreground">«{sliceLabel}»</strong>.
          </DialogDescription>
        </DialogHeader>

        <form
          id="store-plan-form"
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4"
        >
          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {errorMessage}
              </AlertDescription>
            </Alert>
          ) : null}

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
                    placeholder="Напр.: 2000000"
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
                    <span>Індивідуальні частки категорій для цього магазину</span>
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

              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-muted/60">
                      <th className="border-b border-r border-border px-3 py-2 font-semibold text-muted-foreground">
                        Категорія
                      </th>
                      <th className="w-24 border-b border-r border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                        Частка %
                      </th>
                      <th className="w-36 border-b border-r border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                        План (авто)
                      </th>
                      <th className="w-40 border-b border-r border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                        Факт у зрізі (грн)
                      </th>
                      <th className="w-24 border-b border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                        Викон. %
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {activeCategories.map((cat) => {
                      const calc = singleSummary?.categories.find(
                        (c) => c.categoryId === cat.id
                      );
                      return (
                        <tr key={cat.id}>
                          <td className="border-r border-border/60 px-3 py-2 font-medium text-foreground">
                            {cat.name}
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
                                {formatRatingValue(cat.defaultSharePercent, "%")}
                              </span>
                            )}
                          </td>
                          <td className="border-r border-border/60 px-2.5 py-2 text-right font-medium tabular-nums text-muted-foreground">
                            {formatUahAmount(calc?.planAmount)}
                          </td>
                          <td className="border-r border-border/60 px-2 py-1.5">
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
                          <td className="px-2.5 py-2 text-right font-semibold tabular-nums">
                            {formatRatingValue(calc?.completionPercent, "%")}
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
                        <td className="border-t border-r border-border px-2.5 py-2 text-right tabular-nums text-foreground">
                          {formatUahAmount(singleSummary.totalPlanAmount)}
                        </td>
                        <td className="border-t border-r border-border px-2.5 py-2 text-right tabular-nums text-foreground">
                          {formatUahAmount(singleSummary.totalActualAmount)}
                        </td>
                        <td className="border-t border-border px-2.5 py-2 text-right tabular-nums text-foreground">
                          {formatRatingValue(
                            singleSummary.totalCompletionPercent,
                            "%"
                          )}
                        </td>
                      </tr>
                    </tfoot>
                  ) : null}
                </table>
              </div>
            </div>
          ) : (
            /* Пакетне редагування по всіх підключених магазинах */
            <div className="overflow-hidden rounded-xl border border-border">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-muted/60">
                      <th className="min-w-[160px] border-b border-r border-border px-3 py-2 font-semibold text-muted-foreground">
                        Магазин
                      </th>
                      <th className="min-w-[140px] border-b border-r border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                        План місяця (грн)
                      </th>
                      {activeCategories.map((cat) => (
                        <th
                          key={cat.id}
                          className="min-w-[130px] border-b border-r border-border px-2.5 py-2 text-right font-semibold text-muted-foreground"
                        >
                          <div>{cat.name}</div>
                          <div className="text-[10px] font-normal">
                            факт (план{" "}
                            {networkMonthlyShares.shares[cat.id] ??
                              cat.defaultSharePercent}
                            %)
                          </div>
                        </th>
                      ))}
                      <th className="min-w-[95px] border-b border-border px-2.5 py-2 text-right font-semibold text-muted-foreground">
                        Викон. %
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {targetStores.map((st) => {
                      const d = drafts[st.id];
                      const plan = storePlans.find(
                        (p) =>
                          p.storeId === st.id && p.periodMonth === periodMonth
                      );
                      const resolved = resolveStoreCategoryShares(
                        planCategories,
                        plan,
                        monthlyPlanShares,
                        periodMonth
                      );
                      const actualMap = new Map<string, number>();
                      for (const cat of activeCategories) {
                        const val = parseMoney(d?.actuals[cat.id] ?? "");
                        if (val !== null) actualMap.set(cat.id, val);
                      }
                      const calc = computeSalesPlanSummary({
                        totalPlanAmount: parseMoney(d?.totalPlan ?? ""),
                        categories: activeCategories,
                        categoryShares: resolved.shares,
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
                          {activeCategories.map((cat) => (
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
                          <td className="px-2.5 py-2 text-right font-semibold tabular-nums">
                            {formatRatingValue(calc.totalCompletionPercent, "%")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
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
            disabled={isSubmitting || activeCategories.length === 0}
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
