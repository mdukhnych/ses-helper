"use client";

import * as React from "react";
import {
  FileSpreadsheet,
  FileText,
  Files,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Upload,
  X,
} from "lucide-react";
import {
  MAX_KNOWLEDGE_FILE_SIZE_BYTES,
  PROMO_FILE_INPUT_ACCEPT,
  formatFileSize,
  getFileLibraryFileCategory,
  getFileLibraryFormatLabel,
  resolvePromoFileMimeType,
  type FileLibraryCategory,
  type FileLibraryItem,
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
import type {
  FileLibraryActions,
  FileLibraryLabels,
} from "./file-library-types";

const MAX_BATCH_FILES = 15;

interface BatchFileDraft {
  id: string;
  file: File;
  title: string;
}

interface FileLibraryFormDialogProps {
  mode: "create" | "edit";
  categories?: FileLibraryCategory[];
  enableCategories?: boolean;
  item?: FileLibraryItem;
  defaultCategoryId?: string | null;
  trigger?: React.ReactNode;
  actions: Pick<
    FileLibraryActions,
    "createItem" | "batchCreateItems" | "updateItem"
  >;
  labels: Pick<
    FileLibraryLabels,
    | "rowIdPrefix"
    | "addButtonLabel"
    | "editAriaLabel"
    | "createDialogTitle"
    | "editDialogTitle"
    | "createTabAriaLabel"
    | "titlePlaceholder"
    | "categorySelectAriaLabel"
    | "activeCheckboxLabel"
    | "missingTitleError"
    | "missingFileError"
    | "saveErrorFallback"
  >;
  onSuccess: (message: string) => void;
}

function stripExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const lastDot = trimmed.lastIndexOf(".");
  if (lastDot <= 0) return trimmed;
  return trimmed.slice(0, lastDot).trim();
}

function FileTypeIcon({
  mimeType,
  fileName,
}: {
  mimeType: string;
  fileName: string;
}) {
  const kind = getFileLibraryFileCategory(mimeType, fileName);
  if (kind === "spreadsheet") {
    return (
      <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
    );
  }
  if (kind === "image") {
    return (
      <ImageIcon className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
    );
  }
  return <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />;
}

