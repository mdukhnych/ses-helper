"use client";

import * as React from "react";
import {
  FileText,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  KNOWLEDGE_FILES_BUCKET,
  MAX_KNOWLEDGE_FILE_SIZE_BYTES,
  MEMO_FILE_INPUT_ACCEPT,
  buildEktaRegulationStorageKey,
  formatFileSize,
  formatUahGrn,
  resolveMemoMimeType,
  type EktaService,
  type EktaServiceGroup,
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
import {
  createEktaServiceAction,
  updateEktaServiceAction,
  type EktaActionState,
} from "./actions";

const INITIAL_STATE: EktaActionState = { status: "idle", message: null };

interface EktaServiceDialogProps {
  mode: "create" | "edit";
  groups: EktaServiceGroup[];
  defaultGroupId: string;
  service?: EktaService;
  onSuccess?: (message: string) => void;
}

function EktaServiceFormBody({
  mode,
  groups,
  defaultGroupId,
  service,
  onPendingChange,
  onCancel,
  onSuccess,
}: {
  mode: "create" | "edit";
  groups: EktaServiceGroup[];
  defaultGroupId: string;
  service?: EktaService;
  onPendingChange: (pending: boolean) => void;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [groupId, setGroupId] = React.useState(
    service?.groupId ?? defaultGroupId
  );
  const [productCode, setProductCode] = React.useState(
    service?.productCode ?? ""
  );
  const [name, setName] = React.useState(service?.name ?? "");
  const [priceInput, setPriceInput] = React.useState(
    service ? String(service.price).replace(".", ",") : ""
  );
  const [isActive, setIsActive] = React.useState(service?.isActive ?? true);

  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [removeExistingFile, setRemoveExistingFile] = React.useState(false);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const actionFn =
    mode === "create" ? createEktaServiceAction : updateEktaServiceAction;

  const [state, formAction, isPending] = React.useActionState(
    async (prevState: EktaActionState, formData: FormData) => {
      onPendingChange(true);
      let uploadedObject: { bucket: string; key: string } | null = null;
      const storage = createWebStorageProvider();

      try {
        if (selectedFile) {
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
          if (
            selectedFile.size <= 0 ||
            selectedFile.size > MAX_KNOWLEDGE_FILE_SIZE_BYTES
          ) {
            return {
              status: "error" as const,
              message: "Розмір файлу регламенту не повинен перевищувати 20 МБ.",
            };
          }

          const uniqueId =
            typeof crypto !== "undefined" &&
            typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
          const storageKey = buildEktaRegulationStorageKey(
            selectedFile.name,
            uniqueId
          );

          const uploadResult = await storage.upload({
            bucket: KNOWLEDGE_FILES_BUCKET,
            key: storageKey,
            body: selectedFile,
            contentType: mimeType,
            upsert: false,
          });
          uploadedObject = {
            bucket: uploadResult.bucket,
            key: uploadResult.key,
          };

          formData.set("regStorageProvider", uploadResult.provider);
          formData.set("regStorageBucket", uploadResult.bucket);
          formData.set("regStorageKey", uploadResult.key);
          formData.set("regOriginalName", selectedFile.name);
          formData.set("regMimeType", mimeType);
          formData.set("regSizeBytes", String(selectedFile.size));
        }

        const result = await actionFn(prevState, formData);
        if (result.status === "success") {
          onSuccess(
            result.message ??
              (mode === "create" ? "Послугу додано." : "Послугу оновлено.")
          );
        } else if (uploadedObject) {
          try {
            await storage.delete(uploadedObject.bucket, uploadedObject.key);
          } catch {
            // Ігноруємо помилку відкату об'єкта сховища
          }
        }
        return result;
      } catch (err) {
        if (uploadedObject) {
          try {
            await storage.delete(uploadedObject.bucket, uploadedObject.key);
          } catch {
            // Ігноруємо помилку відкату
          }
        }
        const message =
          err instanceof Error
            ? err.message
            : "Не вдалося завантажити файл регламенту.";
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

  const parsedPricePreview = React.useMemo(() => {
    const normalized = priceInput.trim().replace(/\s+/g, "").replace(",", ".");
    if (!normalized || !/^\d+(\.\d{0,2})?$/.test(normalized)) {
      return null;
    }
    const num = Number(normalized);
    return Number.isFinite(num) && num >= 0 ? formatUahGrn(num) : null;
  }, [priceInput]);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const mimeType = resolveMemoMimeType(file.name, file.type);
    if (!mimeType) {
      setFileError(
        "Непідтримуваний формат. Дозволені PDF, PNG, JPG, WebP, DOC, DOCX."
      );
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    if (file.size <= 0 || file.size > MAX_KNOWLEDGE_FILE_SIZE_BYTES) {
      setFileError("Максимальний розмір файлу — 20 МБ.");
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    setSelectedFile(file);
    setRemoveExistingFile(false);
  };

  const existingFile =
    !removeExistingFile && service?.regulationFile
      ? service.regulationFile
      : null;

  return (
    <form action={formAction} className="space-y-4">
      {mode === "edit" && service ? (
        <input type="hidden" name="id" value={service.id} />
      ) : null}
      <input type="hidden" name="isActive" value={isActive ? "true" : "false"} />
      <input
        type="hidden"
        name="removeRegulationFile"
        value={removeExistingFile ? "true" : "false"}
      />

      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="ekta-service-group">Група сервісів *</Label>
        <select
          id="ekta-service-group"
          name="groupId"
          required
          disabled={isPending}
          value={groupId}
          onChange={(event) => setGroupId(event.target.value)}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-[border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          {groups.map((grp) => (
            <option key={grp.id} value={grp.id}>
              {grp.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ekta-service-code">Код товару *</Label>
          <Input
            id="ekta-service-code"
            name="productCode"
            type="text"
            required
            maxLength={40}
            disabled={isPending}
            value={productCode}
            onChange={(event) => setProductCode(event.target.value)}
            placeholder="Напр. 3023635"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="ekta-service-price">Ціна (грн) *</Label>
            {parsedPricePreview ? (
              <span className="text-xs font-medium tabular-nums text-muted-foreground">
                {parsedPricePreview}
              </span>
            ) : null}
          </div>
          <Input
            id="ekta-service-price"
            name="price"
            type="text"
            inputMode="decimal"
            required
            disabled={isPending}
            value={priceInput}
            onChange={(event) =>
              setPriceInput(event.target.value.replace(/[^\d\s.,]/g, ""))
            }
            placeholder="Напр. 2299"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ekta-service-name">Найменування *</Label>
        <Input
          id="ekta-service-name"
          name="name"
          type="text"
          required
          maxLength={240}
          disabled={isPending}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Напр. Встановлення TV (діагональ до 46') – Стандарт"
        />
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-muted/25 p-3">
        <div className="space-y-0.5">
          <Label htmlFor="ekta-regulation-file" className="text-xs font-semibold">
            РЕГЛАМЕНТ ВИКОНАННЯ ПІДРЯДНИКОМ РОБІТ (необов&apos;язково)
          </Label>
          <p className="text-xs text-muted-foreground">
            PDF, зображення (PNG, JPG, WebP) або DOC/DOCX до 20 МБ.
          </p>
        </div>

        {fileError ? (
          <p className="text-xs text-destructive">{fileError}</p>
        ) : null}

        {selectedFile ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">
                  {selectedFile.name}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Новий файл · {formatFileSize(selectedFile.size)}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-6 w-6 shrink-0"
              disabled={isPending}
              onClick={() => {
                setSelectedFile(null);
                if (fileInputRef.current) {
                  fileInputRef.current.value = "";
                }
              }}
              aria-label="Прибрати обраний файл"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : existingFile ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">
                  {existingFile.originalName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Прикріплено · {formatFileSize(existingFile.sizeBytes)}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 shrink-0 px-2 text-xs text-muted-foreground hover:text-destructive"
              disabled={isPending}
              onClick={() => setRemoveExistingFile(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Видалити</span>
            </Button>
          </div>
        ) : null}

        <div>
          <input
            ref={fileInputRef}
            id="ekta-regulation-file"
            type="file"
            accept={MEMO_FILE_INPUT_ACCEPT}
            disabled={isPending}
            onChange={handleFileSelect}
            className="sr-only"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending}
            className="bg-card"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>
              {selectedFile || existingFile ? "Замінити файл" : "Обрати файл"}
            </span>
          </Button>
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm">
        <input
          type="checkbox"
          checked={isActive}
          disabled={isPending}
          onChange={(event) => setIsActive(event.target.checked)}
          className="h-4 w-4 rounded border-input accent-primary"
        />
        <span>Показувати послугу працівникам і магазинам</span>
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
              <span>Додати послугу</span>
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

export function EktaServiceDialog({
  mode,
  groups,
  defaultGroupId,
  service,
  onSuccess,
}: EktaServiceDialogProps) {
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
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <Plus className="h-3.5 w-3.5" />
            <span>Додати послугу</span>
          </Button>
        ) : (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-muted-foreground hover:text-foreground sm:h-7 sm:w-7"
            aria-label="Редагувати послугу"
            title="Редагувати послугу"
          >
            <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? "Нова послуга ЕКТА сервіс"
              : "Редагувати послугу ЕКТА сервіс"}
          </DialogTitle>
          <DialogDescription>
            Вкажіть код товару, найменування, ціну та за потреби прикріпіть файл
            регламенту виконання робіт.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <EktaServiceFormBody
            key={sessionId}
            mode={mode}
            groups={groups}
            defaultGroupId={defaultGroupId}
            service={service}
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
