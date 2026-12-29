"use client";

import * as React from "react";
import {
  ClipboardPaste,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  KNOWLEDGE_FILES_BUCKET,
  MAX_KNOWLEDGE_FILE_SIZE_BYTES,
  PROMO_FILE_INPUT_ACCEPT,
  buildPromoFileStorageKey,
  formatFileSize,
  isSpreadsheetFile,
  resolvePromoFileMimeType,
  type PromoCategory,
  type PromoItem,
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
import { createWebStorageProvider } from "@/lib/supabase/storage";
import { cn } from "@/lib/utils";
import {
  createPromoAction,
  updatePromoAction,
  type PromoActionState,
} from "./actions";

const INITIAL_STATE: PromoActionState = { status: "idle", message: null };
const MAX_PROMO_FILES = 15;

interface PendingPromoFile {
  localId: string;
  file: File;
  mimeType: string;
  previewUrl: string | null;
}

interface PromoFormDialogProps {
  mode: "create" | "edit";
  categories: PromoCategory[];
  promo?: PromoItem;
  triggerLabel?: string;
  onSuccess?: (message: string) => void;
}

function makeUniqueId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function buildClipboardImageFileName(mimeType: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate()
  )}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const ext =
    mimeType === "image/jpeg"
      ? "jpg"
      : mimeType === "image/webp"
        ? "webp"
        : "png";
  return `Скріншот_${stamp}.${ext}`;
}

