"use client";

import * as React from "react";
import { Loader2, Pencil, Plus } from "lucide-react";
import {
  RATING_MOTIVATION_STATUSES,
  RATING_MOTIVATION_STATUS_LABELS,
  type RatingEmployeeRef,
  type RatingMotivation,
  type RatingMotivationStatus,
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
import { AppSelect } from "@/components/ui/select";
import {
  createRatingMotivationAction,
  updateRatingMotivationAction,
  type RatingsActionState,
} from "./actions";

interface MotivationDialogProps {
  mode: "create" | "edit";
  snapshotId: string;
  storeEmployees: RatingEmployeeRef[];
  defaultEmployeeId?: string | null;
  motivation?: RatingMotivation;
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
}

export function MotivationDialog({
  mode,
  snapshotId,
  storeEmployees,
  defaultEmployeeId = null,
  motivation,
  trigger,
  onSuccess,
}: MotivationDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [employeeTarget, setEmployeeTarget] = React.useState<string>("store");
  const [title, setTitle] = React.useState("");
  const [progressText, setProgressText] = React.useState("");
  const [rewardText, setRewardText] = React.useState("");
  const [status, setStatus] =
    React.useState<RatingMotivationStatus>("in_progress");
  const [comment, setComment] = React.useState("");

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setErrorMessage(null);
      if (mode === "edit" && motivation) {
        setEmployeeTarget(motivation.employeeId ?? "store");
        setTitle(motivation.title);
        setProgressText(motivation.progressText);
        setRewardText(motivation.rewardText);
        setStatus(motivation.status);
        setComment(motivation.comment);
      } else {
        setEmployeeTarget(defaultEmployeeId ?? "store");
        setTitle("");
        setProgressText("");
        setRewardText("");
        setStatus("in_progress");
        setComment("");
      }
    }
  };

  const targetOptions = React.useMemo(
    () => [
      { value: "store", label: "Загальна мотивація магазину" },
      ...storeEmployees.map((emp) => ({
        value: emp.id,
        label: emp.positionName
          ? `${emp.displayName} (${emp.positionName})`
          : emp.displayName,
      })),
    ],
    [storeEmployees]
  );

  const statusOptions = React.useMemo(
    () =>
      RATING_MOTIVATION_STATUSES.map((st) => ({
        value: st,
        label: RATING_MOTIVATION_STATUS_LABELS[st],
      })),
    []
  );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const payload = {
        id: motivation?.id,
        snapshotId,
        employeeId: employeeTarget === "store" ? null : employeeTarget,
        title,
        progressText,
        rewardText,
        status,
        comment,
      };
      const res =
        mode === "edit"
          ? await updateRatingMotivationAction(payload)
          : await createRatingMotivationAction(payload);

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
        {trigger ??
          (mode === "create" ? (
            <Button type="button" size="sm" variant="outline" className="bg-card">
              <Plus className="h-3.5 w-3.5" />
              <span>Додати мотивацію</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              aria-label="Редагувати мотивацію"
              title="Редагувати мотивацію"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          ))}
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? "Додати результат мотивації"
              : "Редагувати результат мотивації"}
          </DialogTitle>
          <DialogDescription>
            Вкажіть поточний прогрес і суму/бонус, який наразі має працівник або
            магазин. Особисті мотивації бачить лише адмін, магазин і сам
            працівник.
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
          id="motivation-form"
          onSubmit={handleSubmit}
          className="space-y-3.5"
        >
          <div className="space-y-1.5">
            <Label>Кому належить</Label>
            <AppSelect
              ariaLabel="Працівник або магазин"
              value={employeeTarget}
              onValueChange={setEmployeeTarget}
              className="w-full"
              options={targetOptions}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mot-title">Назва мотивації</Label>
            <Input
              id="mot-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Наприклад: Мотивація Galaxy S26"
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="mot-progress">Поточний прогрес</Label>
              <Input
                id="mot-progress"
                value={progressText}
                onChange={(e) => setProgressText(e.target.value)}
                placeholder="Напр.: 12 з 15 шт."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mot-reward">Що наразі має (бонус)</Label>
              <Input
                id="mot-reward"
                value={rewardText}
                onChange={(e) => setRewardText(e.target.value)}
                placeholder="Напр.: 2 400 грн"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Статус</Label>
            <AppSelect
              ariaLabel="Статус мотивації"
              value={status}
              onValueChange={(val) => setStatus(val as RatingMotivationStatus)}
              className="w-full"
              options={statusOptions}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mot-comment">
              Коментар{" "}
              <span className="font-normal text-muted-foreground">
                (необов&apos;язково)
              </span>
            </Label>
            <Input
              id="mot-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Наприклад: До наступного порогу ще 3 продажі"
            />
          </div>
        </form>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => setOpen(false)}
          >
            Скасувати
          </Button>
          <Button type="submit" form="motivation-form" disabled={isSubmitting}>
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            <span>{mode === "create" ? "Додати" : "Зберегти"}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
