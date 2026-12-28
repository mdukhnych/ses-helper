"use client";

import * as React from "react";
import { Loader2, QrCode, RotateCcw, Save, Settings2 } from "lucide-react";
import {
  DEFAULT_WARRANTY_BOOKLET_SETTINGS,
  type WarrantyBookletFormat,
  type WarrantyBookletSettings,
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
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import {
  saveWarrantyBookletSettingsAction,
  type WarrantyActionState,
} from "./actions";

const INITIAL_STATE: WarrantyActionState = { status: "idle", message: null };

interface WarrantyBookletSettingsDialogProps {
  settings: WarrantyBookletSettings;
  onSuccess?: (message: string) => void;
}

function BookletSettingsFormBody({
  settings,
  onPendingChange,
  onCancel,
  onSuccess,
}: {
  settings: WarrantyBookletSettings;
  onPendingChange: (pending: boolean) => void;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [title, setTitle] = React.useState(settings.title);
  const [hotline, setHotline] = React.useState(settings.hotline);
  const [qrLabel, setQrLabel] = React.useState(settings.qrLabel);
  const [qrUrl, setQrUrl] = React.useState(settings.qrUrl);
  const [qrCaption, setQrCaption] = React.useState(settings.qrCaption);
  const [defaultFormat, setDefaultFormat] =
    React.useState<WarrantyBookletFormat>(settings.defaultFormat);
  const [autoPack, setAutoPack] = React.useState(settings.autoPack);
  const [highlights, setHighlights] = React.useState(settings.highlights);

  const [state, formAction, isPending] = React.useActionState(
    async (prevState: WarrantyActionState, formData: FormData) => {
      onPendingChange(true);
      try {
        const result = await saveWarrantyBookletSettingsAction(
          prevState,
          formData
        );
        if (result.status === "success") {
          onSuccess(result.message ?? "Налаштування PDF-буклета збережено.");
        }
        return result;
      } finally {
        onPendingChange(false);
      }
    },
    INITIAL_STATE
  );

  const handleHighlightChange = (
    index: 0 | 1 | 2,
    field: "title" | "subtitle",
    value: string
  ) => {
    setHighlights((prev) => {
      const next = [...prev] as WarrantyBookletSettings["highlights"];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleResetDefaults = () => {
    setTitle(DEFAULT_WARRANTY_BOOKLET_SETTINGS.title);
    setHotline(DEFAULT_WARRANTY_BOOKLET_SETTINGS.hotline);
    setQrLabel(DEFAULT_WARRANTY_BOOKLET_SETTINGS.qrLabel);
    setQrUrl(DEFAULT_WARRANTY_BOOKLET_SETTINGS.qrUrl);
    setQrCaption(DEFAULT_WARRANTY_BOOKLET_SETTINGS.qrCaption);
    setDefaultFormat(DEFAULT_WARRANTY_BOOKLET_SETTINGS.defaultFormat);
    setAutoPack(DEFAULT_WARRANTY_BOOKLET_SETTINGS.autoPack);
    setHighlights(DEFAULT_WARRANTY_BOOKLET_SETTINGS.highlights);
  };

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="defaultFormat" value={defaultFormat} />
      <input
        type="hidden"
        name="autoPack"
        value={autoPack ? "true" : "false"}
      />
      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Шапка буклета
        </p>

        <div className="space-y-1.5">
          <Label htmlFor="booklet-title">Заголовок *</Label>
          <textarea
            id="booklet-title"
            name="title"
            rows={2}
            maxLength={160}
            required
            disabled={isPending}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={"Гарантійний захист у\nSamsung Experience Store"}
            className="flex min-h-[60px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          />
          <p className="text-xs text-muted-foreground">
            Підтримується перенос рядка (Enter) для дворядкового заголовка.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="booklet-hotline">Контакти / гаряча лінія</Label>
          <Input
            id="booklet-hotline"
            name="hotline"
            type="text"
            maxLength={160}
            disabled={isPending}
            value={hotline}
            onChange={(event) => setHotline(event.target.value)}
            placeholder="Гаряча лінія: 0 800 303 707, 044 495 37 07"
          />
        </div>
      </div>

      <Separator />

      <div className="space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <QrCode className="h-3.5 w-3.5" />
          <span>QR-код у шапці</span>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="booklet-qr-url">Посилання для генерації QR-коду</Label>
          <Input
            id="booklet-qr-url"
            name="qrUrl"
            type="text"
            maxLength={500}
            disabled={isPending}
            value={qrUrl}
            onChange={(event) => setQrUrl(event.target.value)}
            placeholder="https://samsungshop.com.ua"
          />
          <p className="text-xs text-muted-foreground">
            QR-код генерується автоматично з цього посилання. Якщо залишити
            порожнім, блок QR у шапці не відображатиметься.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="booklet-qr-label">Підпис над QR-кодом</Label>
            <textarea
              id="booklet-qr-label"
              name="qrLabel"
              rows={2}
              maxLength={80}
              disabled={isPending}
              value={qrLabel}
              onChange={(event) => setQrLabel(event.target.value)}
              placeholder={"Детальна\nінформація:"}
              className="flex min-h-[56px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="booklet-qr-caption">Підпис під QR-кодом</Label>
            <Input
              id="booklet-qr-caption"
              name="qrCaption"
              type="text"
              maxLength={120}
              disabled={isPending}
              value={qrCaption}
              onChange={(event) => setQrCaption(event.target.value)}
              placeholder="samsungshop.com.ua"
            />
            <p className="text-xs text-muted-foreground">
              Якщо порожньо, автоматично підставиться домен із посилання.
            </p>
          </div>
        </div>
      </div>

      <Separator />

      <div className="space-y-3">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Блоки переваг (до 3 карток під шапкою)
          </p>
          <p className="text-xs text-muted-foreground">
            Залиште поля блоку порожніми, якщо не потрібно показувати його в
            буклеті.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {([0, 1, 2] as const).map((index) => (
            <div
              key={index}
              className="space-y-2 rounded-lg border bg-muted/40 p-3"
            >
              <p className="text-xs font-medium text-muted-foreground">
                Перевага #{index + 1}
              </p>
              <div className="space-y-1">
                <Label
                  htmlFor={`booklet-hl-title-${index}`}
                  className="text-xs"
                >
                  Заголовок
                </Label>
                <textarea
                  id={`booklet-hl-title-${index}`}
                  name={`highlightTitle${index}`}
                  rows={2}
                  maxLength={100}
                  disabled={isPending}
                  value={highlights[index].title}
                  onChange={(event) =>
                    handleHighlightChange(index, "title", event.target.value)
                  }
                  className="flex min-h-[54px] w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor={`booklet-hl-subtitle-${index}`}
                  className="text-xs"
                >
                  Підпис
                </Label>
                <Input
                  id={`booklet-hl-subtitle-${index}`}
                  name={`highlightSubtitle${index}`}
                  type="text"
                  maxLength={140}
                  disabled={isPending}
                  value={highlights[index].subtitle}
                  onChange={(event) =>
                    handleHighlightChange(index, "subtitle", event.target.value)
                  }
                  className="h-8 text-xs"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <Separator />

      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Формат і розміщення
        </p>

        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => setDefaultFormat("a4")}
            className={cn(
              "flex flex-col items-start gap-0.5 rounded-md border px-3 py-2.5 text-left transition-colors",
              defaultFormat === "a4"
                ? "border-foreground bg-secondary/70 text-foreground"
                : "border-border bg-background text-muted-foreground hover:bg-accent/40 hover:text-foreground"
            )}
          >
            <span className="text-sm font-medium text-foreground">
              A4 (альбомний)
            </span>
            <span className="text-xs text-muted-foreground">
              1 великий буклет на весь горизонтальний аркуш A4.
            </span>
          </button>

          <button
            type="button"
            disabled={isPending}
            onClick={() => setDefaultFormat("a5")}
            className={cn(
              "flex flex-col items-start gap-0.5 rounded-md border px-3 py-2.5 text-left transition-colors",
              defaultFormat === "a5"
                ? "border-foreground bg-secondary/70 text-foreground"
                : "border-border bg-background text-muted-foreground hover:bg-accent/40 hover:text-foreground"
            )}
          >
            <span className="text-sm font-medium text-foreground">
              A5 (2 шт. на вертикальному A4)
            </span>
            <span className="text-xs text-muted-foreground">
              2 буклети A5 (верх + низ) із лінією різу, готово до двостороннього
              друку.
            </span>
          </button>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2.5 text-sm transition-colors hover:bg-accent/40">
          <input
            type="checkbox"
            checked={autoPack}
            onChange={(event) => setAutoPack(event.target.checked)}
            disabled={isPending}
            className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
          />
          <span className="flex flex-col gap-0.5">
            <span className="font-medium leading-tight">Автозаповнення</span>
            <span className="text-xs text-muted-foreground">
              Автоматично групує та розміщує картки на аркуші для максимально
              ефективного використання порожнього простору. Якщо вимкнено —
              картки розміщуються в тому ж порядку, як і на екрані.
            </span>
          </span>
        </label>
      </div>

      <DialogFooter className="flex-col gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isPending}
          onClick={handleResetDefaults}
          className="text-muted-foreground"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Стандартні значення</span>
        </Button>

        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={onCancel}
          >
            Скасувати
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Збереження...</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>Зберегти</span>
              </>
            )}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}

export function WarrantyBookletSettingsDialog({
  settings,
  onSuccess,
}: WarrantyBookletSettingsDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [isPending, setIsPending] = React.useState(false);
  const [sessionKey, setSessionKey] = React.useState(0);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isPending) {
      return;
    }
    if (nextOpen) {
      setSessionKey((prev) => prev + 1);
    }
    setOpen(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="h-8 w-8 bg-card"
          aria-label="Налаштування PDF-буклета"
          title="Налаштування шапки, QR-коду та блоків переваг PDF-буклета"
        >
          <Settings2 className="h-3.5 w-3.5" />
        </Button>
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Налаштування PDF-буклета</DialogTitle>
          <DialogDescription>
            Налаштуйте шапку, посилання для автоматичної генерації QR-коду та 3
            блоки переваг. Зміни застосовуються для всіх користувачів.
          </DialogDescription>
        </DialogHeader>

        <BookletSettingsFormBody
          key={sessionKey}
          settings={settings}
          onPendingChange={setIsPending}
          onCancel={() => setOpen(false)}
          onSuccess={(message) => {
            setOpen(false);
            onSuccess?.(message);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
