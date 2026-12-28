"use client";

import * as React from "react";
import { Loader2, Pencil, Plus, Save } from "lucide-react";
import type { SetupPackage, SetupTask } from "@ses-helper/shared";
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
  createSetupTaskAction,
  updateSetupTaskAction,
  type SetupActionState,
} from "./actions";

const INITIAL_STATE: SetupActionState = { status: "idle", message: null };

interface SetupTaskDialogProps {
  mode: "create" | "edit";
  packages: SetupPackage[];
  task?: SetupTask;
  triggerLabel?: string;
  onSuccess: (message: string) => void;
}

function SetupTaskFormBody({
  mode,
  packages,
  task,
  onPendingChange,
  onCancel,
  onSuccess,
}: {
  mode: "create" | "edit";
  packages: SetupPackage[];
  task?: SetupTask;
  onPendingChange: (pending: boolean) => void;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [title, setTitle] = React.useState(task?.title ?? "");
  const [instructions, setInstructions] = React.useState(
    task?.instructions ?? ""
  );
  const [selectedPackages, setSelectedPackages] = React.useState<string[]>(
    task?.packageIds ?? []
  );
  const [isActive, setIsActive] = React.useState(task?.isActive ?? true);

  const actionFn =
    mode === "create" ? createSetupTaskAction : updateSetupTaskAction;

  const [state, formAction, isPending] = React.useActionState(
    async (prevState: SetupActionState, formData: FormData) => {
      onPendingChange(true);
      try {
        const result = await actionFn(prevState, formData);
        if (result.status === "success") {
          onSuccess(
            result.message ??
              (mode === "create"
                ? "Пункт робіт додано."
                : "Пункт робіт оновлено.")
          );
        }
        return result;
      } finally {
        onPendingChange(false);
      }
    },
    INITIAL_STATE
  );

  const togglePackage = (packageId: string) => {
    setSelectedPackages((prev) =>
      prev.includes(packageId)
        ? prev.filter((id) => id !== packageId)
        : [...prev, packageId]
    );
  };

  const idPrefix = task?.id ?? "new";

  return (
    <form action={formAction} className="space-y-4">
      {mode === "edit" && task ? (
        <input type="hidden" name="id" value={task.id} />
      ) : null}
      <input
        type="hidden"
        name="isActive"
        value={isActive ? "true" : "false"}
      />
      {selectedPackages.map((packageId) => (
        <input
          key={packageId}
          type="hidden"
          name="packageIds"
          value={packageId}
        />
      ))}

      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={`setup-task-title-${idPrefix}`}>
          Назва пункту робіт *
        </Label>
        <Input
          id={`setup-task-title-${idPrefix}`}
          name="title"
          type="text"
          maxLength={250}
          required
          disabled={isPending}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Напр. Перенесення даних користувача за допомогою Smart Switch"
        />
      </div>

      {packages.length > 0 ? (
        <div className="space-y-2">
          <Label>Входить у пакети</Label>
          <div className="grid gap-2 sm:grid-cols-3">
            {packages.map((pkg) => {
              const checked = selectedPackages.includes(pkg.id);
              return (
                <label
                  key={pkg.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm transition-colors hover:bg-accent/40"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isPending}
                    onChange={() => togglePackage(pkg.id)}
                    className="h-4 w-4 rounded border-input accent-primary"
                  />
                  <span className="min-w-0 truncate">
                    <span className="font-medium text-foreground">
                      {pkg.name}
                    </span>
                    {pkg.priceLabel ? (
                      <span className="block truncate text-xs text-muted-foreground">
                        {pkg.priceLabel}
                      </span>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={`setup-task-instructions-${idPrefix}`}>
          Опис дій (інструкція виконання)
        </Label>
        <textarea
          id={`setup-task-instructions-${idPrefix}`}
          name="instructions"
          rows={7}
          maxLength={15000}
          disabled={isPending}
          value={instructions}
          onChange={(event) => setInstructions(event.target.value)}
          placeholder={
            "Опишіть покроково, що саме потрібно зробити працівнику.\n\nНапр.:\n**Порядок дій:**\n- Відкрийте налаштування → Облікові записи\n- Увійдіть у Samsung Account клієнта\n- Перевірте синхронізацію контактів"
          }
          className="flex min-h-[140px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        />
        <p className="text-xs text-muted-foreground">
          Підтримуються абзаци, списки (<span className="font-mono">- крок</span>),
          підзаголовки (<span className="font-mono">### Заголовок</span>) та
          жирний текст (<span className="font-mono">**текст**</span>).
        </p>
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
            Якщо вимкнено, рядок бачитиме лише адміністратор.
          </span>
        </span>
      </label>

      <DialogFooter className="pt-2">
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
              {mode === "create" ? (
                <Plus className="h-4 w-4" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{mode === "create" ? "Додати роботу" : "Зберегти"}</span>
            </>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function SetupTaskDialog({
  mode,
  packages,
  task,
  triggerLabel,
  onSuccess,
}: SetupTaskDialogProps) {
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
            <span>{triggerLabel ?? "Додати роботу"}</span>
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
              ? "Новий пункт робіт"
              : "Редагувати пункт робіт"}
          </DialogTitle>
          <DialogDescription>
            Вкажіть назву роботи, оберіть пакети, у які вона входить, та додайте
            покроковий опис дій.
          </DialogDescription>
        </DialogHeader>

        <SetupTaskFormBody
          key={sessionKey}
          mode={mode}
          packages={packages}
          task={task}
          onPendingChange={setIsPending}
          onCancel={() => setOpen(false)}
          onSuccess={(message) => {
            setOpen(false);
            onSuccess(message);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
