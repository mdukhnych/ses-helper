"use client";

import * as React from "react";
import { CalendarPlus, Loader2, Pencil, Trash2 } from "lucide-react";
import {
  formatPeriodMonthUk,
  getKyivCurrentPeriodMonth,
  getKyivTodayIsoDate,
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
import {
  createNetworkSliceAction,
  deleteNetworkSliceAction,
  updateNetworkSliceAction,
  type RatingsActionState,
} from "./actions";

export interface NetworkSliceTarget {
  periodMonth: string;
  snapshotDate: string;
  label: string;
  isMonthlySummary: boolean;
  notes: string;
}

interface SnapshotDialogProps {
  mode: "create" | "edit";
  storesCount?: number;
  defaultMonth?: string;
  hasPreviousSnapshots?: boolean;
  slice?: NetworkSliceTarget;
  trigger?: React.ReactNode;
  onSuccess: (
    state: RatingsActionState,
    meta?: { periodMonth: string; snapshotDate: string; deleted?: boolean }
  ) => void;
}

function buildDefaultLabel(dateIso: string, isSummary: boolean, month: string) {
  if (isSummary) {
    return `Підсумок (${formatPeriodMonthUk(month)})`;
  }
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(dateIso);
  if (match) {
    return `Зріз ${match[2]}.${match[1]}`;
  }
  return "Щотижневий зріз";
}

export function SnapshotDialog({
  mode,
  storesCount = 0,
  defaultMonth,
  hasPreviousSnapshots = false,
  slice,
  trigger,
  onSuccess,
}: SnapshotDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [periodMonth, setPeriodMonth] = React.useState("");
  const [snapshotDate, setSnapshotDate] = React.useState("");
  const [label, setLabel] = React.useState("");
  const [isMonthlySummary, setIsMonthlySummary] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [copyFromPrevious, setCopyFromPrevious] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setErrorMessage(null);
      setConfirmDelete(false);
      if (mode === "edit" && slice) {
        setPeriodMonth(slice.periodMonth);
        setSnapshotDate(slice.snapshotDate);
        setLabel(slice.label);
        setIsMonthlySummary(slice.isMonthlySummary);
        setNotes(slice.notes);
        setCopyFromPrevious(false);
      } else {
        const today = getKyivTodayIsoDate();
        const month = defaultMonth || getKyivCurrentPeriodMonth();
        const initialDate = today.startsWith(month) ? today : `${month}-01`;
        setPeriodMonth(month);
        setSnapshotDate(initialDate);
        setIsMonthlySummary(false);
        setLabel(buildDefaultLabel(initialDate, false, month));
        setNotes("");
        setCopyFromPrevious(false);
      }
    }
  };

  const handleDateChange = (nextDate: string) => {
    setSnapshotDate(nextDate);
    if (mode === "create" && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      const nextMonth = nextDate.slice(0, 7);
      setPeriodMonth(nextMonth);
      if (!label.trim() || label.startsWith("Зріз ")) {
        setLabel(buildDefaultLabel(nextDate, isMonthlySummary, nextMonth));
      }
    }
  };

  const handleSummaryToggle = (checked: boolean) => {
    setIsMonthlySummary(checked);
    if (
      mode === "create" &&
      (!label.trim() ||
        label.startsWith("Зріз ") ||
        label.startsWith("Підсумок"))
    ) {
      setLabel(buildDefaultLabel(snapshotDate, checked, periodMonth));
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const res =
        mode === "edit" && slice
          ? await updateNetworkSliceAction({
              originalPeriodMonth: slice.periodMonth,
              originalSnapshotDate: slice.snapshotDate,
              periodMonth,
              snapshotDate,
              label,
              isMonthlySummary,
              notes,
            })
          : await createNetworkSliceAction({
              periodMonth,
              snapshotDate,
              label,
              isMonthlySummary,
              notes,
              copyFromPrevious,
            });

      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }

      setOpen(false);
      onSuccess(res, { periodMonth, snapshotDate });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!slice) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const res = await deleteNetworkSliceAction(
        slice.periodMonth,
        slice.snapshotDate
      );
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      setOpen(false);
      onSuccess(res, {
        periodMonth: slice.periodMonth,
        snapshotDate: slice.snapshotDate,
        deleted: true,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ??
          (mode === "create" ? (
            <Button type="button" size="sm">
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Новий зріз</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8 bg-card"
              aria-label="Редагувати зріз"
              title="Редагувати або видалити зріз"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          ))}
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? "Новий зріз по мережі"
              : "Редагувати зріз по мережі"}
          </DialogTitle>
          <DialogDescription>
            Спільний зріз створюється одразу для всієї мережі
            {storesCount > 0 ? ` (підключених магазинів: ${storesCount})` : ""}.
            Далі в нього можна імпортувати NPS + ПЛ, показники продавців і
            мотивації.
          </DialogDescription>
        </DialogHeader>

        {errorMessage ? (
          <Alert variant="destructive">
            <AlertDescription className="text-xs">
              {errorMessage}
            </AlertDescription>
          </Alert>
        ) : null}

        <form
          id="snapshot-form"
          onSubmit={handleSubmit}
          className="space-y-3.5"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="snapshot-date">Дата зрізу</Label>
              <Input
                id="snapshot-date"
                type="date"
                value={snapshotDate}
                onChange={(e) => handleDateChange(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="snapshot-month">Звітний місяць</Label>
              <Input
                id="snapshot-month"
                type="month"
                value={periodMonth}
                onChange={(e) => setPeriodMonth(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="snapshot-label">Назва зрізу</Label>
            <Input
              id="snapshot-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Наприклад: Зріз 27.12 або Підсумок грудня"
              required
            />
          </div>

          <div className="space-y-2 pt-0.5 text-xs text-muted-foreground">
            <label className="inline-flex cursor-pointer items-center gap-2 hover:text-foreground">
              <input
                type="checkbox"
                checked={isMonthlySummary}
                onChange={(e) => handleSummaryToggle(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-input accent-primary"
              />
              <span>
                Це <strong>Підсумок місяця</strong> (відображатиметься за
                замовчуванням для всіх магазинів і в рейтингу мережі)
              </span>
            </label>

            {mode === "create" && hasPreviousSnapshots ? (
              <label className="inline-flex cursor-pointer items-center gap-2 hover:text-foreground">
                <input
                  type="checkbox"
                  checked={copyFromPrevious}
                  onChange={(e) => setCopyFromPrevious(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-input accent-primary"
                />
                <span>
                  Скопіювати показники й мотивації з попереднього зрізу як базу
                </span>
              </label>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="snapshot-notes">
              Коментар до зрізу{" "}
              <span className="font-normal text-muted-foreground">
                (необов&apos;язково)
              </span>
            </Label>
            <Input
              id="snapshot-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Наприклад: Дані станом на 18:00 п'ятниці"
              maxLength={1000}
            />
          </div>
        </form>

        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          {mode === "edit" && slice ? (
            confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-destructive">
                  Видалити по всій мережі?
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={isSubmitting}
                  onClick={() => void handleDelete()}
                >
                  Так
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmDelete(false)}
                >
                  Ні
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Видалити зріз</span>
              </Button>
            )
          ) : (
            <span />
          )}

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setOpen(false)}
            >
              Скасувати
            </Button>
            <Button type="submit" form="snapshot-form" disabled={isSubmitting}>
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              <span>{mode === "create" ? "Створити" : "Зберегти"}</span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
