"use client";

import * as React from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type { SetupPackage } from "@ses-helper/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  clearAllSetupPackagesAction,
  createSetupPackageAction,
  deleteSetupPackageAction,
  reorderSetupPackageAction,
  toggleSetupPackageActiveAction,
  updateSetupPackageAction,
  type SetupActionState,
} from "./actions";

const INITIAL_STATE: SetupActionState = { status: "idle", message: null };

interface ManagePackagesDialogProps {
  packages: SetupPackage[];
  onFeedback: (state: SetupActionState) => void;
}

function PackageItemRow({
  pkg,
  index,
  total,
  onResult,
}: {
  pkg: SetupPackage;
  index: number;
  total: number;
  onResult: (state: SetupActionState) => void;
}) {
  const [isEditing, setIsEditing] = React.useState(false);
  const [editName, setEditName] = React.useState(pkg.name);
  const [editPrice, setEditPrice] = React.useState(pkg.priceLabel);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);

  const [, updateAction, isUpdating] = React.useActionState(
    async (prevState: SetupActionState, formData: FormData) => {
      const result = await updateSetupPackageAction(prevState, formData);
      onResult(result);
      if (result.status === "success") {
        setIsEditing(false);
      }
      return result;
    },
    INITIAL_STATE
  );

  const handleMove = async (direction: "left" | "right") => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await reorderSetupPackageAction(pkg.id, direction);
      if (result.status !== "idle") onResult(result);
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggle = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await toggleSetupPackageActiveAction(pkg.id, !pkg.isActive);
      onResult(result);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await deleteSetupPackageAction(pkg.id);
      onResult(result);
    } finally {
      setIsBusy(false);
    }
  };

  if (isEditing) {
    return (
      <form
        action={updateAction}
        className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-2.5 sm:flex-row sm:items-center"
      >
        <input type="hidden" name="id" value={pkg.id} />
        <Input
          name="name"
          type="text"
          maxLength={80}
          required
          disabled={isUpdating}
          value={editName}
          onChange={(event) => setEditName(event.target.value)}
          placeholder="Назва (напр. Mix)"
          className="h-8 text-sm sm:flex-1"
        />
        <Input
          name="priceLabel"
          type="text"
          maxLength={60}
          disabled={isUpdating}
          value={editPrice}
          onChange={(event) => setEditPrice(event.target.value)}
          placeholder="Ціна (напр. 900 грн.)"
          className="h-8 text-sm sm:w-40"
        />
        <div className="flex items-center justify-end gap-1">
          <Button type="submit" size="sm" disabled={isUpdating} className="h-8">
            {isUpdating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>Зберегти</span>
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            disabled={isUpdating}
            onClick={() => {
              setEditName(pkg.name);
              setEditPrice(pkg.priceLabel);
              setIsEditing(false);
            }}
            aria-label="Скасувати"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-semibold text-foreground">
            {pkg.name}
          </span>
          {pkg.priceLabel ? (
            <Badge variant="secondary" className="text-xs font-normal">
              {pkg.priceLabel}
            </Badge>
          ) : null}
          {!pkg.isActive ? (
            <Badge variant="outline" className="text-xs text-muted-foreground">
              Приховано
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          disabled={index === 0 || isBusy}
          onClick={() => handleMove("left")}
          aria-label="Перемістити лівіше"
          title="Перемістити лівіше"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          disabled={index === total - 1 || isBusy}
          onClick={() => handleMove("right")}
          aria-label="Перемістити правіше"
          title="Перемістити правіше"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          disabled={isBusy}
          onClick={() => {
            setEditName(pkg.name);
            setEditPrice(pkg.priceLabel);
            setIsEditing(true);
          }}
          aria-label="Редагувати пакет"
          title="Редагувати"
        >
          <Pencil className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          disabled={isBusy}
          onClick={handleToggle}
          aria-label={pkg.isActive ? "Приховати пакет" : "Показати пакет"}
          title={pkg.isActive ? "Приховати" : "Показати"}
        >
          {pkg.isActive ? (
            <EyeOff className="h-3.5 w-3.5" />
          ) : (
            <Eye className="h-3.5 w-3.5" />
          )}
        </Button>

        {confirmDelete ? (
          <div className="flex items-center gap-1 pl-1">
            <Button
              type="button"
              size="sm"
              variant="destructive"
              className="h-7 px-2 text-xs"
              disabled={isBusy}
              onClick={handleDelete}
            >
              {isBusy ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                "Видалити"
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              disabled={isBusy}
              onClick={() => setConfirmDelete(false)}
            >
              Ні
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            disabled={isBusy}
            onClick={() => setConfirmDelete(true)}
            aria-label="Видалити пакет"
            title="Видалити"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}

export function ManagePackagesDialog({
  packages,
  onFeedback,
}: ManagePackagesDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [localState, setLocalState] = React.useState<SetupActionState | null>(
    null
  );
  const [newName, setNewName] = React.useState("");
  const [newPrice, setNewPrice] = React.useState("");
  const [confirmClearAll, setConfirmClearAll] = React.useState(false);

  const [, createAction, isCreating] = React.useActionState(
    async (prevState: SetupActionState, formData: FormData) => {
      const result = await createSetupPackageAction(prevState, formData);
      setLocalState(result);
      onFeedback(result);
      if (result.status === "success") {
        setNewName("");
        setNewPrice("");
        setConfirmClearAll(false);
      }
      return result;
    },
    INITIAL_STATE
  );

  const [, clearAllAction, isClearingAll] = React.useActionState(async () => {
    const result = await clearAllSetupPackagesAction();
    setLocalState(result);
    onFeedback(result);
    if (result.status === "success") {
      setConfirmClearAll(false);
    }
    return result;
  }, INITIAL_STATE);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && (isCreating || isClearingAll)) {
          return;
        }
        if (nextOpen) {
          setLocalState(null);
        }
        setConfirmClearAll(false);
        setOpen(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="bg-card">
          <Layers className="h-3.5 w-3.5" />
          <span>Пакети</span>
          <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-secondary-foreground">
            {packages.length}
          </span>
        </Button>
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Пакети налаштування (колонки матриці)</DialogTitle>
          <DialogDescription>
            Додавайте нові пакети (напр. Mix, Mix +), змінюйте їхні ціни,
            порядок колонок або тимчасово приховуйте.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {localState && localState.status !== "idle" && localState.message ? (
            <Alert
              variant={localState.status === "error" ? "destructive" : "muted"}
            >
              <AlertDescription>{localState.message}</AlertDescription>
            </Alert>
          ) : null}

          <form action={createAction} className="space-y-3 rounded-lg border bg-muted/30 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Новий пакет
            </p>
            <div className="grid gap-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div className="space-y-1">
                <Label htmlFor="new-pkg-name" className="text-xs">
                  Назва пакета *
                </Label>
                <Input
                  id="new-pkg-name"
                  name="name"
                  type="text"
                  maxLength={80}
                  required
                  disabled={isCreating}
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="Напр. Mix Pro"
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-pkg-price" className="text-xs">
                  Вартість
                </Label>
                <Input
                  id="new-pkg-price"
                  name="priceLabel"
                  type="text"
                  maxLength={60}
                  disabled={isCreating}
                  value={newPrice}
                  onChange={(event) => setNewPrice(event.target.value)}
                  placeholder="Напр. 2 200 грн."
                  className="h-8 text-sm"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={isCreating}
                className="h-8"
              >
                {isCreating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Додати</span>
              </Button>
            </div>
          </form>

          <Separator />

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Наявні пакети ({packages.length})
              </p>

              {packages.length > 0 ? (
                confirmClearAll ? (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-destructive/40 bg-destructive/5 px-2.5 py-1">
                    <span className="text-xs font-medium text-destructive">
                      Видалити всі пакети ({packages.length})?
                    </span>
                    <form action={clearAllAction}>
                      <Button
                        type="submit"
                        size="sm"
                        variant="destructive"
                        className="h-6 px-2 text-xs"
                        disabled={isClearingAll}
                      >
                        {isClearingAll ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          "Видалити все"
                        )}
                      </Button>
                    </form>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-xs"
                      disabled={isClearingAll}
                      onClick={() => setConfirmClearAll(false)}
                    >
                      Скасувати
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                    disabled={isCreating || isClearingAll}
                    onClick={() => setConfirmClearAll(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Очистити всі</span>
                  </Button>
                )
              ) : null}
            </div>

            {packages.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Пакетів ще не створено.
              </p>
            ) : (
              packages.map((pkg, idx) => (
                <PackageItemRow
                  key={pkg.id}
                  pkg={pkg}
                  index={idx}
                  total={packages.length}
                  onResult={(res) => {
                    setLocalState(res);
                    onFeedback(res);
                  }}
                />
              ))
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
