"use client";

import * as React from "react";
import {
  ExternalLink,
  FileText,
  Loader2,
  Pencil,
  Percent,
  Plus,
  Save,
  Table2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  KNOWLEDGE_FILES_BUCKET,
  MAX_KNOWLEDGE_FILE_SIZE_BYTES,
  MEMO_FILE_INPUT_ACCEPT,
  buildWarrantyMemoStorageKey,
  calculateWarrantyPriceUah,
  formatFileSize,
  formatUah,
  resolveMemoMimeType,
  type WarrantyPricingType,
  type WarrantyProtection,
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
import { createWebStorageProvider } from "@/lib/supabase/storage";
import { cn } from "@/lib/utils";
import {
  createWarrantyAction,
  updateWarrantyAction,
  type WarrantyActionState,
} from "./actions";

const INITIAL_STATE: WarrantyActionState = { status: "idle", message: null };
const SAMPLE_DEVICE_PRICE = 30000;

interface WarrantyFormDialogProps {
  mode: "create" | "edit";
  item?: WarrantyProtection;
  triggerLabel?: string;
  onSuccess?: (message: string) => void;
}

interface WarrantyFormBodyProps {
  mode: "create" | "edit";
  item?: WarrantyProtection;
  onPendingChange: (pending: boolean) => void;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}

function WarrantyFormBody({
  mode,
  item,
  onPendingChange,
  onCancel,
  onSuccess,
}: WarrantyFormBodyProps) {
  const [name, setName] = React.useState(item?.name ?? "");
  const [pricingType, setPricingType] = React.useState<WarrantyPricingType>(
    item?.pricingType ?? "percent"
  );
  const [percentInput, setPercentInput] = React.useState(
    item && item.percent !== null ? String(item.percent).replace(".", ",") : ""
  );
  const [description, setDescription] = React.useState(item?.description ?? "");
  const [term, setTerm] = React.useState(item?.term ?? "");
  const [claimsLimit, setClaimsLimit] = React.useState(item?.claimsLimit ?? "");
  const [isActive, setIsActive] = React.useState(item?.isActive ?? true);

  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [removeExistingMemo, setRemoveExistingMemo] = React.useState(false);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const actionFn =
    mode === "create" ? createWarrantyAction : updateWarrantyAction;

  const [state, formAction, isPending] = React.useActionState(
    async (prevState: WarrantyActionState, formData: FormData) => {
      onPendingChange(true);
      let uploadedObject: { bucket: string; key: string } | null = null;
      const storage = createWebStorageProvider();

      try {
        if (pricingType === "percent" && selectedFile) {
          const mimeType = resolveMemoMimeType(
            selectedFile.name,
            selectedFile.type
          );
          if (!mimeType) {
            return {
              status: "error" as const,
              message:
                "Непідтримуваний формат файлу. Дозволені PDF, PNG, JPG, WebP, DOC, DOCX.",
            };
          }
          if (selectedFile.size <= 0 || selectedFile.size > MAX_KNOWLEDGE_FILE_SIZE_BYTES) {
            return {
              status: "error" as const,
              message: "Розмір файлу пам'ятки не повинен перевищувати 20 МБ.",
            };
          }

          const uniqueId =
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
          const storageKey = buildWarrantyMemoStorageKey(
            selectedFile.name,
            uniqueId
          );

          const uploaded = await storage.upload({
            bucket: KNOWLEDGE_FILES_BUCKET,
            key: storageKey,
            body: selectedFile,
            contentType: mimeType,
            upsert: false,
          });
          uploadedObject = { bucket: uploaded.bucket, key: uploaded.key };

          formData.set("memoStorageProvider", uploaded.provider);
          formData.set("memoStorageBucket", uploaded.bucket);
          formData.set("memoStorageKey", uploaded.key);
          formData.set("memoOriginalName", selectedFile.name);
          formData.set("memoMimeType", mimeType);
          formData.set("memoSizeBytes", String(selectedFile.size));
        }

        const result = await actionFn(prevState, formData);
        if (result.status === "success") {
          onSuccess(
            result.message ??
              (mode === "create" ? "Послугу додано." : "Послугу оновлено.")
          );
        } else if (uploadedObject) {
          await storage
            .delete(uploadedObject.bucket, uploadedObject.key)
            .catch(() => {});
        }
        return result;
      } catch (err) {
        if (uploadedObject) {
          await storage
            .delete(uploadedObject.bucket, uploadedObject.key)
            .catch(() => {});
        }
        const message =
          err instanceof Error
            ? err.message
            : "Не вдалося завантажити файл пам'ятки.";
        return {
          status: "error" as const,
          message: `Помилка завантаження файлу: ${message}`,
        };
      } finally {
        onPendingChange(false);
      }
    },
    INITIAL_STATE
  );

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setFileError(null);

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const mimeType = resolveMemoMimeType(file.name, file.type);
    if (!mimeType) {
      setFileError(
        "Непідтримуваний формат. Оберіть PDF, PNG, JPG, WebP, DOC або DOCX."
      );
      setSelectedFile(null);
      event.target.value = "";
      return;
    }

    if (file.size <= 0 || file.size > MAX_KNOWLEDGE_FILE_SIZE_BYTES) {
      setFileError("Файл перевищує обмеження у 20 МБ.");
      setSelectedFile(null);
      event.target.value = "";
      return;
    }

    setSelectedFile(file);
    setRemoveExistingMemo(false);
  };

  const handleClearSelectedFile = () => {
    setSelectedFile(null);
    setFileError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const parsedPercent = Number(percentInput.trim().replace(",", "."));
  const samplePrice =
    Number.isFinite(parsedPercent) && parsedPercent > 0 && parsedPercent <= 100
      ? calculateWarrantyPriceUah(SAMPLE_DEVICE_PRICE, parsedPercent)
      : null;

  const idPrefix = item?.id ?? "new";
  const existingMemo = item?.memoFile ?? null;

  return (
    <form action={formAction} className="space-y-4">
      {mode === "edit" && item ? (
        <input type="hidden" name="id" value={item.id} />
      ) : null}
      <input type="hidden" name="pricingType" value={pricingType} />
      <input
        type="hidden"
        name="isActive"
        value={isActive ? "true" : "false"}
      />
      <input
        type="hidden"
        name="removeMemo"
        value={removeExistingMemo ? "true" : "false"}
      />

      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={`warranty-name-${idPrefix}`}>Назва послуги *</Label>
        <Input
          id={`warranty-name-${idPrefix}`}
          name="name"
          type="text"
          maxLength={150}
          placeholder="Напр. Захист екрана 1 рік або Абсолютний захист"
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={isPending}
          required
        />
      </div>

      <div className="space-y-2">
        <Label>Тип ціноутворення *</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => setPricingType("percent")}
            className={cn(
              "flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-left transition-colors",
              pricingType === "percent"
                ? "border-foreground bg-secondary/70 text-foreground"
                : "border-border bg-background text-muted-foreground hover:bg-accent/40 hover:text-foreground"
            )}
          >
            <Percent className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium leading-tight text-foreground">
                Відсоток від вартості
              </span>
              <span className="text-xs text-muted-foreground">
                Розрахунок за % від ціни пристрою + файл-пам&apos;ятка.
              </span>
            </span>
          </button>

          <button
            type="button"
            disabled={isPending}
            onClick={() => setPricingType("price_list")}
            className={cn(
              "flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-left transition-colors",
              pricingType === "price_list"
                ? "border-foreground bg-secondary/70 text-foreground"
                : "border-border bg-background text-muted-foreground hover:bg-accent/40 hover:text-foreground"
            )}
          >
            <Table2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium leading-tight text-foreground">
                Прайс-лист по моделях
              </span>
              <span className="text-xs text-muted-foreground">
                Фіксовані ціни по моделях із завантаженої Excel-таблиці.
              </span>
            </span>
          </button>
        </div>
      </div>

      {pricingType === "percent" ? (
        <div className="space-y-2">
          <Label htmlFor={`warranty-percent-${idPrefix}`}>
            Відсоток від вартості пристрою (%) *
          </Label>
          <Input
            id={`warranty-percent-${idPrefix}`}
            name="percent"
            type="text"
            inputMode="decimal"
            placeholder="Напр. 12 або 12,5"
            value={percentInput}
            onChange={(event) => setPercentInput(event.target.value)}
            disabled={isPending}
            required
          />
          {samplePrice !== null ? (
            <p className="text-xs text-muted-foreground">
              Приклад розрахунку: для пристрою за{" "}
              <span className="font-medium text-foreground">
                {formatUah(SAMPLE_DEVICE_PRICE)}
              </span>{" "}
              вартість послуги складе{" "}
              <span className="font-medium text-foreground">
                {formatUah(samplePrice)}
              </span>{" "}
              (округлення вгору).
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Вкажіть число від 0,01 до 100 (до 2 знаків після коми).
            </p>
          )}
        </div>
      ) : (
        <Alert variant="muted">
          <AlertDescription className="text-xs">
            Для послуг із фіксованим прайсом таблиця цін по моделях
            завантажується з Excel-файлу після збереження через кнопку{" "}
            <span className="font-medium text-foreground">«Прайс-лист»</span> в
            акордеоні.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`warranty-term-${idPrefix}`}>Термін</Label>
          <Input
            id={`warranty-term-${idPrefix}`}
            name="term"
            type="text"
            maxLength={80}
            placeholder="Напр. 2 роки"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            disabled={isPending}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`warranty-claims-${idPrefix}`}>
            Кількість звернень
          </Label>
          <Input
            id={`warranty-claims-${idPrefix}`}
            name="claimsLimit"
            type="text"
            maxLength={80}
            placeholder="Напр. 1 звернення"
            value={claimsLimit}
            onChange={(event) => setClaimsLimit(event.target.value)}
            disabled={isPending}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`warranty-description-${idPrefix}`}>
          Повний опис послуги
        </Label>
        <textarea
          id={`warranty-description-${idPrefix}`}
          name="description"
          rows={6}
          maxLength={10000}
          placeholder={
            "Опишіть умови, покриття та порядок звернення.\n\nНапр.:\n**Що покриває:**\n- Механічні пошкодження екрана\n- Потрапляння вологи"
          }
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          disabled={isPending}
          className="flex min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        />
        <p className="text-xs text-muted-foreground">
          Підтримуються абзаци, списки (<span className="font-mono">- пункт</span>)
          та жирний текст (<span className="font-mono">**текст**</span>).
        </p>
      </div>

      {pricingType === "percent" ? (
        <div className="space-y-2">
          <Label htmlFor={`warranty-memo-${idPrefix}`}>
            Документ-пам&apos;ятка
          </Label>

        {existingMemo && !removeExistingMemo && !selectedFile ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/50 px-3 py-2 text-sm">
            <a
              href={`/api/files/${existingMemo.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-w-0 flex-1 items-center gap-2 hover:underline"
              title="Відкрити поточний документ у новій вкладці"
            >
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="truncate font-medium">
                {existingMemo.originalName}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                ({formatFileSize(existingMemo.sizeBytes)})
              </span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </a>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isPending}
              className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
              onClick={() => setRemoveExistingMemo(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Прибрати</span>
            </Button>
          </div>
        ) : null}

        {existingMemo && removeExistingMemo && !selectedFile ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
            <span>
              Поточну пам&apos;ятку буде видалено після збереження змін.
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              disabled={isPending}
              onClick={() => setRemoveExistingMemo(false)}
            >
              Повернути
            </Button>
          </div>
        ) : null}

        {selectedFile ? (
          <div className="flex items-center justify-between gap-2 rounded-md border bg-secondary/70 px-3 py-2 text-sm">
            <div className="flex min-w-0 items-center gap-2">
              <Upload className="h-4 w-4 shrink-0 text-foreground" />
              <span className="truncate font-medium">{selectedFile.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                ({formatFileSize(selectedFile.size)})
              </span>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7 shrink-0"
              disabled={isPending}
              aria-label="Скасувати вибір файлу"
              onClick={handleClearSelectedFile}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : null}

        <div>
          <input
            ref={fileInputRef}
            id={`warranty-memo-${idPrefix}`}
            type="file"
            accept={MEMO_FILE_INPUT_ACCEPT}
            onChange={handleFileChange}
            disabled={isPending}
            className="block w-full cursor-pointer rounded-md border border-input bg-background px-3 py-1.5 text-xs text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-sm file:border-0 file:bg-secondary file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-secondary-foreground hover:file:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
          />
          {fileError ? (
            <p className="mt-1 text-xs text-destructive">{fileError}</p>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">
              PDF, PNG, JPG, WebP, DOC або DOCX до 20 МБ.
              {existingMemo && !removeExistingMemo
                ? " Вибір нового файлу замінить поточну пам'ятку."
                : ""}
            </p>
          )}
        </div>
      </div>
      ) : null}

      <label className="flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2.5 text-sm transition-colors hover:bg-accent/40">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(event) => setIsActive(event.target.checked)}
          disabled={isPending}
          className="h-4 w-4 rounded border-input accent-primary"
        />
        <span className="flex flex-col">
          <span className="font-medium leading-tight">
            Показувати користувачам
          </span>
          <span className="text-xs text-muted-foreground">
            Якщо вимкнено, послугу бачитиме лише адміністратор.
          </span>
        </span>
      </label>

      <DialogFooter className="pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isPending}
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
              {mode === "create" ? (
                <Plus className="h-4 w-4" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>
                {mode === "create" ? "Додати послугу" : "Зберегти зміни"}
              </span>
            </>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function WarrantyFormDialog({
  mode,
  item,
  triggerLabel,
  onSuccess,
}: WarrantyFormDialogProps) {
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
        {mode === "create" ? (
          <Button type="button" size="sm">
            <Plus className="h-4 w-4" />
            <span>{triggerLabel ?? "Додати захист"}</span>
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="bg-card"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{triggerLabel ?? "Редагувати"}</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? "Новий гарантійний захист"
              : "Редагувати гарантійний захист"}
          </DialogTitle>
          <DialogDescription>
            Задайте назву, відсоток розрахунку від вартості пристрою, повний
            опис та за потреби прикріпіть файл-пам&apos;ятку.
          </DialogDescription>
        </DialogHeader>

        <WarrantyFormBody
          key={sessionKey}
          mode={mode}
          item={item}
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
