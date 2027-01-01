"use client";

import * as React from "react";
import { Loader2, RotateCcw, Wallet } from "lucide-react";
import {
  DEFAULT_SALARY_CONFIG,
  getDefaultCategoryBonusRate,
  getOrderedFactCategories,
  resolveCategoryBonusRate,
  type RatingPlanCategory,
  type SalaryConfig,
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
import { updateSalaryConfigAction, type RatingsActionState } from "./actions";

interface SalarySettingsDialogProps {
  salaryConfig: SalaryConfig;
  planCategories: RatingPlanCategory[];
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
}

const BOPIS_PRESETS = [0, 25, 50, 75, 100] as const;

function parseNum(raw: string): number {
  const num = Number(raw.trim().replace(/\s+/g, "").replace(",", "."));
  return Number.isFinite(num) ? num : NaN;
}

export function SalarySettingsDialog({
  salaryConfig,
  planCategories,
  trigger,
  onSuccess,
}: SalarySettingsDialogProps) {
  const [open, setOpen] = React.useState(false);

  const [dmBase, setDmBase] = React.useState("");
  const [seniorBase, setSeniorBase] = React.useState("");
  const [sellerBase, setSellerBase] = React.useState("");
  const [dmRates, setDmRates] = React.useState<Record<string, string>>({});
  const [sellerRates, setSellerRates] = React.useState<Record<string, string>>(
    {}
  );
  const [sellerBopisPct, setSellerBopisPct] = React.useState("");
  const [dmBopisPct, setDmBopisPct] = React.useState("");
  const [taxPct, setTaxPct] = React.useState("");

  const [maxCap, setMaxCap] = React.useState("");
  const [midFloor, setMidFloor] = React.useState("");
  const [lowFloor, setLowFloor] = React.useState("");
  const [midMult, setMidMult] = React.useState("");
  const [lowMult, setLowMult] = React.useState("");

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const activeCategories = React.useMemo(
    () => getOrderedFactCategories(planCategories),
    [planCategories]
  );

  const categoryNameById = React.useMemo(
    () => new Map(planCategories.map((c) => [c.id, c.name])),
    [planCategories]
  );

  const hydrateFromConfig = React.useCallback(
    (cfg: SalaryConfig, useFactoryDefaultsForCats = false) => {
      setDmBase(String(cfg.baseSalaries.dm));
      setSeniorBase(String(cfg.baseSalaries.senior));
      setSellerBase(String(cfg.baseSalaries.seller));

      const nextDm: Record<string, string> = {};
      const nextSeller: Record<string, string> = {};
      for (const cat of activeCategories) {
        nextDm[cat.id] = String(
          useFactoryDefaultsForCats
            ? getDefaultCategoryBonusRate(cat.name, "dm")
            : resolveCategoryBonusRate(cat, cfg, "dm")
        );
        nextSeller[cat.id] = String(
          useFactoryDefaultsForCats
            ? getDefaultCategoryBonusRate(cat.name, "seller")
            : resolveCategoryBonusRate(cat, cfg, "seller")
        );
      }
      setDmRates(nextDm);
      setSellerRates(nextSeller);

      setSellerBopisPct(String(cfg.sellerBopisMultiplierPercent));
      setDmBopisPct(String(cfg.dmBopisMultiplierPercent));
      setTaxPct(String(cfg.taxPercent));

      setMaxCap(String(cfg.kpiMultiplier.maxCapPercent));
      setMidFloor(String(cfg.kpiMultiplier.midFloorPercent));
      setLowFloor(String(cfg.kpiMultiplier.lowFloorPercent));
      setMidMult(String(cfg.kpiMultiplier.midTierMultiplier));
      setLowMult(String(cfg.kpiMultiplier.lowTierMultiplier));
      setErrorMessage(null);
    },
    [activeCategories]
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      hydrateFromConfig(salaryConfig);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const parsedDmBase = parseNum(dmBase);
    const parsedSeniorBase = parseNum(seniorBase);
    const parsedSellerBase = parseNum(sellerBase);
    const parsedSellerBopis = parseNum(sellerBopisPct);
    const parsedDmBopis = parseNum(dmBopisPct);
    const parsedTax = parseNum(taxPct);

    const parsedMaxCap = parseNum(maxCap);
    const parsedMidFloor = parseNum(midFloor);
    const parsedLowFloor = parseNum(lowFloor);
    const parsedMidMult = parseNum(midMult);
    const parsedLowMult = parseNum(lowMult);

    if (
      !Number.isFinite(parsedDmBase) ||
      !Number.isFinite(parsedSeniorBase) ||
      !Number.isFinite(parsedSellerBase)
    ) {
      setErrorMessage("Вкажіть коректні суми фіксованих ставок (грн).");
      return;
    }

    const dmCategoryRates: Record<string, number> = {};
    const sellerCategoryRates: Record<string, number> = {};
    for (const cat of activeCategories) {
      const dmVal = parseNum(dmRates[cat.id] ?? "0");
      const sellerVal = parseNum(sellerRates[cat.id] ?? "0");
      if (
        !Number.isFinite(dmVal) ||
        dmVal < 0 ||
        dmVal > 100 ||
        !Number.isFinite(sellerVal) ||
        sellerVal < 0 ||
        sellerVal > 100
      ) {
        setErrorMessage(
          `Перевірте відсотки бонусу для категорії «${cat.name}» (0–100%).`
        );
        return;
      }
      dmCategoryRates[cat.id] = dmVal;
      sellerCategoryRates[cat.id] = sellerVal;
    }

    setIsSubmitting(true);
    try {
      const res = await updateSalaryConfigAction({
        baseSalaries: {
          dm: parsedDmBase,
          senior: parsedSeniorBase,
          seller: parsedSellerBase,
        },
        dmCategoryRates,
        sellerCategoryRates,
        sellerBopisMultiplierPercent: parsedSellerBopis,
        dmBopisMultiplierPercent: parsedDmBopis,
        taxPercent: parsedTax,
        kpiMultiplier: {
          maxCapPercent: parsedMaxCap,
          midFloorPercent: parsedMidFloor,
          lowFloorPercent: parsedLowFloor,
          midTierMultiplier: parsedMidMult,
          lowTierMultiplier: parsedLowMult,
        },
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

  const parsedTaxPreview = parseNum(taxPct);
  const netFactorPreview = Number.isFinite(parsedTaxPreview)
    ? Math.max(0, Math.round((1 - parsedTaxPreview / 100) * 100) / 100)
    : 0.77;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <Wallet className="h-3.5 w-3.5" />
            <span>Налаштування ЗП</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Wallet className="h-4 w-4 text-primary" />
            <span>Налаштування формули ЗП (ставки, ДЗП, Бопіс)</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Задавайте фіксовані ставки, відсотки бонусу за кожну категорію,
            коефіцієнт оплати каналу Бопіс (0–200%), податок та шкалу
            коефіцієнта виконання плану.
          </DialogDescription>
        </DialogHeader>

        <form
          id="salary-settings-form"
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

          {/* 1. Ставки (брутто, грн) */}
          <div className="space-y-2 rounded-xl border border-border bg-muted/15 p-3.5">
            <p className="text-xs font-semibold text-foreground">
              1. Фіксовані ставки (брутто, грн / повна ставка 1,0)
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="sal-dm" className="text-xs">
                  Директор магазину (ДМ)
                </Label>
                <Input
                  id="sal-dm"
                  inputMode="numeric"
                  value={dmBase}
                  onChange={(e) => setDmBase(e.target.value)}
                  className="h-8 text-right text-xs font-semibold tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sal-senior" className="text-xs">
                  Старший продавець (С)
                </Label>
                <Input
                  id="sal-senior"
                  inputMode="numeric"
                  value={seniorBase}
                  onChange={(e) => setSeniorBase(e.target.value)}
                  className="h-8 text-right text-xs font-semibold tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sal-seller" className="text-xs">
                  Продавець (П)
                </Label>
                <Input
                  id="sal-seller"
                  inputMode="numeric"
                  value={sellerBase}
                  onChange={(e) => setSellerBase(e.target.value)}
                  className="h-8 text-right text-xs font-semibold tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* 2. Відсотки бонусів по категоріях */}
          <div className="space-y-2 rounded-xl border border-border bg-muted/15 p-3.5">
            <p className="text-xs font-semibold text-foreground">
              2. Відсоток оплати (ДЗП) за кожну категорію (% від суми УТ)
            </p>
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-muted/50">
                    <th className="border-b border-r border-border px-3 py-2 font-semibold text-muted-foreground">
                      Категорія
                    </th>
                    <th className="w-36 border-b border-r border-border px-3 py-2 text-right font-semibold text-muted-foreground">
                      ДМ (%)
                    </th>
                    <th className="w-40 border-b border-border px-3 py-2 text-right font-semibold text-muted-foreground">
                      Старший / Продавець (%)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {activeCategories.map((cat) => {
                    const parentName = cat.parentCategoryId
                      ? categoryNameById.get(cat.parentCategoryId)
                      : null;
                    return (
                      <tr
                        key={cat.id}
                        className={cn(parentName && "bg-muted/15")}
                      >
                        <td className="border-r border-border/60 px-3 py-2 font-medium text-foreground">
                          <div className={cn(parentName && "pl-3")}>
                            <span>{cat.name}</span>
                            {parentName ? (
                              <span className="block text-[10px] font-normal text-sky-700 dark:text-sky-300">
                                У складі плану «{parentName}» (коеф. K від її
                                виконання)
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="border-r border-border/60 px-2.5 py-1.5">
                          <div className="flex items-center justify-end gap-1">
                            <Input
                              aria-label={`ДМ % для ${cat.name}`}
                              inputMode="decimal"
                              value={dmRates[cat.id] ?? "0"}
                              onChange={(e) =>
                                setDmRates((prev) => ({
                                  ...prev,
                                  [cat.id]: e.target.value,
                                }))
                              }
                              className="h-7 w-20 px-2 text-right text-xs font-semibold tabular-nums"
                            />
                            <span className="text-muted-foreground">%</span>
                          </div>
                        </td>
                        <td className="px-2.5 py-1.5">
                          <div className="flex items-center justify-end gap-1">
                            <Input
                              aria-label={`Продавець % для ${cat.name}`}
                              inputMode="decimal"
                              value={sellerRates[cat.id] ?? "0"}
                              onChange={(e) =>
                                setSellerRates((prev) => ({
                                  ...prev,
                                  [cat.id]: e.target.value,
                                }))
                              }
                              className="h-7 w-20 px-2 text-right text-xs font-semibold tabular-nums"
                            />
                            <span className="text-muted-foreground">%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. Коефіцієнти Бопіс та податок */}
          <div className="space-y-3 rounded-xl border border-border bg-muted/15 p-3.5">
            <p className="text-xs font-semibold text-foreground">
              3. Оплата каналу Бопіс та податкове утримання
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 rounded-lg border border-border bg-card p-2.5">
                <Label htmlFor="sal-bopis-seller" className="text-xs">
                  Бопіс для продавців (С / П), % від ставки
                </Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    id="sal-bopis-seller"
                    inputMode="decimal"
                    value={sellerBopisPct}
                    onChange={(e) => setSellerBopisPct(e.target.value)}
                    className="h-8 w-24 text-right text-xs font-semibold tabular-nums"
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {BOPIS_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSellerBopisPct(String(preset))}
                      className={cn(
                        "rounded border px-1.5 py-0.5 text-[10px] font-medium tabular-nums transition-colors",
                        sellerBopisPct === String(preset)
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 rounded-lg border border-border bg-card p-2.5">
                <Label htmlFor="sal-bopis-dm" className="text-xs">
                  Бопіс для ДМ, % від ставки
                </Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    id="sal-bopis-dm"
                    inputMode="decimal"
                    value={dmBopisPct}
                    onChange={(e) => setDmBopisPct(e.target.value)}
                    className="h-8 w-24 text-right text-xs font-semibold tabular-nums"
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {BOPIS_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDmBopisPct(String(preset))}
                      className={cn(
                        "rounded border px-1.5 py-0.5 text-[10px] font-medium tabular-nums transition-colors",
                        dmBopisPct === String(preset)
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
              <div className="space-y-0.5">
                <Label htmlFor="sal-tax" className="text-xs">
                  Податкове утримання (%)
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  ЗП чистими = Брутто ×{" "}
                  <strong className="text-foreground tabular-nums">
                    {netFactorPreview}
                  </strong>
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Input
                  id="sal-tax"
                  inputMode="decimal"
                  value={taxPct}
                  onChange={(e) => setTaxPct(e.target.value)}
                  className="h-8 w-20 text-right text-xs font-semibold tabular-nums"
                />
                <span className="text-xs text-muted-foreground">%</span>
              </div>
            </div>
          </div>

          {/* 4. Шкала коефіцієнта виконання плану K */}
          <div className="space-y-2 rounded-xl border border-border bg-muted/15 p-3.5">
            <p className="text-xs font-semibold text-foreground">
              4. Шкала коефіцієнта виконання плану (K)
            </p>
            <div className="grid gap-2.5 sm:grid-cols-5">
              <div className="space-y-1">
                <Label htmlFor="sal-k-cap" className="text-[11px]">
                  Стеля (%)
                </Label>
                <Input
                  id="sal-k-cap"
                  inputMode="decimal"
                  value={maxCap}
                  onChange={(e) => setMaxCap(e.target.value)}
                  className="h-8 text-right text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sal-k-mid" className="text-[11px]">
                  Прямий % від
                </Label>
                <Input
                  id="sal-k-mid"
                  inputMode="decimal"
                  value={midFloor}
                  onChange={(e) => setMidFloor(e.target.value)}
                  className="h-8 text-right text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sal-k-low" className="text-[11px]">
                  Поріг 80% (%)
                </Label>
                <Input
                  id="sal-k-low"
                  inputMode="decimal"
                  value={lowFloor}
                  onChange={(e) => setLowFloor(e.target.value)}
                  className="h-8 text-right text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sal-k-mm" className="text-[11px]">
                  Коеф. 80–89%
                </Label>
                <Input
                  id="sal-k-mm"
                  inputMode="decimal"
                  value={midMult}
                  onChange={(e) => setMidMult(e.target.value)}
                  className="h-8 text-right text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sal-k-lm" className="text-[11px]">
                  Коеф. &lt;80%
                </Label>
                <Input
                  id="sal-k-lm"
                  inputMode="decimal"
                  value={lowMult}
                  onChange={(e) => setLowMult(e.target.value)}
                  className="h-8 text-right text-xs tabular-nums"
                />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Понад {maxCap || 110}% → коеф.{" "}
              {Number.isFinite(parseNum(maxCap))
                ? (parseNum(maxCap) / 100).toFixed(2)
                : "1.10"}
              ; від {midFloor || 90}% до {maxCap || 110}% → точний %; від{" "}
              {lowFloor || 80}% до {midFloor || 90}% → {midMult || 0.9}; нижче{" "}
              {lowFloor || 80}% → {lowMult || 0.8}.
            </p>
          </div>
        </form>

        <DialogFooter className="shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-5 py-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs text-muted-foreground"
            disabled={isSubmitting}
            onClick={() => hydrateFromConfig(DEFAULT_SALARY_CONFIG, true)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Скинути до базових</span>
          </Button>

          <div className="flex items-center gap-2">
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
              form="salary-settings-form"
              size="sm"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              <span>Зберегти</span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
