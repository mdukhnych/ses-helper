"use client";

import * as React from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  ClipboardPaste,
  Globe2,
  Loader2,
  Package,
  Pencil,
  Percent,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import {
  MOTIVATION_MECHANIC_DESCRIPTIONS,
  MOTIVATION_MECHANIC_LABELS,
  MOTIVATION_METRIC_SOURCES,
  MOTIVATION_METRIC_SOURCE_LABELS,
  MOTIVATION_TAX_MODE_LABELS,
  SALARY_TIERS,
  SALARY_TIER_LABELS,
  formatPeriodMonthUk,
  getActivePlanRootCategories,
  parseMotivationPerUnitText,
  type MotivationMechanicType,
  type MotivationMetricRaceConfig,
  type MotivationMetricRacePrize,
  type MotivationMetricSource,
  type MotivationPerUnitConfig,
  type MotivationPerUnitItem,
  type MotivationProgramConfig,
  type MotivationProgramScope,
  type MotivationSalesTargetConfig,
  type MotivationTaxMode,
  type RatingMotivationProgram,
  type RatingPlanCategory,
  type RatingStoreRef,
  type SalaryTier,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  saveMotivationProgramAction,
  type RatingsActionState,
} from "./actions";

interface MotivationConstructorDialogProps {
  mode: "create" | "edit";
  currentUserRole: UserRole;
  ownStoreId: string | null;
  defaultScope?: MotivationProgramScope;
  defaultStoreId?: string | null;
  periodMonth: string;
  stores: RatingStoreRef[];
  planCategories: RatingPlanCategory[];
  program?: RatingMotivationProgram;
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
}

const MECHANIC_CARDS: Array<{
  type: MotivationMechanicType;
  icon: React.ReactNode;
}> = [
  { type: "per_unit", icon: <Package className="h-4 w-4" /> },
  { type: "metric_race", icon: <Percent className="h-4 w-4" /> },
  { type: "sales_target", icon: <Target className="h-4 w-4" /> },
];

const METRIC_SOURCE_OPTIONS = MOTIVATION_METRIC_SOURCES.map((s) => ({
  value: s,
  label: MOTIVATION_METRIC_SOURCE_LABELS[s],
}));

function needsCategorySelection(source: MotivationMetricSource): boolean {
  return (
    source === "category_share" ||
    source === "plan_category" ||
    source === "sales_category"
  );
}

