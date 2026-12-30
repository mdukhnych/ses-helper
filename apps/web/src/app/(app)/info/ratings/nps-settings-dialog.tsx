"use client";

import * as React from "react";
import { Gauge, Loader2 } from "lucide-react";
import {
  NPS_RESPONSE_SHARE_BASE_LABELS,
  NPS_RESPONSE_SHARE_BASE_OPTIONS,
  type NpsResponseShareBase,
  type NpsThresholds,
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
import { updateNpsThresholdsAction, type RatingsActionState } from "./actions";

interface NpsSettingsDialogProps {
  thresholds: NpsThresholds;
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
}

export function NpsSettingsDialog({
  thresholds,
  trigger,
  onSuccess,
}: NpsSettingsDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [minNps, setMinNps] = React.useState(String(thresholds.minNpsPercent));
  const [minLoyalty, setMinLoyalty] = React.useState(
    String(thresholds.minLoyaltySharePercent)
  );
  const [minResponse, setMinResponse] = React.useState(
    String(thresholds.minResponseSharePercent)
  );
  const [responseBase, setResponseBase] = React.useState<NpsResponseShareBase>(
    thresholds.responseShareBase
  );

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setMinNps(String(thresholds.minNpsPercent));
      setMinLoyalty(String(thresholds.minLoyaltySharePercent));
      setMinResponse(String(thresholds.minResponseSharePercent));
      setResponseBase(thresholds.responseShareBase);
      setErrorMessage(null);
    }
  };

  const baseOptions = React.useMemo(
    () =>
      NPS_RESPONSE_SHARE_BASE_OPTIONS.map((opt) => ({
        value: opt,
        label: NPS_RESPONSE_SHARE_BASE_LABELS[opt],
      })),
    []
  );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const parsedNps = Number(minNps.trim().replace(",", "."));
    const parsedLoyalty = Number(minLoyalty.trim().replace(",", "."));
    const parsedResponse = Number(minResponse.trim().replace(",", "."));

    if (!Number.isFinite(parsedNps) || parsedNps < -100 || parsedNps > 100) {
      setErrorMessage("Поріг NPS має бути числом від -100 до 100%.");
      return;
    }
    if (
      !Number.isFinite(parsedLoyalty) ||
      parsedLoyalty < 0 ||
      parsedLoyalty > 100
    ) {
      setErrorMessage("Поріг долі ПЛ має бути числом від 0 до 100%.");
      return;
    }
    if (
      !Number.isFinite(parsedResponse) ||
      parsedResponse < 0 ||
      parsedResponse > 100
    ) {
      setErrorMessage("Поріг долі відгуків має бути числом від 0 до 100%.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await updateNpsThresholdsAction({
        minNpsPercent: parsedNps,
        minLoyaltySharePercent: parsedLoyalty,
        minResponseSharePercent: parsedResponse,
        responseShareBase: responseBase,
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
            <Gauge className="h-3.5 w-3.5" />
            <span>Пороги NPS</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Мінімальні пороги та формула NPS</DialogTitle>
          <DialogDescription>
            Значення більше або рівне порогу підсвічується{" "}
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              зеленим
            </span>
            , нижче порогу —{" "}
            <span className="font-medium text-rose-600 dark:text-rose-400">
              червоним
            </span>
            .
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
          id="nps-thresholds-form"
          onSubmit={handleSubmit}
          className="space-y-3.5"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="min-nps">NPS, % ≥</Label>
              <Input
                id="min-nps"
                inputMode="decimal"
                value={minNps}
                onChange={(e) => setMinNps(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="min-loyalty">Доля ПЛ, % ≥</Label>
              <Input
                id="min-loyalty"
                inputMode="decimal"
                value={minLoyalty}
                onChange={(e) => setMinLoyalty(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="min-response">Доля відг., % ≥</Label>
              <Input
                id="min-response"
                inputMode="decimal"
                value={minResponse}
                onChange={(e) => setMinResponse(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>База авторозрахунку долі відгуків</Label>
            <AppSelect
              ariaLabel="Формула розрахунку долі відгуків"
              value={responseBase}
              onValueChange={(v) => setResponseBase(v as NpsResponseShareBase)}
              className="w-full"
              options={baseOptions}
            />
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Під час заповнення NPS будь-який відсоток (NPS %, Долю ПЛ %, Долю
              відгуків %) також можна ввести вручну — ручне значення має
              пріоритет над формулою.
            </p>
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
          <Button
            type="submit"
            form="nps-thresholds-form"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            <span>Зберегти пороги</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
