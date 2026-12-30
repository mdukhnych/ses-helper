"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  RATING_METRIC_SCOPES,
  RATING_METRIC_SCOPE_LABELS,
  RATING_METRIC_UNIT_PRESETS,
  type RatingMetric,
  type RatingMetricScope,
} from "@ses-helper/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  createRatingMetricAction,
  deleteRatingMetricAction,
  moveRatingMetricAction,
  updateRatingMetricAction,
  type RatingsActionState,
} from "./actions";

interface ManageMetricsDialogProps {
  metrics: RatingMetric[];
  onFeedback: (state: RatingsActionState) => void;
}

export function ManageMetricsDialog({
  metrics,
  onFeedback,
}: ManageMetricsDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [editingMetric, setEditingMetric] = React.useState<RatingMetric | null>(
    null
  );
  const [showForm, setShowForm] = React.useState(false);

  const [name, setName] = React.useState("");
  const [unit, setUnit] = React.useState("%");
  const [scope, setScope] = React.useState<RatingMetricScope>("both");
  const [hasTarget, setHasTarget] = React.useState(true);
  const [higherIsBetter, setHigherIsBetter] = React.useState(true);
  const [isActive, setIsActive] = React.useState(true);

  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [localError, setLocalError] = React.useState<string | null>(null);

  const openCreateForm = () => {
    setEditingMetric(null);
    setName("");
    setUnit("%");
    setScope("both");
    setHasTarget(true);
    setHigherIsBetter(true);
    setIsActive(true);
    setLocalError(null);
    setShowForm(true);
  };

  const openEditForm = (metric: RatingMetric) => {
    setEditingMetric(metric);
    setName(metric.name);
    setUnit(metric.unit);
    setScope(metric.scope);
    setHasTarget(metric.hasTarget);
    setHigherIsBetter(metric.higherIsBetter);
    setIsActive(metric.isActive);
    setLocalError(null);
    setShowForm(true);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setShowForm(false);
      setEditingMetric(null);
      setConfirmDeleteId(null);
      setLocalError(null);
    }
  };

  const handleSubmitForm = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName || busyKey) return;

    setLocalError(null);
    setBusyKey("save");
    try {
      const res = editingMetric
        ? await updateRatingMetricAction({
            id: editingMetric.id,
            name: trimmedName,
            unit: unit.trim(),
            scope,
            hasTarget,
            higherIsBetter,
            isActive,
          })
        : await createRatingMetricAction({
            name: trimmedName,
            unit: unit.trim(),
            scope,
            hasTarget,
            higherIsBetter,
            isActive,
          });

      if (res.status === "error") {
        setLocalError(res.message);
        return;
      }

      setShowForm(false);
      setEditingMetric(null);
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleMove = async (metricId: string, direction: "up" | "down") => {
    if (busyKey) return;
    setLocalError(null);
    setBusyKey(`move-${metricId}-${direction}`);
    try {
      const res = await moveRatingMetricAction(metricId, direction);
      if (res.status === "error") {
        setLocalError(res.message);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleActive = async (metric: RatingMetric) => {
    if (busyKey) return;
    setLocalError(null);
    setBusyKey(`toggle-${metric.id}`);
    try {
      const res = await updateRatingMetricAction({
        id: metric.id,
        name: metric.name,
        unit: metric.unit,
        scope: metric.scope,
        hasTarget: metric.hasTarget,
        higherIsBetter: metric.higherIsBetter,
        isActive: !metric.isActive,
      });
      if (res.status === "error") {
        setLocalError(res.message);
        return;
      }
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (metricId: string) => {
    if (busyKey) return;
    setLocalError(null);
    setBusyKey(`delete-${metricId}`);
    try {
      const res = await deleteRatingMetricAction(metricId);
      if (res.status === "error") {
        setLocalError(res.message);
        return;
      }
      setConfirmDeleteId(null);
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const scopeOptions = React.useMemo(
    () =>
      RATING_METRIC_SCOPES.map((s) => ({
        value: s,
        label: RATING_METRIC_SCOPE_LABELS[s],
      })),
    []
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="bg-card">
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>Показники</span>
          <Badge
            variant="secondary"
            className="ml-0.5 h-5 px-1.5 text-[11px] tabular-nums"
          >
            {metrics.length}
          </Badge>
        </Button>
      </DialogTrigger>

      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-3.5 sm:px-6">
          <div className="flex items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle>Конструктор KPI-показників</DialogTitle>
              <DialogDescription>
                Налаштуйте показники (NPS, план продажів, частка SES, нові
                щомісячні мотивації), одиниці та область дії.
              </DialogDescription>
            </div>
            {!showForm ? (
              <Button
                type="button"
                size="sm"
                onClick={openCreateForm}
                className="shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Додати</span>
              </Button>
            ) : null}
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {localError ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {localError}
              </AlertDescription>
            </Alert>
          ) : null}

          {showForm ? (
            <form
              onSubmit={handleSubmitForm}
              className="space-y-3.5 rounded-xl border border-border bg-muted/25 p-3.5"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-foreground">
                  {editingMetric ? "Редагувати показник" : "Новий показник"}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    setShowForm(false);
                    setEditingMetric(null);
                  }}
                >
                  Назад до списку
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="metric-name">Назва показника</Label>
                  <Input
                    id="metric-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Наприклад: Мотивація Galaxy S26"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="metric-unit">Одиниця виміру</Label>
                  <Input
                    id="metric-unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="%, грн, шт., бали..."
                    maxLength={20}
                  />
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {RATING_METRIC_UNIT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setUnit(preset)}
                        className={cn(
                          "rounded border px-1.5 py-0.5 text-[11px] transition-colors",
                          unit === preset
                            ? "border-primary bg-primary/10 font-medium text-primary"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Для кого показник</Label>
                  <AppSelect
                    ariaLabel="Область дії показника"
                    value={scope}
                    onValueChange={(val) => setScope(val as RatingMetricScope)}
                    className="w-full"
                    options={scopeOptions}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1 text-xs text-muted-foreground">
                <label className="inline-flex cursor-pointer items-center gap-2 hover:text-foreground">
                  <input
                    type="checkbox"
                    checked={hasTarget}
                    onChange={(e) => setHasTarget(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-input accent-primary"
                  />
                  <span>
                    Має планове значення (показувати «Факт / План» та % виконання)
                  </span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 hover:text-foreground">
                  <input
                    type="checkbox"
                    checked={higherIsBetter}
                    onChange={(e) => setHigherIsBetter(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-input accent-primary"
                  />
                  <span>
                    Чим більше — тим краще (зніміть для «Місця в рейтингу» або
                    «Повернень»)
                  </span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 hover:text-foreground">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-input accent-primary"
                  />
                  <span>Активний (показувати на сторінці)</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setShowForm(false);
                    setEditingMetric(null);
                  }}
                >
                  Скасувати
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={!name.trim() || busyKey !== null}
                >
                  {busyKey === "save" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  <span>{editingMetric ? "Зберегти" : "Створити"}</span>
                </Button>
              </div>
            </form>
          ) : metrics.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Показників ще немає. Натисніть «Додати», щоб створити перший KPI.
            </p>
          ) : (
            <div className="space-y-1.5">
              {metrics.map((metric, idx) => {
                const isConfirmingDelete = confirmDeleteId === metric.id;
                return (
                  <div
                    key={metric.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2",
                      !metric.isActive && "opacity-60"
                    )}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-foreground">
                          {metric.name}
                        </span>
                        {metric.unit ? (
                          <Badge
                            variant="secondary"
                            className="h-5 px-1.5 text-[10px]"
                          >
                            {metric.unit}
                          </Badge>
                        ) : null}
                        <Badge
                          variant="outline"
                          className="h-5 px-1.5 text-[10px] font-normal text-muted-foreground"
                        >
                          {RATING_METRIC_SCOPE_LABELS[metric.scope]}
                        </Badge>
                        {metric.hasTarget ? (
                          <Badge
                            variant="outline"
                            className="h-5 px-1.5 text-[10px] font-normal text-muted-foreground"
                          >
                            Факт / План
                          </Badge>
                        ) : null}
                        {!metric.higherIsBetter ? (
                          <Badge
                            variant="outline"
                            className="h-5 px-1.5 text-[10px] font-normal text-muted-foreground"
                          >
                            Менше = краще
                          </Badge>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/5 px-1.5 py-0.5">
                          <span className="text-[11px] font-medium text-destructive">
                            Видалити?
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            className="h-6 px-2 text-xs"
                            disabled={busyKey !== null}
                            onClick={() => void handleDelete(metric.id)}
                          >
                            Так
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 text-xs"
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
                            className="h-7 w-7"
                            disabled={idx === 0 || busyKey !== null}
                            onClick={() => void handleMove(metric.id, "up")}
                            aria-label="Підняти вище"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            disabled={
                              idx === metrics.length - 1 || busyKey !== null
                            }
                            onClick={() => void handleMove(metric.id, "down")}
                            aria-label="Опустити нижче"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            disabled={busyKey !== null}
                            onClick={() => void handleToggleActive(metric)}
                            aria-label={
                              metric.isActive ? "Приховати" : "Активувати"
                            }
                            title={metric.isActive ? "Приховати" : "Активувати"}
                          >
                            {metric.isActive ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            disabled={busyKey !== null}
                            onClick={() => openEditForm(metric)}
                            aria-label="Редагувати показник"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            disabled={busyKey !== null}
                            onClick={() => setConfirmDeleteId(metric.id)}
                            aria-label="Видалити показник"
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
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