export function FileLibraryFormDialog({
  mode,
  categories = [],
  enableCategories = true,
  item,
  defaultCategoryId = null,
  trigger,
  actions,
  labels,
  onSuccess,
}: FileLibraryFormDialogProps) {
  const formId = `${labels.rowIdPrefix}-single-form`;
  const titleInputId = `${labels.rowIdPrefix}-title`;
  const notesInputId = `${labels.rowIdPrefix}-notes`;

  const [open, setOpen] = React.useState(false);
  const [createTab, setCreateTab] = React.useState<"single" | "batch">(
    "single"
  );

  // Поля для 1 файлу / редагування
  const [title, setTitle] = React.useState("");
  const [categoryId, setCategoryId] = React.useState<string>("none");
  const [notes, setNotes] = React.useState("");
  const [isActive, setIsActive] = React.useState(true);
  const [singleFile, setSingleFile] = React.useState<File | null>(null);
  const [isDraggingSingle, setIsDraggingSingle] = React.useState(false);

  // Поля для пакетного завантаження (до 15 файлів)
  const [batchFiles, setBatchFiles] = React.useState<BatchFileDraft[]>([]);
  const [isDraggingBatch, setIsDraggingBatch] = React.useState(false);

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const singleInputRef = React.useRef<HTMLInputElement | null>(null);
  const batchInputRef = React.useRef<HTMLInputElement | null>(null);
  const seqRef = React.useRef(0);

  const categoryOptions = React.useMemo(
    () => [
      { value: "none", label: "Без категорії" },
      ...categories.map((cat) => ({ value: cat.id, label: cat.name })),
    ],
    [categories]
  );

  const initForm = React.useCallback(() => {
    setErrorMessage(null);
    setCreateTab("single");
    setSingleFile(null);
    setBatchFiles([]);

    if (mode === "edit" && item) {
      setTitle(item.title);
      setCategoryId(item.categoryId ?? "none");
      setNotes(item.notes);
      setIsActive(item.isActive);
    } else {
      setTitle("");
      setCategoryId(defaultCategoryId ?? "none");
      setNotes("");
      setIsActive(true);
    }
  }, [mode, item, defaultCategoryId]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      initForm();
    }
  };

  const validateAndPickSingleFile = React.useCallback((file: File) => {
    setErrorMessage(null);
    if (file.size <= 0) {
      setErrorMessage("Обраний файл порожній.");
      return;
    }
    if (file.size > MAX_KNOWLEDGE_FILE_SIZE_BYTES) {
      setErrorMessage("Файл перевищує обмеження 20 МБ.");
      return;
    }
    if (!resolvePromoFileMimeType(file.name, file.type)) {
      setErrorMessage(
        "Непідтримуваний формат файлу. Дозволено PDF, PNG/JPG/WebP, DOC/DOCX, XLS/XLSX/CSV."
      );
      return;
    }
    setSingleFile(file);
    setTitle((prev) => (prev.trim() ? prev : stripExtension(file.name)));
  }, []);

  const appendBatchFiles = React.useCallback((incoming: File[]) => {
    setErrorMessage(null);
    const valid: BatchFileDraft[] = [];
    const errors: string[] = [];

    for (const file of incoming) {
      if (file.size <= 0) {
        errors.push(`Файл «${file.name}» порожній.`);
        continue;
      }
      if (file.size > MAX_KNOWLEDGE_FILE_SIZE_BYTES) {
        errors.push(`«${file.name}» перевищує 20 МБ.`);
        continue;
      }
      if (!resolvePromoFileMimeType(file.name, file.type)) {
        errors.push(`«${file.name}» має непідтримуваний формат.`);
        continue;
      }
      seqRef.current += 1;
      valid.push({
        id: `batch-${seqRef.current}`,
        file,
        title: stripExtension(file.name),
      });
    }

    if (errors.length > 0) {
      setErrorMessage(errors[0]);
    }
    if (valid.length === 0) return;

    setBatchFiles((prev) => {
      const remaining = Math.max(0, MAX_BATCH_FILES - prev.length);
      if (remaining === 0) {
        setErrorMessage(`Максимум ${MAX_BATCH_FILES} файлів за раз.`);
        return prev;
      }
      const added = valid.slice(0, remaining);
      if (valid.length > remaining) {
        setErrorMessage(
          `Додано ${added.length} із ${valid.length} (максимум ${MAX_BATCH_FILES} за одне завантаження).`
        );
      }
      return [...prev, ...added];
    });
  }, []);

  // Підтримка Ctrl+V скріншотів прямо у вікні форми
  React.useEffect(() => {
    if (!open) return;

    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;

      const pastedFiles: File[] = [];
      for (const entry of Array.from(items)) {
        if (entry.type.startsWith("image/")) {
          const blob = entry.getAsFile();
          if (blob) {
            const ext =
              blob.type === "image/jpeg"
                ? "jpg"
                : blob.type === "image/webp"
                  ? "webp"
                  : "png";
            const now = new Date();
            const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}-${String(now.getMinutes()).padStart(2, "0")}`;
            pastedFiles.push(
              new File([blob], `screenshot-${stamp}.${ext}`, {
                type: blob.type || "image/png",
              })
            );
          }
        }
      }

      if (pastedFiles.length === 0) return;
      event.preventDefault();
      if (mode === "create" && createTab === "batch") {
        appendBatchFiles(pastedFiles);
      } else {
        validateAndPickSingleFile(pastedFiles[0]);
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => {
      window.removeEventListener("paste", handlePaste);
    };
  }, [open, mode, createTab, appendBatchFiles, validateAndPickSingleFile]);

  const handleSubmitSingle = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMessage(labels.missingTitleError);
      return;
    }
    if (mode === "create" && !singleFile) {
      setErrorMessage(labels.missingFileError);
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      if (mode === "edit" && item) {
        formData.append("id", item.id);
      }
      formData.append("title", trimmedTitle);
      if (enableCategories) {
        formData.append("categoryId", categoryId === "none" ? "" : categoryId);
      }
      formData.append("notes", notes.trim());
      formData.append("isActive", isActive ? "true" : "false");
      if (singleFile) {
        formData.append("file", singleFile);
      }

      const result =
        mode === "edit"
          ? await actions.updateItem(formData)
          : await actions.createItem(formData);

      if (result.status === "error") {
        setErrorMessage(result.message ?? labels.saveErrorFallback);
        return;
      }

      setOpen(false);
      onSuccess(result.message ?? "Збережено.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitBatch = async () => {
    setErrorMessage(null);
    if (batchFiles.length === 0) {
      setErrorMessage("Додайте хоча б один файл.");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      if (enableCategories) {
        formData.append("categoryId", categoryId === "none" ? "" : categoryId);
      }
      formData.append("isActive", isActive ? "true" : "false");
      formData.append(
        "titlesJson",
        JSON.stringify(
          batchFiles.map(
            (entry) => entry.title.trim() || stripExtension(entry.file.name)
          )
        )
      );
      batchFiles.forEach((entry) => {
        formData.append("files", entry.file);
      });

      const result = await actions.batchCreateItems(formData);
      if (result.status === "error") {
        setErrorMessage(result.message ?? "Не вдалося завантажити файли.");
        return;
      }

      setOpen(false);
      onSuccess(result.message ?? "Файли завантажено.");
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
              <Plus className="h-3.5 w-3.5" />
              <span>{labels.addButtonLabel}</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              aria-label={labels.editAriaLabel}
              title={labels.editAriaLabel}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          ))}
      </DialogTrigger>

      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-3.5 sm:px-6">
          <DialogTitle>
            {mode === "create"
              ? labels.createDialogTitle
              : labels.editDialogTitle}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? enableCategories
                ? "Завантажте один файл із приміткою або одразу пакет файлів у вибрану категорію (PDF, фото, Word, Excel/CSV до 20 МБ)."
                : "Завантажте один файл із приміткою або одразу пакет файлів (PDF, фото, Word, Excel/CSV до 20 МБ)."
              : enableCategories
                ? "Змініть назву, категорію, примітку або замініть прикріплений файл."
                : "Змініть назву, примітку або замініть прикріплений файл."}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {mode === "create" ? (
            <div
              role="tablist"
              aria-label={labels.createTabAriaLabel}
              className="grid grid-cols-2 gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={createTab === "single"}
                onClick={() => {
                  setCreateTab("single");
                  setErrorMessage(null);
                }}
                className={cn(
                  "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                  createTab === "single"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Один файл</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={createTab === "batch"}
                onClick={() => {
                  setCreateTab("batch");
                  setErrorMessage(null);
                }}
                className={cn(
                  "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                  createTab === "batch"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Files className="h-3.5 w-3.5" />
                <span>Пакетне завантаження</span>
              </button>
            </div>
          ) : null}

          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {errorMessage}
              </AlertDescription>
            </Alert>
          ) : null}

          {mode === "edit" || createTab === "single" ? (
            <form
              id={formId}
              onSubmit={handleSubmitSingle}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <Label htmlFor={titleInputId}>Назва</Label>
                <Input
                  id={titleInputId}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={labels.titlePlaceholder}
                  required
                />
              </div>

              {enableCategories ? (
                <div className="space-y-1.5">
                  <Label>Категорія</Label>
                  <AppSelect
                    ariaLabel={labels.categorySelectAriaLabel ?? "Категорія"}
                    value={categoryId}
                    onValueChange={setCategoryId}
                    className="w-full"
                    options={categoryOptions}
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor={notesInputId}>
                  Коротка примітка{" "}
                  <span className="font-normal text-muted-foreground">
                    (необов&apos;язково)
                  </span>
                </Label>
                <Input
                  id={notesInputId}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Коротке пояснення під назвою в таблиці..."
                  maxLength={500}
                />
              </div>

              <div className="space-y-1.5">
                <Label>
                  {mode === "edit" ? "Замінити файл (необов'язково)" : "Файл"}
                </Label>
                <input
                  ref={singleInputRef}
                  type="file"
                  accept={PROMO_FILE_INPUT_ACCEPT}
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (picked) {
                      validateAndPickSingleFile(picked);
                    }
                    e.target.value = "";
                  }}
                />

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingSingle(true);
                  }}
                  onDragLeave={() => setIsDraggingSingle(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingSingle(false);
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) {
                      validateAndPickSingleFile(dropped);
                    }
                  }}
                  className={cn(
                    "rounded-lg border-2 border-dashed p-3 transition-colors",
                    isDraggingSingle
                      ? "border-primary bg-primary/5"
                      : "border-border bg-muted/20"
                  )}
                >
                  {singleFile ? (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileTypeIcon
                          mimeType={singleFile.type}
                          fileName={singleFile.name}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-foreground">
                            {singleFile.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatFileSize(singleFile.size)}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 shrink-0"
                        onClick={() => setSingleFile(null)}
                        aria-label="Прибрати обраний файл"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-1.5 py-2 text-center">
                      {mode === "edit" && item ? (
                        <p className="text-xs text-muted-foreground">
                          Поточний файл:{" "}
                          <strong className="font-medium text-foreground">
                            {item.file.originalName}
                          </strong>{" "}
                          ({formatFileSize(item.file.sizeBytes)})
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Перетягніть файл сюди, натисніть{" "}
                          <kbd className="rounded border border-border bg-background px-1 py-0.5 text-[11px] font-semibold">
                            Ctrl+V
                          </kbd>{" "}
                          для скріншота або оберіть із ПК
                        </p>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mt-1 h-7 bg-card text-xs"
                        onClick={() => singleInputRef.current?.click()}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {mode === "edit" ? "Обрати новий файл" : "Обрати файл"}
                        </span>
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-input accent-primary"
                />
                <span>{labels.activeCheckboxLabel}</span>
              </label>
            </form>
          ) : (
            /* Пакетне завантаження кількох файлів */
            <div className="space-y-3.5">
              {enableCategories ? (
                <div className="space-y-1.5">
                  <Label>Спільна категорія для завантажених файлів</Label>
                  <AppSelect
                    ariaLabel="Категорія для пакета файлів"
                    value={categoryId}
                    onValueChange={setCategoryId}
                    className="w-full"
                    options={categoryOptions}
                  />
                </div>
              ) : null}

              <input
                ref={batchInputRef}
                type="file"
                multiple
                accept={PROMO_FILE_INPUT_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  const picked = Array.from(e.target.files ?? []);
                  if (picked.length > 0) {
                    appendBatchFiles(picked);
                  }
                  e.target.value = "";
                }}
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingBatch(true);
                }}
                onDragLeave={() => setIsDraggingBatch(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingBatch(false);
                  const dropped = Array.from(e.dataTransfer.files ?? []);
                  if (dropped.length > 0) {
                    appendBatchFiles(dropped);
                  }
                }}
                className={cn(
                  "rounded-lg border-2 border-dashed p-3.5 text-center transition-colors",
                  isDraggingBatch
                    ? "border-primary bg-primary/5"
                    : "border-border bg-muted/20"
                )}
              >
                <p className="text-xs text-muted-foreground">
                  Перетягніть до {MAX_BATCH_FILES} файлів одразу або оберіть їх
                  із ПК. Назви автоматично підставляться з імен файлів — їх
                  можна підправити нижче.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-2 h-7 bg-card text-xs"
                  disabled={batchFiles.length >= MAX_BATCH_FILES}
                  onClick={() => batchInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Обрати файли</span>
                </Button>
              </div>

              {batchFiles.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Обрано файлів: {batchFiles.length}</span>
                    <button
                      type="button"
                      onClick={() => setBatchFiles([])}
                      className="text-xs hover:text-destructive"
                    >
                      Очистити список
                    </button>
                  </div>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {batchFiles.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center gap-2 rounded-lg border border-border bg-card p-2"
                      >
                        <FileTypeIcon
                          mimeType={entry.file.type}
                          fileName={entry.file.name}
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <Input
                            value={entry.title}
                            onChange={(e) =>
                              setBatchFiles((prev) =>
                                prev.map((draft) =>
                                  draft.id === entry.id
                                    ? { ...draft, title: e.target.value }
                                    : draft
                                )
                              )
                            }
                            aria-label={`Назва для ${entry.file.name}`}
                            className="h-7 text-xs"
                          />
                          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <Badge
                              variant="secondary"
                              className="h-4 px-1 text-[10px]"
                            >
                              {getFileLibraryFormatLabel(
                                entry.file.type,
                                entry.file.name
                              )}
                            </Badge>
                            <span className="truncate">{entry.file.name}</span>
                            <span className="shrink-0 tabular-nums">
                              · {formatFileSize(entry.file.size)}
                            </span>
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                          onClick={() =>
                            setBatchFiles((prev) =>
                              prev.filter((draft) => draft.id !== entry.id)
                            )
                          }
                          aria-label={`Видалити ${entry.file.name}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-input accent-primary"
                />
                <span>Одразу показувати працівникам і магазинам</span>
              </label>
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

          {mode === "edit" || createTab === "single" ? (
            <Button type="submit" form={formId} disabled={isSubmitting}>
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              <span>{mode === "edit" ? "Зберегти зміни" : "Додати"}</span>
            </Button>
          ) : (
            <Button
              type="button"
              disabled={isSubmitting || batchFiles.length === 0}
              onClick={() => void handleSubmitBatch()}
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              <span>Завантажити ({batchFiles.length})</span>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
