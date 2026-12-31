"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  PieChart,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  formatPeriodMonthUk,
  formatRatingValue,
  resolveNetworkMonthlyCategoryShares,
  type RatingMonthlyPlanShares,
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
  createPlanCategoryAction,
  deletePlanCategoryAction,
  movePlanCategoryAction,
  resetMonthlyPlanSharesAction,
  saveAllPlanCategorySharesAction,
  saveMonthlyPlanSharesAction,
  updatePlanCategoryAction,
  type RatingsActionState,
} from "./actions";

interface ManagePlanCategoriesDialogProps {
  categories: RatingPlanCategory[];
  monthlyPlanShares: RatingMonthlyPlanShares[];
  activePeriodMonth: string;
  initialTab?: "monthly" | "categories";
  trigger?: React.ReactNode;
  onFeedback: (state: RatingsActionState) => void;
}

export function ManagePlanCategoriesDialog({
  categories,
  monthlyPlanShares,
  activePeriodMonth,
  initialTab = "monthly",
  trigger,
  onFeedback,
}: ManagePlanCategoriesDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [tab, setTab] = React.useState<"monthly" | "categories">(initialTab);
  const [targetMonth, setTargetMonth] = React.useState(activePeriodMonth);

  // Локальні драфти для місячних часток (вкладка 1)
  const [monthlyDrafts, setMonthlyDrafts] = React.useState<
    Record<string, string>
  >({});

  // Локальні драфти стартових часток за замовчуванням (вкладка 2)
  const [defaultDrafts, setDefaultDrafts] = React.useState<
    Record<string, string>
  >({});
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingName, setEditingName] = React.useState("");

  // Нова категорія
  const [newName, setNewName] = React.useState("");
  const [newShare, setNewShare] = React.useState("0");

  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setTab(initialTab);
      setTargetMonth(activePeriodMonth);
      setMonthlyDrafts({});
      setDefaultDrafts({});
      setEditingId(null);
      setConfirmDeleteId(null);
      setErrorMessage(null);
      setNewName("");
      setNewShare("0");
    }
  };

  const activeCategories = React.useMemo(
    () =>
      categories
        .filter((c) => c.isActive)
        .sort(
          (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "uk")
        ),
    [categories]
  );

  // Поточні ефективні частки для обраного місяця targetMonth
  const resolvedMonthly = React.useMemo(
    () =>
      resolveNetworkMonthlyCategoryShares(
        categories,
        monthlyPlanShares,
        targetMonth
      ),
    [categories, monthlyPlanShares, targetMonth]
  );

  const previousConfiguredMonthly = React.useMemo(() => {
    return (
      monthlyPlanShares
        .filter((m) => m.periodMonth < targetMonth)
        .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth))[0] ?? null
    );
  }, [monthlyPlanShares, targetMonth]);

  const monthlyDraftSum = React.useMemo(() => {
    let sum = 0;
    for (const cat of activeCategories) {
      const baseVal = resolvedMonthly.shares[cat.id] ?? cat.defaultSharePercent;
      const val = Number(
        (monthlyDrafts[cat.id] ?? String(baseVal)).trim().replace(",", ".")
      );
      if (Number.isFinite(val)) sum += val;
    }
    return Math.round(sum * 100) / 100;
  }, [activeCategories, resolvedMonthly, monthlyDrafts]);

  const hasDirtyMonthly = React.useMemo(() => {
    if (resolvedMonthly.source !== "monthly") return true;
    return activeCategories.some((cat) => {
      const baseVal = resolvedMonthly.shares[cat.id] ?? cat.defaultSharePercent;
      const draftVal = Number(
        (monthlyDrafts[cat.id] ?? String(baseVal)).trim().replace(",", ".")
      );
      return Number.isFinite(draftVal) && Math.abs(draftVal - baseVal) > 1e-6;
    });
  }, [activeCategories, resolvedMonthly, monthlyDrafts]);

  const defaultDraftSum = React.useMemo(() => {
    let sum = 0;
    for (const cat of activeCategories) {
      const val = Number(
        (defaultDrafts[cat.id] ?? String(cat.defaultSharePercent))
          .trim()
          .replace(",", ".")
      );
      if (Number.isFinite(val)) sum += val;
    }
    return Math.round(sum * 100) / 100;
  }, [activeCategories, defaultDrafts]);

  const hasDirtyDefaults = React.useMemo(
    () =>
      categories.some((cat) => {
        const draftVal = Number(
          (defaultDrafts[cat.id] ?? String(cat.defaultSharePercent))
            .trim()
            .replace(",", ".")
        );
        return (
          Number.isFinite(draftVal) &&
          Math.abs(draftVal - cat.defaultSharePercent) > 1e-6
        );
      }),
    [categories, defaultDrafts]
  );

  const handleSelectTargetMonth = (nextMonth: string) => {
    if (!nextMonth) return;
    setTargetMonth(nextMonth);
    setMonthlyDrafts({});
    setErrorMessage(null);
  };

  const handleCopyFromPreviousMonth = () => {
    if (!previousConfiguredMonthly) return;
    const next: Record<string, string> = {};
    for (const cat of activeCategories) {
      const val =
        previousConfiguredMonthly.categoryShares[cat.id] ??
        cat.defaultSharePercent;
      next[cat.id] = String(val);
    }
    setMonthlyDrafts(next);
    setErrorMessage(null);
  };

  const handleSaveMonthlyShares = async () => {
    setErrorMessage(null);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(targetMonth)) {
      setErrorMessage("Оберіть коректний звітний місяць.");
      return;
    }
    const payload: Record<string, number> = {};
    for (const cat of activeCategories) {
      const baseVal = resolvedMonthly.shares[cat.id] ?? cat.defaultSharePercent;
      const parsed = Number(
        (monthlyDrafts[cat.id] ?? String(baseVal)).trim().replace(",", ".")
      );
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
        setErrorMessage(
          `Частка для «${cat.name}» має бути числом від 0 до 100%.`
        );
        return;
      }
      payload[cat.id] = Math.round(parsed * 100) / 100;
    }

    setBusyKey("monthly_save");
    try {
      const res = await saveMonthlyPlanSharesAction(targetMonth, payload);
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      setMonthlyDrafts({});
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetMonthlyShares = async () => {
    setErrorMessage(null);
    setBusyKey("monthly_reset");
    try {
      const res = await resetMonthlyPlanSharesAction(targetMonth);
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      setMonthlyDrafts({});
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveDefaultShares = async () => {
    setErrorMessage(null);
    setBusyKey("shares");
    try {
      const items = categories.map((cat) => ({
        id: cat.id,
        defaultSharePercent: Number(
          (defaultDrafts[cat.id] ?? String(cat.defaultSharePercent))
            .trim()
            .replace(",", ".")
        ),
      }));
      const res = await saveAllPlanCategorySharesAction(items);
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      setDefaultDrafts({});
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    const parsedShare = Number(newShare.trim().replace(",", "."));
    if (!newName.trim()) {
      setErrorMessage("Вкажіть назву нової категорії.");
      return;
    }
    if (!Number.isFinite(parsedShare) || parsedShare < 0 || parsedShare > 100) {
      setErrorMessage("Частка має бути від 0 до 100%.");
      return;
    }
    setBusyKey("create");
    try {
      const res = await createPlanCategoryAction({
        name: newName,
        defaultSharePercent: parsedShare,
        isActive: true,
      });
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      setNewName("");
      setNewShare("0");
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveRename = async (cat: RatingPlanCategory) => {
    setErrorMessage(null);
    setBusyKey(`edit:${cat.id}`);
    try {
      const currentShare = Number(
        (defaultDrafts[cat.id] ?? String(cat.defaultSharePercent))
          .trim()
          .replace(",", ".")
      );
      const res = await updatePlanCategoryAction({
        id: cat.id,
        name: editingName,
        defaultSharePercent: Number.isFinite(currentShare)
          ? currentShare
          : cat.defaultSharePercent,
        isActive: cat.isActive,
      });
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      setEditingId(null);
      setDefaultDrafts((prev) => {
        if (!(cat.id in prev)) return prev;
        const copy = { ...prev };
        delete copy[cat.id];
        return copy;
      });
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleActive = async (cat: RatingPlanCategory) => {
    setErrorMessage(null);
    setBusyKey(`toggle:${cat.id}`);
    try {
      const res = await updatePlanCategoryAction({
        id: cat.id,
        name: cat.name,
        defaultSharePercent: cat.defaultSharePercent,
        isActive: !cat.isActive,
      });
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      setDefaultDrafts({});
      setMonthlyDrafts({});
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleMove = async (id: string, dir: "up" | "down") => {
    setErrorMessage(null);
    setBusyKey(`move:${id}`);
    try {
      const res = await movePlanCategoryAction(id, dir);
      if (res.status === "error") setErrorMessage(res.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMessage(null);
    setBusyKey(`del:${id}`);
    try {
      const res = await deletePlanCategoryAction(id);
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      setConfirmDeleteId(null);
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const isMonthlySumExact100 = Math.abs(monthlyDraftSum - 100) < 0.01;
  const isDefaultSumExact100 = Math.abs(defaultDraftSum - 100) < 0.01;

  const sortedSavedMonths = React.useMemo(
    () =>
      [...monthlyPlanShares].sort((a, b) =>
        b.periodMonth.localeCompare(a.periodMonth)
      ),
    [monthlyPlanShares]
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <PieChart className="h-3.5 w-3.5" />
            <span>Категорії плану</span>
            <Badge variant="secondary" className="ml-0.5 h-4 px-1 text-[10px]">
              {activeCategories.length}
            </Badge>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <PieChart className="h-4 w-4 text-primary" />
            <span>Категорії та помісячні частки плану</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Частки можна змінювати окремо для кожного місяця (вони діють на всі
            магазини мережі й не змінюють історію попередніх місяців).
          </DialogDescription>
        </DialogHeader>

        {/* Вкладки */}
        <div className="shrink-0 border-b border-border bg-muted/20 px-5 py-2.5">
          <div
            role="tablist"
            className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "monthly"}
              onClick={() => {
                setTab("monthly");
                setErrorMessage(null);
              }}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                tab === "monthly"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Частки на місяць</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "categories"}
              onClick={() => {
                setTab("categories");
                setErrorMessage(null);
              }}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                tab === "categories"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <PieChart className="h-3.5 w-3.5" />
              <span>Категорії ({categories.length})</span>
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {errorMessage}
              </AlertDescription>
            </Alert>
          ) : null}

          {tab === "monthly" ? (
            <div className="space-y-4">
              {/* Вибір звітного місяця + статус джерела */}
              <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border bg-muted/20 p-3">
                <div className="space-y-1">
                  <Label htmlFor="monthly-shares-month" className="text-xs">
                    Звітний місяць
                  </Label>
                  <Input
                    id="monthly-shares-month"
                    type="month"
                    value={targetMonth}
                    onChange={(e) => handleSelectTargetMonth(e.target.value)}
                    className="h-8 w-44 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {resolvedMonthly.source === "monthly" ? (
                    <>
                      <Badge
                        variant="outline"
                        className="border-emerald-500/35 bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                      >
                        Задано на {formatPeriodMonthUk(targetMonth)}
                      </Badge>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                        disabled={busyKey !== null}
                        onClick={() => void handleResetMonthlyShares()}
                        title="Скинути індивідуальні частки цього місяця"
                      >
                        {busyKey === "monthly_reset" ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3 w-3" />
                        )}
                        <span>Скинути</span>
                      </Button>
                    </>
                  ) : resolvedMonthly.source === "inherited_monthly" &&
                    resolvedMonthly.sourceMonth ? (
                    <Badge
                      variant="outline"
                      className="border-sky-500/35 bg-sky-500/10 text-[11px] font-medium text-sky-700 dark:text-sky-300"
                    >
                      Успадковано з{" "}
                      {formatPeriodMonthUk(resolvedMonthly.sourceMonth)}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="text-[11px] font-normal">
                      Частки за замовчуванням
                    </Badge>
                  )}
                </div>
              </div>

              {/* Індикатор суми часток за місяць */}
              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs",
                  isMonthlySumExact100
                    ? "border-emerald-500/35 bg-emerald-500/[0.06] text-emerald-700 dark:text-emerald-300"
                    : "border-amber-500/45 bg-amber-500/[0.08] text-amber-800 dark:text-amber-300"
                )}
              >
                <div className="flex items-center gap-1.5 font-medium">
                  {isMonthlySumExact100 ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    Сума часток на {formatPeriodMonthUk(targetMonth)}:{" "}
                    <strong className="tabular-nums">
                      {formatRatingValue(monthlyDraftSum, "%")}
                    </strong>
                    {!isMonthlySumExact100 ? " (рекомендовано 100%)" : ""}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {previousConfiguredMonthly ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 bg-card px-2 text-xs"
                      disabled={busyKey !== null}
                      onClick={handleCopyFromPreviousMonth}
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

                  <Button
                    type="button"
                    size="sm"
                    className="h-7 gap-1.5 text-xs"
                    disabled={
                      busyKey !== null ||
                      activeCategories.length === 0 ||
                      !hasDirtyMonthly
                    }
                    onClick={() => void handleSaveMonthlyShares()}
                  >
                    {busyKey === "monthly_save" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>Зберегти на місяць</span>
                  </Button>
                </div>
              </div>

              {/* Поля часток активних категорій */}
              {activeCategories.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  Немає активних категорій. Додайте категорію на вкладці
                  «Категорії».
                </p>
              ) : (
                <div className="space-y-2">
                  {activeCategories.map((cat) => {
                    const baseVal =
                      resolvedMonthly.shares[cat.id] ?? cat.defaultSharePercent;
                    return (
                      <div
                        key={cat.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {cat.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            За замовчуванням:{" "}
                            {formatRatingValue(cat.defaultSharePercent, "%")}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Input
                            aria-label={`Частка ${cat.name} на ${formatPeriodMonthUk(targetMonth)}`}
                            inputMode="decimal"
                            value={monthlyDrafts[cat.id] ?? String(baseVal)}
                            onChange={(e) =>
                              setMonthlyDrafts((prev) => ({
                                ...prev,
                                [cat.id]: e.target.value,
                              }))
                            }
                            className="h-8 w-20 px-2.5 text-right text-sm font-semibold tabular-nums"
                          />
                          <span className="text-xs font-medium text-muted-foreground">
                            %
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Збережені помісячні конфігурації */}
              {sortedSavedMonths.length > 0 ? (
                <div className="space-y-1.5 rounded-xl border border-border/80 bg-muted/15 p-3">
                  <p className="text-[11px] font-semibold text-muted-foreground">
                    Збережені частки по місяцях (клікніть, щоб переглянути або
                    змінити):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {sortedSavedMonths.map((item) => {
                      const isCurrent = item.periodMonth === targetMonth;
                      const summaryText = activeCategories
                        .map(
                          (c) =>
                            `${formatRatingValue(item.categoryShares[c.id] ?? 0, "%")}`
                        )
                        .join(" / ");
                      return (
                        <button
                          key={item.periodMonth}
                          type="button"
                          onClick={() =>
                            handleSelectTargetMonth(item.periodMonth)
                          }
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] transition-colors",
                            isCurrent
                              ? "border-primary bg-primary/10 font-semibold text-primary"
                              : "border-border bg-card text-foreground hover:bg-accent/50"
                          )}
                        >
                          <span>{formatPeriodMonthUk(item.periodMonth)}</span>
                          <span className="tabular-nums text-muted-foreground">
                            {summaryText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Індикатор суми часток за замовчуванням */}
              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs",
                  isDefaultSumExact100
                    ? "border-emerald-500/35 bg-emerald-500/[0.06] text-emerald-700 dark:text-emerald-300"
                    : "border-amber-500/45 bg-amber-500/[0.08] text-amber-800 dark:text-amber-300"
                )}
              >
                <div className="flex items-center gap-1.5 font-medium">
                  {isDefaultSumExact100 ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    Сума стартових часток (шаблон):{" "}
                    <strong className="tabular-nums">
                      {formatRatingValue(defaultDraftSum, "%")}
                    </strong>
                    {!isDefaultSumExact100 ? " (рекомендовано 100%)" : ""}
                  </span>
                </div>

                {hasDirtyDefaults ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 gap-1.5 text-xs"
                    disabled={busyKey !== null}
                    onClick={() => void handleSaveDefaultShares()}
                  >
                    {busyKey === "shares" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>Зберегти шаблон</span>
                  </Button>
                ) : null}
              </div>

              {/* Список категорій */}
              <div className="space-y-2">
                {categories.map((cat, idx) => {
                  const isEditing = editingId === cat.id;
                  const isConfirmDel = confirmDeleteId === cat.id;

                  return (
                    <div
                      key={cat.id}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2",
                        !cat.isActive && "opacity-60"
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <div className="flex flex-col">
                          <button
                            type="button"
                            disabled={idx === 0 || busyKey !== null}
                            onClick={() => void handleMove(cat.id, "up")}
                            aria-label="Вгору"
                            className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={
                              idx === categories.length - 1 || busyKey !== null
                            }
                            onClick={() => void handleMove(cat.id, "down")}
                            aria-label="Вниз"
                            className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>

                        {isEditing ? (
                          <div className="flex min-w-0 flex-1 items-center gap-1.5">
                            <Input
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              className="h-7 text-xs"
                              maxLength={80}
                              autoFocus
                            />
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              disabled={busyKey !== null}
                              onClick={() => void handleSaveRename(cat)}
                            >
                              Ок
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              onClick={() => setEditingId(null)}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-medium text-foreground">
                                {cat.name}
                              </span>
                              {!cat.isActive ? (
                                <Badge
                                  variant="outline"
                                  className="h-4 px-1 text-[10px]"
                                >
                                  Прихована
                                </Badge>
                              ) : null}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <div className="flex items-center gap-1">
                          <Input
                            aria-label={`Стартова частка ${cat.name}`}
                            inputMode="decimal"
                            value={
                              defaultDrafts[cat.id] ??
                              String(cat.defaultSharePercent)
                            }
                            onChange={(e) =>
                              setDefaultDrafts((prev) => ({
                                ...prev,
                                [cat.id]: e.target.value,
                              }))
                            }
                            className="h-7 w-16 px-2 text-right text-xs font-semibold tabular-nums"
                          />
                          <span className="text-xs text-muted-foreground">
                            %
                          </span>
                        </div>

                        {isConfirmDel ? (
                          <div className="inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/5 px-1.5 py-0.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              className="h-6 px-2 text-[11px]"
                              disabled={busyKey !== null}
                              onClick={() => void handleDelete(cat.id)}
                            >
                              Видалити
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-[11px]"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Ні
                            </Button>
                          </div>
                        ) : (
                          <>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              onClick={() => {
                                setEditingId(cat.id);
                                setEditingName(cat.name);
                              }}
                              title="Перейменувати"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              disabled={busyKey !== null}
                              onClick={() => void handleToggleActive(cat)}
                              title={cat.isActive ? "Приховати" : "Активувати"}
                            >
                              {cat.isActive ? (
                                <Eye className="h-3.5 w-3.5" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => setConfirmDeleteId(cat.id)}
                              title="Видалити категорію"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Додати нову категорію */}
              <form
                onSubmit={handleCreate}
                className="rounded-xl border border-dashed border-border bg-muted/20 p-3"
              >
                <p className="mb-2 text-xs font-semibold text-foreground">
                  Додати нову категорію плану
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex-1 space-y-1">
                    <Label htmlFor="new-plan-cat-name" className="text-[11px]">
                      Назва категорії
                    </Label>
                    <Input
                      id="new-plan-cat-name"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Напр.: Побутова техніка"
                      className="h-8 text-xs"
                      maxLength={80}
                    />
                  </div>
                  <div className="w-full space-y-1 sm:w-24">
                    <Label htmlFor="new-plan-cat-share" className="text-[11px]">
                      Шаблон (%)
                    </Label>
                    <Input
                      id="new-plan-cat-share"
                      inputMode="decimal"
                      value={newShare}
                      onChange={(e) => setNewShare(e.target.value)}
                      placeholder="0"
                      className="h-8 text-right text-xs tabular-nums"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className="h-8 gap-1 text-xs"
                    disabled={busyKey !== null}
                  >
                    {busyKey === "create" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    <span>Додати</span>
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-5 py-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpen(false)}
          >
            Закрити
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
