"use client";

import * as React from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Loader2,
  RotateCcw,
} from "lucide-react";
import {
  DEFAULT_OVERALL_RATING_CONFIG,
  formatRatingValue,
  getActivePlanRootCategories,
  getDefaultOverallCategoryWeight,
  resolveOverallCategoryWeight,
  type NpsThresholds,
  type OverallRatingConfig,
  type RatingPlanCategory,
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
  updateOverallRatingConfigAction,
  type RatingsActionState,
} from "./actions";

interface OverallRatingSettingsDialogProps {
  config: OverallRatingConfig;
  planCategories: RatingPlanCategory[];
  npsThresholds: NpsThresholds;
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
}

function parseNum(raw: string): number {
  const num = Number(raw.trim().replace(/\s+/g, "").replace(",", "."));
  return Number.isFinite(num) ? num : NaN;
}

export function OverallRatingSettingsDialog({
  config,
  planCategories,
  npsThresholds,
  trigger,
  onSuccess,
}: OverallRatingSettingsDialogProps) {
  const [open, setOpen] = React.useState(false);

  const [totalPlanWeight, setTotalPlanWeight] = React.useState("");
  const [catWeights, setCatWeights] = React.useState<Record<string, string>>(
    {}
  );
  const [npsWeight, setNpsWeight] = React.useState("");
  const [loyaltyWeight, setLoyaltyWeight] = React.useState("");
  const [responseWeight, setResponseWeight] = React.useState("");
  const [maxCap, setMaxCap] = React.useState("");

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const planRootCategories = React.useMemo(
    () => getActivePlanRootCategories(planCategories),
    [planCategories]
  );

  const hydrateFromConfig = React.useCallback(
    (cfg: OverallRatingConfig, useFactoryDefaultsForCats = false) => {
      setTotalPlanWeight(String(cfg.totalPlanWeight));
      const nextCats: Record<string, string> = {};
      for (const cat of planRootCategories) {
        nextCats[cat.id] = String(
          useFactoryDefaultsForCats
            ? getDefaultOverallCategoryWeight(cat.name)
            : resolveOverallCategoryWeight(cat, cfg)
        );
      }
      setCatWeights(nextCats);
      setNpsWeight(String(cfg.npsWeight));
      setLoyaltyWeight(String(cfg.loyaltyWeight));
      setResponseWeight(String(cfg.responseWeight));
      setMaxCap(String(cfg.maxComponentScore));
      setErrorMessage(null);
    },
    [planRootCategories]
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      hydrateFromConfig(config);
    }
  };

  const liveSum = React.useMemo(() => {
    let sum = 0;
    const add = (raw: string) => {
      const n = parseNum(raw);
      if (Number.isFinite(n) && n >= 0) sum += n;
    };
    add(totalPlanWeight);
    for (const cat of planRootCategories) {
      add(catWeights[cat.id] ?? "0");
    }
    add(npsWeight);
    add(loyaltyWeight);
    add(responseWeight);
    return Math.round(sum * 100) / 100;
  }, [
    totalPlanWeight,
    planRootCategories,
    catWeights,
    npsWeight,
    loyaltyWeight,
    responseWeight,
  ]);

  const isSumExact100 = Math.abs(liveSum - 100) < 0.01;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const parsedTotal = parseNum(totalPlanWeight);
    const parsedNps = parseNum(npsWeight);
    const parsedLoyalty = parseNum(loyaltyWeight);
    const parsedResponse = parseNum(responseWeight);
    const parsedMaxCap = parseNum(maxCap);

    if (
      !Number.isFinite(parsedTotal) ||
      parsedTotal < 0 ||
      parsedTotal > 100 ||
      !Number.isFinite(parsedNps) ||
      parsedNps < 0 ||
      parsedNps > 100 ||
      !Number.isFinite(parsedLoyalty) ||
      parsedLoyalty < 0 ||
      parsedLoyalty > 100 ||
      !Number.isFinite(parsedResponse) ||
      parsedResponse < 0 ||
      parsedResponse > 100
    ) {
      setErrorMessage("Ваги мають бути числами від 0 до 100%.");
      return;
    }

    if (
      !Number.isFinite(parsedMaxCap) ||
      parsedMaxCap < 100 ||
      parsedMaxCap > 200
    ) {
      setErrorMessage("Стеля балу має бути від 100 до 200.");
      return;
    }

    const categoryWeights: Record<string, number> = {};
    for (const cat of planRootCategories) {
      const val = parseNum(catWeights[cat.id] ?? "0");
      if (!Number.isFinite(val) || val < 0 || val > 100) {
        setErrorMessage(`Перевірте вагу для категорії «${cat.name}» (0–100%).`);
        return;
      }
      categoryWeights[cat.id] = val;
    }

    setIsSubmitting(true);
    try {
      const res = await updateOverallRatingConfigAction({
        totalPlanWeight: parsedTotal,
        categoryWeights,
        npsWeight: parsedNps,
        loyaltyWeight: parsedLoyalty,
        responseWeight: parsedResponse,
        maxComponentScore: Math.round(parsedMaxCap),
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
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 gap-1.5 bg-card px-2.5 text-xs"
          >
            <Award className="h-3.5 w-3.5" />
            <span>Ваги рейтингу</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Award className="h-4 w-4 text-primary" />
            <span>Ваги «Загального рейтингу магазину»</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Загальний рейтинг рахується для магазинів із даними плану як зважений
            індекс виконання цілей (`100%` плану або поріг NPS/ПЛ/Проникнення ={" "}
            <strong className="text-foreground">100 балів</strong>).
          </DialogDescription>
        </DialogHeader>

        <form
          id="overall-rating-settings-form"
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

          <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3.5 py-2">
            <span className="text-xs font-medium text-muted-foreground">
              Сума ваг усіх показників
            </span>
            <Badge
              variant="outline"
              className={cn(
                "gap-1 text-xs tabular-nums",
                isSumExact100
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/45 bg-amber-500/10 text-amber-800 dark:text-amber-300"
              )}
            >
              {isSumExact100 ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              <span>{formatRatingValue(liveSum, "%")}</span>
            </Badge>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              План і продажі
            </p>
            <div className="space-y-1.5 rounded-xl border border-border bg-card p-3">
              <div className="flex items-center justify-between gap-3">
                <Label
                  htmlFor="ow-total-plan"
                  className="text-xs font-medium text-foreground"
                >
                  План (Оборот)
                </Label>
                <div className="flex items-center gap-1">
                  <Input
                    id="ow-total-plan"
                    inputMode="decimal"
                    value={totalPlanWeight}
                    onChange={(e) => setTotalPlanWeight(e.target.value)}
                    className="h-7 w-20 px-2 text-right text-xs font-semibold tabular-nums"
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
              </div>

              {planRootCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-3 border-t border-border/60 pt-1.5"
                >
                  <Label
                    htmlFor={`ow-cat-${cat.id}`}
                    className="text-xs text-foreground"
                  >
                    {cat.name}
                  </Label>
                  <div className="flex items-center gap-1">
                    <Input
                      id={`ow-cat-${cat.id}`}
                      inputMode="decimal"
                      value={catWeights[cat.id] ?? "0"}
                      onChange={(e) =>
                        setCatWeights((prev) => ({
                          ...prev,
                          [cat.id]: e.target.value,
                        }))
                      }
                      className="h-7 w-20 px-2 text-right text-xs font-semibold tabular-nums"
                    />
                    <span className="text-xs text-muted-foreground">%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              NPS та програма лояльності
            </p>
            <div className="space-y-1.5 rounded-xl border border-border bg-card p-3">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="ow-nps" className="text-xs text-foreground">
                  NPS{" "}
                  <span className="text-[11px] text-muted-foreground">
                    (ціль {npsThresholds.minNpsPercent}%)
                  </span>
                </Label>
                <div className="flex items-center gap-1">
                  <Input
                    id="ow-nps"
                    inputMode="decimal"
                    value={npsWeight}
                    onChange={(e) => setNpsWeight(e.target.value)}
                    className="h-7 w-20 px-2 text-right text-xs font-semibold tabular-nums"
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-1.5">
                <Label htmlFor="ow-loyalty" className="text-xs text-foreground">
                  Доля ПЛ{" "}
                  <span className="text-[11px] text-muted-foreground">
                    (ціль {npsThresholds.minLoyaltySharePercent}%)
                  </span>
                </Label>
                <div className="flex items-center gap-1">
                  <Input
                    id="ow-loyalty"
                    inputMode="decimal"
                    value={loyaltyWeight}
                    onChange={(e) => setLoyaltyWeight(e.target.value)}
                    className="h-7 w-20 px-2 text-right text-xs font-semibold tabular-nums"
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-1.5">
                <Label
                  htmlFor="ow-response"
                  className="text-xs text-foreground"
                >
                  Проникнення (відгуки){" "}
                  <span className="text-[11px] text-muted-foreground">
                    (ціль {npsThresholds.minResponseSharePercent}%)
                  </span>
                </Label>
                <div className="flex items-center gap-1">
                  <Input
                    id="ow-response"
                    inputMode="decimal"
                    value={responseWeight}
                    onChange={(e) => setResponseWeight(e.target.value)}
                    className="h-7 w-20 px-2 text-right text-xs font-semibold tabular-nums"
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/15 px-3.5 py-2.5">
            <div className="space-y-0.5">
              <Label
                htmlFor="ow-max-cap"
                className="text-xs font-medium text-foreground"
              >
                Стеля балу за 1 показник
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Обмежує вплив сильного перевиконання (100–200 б., за замовч.
                120).
              </p>
            </div>
            <Input
              id="ow-max-cap"
              inputMode="numeric"
              value={maxCap}
              onChange={(e) => setMaxCap(e.target.value)}
              className="h-8 w-20 px-2 text-right text-xs font-semibold tabular-nums"
            />
          </div>
        </form>

        <DialogFooter className="shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-5 py-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => hydrateFromConfig(DEFAULT_OVERALL_RATING_CONFIG, true)}
            disabled={isSubmitting}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Стандартні ваги</span>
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
              form="overall-rating-settings-form"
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