export function MotivationConstructorDialog({
  mode,
  currentUserRole,
  ownStoreId,
  defaultScope = "network",
  defaultStoreId = null,
  periodMonth,
  stores,
  planCategories,
  program,
  trigger,
  onSuccess,
}: MotivationConstructorDialogProps) {
  const isAdmin = currentUserRole === "admin";
  const isStore = currentUserRole === "store";

  const rootPlanCategories = React.useMemo(
    () => getActivePlanRootCategories(planCategories),
    [planCategories]
  );

  const [open, setOpen] = React.useState(false);

  // Крок 1: Область дії
  const [scope, setScope] = React.useState<MotivationProgramScope>(
    isStore ? "store" : defaultScope
  );
  const [storeId, setStoreId] = React.useState<string>(
    isStore
      ? (ownStoreId ?? "")
      : (defaultStoreId ?? stores[0]?.id ?? "")
  );

  // Крок 2: Учасники
  const [participantTiers, setParticipantTiers] = React.useState<SalaryTier[]>([
    "senior",
    "seller",
  ]);

  // Крок 3: Тип мотивації
  const [mechanicType, setMechanicType] =
    React.useState<MotivationMechanicType>("per_unit");

  // Крок 4: Назва, період і податки
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [startsAt, setStartsAt] = React.useState("");
  const [endsAt, setEndsAt] = React.useState("");
  const [taxMode, setTaxMode] = React.useState<MotivationTaxMode>("net");
  const [allowSelfEntry, setAllowSelfEntry] = React.useState(true);

  // Крок 5A: per_unit (моделі + премія за 1 шт)
  const [perUnitItems, setPerUnitItems] = React.useState<
    Array<{ key: string; modelName: string; bonusInput: string }>
  >([]);
  const [showBulkPaste, setShowBulkPaste] = React.useState(false);
  const [bulkPasteText, setBulkPasteText] = React.useState("");
  const [bulkPasteNote, setBulkPasteNote] = React.useState<string | null>(null);

  // Крок 5B: metric_race (частка / KPI / NPS)
  const [metricSource, setMetricSource] =
    React.useState<MotivationMetricSource>("category_share");
  const [metricCategoryId, setMetricCategoryId] = React.useState<string>("");
  const [manualUnit, setManualUnit] = React.useState("%");
  const [winMode, setWinMode] = React.useState<"top_places" | "threshold">(
    "top_places"
  );
  const [thresholdValue, setThresholdValue] = React.useState("");
  const [thresholdBonusAmount, setThresholdBonusAmount] = React.useState("");
  const [thresholdRewardText, setThresholdRewardText] = React.useState("");
  const [prizes, setPrizes] = React.useState<
    Array<{ place: number; bonusInput: string; rewardText: string }>
  >([
    { place: 1, bonusInput: "1000", rewardText: "" },
    { place: 2, bonusInput: "", rewardText: "" },
    { place: 3, bonusInput: "", rewardText: "" },
  ]);
  const [minQualificationText, setMinQualificationText] = React.useState("");

  // Крок 5C: sales_target (ціль за штуки / суму)
  const [targetItemName, setTargetItemName] = React.useState("");
  const [targetUnitLabel, setTargetUnitLabel] = React.useState("шт");
  const [targetRewardMode, setTargetRewardMode] = React.useState<
    "fixed_on_target" | "per_unit_bonus"
  >("fixed_on_target");
  const [targetValueInput, setTargetValueInput] = React.useState("10");
  const [targetBonusInput, setTargetBonusInput] = React.useState("1000");
  const [targetRewardText, setTargetRewardText] = React.useState("");

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const defaultServiceCatId = React.useMemo(() => {
    const services = rootPlanCategories.find((c) =>
      c.name.toLowerCase().includes("послуг")
    );
    return services?.id ?? rootPlanCategories[0]?.id ?? "";
  }, [rootPlanCategories]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) return;

    setErrorMessage(null);
    setShowBulkPaste(false);
    setBulkPasteText("");
    setBulkPasteNote(null);

    if (mode === "edit" && program) {
      setScope(isStore ? "store" : program.scope);
      setStoreId(
        isStore
          ? (ownStoreId ?? "")
          : (program.storeId ?? defaultStoreId ?? stores[0]?.id ?? "")
      );
      setParticipantTiers(
        program.participantTiers.length > 0
          ? [...program.participantTiers]
          : ["senior", "seller"]
      );
      setMechanicType(program.mechanicType);
      setTitle(program.title);
      setDescription(program.description);
      setStartsAt(program.startsAt ?? "");
      setEndsAt(program.endsAt ?? "");
      setTaxMode(program.taxMode);
      setAllowSelfEntry(program.allowEmployeeSelfEntry);

      if (program.mechanicType === "per_unit") {
        const cfg = program.config as MotivationPerUnitConfig;
        setPerUnitItems(
          cfg.items.map((it) => ({
            key: it.key,
            modelName: it.modelName,
            bonusInput: String(it.bonusAmount),
          }))
        );
      } else if (program.mechanicType === "metric_race") {
        const cfg = program.config as MotivationMetricRaceConfig;
        setMetricSource(cfg.metricSource);
        setMetricCategoryId(cfg.categoryId ?? defaultServiceCatId);
        setManualUnit(cfg.manualUnit || "%");
        setWinMode(cfg.winMode);
        setThresholdValue(
          cfg.thresholdValue !== null ? String(cfg.thresholdValue) : ""
        );
        setThresholdBonusAmount(
          cfg.thresholdBonusAmount !== null
            ? String(cfg.thresholdBonusAmount)
            : ""
        );
        setThresholdRewardText(cfg.thresholdRewardText ?? "");
        setPrizes(
          cfg.prizes.length > 0
            ? cfg.prizes.map((p) => ({
                place: p.place,
                bonusInput:
                  p.bonusAmount !== null ? String(p.bonusAmount) : "",
                rewardText: p.rewardText,
              }))
            : [{ place: 1, bonusInput: "1000", rewardText: "" }]
        );
        setMinQualificationText(cfg.minQualificationText ?? "");
      } else {
        const cfg = program.config as MotivationSalesTargetConfig;
        setTargetItemName(cfg.itemName);
        setTargetUnitLabel(cfg.unitLabel || "шт");
        setTargetRewardMode(cfg.rewardMode);
        setTargetValueInput(String(cfg.targetValue));
        setTargetBonusInput(String(cfg.bonusAmount));
        setTargetRewardText(cfg.rewardText ?? "");
      }
      return;
    }

    // Create defaults
    setScope(isStore ? "store" : defaultScope);
    setStoreId(
      isStore
        ? (ownStoreId ?? "")
        : (defaultStoreId ?? stores[0]?.id ?? "")
    );
    setParticipantTiers(["senior", "seller"]);
    setMechanicType("per_unit");
    setTitle("");
    setDescription("");
    setStartsAt("");
    setEndsAt("");
    setTaxMode("net");
    setAllowSelfEntry(true);
    setPerUnitItems([{ key: "item_0", modelName: "", bonusInput: "" }]);
    setMetricSource("category_share");
    setMetricCategoryId(defaultServiceCatId);
    setManualUnit("%");
    setWinMode("top_places");
    setThresholdValue("7");
    setThresholdBonusAmount("1000");
    setThresholdRewardText("");
    setPrizes([
      { place: 1, bonusInput: "1000", rewardText: "" },
      { place: 2, bonusInput: "500", rewardText: "" },
      { place: 3, bonusInput: "", rewardText: "" },
    ]);
    setMinQualificationText("");
    setTargetItemName("");
    setTargetUnitLabel("шт");
    setTargetRewardMode("fixed_on_target");
    setTargetValueInput("10");
    setTargetBonusInput("1000");
    setTargetRewardText("");
  };

  const toggleTier = (tier: SalaryTier) => {
    setParticipantTiers((prev) => {
      if (prev.includes(tier)) {
        if (prev.length === 1) return prev; // щонайменше 1 категорія
        return prev.filter((t) => t !== tier);
      }
      return [...prev, tier];
    });
  };

  const handleBulkPasteApply = () => {
    setErrorMessage(null);
    const parsed = parseMotivationPerUnitText(bulkPasteText);
    if (parsed.length === 0) {
      setErrorMessage(
        "Не вдалося розпізнати жодного рядка формату «Модель — сума». Приклад: «S948B/1TB - 1000» або «A57 5G — 252 грн»."
      );
      return;
    }

    setPerUnitItems((prev) => {
      const cleanedPrev = prev.filter(
        (r) => r.modelName.trim() !== "" || r.bonusInput.trim() !== ""
      );
      const baseIdx = cleanedPrev.length;
      const added = parsed.map((p, i) => ({
        key: `item_${Date.now()}_${baseIdx + i}`,
        modelName: p.modelName,
        bonusInput: String(p.bonusAmount),
      }));
      return [...cleanedPrev, ...added];
    });
    setBulkPasteNote(`Додано позицій із тексту: ${parsed.length}.`);
    setBulkPasteText("");
    setShowBulkPaste(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMessage("Вкажіть назву мотивації.");
      return;
    }

    let config: MotivationProgramConfig;
    if (mechanicType === "per_unit") {
      const items: MotivationPerUnitItem[] = [];
      for (let i = 0; i < perUnitItems.length; i += 1) {
        const row = perUnitItems[i];
        const modelName = row.modelName.trim();
        const bonus = Number(row.bonusInput.replace(",", ".").trim());
        if (!modelName && !row.bonusInput.trim()) continue;
        if (!modelName || !Number.isFinite(bonus) || bonus <= 0) {
          setErrorMessage(
            `Перевірте рядок #${i + 1}: вкажіть назву моделі та суму премії більше 0.`
          );
          return;
        }
        items.push({
          key: row.key || `item_${i}`,
          modelName,
          bonusAmount: Math.round(bonus * 100) / 100,
        });
      }
      if (items.length === 0) {
        setErrorMessage("Додайте хоча б одну модель із сумою премії.");
        return;
      }
      config = { items };
    } else if (mechanicType === "sales_target") {
      const itemName = targetItemName.trim();
      if (!itemName) {
        setErrorMessage("Вкажіть товар, послугу або категорію для цілі.");
        return;
      }
      const targetVal = Number(targetValueInput.replace(",", ".").trim());
      const bonusVal = Number(targetBonusInput.replace(",", ".").trim());
      if (
        targetRewardMode === "fixed_on_target" &&
        (!Number.isFinite(targetVal) || targetVal <= 0)
      ) {
        setErrorMessage("Вкажіть коректну ціль (більше 0).");
        return;
      }
      if (!Number.isFinite(bonusVal) || bonusVal < 0) {
        setErrorMessage("Вкажіть коректну суму премії.");
        return;
      }
      config = {
        itemName,
        unitLabel: targetUnitLabel.trim() || "шт",
        rewardMode: targetRewardMode,
        targetValue: Number.isFinite(targetVal) && targetVal >= 0 ? targetVal : 0,
        bonusAmount: Math.round(bonusVal * 100) / 100,
        rewardText: targetRewardText.trim(),
      };
    } else {
      const cleanPrizes: MotivationMetricRacePrize[] = [];
      for (const pr of prizes) {
        const bStr = pr.bonusInput.replace(",", ".").trim();
        const bNum = bStr ? Number(bStr) : null;
        if (bNum === null && !pr.rewardText.trim()) continue;
        cleanPrizes.push({
          place: pr.place,
          bonusAmount:
            bNum !== null && Number.isFinite(bNum) && bNum >= 0
              ? Math.round(bNum * 100) / 100
              : null,
          rewardText: pr.rewardText.trim(),
        });
      }
      const thVal = thresholdValue.replace(",", ".").trim()
        ? Number(thresholdValue.replace(",", ".").trim())
        : null;
      const thBonus = thresholdBonusAmount.replace(",", ".").trim()
        ? Number(thresholdBonusAmount.replace(",", ".").trim())
        : null;

      if (winMode === "threshold" && (thVal === null || !Number.isFinite(thVal))) {
        setErrorMessage("Вкажіть порогове значення для перемоги.");
        return;
      }
      if (winMode === "top_places" && cleanPrizes.length === 0) {
        setErrorMessage("Задайте винагороду хоча б для 1-го призового місця.");
        return;
      }

      config = {
        metricSource,
        categoryId: needsCategorySelection(metricSource)
          ? metricCategoryId || null
          : null,
        manualUnit: manualUnit.trim() || "%",
        winMode,
        thresholdValue: thVal !== null && Number.isFinite(thVal) ? thVal : null,
        thresholdBonusAmount:
          thBonus !== null && Number.isFinite(thBonus) && thBonus >= 0
            ? Math.round(thBonus * 100) / 100
            : null,
        thresholdRewardText: thresholdRewardText.trim(),
        prizes: cleanPrizes,
        minQualificationText: minQualificationText.trim(),
      };
    }

    setIsSubmitting(true);
    try {
      const res = await saveMotivationProgramAction({
        id: mode === "edit" ? program?.id : undefined,
        scope: isStore ? "store" : scope,
        storeId: isStore ? ownStoreId : scope === "store" ? storeId : null,
        periodMonth,
        startsAt: startsAt.trim() || null,
        endsAt: endsAt.trim() || null,
        title: cleanTitle,
        description: description.trim(),
        mechanicType,
        participantTiers,
        taxMode,
        allowEmployeeSelfEntry: allowSelfEntry,
        config,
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

  const storeOptions = React.useMemo(
    () => stores.map((s) => ({ value: s.id, label: s.storeName })),
    [stores]
  );

  const categoryOptions = React.useMemo(
    () => rootPlanCategories.map((c) => ({ value: c.id, label: c.name })),
    [rootPlanCategories]
  );

  const ownStoreName =
    ownStoreId ? stores.find((s) => s.id === ownStoreId)?.storeName : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ??
          (mode === "create" ? (
            <Button type="button" size="sm" variant="default">
              <Plus className="h-3.5 w-3.5" />
              <span>Створити мотивацію</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              title="Редагувати умови мотивації"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Редагувати</span>
            </Button>
          ))}
      </DialogTrigger>

      <DialogContent className="flex max-h-[92dvh] max-w-4xl flex-col overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Trophy className="h-4 w-4 text-primary" />
            <span>
              {mode === "edit"
                ? "Редагування мотивації"
                : "Конструктор додаткової мотивації"}
            </span>
          </DialogTitle>
          <DialogDescription>
            Звітний місяць:{" "}
            <strong className="text-foreground">
              {formatPeriodMonthUk(periodMonth)}
            </strong>
            . Налаштуйте область дії, учасників, механіку, період і податковий режим.
            Премії рахуються окремо та не впливають на формулу ДЗП.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {errorMessage && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}

            {/* КРОК 1: Область дії */}
            <section className="space-y-2">
              <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <span>1. Область дії</span>
              </Label>

              {isAdmin ? (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setScope("network")}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors",
                      scope === "network"
                        ? "border-primary bg-primary/8"
                        : "border-border bg-card hover:border-foreground/30"
                    )}
                  >
                    <Globe2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        Уся мережа
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Діє одночасно для всіх підключених магазинів (як National FSM).
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScope("store")}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors",
                      scope === "store"
                        ? "border-primary bg-primary/8"
                        : "border-border bg-card hover:border-foreground/30"
                    )}
                  >
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        Конкретний магазин
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Внутрішня мотивація виключно для одного обраного магазину.
                      </p>
                    </div>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-foreground">
                  <Building2 className="h-4 w-4 text-primary" />
                  <span>
                    Внутрішня мотивація магазину{" "}
                    <strong>{ownStoreName ?? "Мій магазин"}</strong>
                  </span>
                </div>
              )}

              {isAdmin && scope === "store" && (
                <div className="pt-1 sm:max-w-sm">
                  <AppSelect
                    value={storeId}
                    onValueChange={setStoreId}
                    options={storeOptions}
                    size="sm"
                    placeholder="Оберіть магазин"
                  />
                </div>
              )}
            </section>

            {/* КРОК 2: Хто бере участь */}
            <section className="space-y-2">
              <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Users className="h-3.5 w-3.5" />
                <span>2. Хто бере участь</span>
              </Label>
              <div className="flex flex-wrap gap-2">
                {SALARY_TIERS.map((tier) => {
                  const selected = participantTiers.includes(tier);
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => toggleTier(tier)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                      <span>{SALARY_TIER_LABELS[tier]}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* КРОК 3: Тип мотивації */}
            <section className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                3. Тип мотивації
              </Label>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {MECHANIC_CARDS.map(({ type, icon }) => {
                  const active = mechanicType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setMechanicType(type)}
                      className={cn(
                        "flex flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors",
                        active
                          ? "border-primary bg-primary/8"
                          : "border-border bg-card hover:border-foreground/30"
                      )}
                    >
                      <div className="flex items-center gap-2 text-primary">
                        {icon}
                        <span className="text-xs font-semibold text-foreground">
                          {MOTIVATION_MECHANIC_LABELS[type]}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-muted-foreground">
                        {MOTIVATION_MECHANIC_DESCRIPTIONS[type]}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* КРОК 4: Назва, період дії, податки та самовнесення */}
            <section className="space-y-3 rounded-xl border border-border bg-muted/20 p-3.5">
              <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Calendar className="h-3.5 w-3.5" />
                <span>4. Назва, період дії та податки</span>
              </Label>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Назва мотивації *</Label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      mechanicType === "per_unit"
                        ? "Напр. Мотивація SES Protoria S26 National FSM"
                        : mechanicType === "metric_race"
                          ? "Напр. Найвища частка послуг за січень"
                          : "Напр. Спринт Galaxy Watch (10 шт)"
                    }
                    className="h-8 text-xs"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Діє з (дата)</Label>
                  <Input
                    type="date"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Діє по (дата)</Label>
                  <Input
                    type="date"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Податок на суму премії</Label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(["net", "gross"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setTaxMode(m)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors",
                          taxMode === m
                            ? "border-primary bg-primary/12 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {MOTIVATION_TAX_MODE_LABELS[m]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">
                    Короткий опис / умова (необов&apos;язково)
                  </Label>
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Напр. За продаж акційних моделей із переліку"
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              {(mechanicType === "per_unit" ||
                mechanicType === "sales_target" ||
                (mechanicType === "metric_race" && metricSource === "manual")) && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-border accent-primary"
                    checked={allowSelfEntry}
                    onChange={(e) => setAllowSelfEntry(e.target.checked)}
                  />
                  <span>
                    Дозволити працівникам самим вносити свої продажі й одразу бачити
                    суму премії
                  </span>
                </label>
              )}
            </section>

            {/* КРОК 5: Умови залежно від механіки */}
            <section className="space-y-3 rounded-xl border border-border bg-card p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  5. Умови: {MOTIVATION_MECHANIC_LABELS[mechanicType]}
                </Label>
                <Badge variant="outline" className="text-[11px] font-normal">
                  {MOTIVATION_TAX_MODE_LABELS[taxMode]}
                </Badge>
              </div>

              {/* 5A: Премії за моделі / товари */}
              {mechanicType === "per_unit" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      Додайте моделі по одній або вставте одразу весь список (як на фото
                      чи з Telegram / Excel).
                    </p>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={showBulkPaste ? "default" : "outline"}
                        className="h-7 text-xs"
                        onClick={() => setShowBulkPaste((v) => !v)}
                      >
                        <ClipboardPaste className="h-3.5 w-3.5" />
                        <span>Вставити списком</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-7 text-xs"
                        onClick={() =>
                          setPerUnitItems((prev) => [
                            ...prev,
                            {
                              key: `item_${Date.now()}_${prev.length}`,
                              modelName: "",
                              bonusInput: "",
                            },
                          ])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Додати модель</span>
                      </Button>
                    </div>
                  </div>

                  {bulkPasteNote && (
                    <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>{bulkPasteNote}</span>
                    </div>
                  )}

                  {showBulkPaste && (
                    <div className="space-y-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
                      <p className="text-xs font-medium text-foreground">
                        Вставте список моделей із сумами премії (кожна модель з нового рядка):
                      </p>
                      <textarea
                        value={bulkPasteText}
                        onChange={(e) => setBulkPasteText(e.target.value)}
                        rows={6}
                        placeholder={
                          "S948B/1TB - 1000\nS948B/512 - 1100\nA57 5G SM-A576 12GB/512GB Awesome Gray — 252 грн"
                        }
                        className="w-full rounded-md border border-border bg-card p-2 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => setShowBulkPaste(false)}
                        >
                          Закрити
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 text-xs"
                          disabled={!bulkPasteText.trim()}
                          onClick={handleBulkPasteApply}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Розібрати і додати моделі</span>
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="max-h-[280px] overflow-auto rounded-lg border border-border">
                    <table className="w-full border-separate border-spacing-0 text-left text-xs">
                      <thead>
                        <tr className="bg-muted text-muted-foreground">
                          <th className="sticky top-0 z-10 w-9 border-b border-border bg-muted px-2 py-1.5 text-center font-medium">
                            #
                          </th>
                          <th className="sticky top-0 z-10 border-b border-border bg-muted px-2.5 py-1.5 font-medium">
                            Модель / товар
                          </th>
                          <th className="sticky top-0 z-10 w-36 border-b border-border bg-muted px-2.5 py-1.5 font-medium">
                            Премія за 1 шт (грн)
                          </th>
                          <th className="sticky top-0 z-10 w-9 border-b border-border bg-muted px-1 py-1.5" />
                        </tr>
                      </thead>
                      <tbody>
                        {perUnitItems.map((row, idx) => (
                          <tr key={row.key} className="hover:bg-accent/30">
                            <td className="border-b border-border/60 px-2 py-1 text-center text-muted-foreground">
                              {idx + 1}
                            </td>
                            <td className="border-b border-border/60 px-2 py-1">
                              <Input
                                value={row.modelName}
                                onChange={(e) =>
                                  setPerUnitItems((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? { ...r, modelName: e.target.value }
                                        : r
                                    )
                                  )
                                }
                                placeholder="Напр. S948B/512 або A57 5G 12/512"
                                className="h-7 text-xs"
                              />
                            </td>
                            <td className="border-b border-border/60 px-2 py-1">
                              <Input
                                type="number"
                                min={0}
                                step="any"
                                value={row.bonusInput}
                                onChange={(e) =>
                                  setPerUnitItems((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? { ...r, bonusInput: e.target.value }
                                        : r
                                    )
                                  )
                                }
                                placeholder="1100"
                                className="h-7 text-right text-xs tabular-nums"
                              />
                            </td>
                            <td className="border-b border-border/60 px-1 py-1">
                              {perUnitItems.length > 1 && (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  onClick={() =>
                                    setPerUnitItems((prev) =>
                                      prev.filter((_, i) => i !== idx)
                                    )
                                  }
                                  aria-label="Видалити позицію"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 5B: Конкурс / поріг за часткою чи показником */}
              {mechanicType === "metric_race" && (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs">За яким показником рахувати</Label>
                      <AppSelect
                        value={metricSource}
                        onValueChange={(v) =>
                          setMetricSource(v as MotivationMetricSource)
                        }
                        options={METRIC_SOURCE_OPTIONS}
                        size="sm"
                        className="h-8 text-xs"
                      />
                    </div>

                    {needsCategorySelection(metricSource) && (
                      <div className="space-y-1">
                        <Label className="text-xs">Категорія продажів</Label>
                        <AppSelect
                          value={metricCategoryId}
                          onValueChange={setMetricCategoryId}
                          options={categoryOptions}
                          size="sm"
                          className="h-8 text-xs"
                        />
                      </div>
                    )}

                    {metricSource === "manual" && (
                      <div className="space-y-1">
                        <Label className="text-xs">Одиниця виміру</Label>
                        <Input
                          value={manualUnit}
                          onChange={(e) => setManualUnit(e.target.value)}
                          placeholder="%, шт, бали, грн"
                          className="h-8 text-xs"
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Як визначається переможець</Label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setWinMode("top_places")}
                        className={cn(
                          "rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                          winMode === "top_places"
                            ? "border-primary bg-primary/10 font-medium text-foreground"
                            : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        Призові місця (найвищий результат: 1-е, 2-е, 3-є місце)
                      </button>
                      <button
                        type="button"
                        onClick={() => setWinMode("threshold")}
                        className={cn(
                          "rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                          winMode === "threshold"
                            ? "border-primary bg-primary/10 font-medium text-foreground"
                            : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        Досягнення порогу (≥ X — премія кожному, хто виконав)
                      </button>
                    </div>
                  </div>

                  {winMode === "top_places" ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs">Призові місця та премії</Label>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() =>
                            setPrizes((prev) => [
                              ...prev,
                              {
                                place: prev.length + 1,
                                bonusInput: "",
                                rewardText: "",
                              },
                            ])
                          }
                        >
                          <Plus className="h-3 w-3" />
                          <span>Додати місце</span>
                        </Button>
                      </div>
                      <div className="space-y-1.5">
                        {prizes.map((pr, idx) => (
                          <div
                            key={pr.place}
                            className="grid grid-cols-[72px_140px_1fr_32px] items-center gap-2"
                          >
                            <Badge
                              variant="secondary"
                              className="justify-center py-1 text-xs"
                            >
                              {pr.place} місце
                            </Badge>
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              value={pr.bonusInput}
                              onChange={(e) =>
                                setPrizes((prev) =>
                                  prev.map((p, i) =>
                                    i === idx
                                      ? { ...p, bonusInput: e.target.value }
                                      : p
                                  )
                                )
                              }
                              placeholder="Премія (грн)"
                              className="h-8 text-xs tabular-nums"
                            />
                            <Input
                              value={pr.rewardText}
                              onChange={(e) =>
                                setPrizes((prev) =>
                                  prev.map((p, i) =>
                                    i === idx
                                      ? { ...p, rewardText: e.target.value }
                                      : p
                                  )
                                )
                              }
                              placeholder="Або текстовий приз (напр. 1 день відпустки)"
                              className="h-8 text-xs"
                            />
                            {prizes.length > 1 ? (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                onClick={() =>
                                  setPrizes((prev) =>
                                    prev
                                      .filter((_, i) => i !== idx)
                                      .map((p, nIdx) => ({ ...p, place: nIdx + 1 }))
                                  )
                                }
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            ) : (
                              <span />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Поріг перемоги (≥)</Label>
                        <Input
                          type="number"
                          step="any"
                          value={thresholdValue}
                          onChange={(e) => setThresholdValue(e.target.value)}
                          placeholder="Напр. 7"
                          className="h-8 text-xs tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Премія (грн)</Label>
                        <Input
                          type="number"
                          min={0}
                          step="any"
                          value={thresholdBonusAmount}
                          onChange={(e) => setThresholdBonusAmount(e.target.value)}
                          placeholder="Напр. 1000"
                          className="h-8 text-xs tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Або текстовий приз</Label>
                        <Input
                          value={thresholdRewardText}
                          onChange={(e) => setThresholdRewardText(e.target.value)}
                          placeholder="Напр. вихідний"
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label className="text-xs">
                      Додаткова умова участі (необов&apos;язково)
                    </Label>
                    <Input
                      value={minQualificationText}
                      onChange={(e) => setMinQualificationText(e.target.value)}
                      placeholder="Напр. при виконанні загального плану ≥ 90%"
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              )}

              {/* 5C: Ціль за продаж чогось */}
              {mechanicType === "sales_target" && (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Що потрібно продавати *</Label>
                      <Input
                        value={targetItemName}
                        onChange={(e) => setTargetItemName(e.target.value)}
                        placeholder="Напр. Galaxy Watch, Страховка ЕКТА, Захисні плівки"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Одиниця виміру</Label>
                      <Input
                        value={targetUnitLabel}
                        onChange={(e) => setTargetUnitLabel(e.target.value)}
                        placeholder="шт або грн"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setTargetRewardMode("fixed_on_target")}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                        targetRewardMode === "fixed_on_target"
                          ? "border-primary bg-primary/10 font-medium text-foreground"
                          : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Фіксована премія за виконання цілі (напр. 10 шт → 1 500 грн)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetRewardMode("per_unit_bonus")}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                        targetRewardMode === "per_unit_bonus"
                          ? "border-primary bg-primary/10 font-medium text-foreground"
                          : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Премія за кожну продану штуку (напр. 80 грн / шт)
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label className="text-xs">
                        {targetRewardMode === "fixed_on_target"
                          ? `Ціль (${targetUnitLabel || "шт"}) *`
                          : `Мін. поріг (${targetUnitLabel || "шт"}, 0 = з 1-ї)`}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        value={targetValueInput}
                        onChange={(e) => setTargetValueInput(e.target.value)}
                        className="h-8 text-xs tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">
                        {targetRewardMode === "fixed_on_target"
                          ? "Премія за ціль (грн)"
                          : `Премія за 1 ${targetUnitLabel || "шт"} (грн)`}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        value={targetBonusInput}
                        onChange={(e) => setTargetBonusInput(e.target.value)}
                        className="h-8 text-xs tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Додатковий приз (текст)</Label>
                      <Input
                        value={targetRewardText}
                        onChange={(e) => setTargetRewardText(e.target.value)}
                        placeholder="Необов'язково"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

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
              <span>
                {mode === "edit" ? "Зберегти зміни" : "Створити мотивацію"}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
