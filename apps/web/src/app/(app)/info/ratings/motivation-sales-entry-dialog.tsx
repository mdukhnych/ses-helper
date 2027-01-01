"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Search,
  Trophy,
} from "lucide-react";
import {
  DEFAULT_MOTIVATION_ITEM_KEY,
  MOTIVATION_TAX_MODE_SHORT_LABELS,
  computeNetBonusEstimate,
  computePerUnitParticipantSummary,
  computeSalesTargetParticipantSummary,
  formatNumericUk,
  formatUahAmount,
  type MotivationMetricRaceConfig,
  type MotivationPerUnitConfig,
  type MotivationSalesTargetConfig,
  type RatingEmployeeRef,
  type RatingMotivationProgram,
  type RatingMotivationProgramLog,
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
import { AppSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  saveMotivationProgramLogsAction,
  type RatingsActionState,
} from "./actions";

interface MotivationSalesEntryDialogProps {
  program: RatingMotivationProgram;
  storeId: string;
  /** Для `employee` — фіксується його ID; для `store`/`admin` можна перемикати учасника магазину. */
  lockedEmployeeId?: string | null;
  defaultEmployeeId?: string | null;
  storeEmployees: RatingEmployeeRef[];
  includeStoreDmOption?: boolean;
  existingLogs: RatingMotivationProgramLog[];
  salaryTaxPercent: number;
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
}

export function MotivationSalesEntryDialog({
  program,
  storeId,
  lockedEmployeeId,
  defaultEmployeeId,
  storeEmployees,
  includeStoreDmOption = false,
  existingLogs,
  salaryTaxPercent,
  trigger,
  onSuccess,
}: MotivationSalesEntryDialogProps) {
  const isLocked = lockedEmployeeId !== undefined;
  const [open, setOpen] = React.useState(false);
  const [selectedTarget, setSelectedTarget] = React.useState<string>("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [qtyByKey, setQtyByKey] = React.useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const participantOptions = React.useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [];
    if (includeStoreDmOption) {
      opts.push({ value: "__store__", label: "Директор / Магазин" });
    }
    for (const e of storeEmployees) {
      opts.push({
        value: e.id,
        label: e.positionName ? `${e.displayName} (${e.positionName})` : e.displayName,
      });
    }
    return opts;
  }, [storeEmployees, includeStoreDmOption]);

  const loadValuesForTarget = React.useCallback(
    (targetVal: string) => {
      const empId = targetVal === "__store__" ? null : targetVal;
      const targetLogs = existingLogs.filter(
        (l) =>
          l.programId === program.id &&
          l.storeId === storeId &&
          l.employeeId === empId
      );
      const map: Record<string, string> = {};
      for (const l of targetLogs) {
        map[l.itemKey] = String(l.quantity);
      }
      setQtyByKey(map);
    },
    [existingLogs, program.id, storeId]
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) return;
    setErrorMessage(null);
    setSearchQuery("");
    const initTarget = isLocked
      ? (lockedEmployeeId ?? "__store__")
      : (defaultEmployeeId ??
          participantOptions[0]?.value ??
          "__store__");
    setSelectedTarget(initTarget);
    loadValuesForTarget(initTarget);
  };

  const handleTargetChange = (nextTarget: string) => {
    setSelectedTarget(nextTarget);
    loadValuesForTarget(nextTarget);
  };

  const setItemQty = (key: string, nextVal: string) => {
    setQtyByKey((prev) => ({ ...prev, [key]: nextVal }));
  };

  const stepItemQty = (key: string, delta: number) => {
    setQtyByKey((prev) => {
      const cur = Number((prev[key] ?? "0").replace(",", ".")) || 0;
      const next = Math.max(0, Math.round((cur + delta) * 100) / 100);
      return { ...prev, [key]: next === 0 ? "" : String(next) };
    });
  };

  const draftLogs = React.useMemo(() => {
    return Object.entries(qtyByKey).map(([itemKey, raw]) => {
      const num = Number(raw.replace(",", ".").trim());
      return {
        itemKey,
        quantity: Number.isFinite(num) && num > 0 ? num : 0,
      };
    });
  }, [qtyByKey]);

  const perUnitSummary = React.useMemo(() => {
    if (program.mechanicType !== "per_unit") return null;
    return computePerUnitParticipantSummary(
      program.config as MotivationPerUnitConfig,
      draftLogs
    );
  }, [program, draftLogs]);

  const salesTargetSummary = React.useMemo(() => {
    if (program.mechanicType !== "sales_target") return null;
    return computeSalesTargetParticipantSummary(
      program.config as MotivationSalesTargetConfig,
      draftLogs
    );
  }, [program, draftLogs]);

  const liveBonusTotal =
    perUnitSummary?.totalBonus ?? salesTargetSummary?.earnedBonus ?? 0;

  const filteredPerUnitItems = React.useMemo(() => {
    if (program.mechanicType !== "per_unit") return [];
    const cfg = program.config as MotivationPerUnitConfig;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return cfg.items;
    return cfg.items.filter((it) => it.modelName.toLowerCase().includes(q));
  }, [program, searchQuery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const itemsToSave: Array<{ itemKey: string; quantity: number }> = [];
      if (program.mechanicType === "per_unit") {
        const cfg = program.config as MotivationPerUnitConfig;
        for (const it of cfg.items) {
          const raw = (qtyByKey[it.key] ?? "").replace(",", ".").trim();
          const num = raw ? Number(raw) : 0;
          itemsToSave.push({
            itemKey: it.key,
            quantity: Number.isFinite(num) && num > 0 ? num : 0,
          });
        }
      } else {
        const raw = (qtyByKey[DEFAULT_MOTIVATION_ITEM_KEY] ?? "")
          .replace(",", ".")
          .trim();
        const num = raw ? Number(raw) : 0;
        itemsToSave.push({
          itemKey: DEFAULT_MOTIVATION_ITEM_KEY,
          quantity: Number.isFinite(num) && num > 0 ? num : 0,
        });
      }

      const res = await saveMotivationProgramLogsAction({
        programId: program.id,
        storeId,
        employeeId: selectedTarget === "__store__" ? null : selectedTarget,
        items: itemsToSave,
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

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs">
            <Pencil className="h-3 w-3" />
            <span>{isLocked ? "Внести мої продажі" : "Внести продажі"}</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="flex max-h-[90dvh] max-w-2xl flex-col overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Trophy className="h-4 w-4 text-primary" />
            <span className="truncate">{program.title}</span>
          </DialogTitle>
          <DialogDescription>
            {isLocked
              ? "Вкажіть кількість ваших продажів — сума премії перераховується миттєво."
              : "Оберіть учасника магазину та внесіть фактичні продажі / значення."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {errorMessage && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}

            {!isLocked && participantOptions.length > 0 && (
              <div className="space-y-1">
                <Label className="text-xs">Учасник</Label>
                <AppSelect
                  value={selectedTarget}
                  onValueChange={handleTargetChange}
                  options={participantOptions}
                  size="sm"
                />
              </div>
            )}

            {/* Режим 1: Помодельні продажі (per_unit) */}
            {program.mechanicType === "per_unit" && (
              <div className="space-y-2.5">
                {(program.config as MotivationPerUnitConfig).items.length > 6 && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Швидкий пошук моделі (напр. S948B, A57, Black)..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                )}

                <div className="divide-y divide-border/70 rounded-xl border border-border bg-card">
                  {filteredPerUnitItems.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                      За пошуком моделей не знайдено.
                    </p>
                  ) : (
                    filteredPerUnitItems.map((item) => {
                      const rawStr = qtyByKey[item.key] ?? "";
                      const qty = Number(rawStr.replace(",", ".")) || 0;
                      const subtotal = Math.round(qty * item.bonusAmount * 100) / 100;
                      return (
                        <div
                          key={item.key}
                          className={cn(
                            "flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs transition-colors",
                            qty > 0 && "bg-emerald-500/8"
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-foreground">
                              {item.modelName}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatUahAmount(item.bonusAmount)} / шт
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="h-7 w-7"
                                onClick={() => stepItemQty(item.key, -1)}
                                disabled={qty <= 0}
                                aria-label="Зменшити на 1"
                              >
                                <Minus className="h-3 w-3" />
                              </Button>
                              <Input
                                type="number"
                                min={0}
                                step="any"
                                value={rawStr}
                                onChange={(e) => setItemQty(item.key, e.target.value)}
                                placeholder="0"
                                className="h-7 w-14 px-1.5 text-center text-xs font-semibold tabular-nums"
                              />
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="h-7 w-7"
                                onClick={() => stepItemQty(item.key, 1)}
                                aria-label="Збільшити на 1"
                              >
                                <Plus className="h-3 w-3" />
                              </Button>
                            </div>

                            <div className="w-24 text-right font-semibold tabular-nums">
                              {subtotal > 0 ? (
                                <span className="text-emerald-700 dark:text-emerald-400">
                                  +{formatUahAmount(subtotal)}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">0 грн</span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Режим 2: Ціль за продаж (sales_target) */}
            {program.mechanicType === "sales_target" && salesTargetSummary && (
              <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                {(() => {
                  const cfg = program.config as MotivationSalesTargetConfig;
                  return (
                    <>
                      <div className="space-y-1">
                        <Label className="text-xs">
                          Продано «{cfg.itemName}» ({cfg.unitLabel})
                        </Label>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-9 w-9"
                            onClick={() =>
                              stepItemQty(DEFAULT_MOTIVATION_ITEM_KEY, -1)
                            }
                          >
                            <Minus className="h-4 w-4" />
                          </Button>
                          <Input
                            type="number"
                            min={0}
                            step="any"
                            value={qtyByKey[DEFAULT_MOTIVATION_ITEM_KEY] ?? ""}
                            onChange={(e) =>
                              setItemQty(DEFAULT_MOTIVATION_ITEM_KEY, e.target.value)
                            }
                            placeholder="0"
                            className="h-9 max-w-[140px] text-center text-sm font-bold tabular-nums"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-9 w-9"
                            onClick={() =>
                              stepItemQty(DEFAULT_MOTIVATION_ITEM_KEY, 1)
                            }
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                          <span className="text-xs text-muted-foreground">
                            {cfg.targetValue > 0
                              ? `з ${formatNumericUk(cfg.targetValue)} ${cfg.unitLabel}`
                              : cfg.unitLabel}
                          </span>
                        </div>
                      </div>

                      {cfg.targetValue > 0 && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">Прогрес</span>
                            <span className="font-semibold tabular-nums">
                              {formatNumericUk(salesTargetSummary.progressPercent)}%
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div
                              className={cn(
                                "h-full rounded-full transition-all",
                                salesTargetSummary.achieved
                                  ? "bg-emerald-500"
                                  : "bg-primary"
                              )}
                              style={{
                                width: `${Math.min(100, salesTargetSummary.progressPercent)}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {/* Режим 3: Ручний показник (metric_race + manual) */}
            {program.mechanicType === "metric_race" && (
              <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-4">
                <Label className="text-xs">
                  Поточне значення показника (
                  {(program.config as MotivationMetricRaceConfig).manualUnit || "%"})
                </Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={qtyByKey[DEFAULT_MOTIVATION_ITEM_KEY] ?? ""}
                  onChange={(e) =>
                    setItemQty(DEFAULT_MOTIVATION_ITEM_KEY, e.target.value)
                  }
                  placeholder="0"
                  className="h-9 max-w-[180px] text-sm font-bold tabular-nums"
                />
              </div>
            )}
          </div>

          {/* Живий підсумок заробленої премії */}
          {(program.mechanicType === "per_unit" ||
            program.mechanicType === "sales_target") && (
            <div className="shrink-0 border-t border-border bg-emerald-500/8 px-5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="font-medium text-foreground">
                    {perUnitSummary
                      ? `Усього продано: ${formatNumericUk(perUnitSummary.totalUnits)} шт`
                      : salesTargetSummary?.achieved
                        ? "Ціль виконано"
                        : salesTargetSummary && salesTargetSummary.remainingToTarget > 0
                          ? `Залишилось до цілі: ${formatNumericUk(salesTargetSummary.remainingToTarget)} ${(program.config as MotivationSalesTargetConfig).unitLabel}`
                          : "Поточна премія"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                    {formatUahAmount(liveBonusTotal)}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    {MOTIVATION_TAX_MODE_SHORT_LABELS[program.taxMode]}
                  </Badge>
                  {program.taxMode === "gross" && liveBonusTotal > 0 && (
                    <span className="text-[11px] text-muted-foreground">
                      (≈{" "}
                      {formatUahAmount(
                        computeNetBonusEstimate(
                          liveBonusTotal,
                          "gross",
                          salaryTaxPercent
                        )
                      )}{" "}
                      чистими)
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-5 py-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isSubmitting}
            >
              Скасувати
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Зберегти</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
