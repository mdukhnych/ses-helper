"use client";

import * as React from "react";
import { Loader2, Pencil, Store, Users } from "lucide-react";
import type {
  RatingEmployeeRef,
  RatingMetric,
  RatingSnapshot,
  RatingValue,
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
import { cn } from "@/lib/utils";
import {
  saveSnapshotValuesAction,
  type RatingValueEntryInput,
  type RatingsActionState,
} from "./actions";

interface EditValuesDialogProps {
  snapshot: RatingSnapshot;
  metrics: RatingMetric[];
  storeEmployees: RatingEmployeeRef[];
  currentValues: RatingValue[];
  initialTab?: "store" | "employees";
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
}

interface CellDraft {
  actual: string;
  target: string;
  comment: string;
}

function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function EditValuesDialog({
  snapshot,
  metrics,
  storeEmployees,
  currentValues,
  initialTab = "store",
  trigger,
  onSuccess,
}: EditValuesDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [tab, setTab] = React.useState<"store" | "employees">(initialTab);
  const [drafts, setDrafts] = React.useState<Record<string, CellDraft>>({});
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const activeMetrics = React.useMemo(
    () => metrics.filter((m) => m.isActive),
    [metrics]
  );
  const storeMetrics = React.useMemo(
    () => activeMetrics.filter((m) => m.scope === "store" || m.scope === "both"),
    [activeMetrics]
  );
  const employeeMetrics = React.useMemo(
    () =>
      activeMetrics.filter((m) => m.scope === "employee" || m.scope === "both"),
    [activeMetrics]
  );

  const initDrafts = React.useCallback(() => {
    const map: Record<string, CellDraft> = {};
    for (const val of currentValues) {
      const key = `${val.metricId}::${val.employeeId ?? "store"}`;
      map[key] = {
        actual: String(val.actualValue),
        target: val.targetValue !== null ? String(val.targetValue) : "",
        comment: val.comment,
      };
    }
    setDrafts(map);
    setTab(initialTab);
    setErrorMessage(null);
  }, [currentValues, initialTab]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      initDrafts();
    }
  };

  const getCell = (metricId: string, employeeId: string | null): CellDraft => {
    return (
      drafts[`${metricId}::${employeeId ?? "store"}`] ?? {
        actual: "",
        target: "",
        comment: "",
      }
    );
  };

  const updateCell = (
    metricId: string,
    employeeId: string | null,
    patch: Partial<CellDraft>
  ) => {
    const key = `${metricId}::${employeeId ?? "store"}`;
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        actual: prev[key]?.actual ?? "",
        target: prev[key]?.target ?? "",
        comment: prev[key]?.comment ?? "",
        ...patch,
      },
    }));
  };

  const handleSave = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const entries: RatingValueEntryInput[] = [];

      // Збираємо всі комірки магазину
      for (const metric of storeMetrics) {
        const cell = getCell(metric.id, null);
        entries.push({
          metricId: metric.id,
          employeeId: null,
          actualValue: parseOptionalNumber(cell.actual),
          targetValue: metric.hasTarget
            ? parseOptionalNumber(cell.target)
            : null,
          comment: cell.comment,
        });
      }

      // Збираємо всі комірки працівників
      for (const emp of storeEmployees) {
        for (const metric of employeeMetrics) {
          const cell = getCell(metric.id, emp.id);
          entries.push({
            metricId: metric.id,
            employeeId: emp.id,
            actualValue: parseOptionalNumber(cell.actual),
            targetValue: metric.hasTarget
              ? parseOptionalNumber(cell.target)
              : null,
            comment: cell.comment,
          });
        }
      }

      const res = await saveSnapshotValuesAction({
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

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <Pencil className="h-3.5 w-3.5" />
            <span>Внести показники</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-3.5 sm:px-6">
          <DialogTitle>Внесення показників — {snapshot.label}</DialogTitle>
          <DialogDescription>
            Введіть фактичні (та за потреби планові) значення. Порожні комірки
            не відображаються або очищаються.
          </DialogDescription>
        </DialogHeader>

        <div className="shrink-0 border-b border-border bg-muted/20 px-4 py-2.5 sm:px-6">
          <div
            role="tablist"
            className="grid max-w-sm grid-cols-2 gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "store"}
              onClick={() => setTab("store")}
              className={cn(
                "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                tab === "store"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Store className="h-3.5 w-3.5" />
              <span>Магазин ({storeMetrics.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "employees"}
              onClick={() => setTab("employees")}
              className={cn(
                "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                tab === "employees"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Працівники ({storeEmployees.length})</span>
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto px-4 py-4 sm:px-6">
          {errorMessage ? (
            <Alert variant="destructive" className="mb-3">
              <AlertDescription className="text-xs">
                {errorMessage}
              </AlertDescription>
            </Alert>
          ) : null}

          {tab === "store" ? (
            storeMetrics.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                Немає активних показників для магазину. Додайте їх у меню
                «Показники».
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50 text-xs font-semibold text-muted-foreground">
                      <th className="border-r border-border/70 px-3 py-2">
                        Показник
                      </th>
                      <th className="w-32 border-r border-border/70 px-3 py-2">
                        Факт
                      </th>
                      <th className="w-32 border-r border-border/70 px-3 py-2">
                        План
                      </th>
                      <th className="px-3 py-2">Коментар</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/80">
                    {storeMetrics.map((metric) => {
                      const cell = getCell(metric.id, null);
                      return (
                        <tr key={metric.id}>
                          <td className="border-r border-border/70 px-3 py-2">
                            <span className="font-medium text-foreground">
                              {metric.name}
                            </span>
                            {metric.unit ? (
                              <span className="ml-1.5 text-xs text-muted-foreground">
                                ({metric.unit})
                              </span>
                            ) : null}
                          </td>
                          <td className="border-r border-border/70 px-2 py-1.5">
                            <Input
                              inputMode="decimal"
                              value={cell.actual}
                              onChange={(e) =>
                                updateCell(metric.id, null, {
                                  actual: e.target.value,
                                })
                              }
                              placeholder="—"
                              className="h-8 text-sm tabular-nums"
                            />
                          </td>
                          <td className="border-r border-border/70 px-2 py-1.5">
                            {metric.hasTarget ? (
                              <Input
                                inputMode="decimal"
                                value={cell.target}
                                onChange={(e) =>
                                  updateCell(metric.id, null, {
                                    target: e.target.value,
                                  })
                                }
                                placeholder="—"
                                className="h-8 text-sm tabular-nums"
                              />
                            ) : (
                              <span className="px-2 text-xs text-muted-foreground">
                                —
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-1.5">
                            <Input
                              value={cell.comment}
                              onChange={(e) =>
                                updateCell(metric.id, null, {
                                  comment: e.target.value,
                                })
                              }
                              placeholder="Необов'язково..."
                              className="h-8 text-xs"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : storeEmployees.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              За цим магазином не закріплено жодного працівника. Прив&apos;яжіть
              працівників у розділі «Користувачі».
            </p>
          ) : employeeMetrics.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              Немає активних показників для працівників.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/50 font-semibold text-muted-foreground">
                    <th className="sticky left-0 z-10 min-w-[170px] border-r border-border/70 bg-muted/95 px-3 py-2">
                      Працівник
                    </th>
                    {employeeMetrics.map((metric) => (
                      <th
                        key={metric.id}
                        className="min-w-[140px] border-r border-border/70 px-2.5 py-2 last:border-r-0"
                      >
                        <div className="text-foreground">{metric.name}</div>
                        <div className="font-normal text-muted-foreground">
                          {metric.hasTarget
                            ? `Факт / План${metric.unit ? ` (${metric.unit})` : ""}`
                            : metric.unit || "Факт"}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {storeEmployees.map((emp) => (
                    <tr key={emp.id}>
                      <td className="sticky left-0 z-10 border-r border-border/70 bg-card px-3 py-2">
                        <div className="font-medium text-foreground">
                          {emp.displayName}
                        </div>
                        {emp.positionName ? (
                          <div className="text-[11px] text-muted-foreground">
                            {emp.positionName}
                          </div>
                        ) : null}
                      </td>
                      {employeeMetrics.map((metric) => {
                        const cell = getCell(metric.id, emp.id);
                        return (
                          <td
                            key={metric.id}
                            className="border-r border-border/70 px-2 py-1.5 last:border-r-0"
                          >
                            <div className="flex items-center gap-1">
                              <Input
                                inputMode="decimal"
                                value={cell.actual}
                                onChange={(e) =>
                                  updateCell(metric.id, emp.id, {
                                    actual: e.target.value,
                                  })
                                }
                                placeholder="Факт"
                                aria-label={`${emp.displayName} — ${metric.name} (факт)`}
                                className="h-7 px-2 text-xs tabular-nums"
                              />
                              {metric.hasTarget ? (
                                <Input
                                  inputMode="decimal"
                                  value={cell.target}
                                  onChange={(e) =>
                                    updateCell(metric.id, emp.id, {
                                      target: e.target.value,
                                    })
                                  }
                                  placeholder="План"
                                  aria-label={`${emp.displayName} — ${metric.name} (план)`}
                                  className="h-7 px-2 text-xs tabular-nums text-muted-foreground"
                                />
                              ) : null}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-4 py-3 sm:px-6">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => setOpen(false)}
          >
            Скасувати
          </Button>
          <Button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleSave()}
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            <span>Зберегти показники</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