function PromoFormBody({
  mode,
  categories,
  promo,
  onPendingChange,
  onCancel,
  onSuccess,
}: {
  mode: "create" | "edit";
  categories: PromoCategory[];
  promo?: PromoItem;
  onPendingChange: (pending: boolean) => void;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [title, setTitle] = React.useState(promo?.title ?? "");
  const [categoryId, setCategoryId] = React.useState(promo?.categoryId ?? "");
  const [startsAt, setStartsAt] = React.useState(promo?.startsAt ?? "");
  const [endsAt, setEndsAt] = React.useState(promo?.endsAt ?? "");
  const [description, setDescription] = React.useState(
    promo?.description ?? ""
  );
  const [isActive, setIsActive] = React.useState(promo?.isActive ?? true);

  const [pendingFiles, setPendingFiles] = React.useState<PendingPromoFile[]>(
    []
  );
  const [removedFileIds, setRemovedFileIds] = React.useState<string[]>([]);
  const [fileNotice, setFileNotice] = React.useState<{
    type: "error" | "info";
    text: string;
  } | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const previewUrlsRef = React.useRef<Set<string>>(new Set());

  const existingFiles = React.useMemo(() => promo?.files ?? [], [promo?.files]);
  const keptExistingCount =
    existingFiles.length -
    existingFiles.filter((f) => removedFileIds.includes(f.id)).length;
  const totalSelectedCount = keptExistingCount + pendingFiles.length;

  React.useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const addCandidateFiles = React.useCallback(
    (incoming: File[], fromClipboard = false) => {
      if (incoming.length === 0) {
        return;
      }

      const rejected: string[] = [];
      const accepted: PendingPromoFile[] = [];

      const availableSlots = Math.max(0, MAX_PROMO_FILES - totalSelectedCount);
      if (availableSlots === 0) {
        setFileNotice({
          type: "error",
          text: `Досягнуто ліміт: максимум ${MAX_PROMO_FILES} файлів на одну акцію.`,
        });
        return;
      }

      for (const rawFile of incoming) {
        if (accepted.length >= availableSlots) {
          rejected.push(`${rawFile.name} (перевищено ліміт ${MAX_PROMO_FILES})`);
          continue;
        }

        const mimeType = resolvePromoFileMimeType(rawFile.name, rawFile.type);
        if (!mimeType) {
          rejected.push(`${rawFile.name} (непідтримуваний формат)`);
          continue;
        }

        if (rawFile.size <= 0 || rawFile.size > MAX_KNOWLEDGE_FILE_SIZE_BYTES) {
          rejected.push(`${rawFile.name} (більше 20 МБ або порожній)`);
          continue;
        }

        const finalFile =
          fromClipboard && (!rawFile.name || rawFile.name === "image.png")
            ? new File([rawFile], buildClipboardImageFileName(mimeType), {
                type: mimeType,
              })
            : rawFile;

        let previewUrl: string | null = null;
        if (mimeType.startsWith("image/")) {
          previewUrl = URL.createObjectURL(finalFile);
          previewUrlsRef.current.add(previewUrl);
        }

        accepted.push({
          localId: makeUniqueId(),
          file: finalFile,
          mimeType,
          previewUrl,
        });
      }

      if (accepted.length > 0) {
        setPendingFiles((prev) => [...prev, ...accepted]);
      }

      if (rejected.length > 0) {
        setFileNotice({
          type: "error",
          text: `Не додано: ${rejected.join(", ")}.`,
        });
      } else if (fromClipboard && accepted.length > 0) {
        setFileNotice({
          type: "info",
          text:
            accepted.length === 1
              ? `Скріншот «${accepted[0].file.name}» додано з буфера обміну.`
              : `Додано зображень із буфера обміну: ${accepted.length}.`,
        });
      } else {
        setFileNotice(null);
      }
    },
    [totalSelectedCount]
  );

  // Глобальна обробка Ctrl+V для вставки скріншотів у відкритій формі
  React.useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const clipboard = event.clipboardData;
      if (!clipboard) {
        return;
      }

      const imageFiles: File[] = [];
      for (const item of Array.from(clipboard.items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            imageFiles.push(file);
          }
        }
      }

      if (imageFiles.length === 0) {
        return;
      }

      event.preventDefault();
      addCandidateFiles(imageFiles, true);
    };

    window.addEventListener("paste", handlePaste);
    return () => {
      window.removeEventListener("paste", handlePaste);
    };
  }, [addCandidateFiles]);

  const handlePasteFromClipboardButton = async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard ||
      typeof navigator.clipboard.read !== "function"
    ) {
      setFileNotice({
        type: "info",
        text: "Натисніть Ctrl+V у цьому вікні, щоб вставити скріншот із буфера обміну.",
      });
      return;
    }

    try {
      const items = await navigator.clipboard.read();
      const imageFiles: File[] = [];

      for (const item of items) {
        const imageType = item.types.find(
          (t) =>
            t === "image/png" || t === "image/jpeg" || t === "image/webp"
        );
        if (imageType) {
          const blob = await item.getType(imageType);
          imageFiles.push(
            new File([blob], buildClipboardImageFileName(imageType), {
              type: imageType,
            })
          );
        }
      }

      if (imageFiles.length === 0) {
        setFileNotice({
          type: "info",
          text: "У буфері обміну немає зображення. Зробіть скріншот (Win+Shift+S) і натисніть Ctrl+V.",
        });
        return;
      }

      addCandidateFiles(imageFiles, true);
    } catch {
      setFileNotice({
        type: "info",
        text: "Браузер обмежив прямий доступ до буфера — просто натисніть Ctrl+V у цьому вікні.",
      });
    }
  };

  const handleRemovePending = (localId: string) => {
    setPendingFiles((prev) => {
      const target = prev.find((item) => item.localId === localId);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.localId !== localId);
    });
  };

  const toggleRemoveExisting = (fileId: string) => {
    setRemovedFileIds((prev) =>
      prev.includes(fileId)
        ? prev.filter((id) => id !== fileId)
        : [...prev, fileId]
    );
  };

  const actionFn = mode === "create" ? createPromoAction : updatePromoAction;

  const [state, formAction, isPending] = React.useActionState(
    async (prevState: PromoActionState, formData: FormData) => {
      onPendingChange(true);
      const uploadedObjects: Array<{ bucket: string; key: string }> = [];
      const storage = createWebStorageProvider();

      try {
        if (pendingFiles.length > 0) {
          const uploadedMeta = [];
          for (const entry of pendingFiles) {
            const storageKey = buildPromoFileStorageKey(
              entry.file.name,
              makeUniqueId()
            );

            const uploaded = await storage.upload({
              bucket: KNOWLEDGE_FILES_BUCKET,
              key: storageKey,
              body: entry.file,
              contentType: entry.mimeType,
              upsert: false,
            });
            uploadedObjects.push({
              bucket: uploaded.bucket,
              key: uploaded.key,
            });
            uploadedMeta.push({
              storageProvider: uploaded.provider,
              storageBucket: uploaded.bucket,
              storageKey: uploaded.key,
              originalName: entry.file.name,
              mimeType: entry.mimeType,
              sizeBytes: entry.file.size,
            });
          }

          formData.set("newFilesJson", JSON.stringify(uploadedMeta));
        }

        if (removedFileIds.length > 0) {
          formData.set("removeFileIdsJson", JSON.stringify(removedFileIds));
        }

        const result = await actionFn(prevState, formData);
        if (result.status === "success") {
          onSuccess(
            result.message ??
              (mode === "create" ? "Акцію додано." : "Акцію оновлено.")
          );
        } else if (uploadedObjects.length > 0) {
          await Promise.allSettled(
            uploadedObjects.map((obj) => storage.delete(obj.bucket, obj.key))
          );
        }
        return result;
      } catch (err) {
        if (uploadedObjects.length > 0) {
          await Promise.allSettled(
            uploadedObjects.map((obj) => storage.delete(obj.bucket, obj.key))
          );
        }
        const message =
          err instanceof Error
            ? err.message
            : "Не вдалося завантажити прикріплені файли.";
        return {
          status: "error" as const,
          message,
        };
      } finally {
        onPendingChange(false);
      }
    },
    INITIAL_STATE
  );

  const idPrefix = promo?.id ?? "new";

  return (
    <form action={formAction} className="space-y-4">
      {mode === "edit" && promo ? (
        <input type="hidden" name="id" value={promo.id} />
      ) : null}
      <input type="hidden" name="isActive" value={isActive ? "true" : "false"} />

      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor={`promo-title-${idPrefix}`}>Назва акції *</Label>
        <Input
          id={`promo-title-${idPrefix}`}
          name="title"
          type="text"
          maxLength={200}
          required
          disabled={isPending}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Напр. Трейд-ін +4 000 ₴ на Galaxy S25 Ultra"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor={`promo-category-${idPrefix}`}>Категорія</Label>
          <AppSelect
            id={`promo-category-${idPrefix}`}
            name="categoryId"
            disabled={isPending}
            value={categoryId}
            onValueChange={setCategoryId}
            options={[
              { value: "", label: "Без категорії" },
              ...categories.map((cat) => ({
                value: cat.id,
                label: cat.name,
              })),
            ]}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`promo-starts-${idPrefix}`}>Дата початку</Label>
          <Input
            id={`promo-starts-${idPrefix}`}
            name="startsAt"
            type="date"
            disabled={isPending}
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`promo-ends-${idPrefix}`}>Дата закінчення</Label>
          <Input
            id={`promo-ends-${idPrefix}`}
            name="endsAt"
            type="date"
            min={startsAt || undefined}
            disabled={isPending}
            value={endsAt}
            onChange={(event) => setEndsAt(event.target.value)}
          />
        </div>
      </div>

      <p className="-mt-2 text-xs text-muted-foreground">
        Якщо обидві дати залишити порожніми — акція буде безстроковою. Статус
        (Активна / Запланована / Завершена) визначається автоматично.
      </p>

      <div className="space-y-1.5">
        <Label htmlFor={`promo-description-${idPrefix}`}>
          Повний опис та умови акції
        </Label>
        <textarea
          id={`promo-description-${idPrefix}`}
          name="description"
          rows={6}
          maxLength={20000}
          disabled={isPending}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={
            "Опишіть механіку, умови участі, виключення та сумісність із кредитами чи іншими акціями.\n\nНапр.:\n### Умови участі\n- Діє на моделі **Galaxy S25 / S25+ / S25 Ultra**\n- Поєднується з оплатою частинами до 12 платежів"
          }
          className="flex min-h-[130px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        />
        <p className="text-xs text-muted-foreground">
          Підтримуються абзаци, списки (<span className="font-mono">- пункт</span>{" "}
          або <span className="font-mono">1. крок</span>), заголовки (
          <span className="font-mono">### Заголовок</span>) та{" "}
          <span className="font-mono">**жирний текст**</span>.
        </p>
      </div>

      {/* Прикріплені файли + вставка скріншотів із буфера */}
      <div className="space-y-2.5 rounded-lg border border-border bg-muted/25 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-foreground">
              Файли та скріншоти ({totalSelectedCount}/{MAX_PROMO_FILES})
            </p>
            <p className="text-[11px] text-muted-foreground">
              PDF, зображення/скріншоти, Excel (.xlsx/.xls/.csv), Word — до 20
              МБ кожен.
            </p>
          </div>
        </div>

        <div
          onDragOver={(event) => {
            event.preventDefault();
            if (!isPending) setIsDraggingFiles(true);
          }}
          onDragLeave={() => setIsDraggingFiles(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDraggingFiles(false);
            if (isPending) return;
            const dropped = Array.from(event.dataTransfer.files ?? []);
            addCandidateFiles(dropped, false);
          }}
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-3.5 text-center transition-colors",
            isDraggingFiles
              ? "border-primary bg-primary/5"
              : "border-border bg-card/70"
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={PROMO_FILE_INPUT_ACCEPT}
            disabled={isPending}
            onChange={(event) => {
              const selected = Array.from(event.target.files ?? []);
              addCandidateFiles(selected, false);
              event.target.value = "";
            }}
            className="sr-only"
          />

          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isPending || totalSelectedCount >= MAX_PROMO_FILES}
              className="bg-card"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Обрати файли</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={isPending || totalSelectedCount >= MAX_PROMO_FILES}
              onClick={handlePasteFromClipboardButton}
              title="Вставити зображення з буфера обміну або натисніть Ctrl+V"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>Вставити скріншот</span>
            </Button>
          </div>

          <p className="text-[11px] text-muted-foreground">
            Перетягніть файли сюди або просто натисніть{" "}
            <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10px] font-medium text-foreground">
              Ctrl+V
            </kbd>{" "}
            після знімка екрану
          </p>
        </div>

        {fileNotice ? (
          <p
            className={
              fileNotice.type === "error"
                ? "text-xs text-destructive"
                : "text-xs text-emerald-700 dark:text-emerald-400"
            }
          >
            {fileNotice.text}
          </p>
        ) : null}

        {existingFiles.length > 0 || pendingFiles.length > 0 ? (
          <div className="space-y-1.5">
            {existingFiles.map((file) => {
              const markedForRemoval = removedFileIds.includes(file.id);
              const isImg = file.mimeType.startsWith("image/");
              const isExcel = isSpreadsheetFile(
                file.mimeType,
                file.originalName
              );

              return (
                <div
                  key={file.id}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs transition-opacity",
                    markedForRemoval && "border-dashed opacity-55"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {isImg ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={`/api/files/${file.id}`}
                        alt={file.originalName}
                        className="h-9 w-9 shrink-0 rounded border border-border object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-border bg-muted/50 text-muted-foreground">
                        {isExcel ? (
                          <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <FileText className="h-4 w-4" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p
                        className={cn(
                          "truncate font-medium text-foreground",
                          markedForRemoval && "line-through"
                        )}
                      >
                        {file.originalName}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {markedForRemoval
                          ? "Буде видалено після збереження"
                          : `Прикріплено · ${formatFileSize(file.sizeBytes)}`}
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className={cn(
                      "h-7 shrink-0 px-2 text-xs",
                      markedForRemoval
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-destructive"
                    )}
                    disabled={isPending}
                    onClick={() => toggleRemoveExisting(file.id)}
                  >
                    {markedForRemoval ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Повернути</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Видалити</span>
                      </>
                    )}
                  </Button>
                </div>
              );
            })}

            {pendingFiles.map((entry) => {
              const isExcel = isSpreadsheetFile(
                entry.mimeType,
                entry.file.name
              );

              return (
                <div
                  key={entry.localId}
                  className="flex items-center justify-between gap-2 rounded-md border border-primary/30 bg-card px-2.5 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {entry.previewUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={entry.previewUrl}
                        alt={entry.file.name}
                        className="h-9 w-9 shrink-0 rounded border border-border object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-border bg-muted/50 text-muted-foreground">
                        {isExcel ? (
                          <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        ) : entry.mimeType.startsWith("image/") ? (
                          <ImageIcon className="h-4 w-4" />
                        ) : (
                          <FileText className="h-4 w-4" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {entry.file.name}
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        Новий файл · {formatFileSize(entry.file.size)}
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                    disabled={isPending}
                    onClick={() => handleRemovePending(entry.localId)}
                    aria-label="Прибрати файл"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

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
            Якщо вимкнено — акція видима лише адміністратору (як чернетка).
          </span>
        </span>
      </label>

      <DialogFooter className="pt-1">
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
          ) : mode === "create" ? (
            <>
              <Plus className="h-4 w-4" />
              <span>Додати акцію</span>
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              <span>Зберегти</span>
            </>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function PromoFormDialog({
  mode,
  categories,
  promo,
  triggerLabel,
  onSuccess,
}: PromoFormDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [isPending, setIsPending] = React.useState(false);
  const [sessionId, setSessionId] = React.useState(0);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isPending) {
      return;
    }
    if (nextOpen) {
      setSessionId((prev) => prev + 1);
    }
    setOpen(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button type="button" size="sm">
            <Plus className="h-4 w-4" />
            <span>{triggerLabel ?? "Додати акцію"}</span>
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

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Нова акція або промо" : "Редагувати акцію"}
          </DialogTitle>
          <DialogDescription>
            Вкажіть назву, дати дії, категорію, умови та за потреби прикріпіть
            файли або вставте скріншоти через Ctrl+V.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <PromoFormBody
            key={sessionId}
            mode={mode}
            categories={categories}
            promo={promo}
            onPendingChange={setIsPending}
            onCancel={() => setOpen(false)}
            onSuccess={(message) => {
              setOpen(false);
              onSuccess?.(message);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
