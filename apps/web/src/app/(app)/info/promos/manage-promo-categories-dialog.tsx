"use client";

import * as React from "react";
import { Loader2, Pencil, Plus, Save, Tag, Trash2, X } from "lucide-react";
import type { PromoCategory } from "@ses-helper/shared";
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
  createPromoCategoryAction,
  deletePromoCategoryAction,
  updatePromoCategoryAction,
  type PromoActionState,
} from "./actions";

const INITIAL_STATE: PromoActionState = { status: "idle", message: null };

interface ManagePromoCategoriesDialogProps {
  categories: PromoCategory[];
  promoCountByCategoryId: Record<string, number>;
  onFeedback: (state: PromoActionState) => void;
}

function CategoryRow({
  category,
  promoCount,
  onResult,
}: {
  category: PromoCategory;
  promoCount: number;
  onResult: (state: PromoActionState) => void;
}) {
  const [isEditing, setIsEditing] = React.useState(false);
  const [editName, setEditName] = React.useState(category.name);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);

  const [, updateAction, isUpdating] = React.useActionState(
    async (prevState: PromoActionState, formData: FormData) => {
      const result = await updatePromoCategoryAction(prevState, formData);
      onResult(result);
      if (result.status === "success") {
        setIsEditing(false);
      }
      return result;
    },
    INITIAL_STATE
  );

  const handleDelete = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await deletePromoCategoryAction(category.id);
      onResult(result);
    } finally {
      setIsBusy(false);
      setConfirmDelete(false);
    }
  };

  if (isEditing) {
    return (
      <form
        action={updateAction}
        className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-2.5 sm:flex-row sm:items-center"
      >
        <input type="hidden" name="id" value={category.id} />
        <Input
          name="name"
          type="text"
          maxLength={80}
          required
          disabled={isUpdating}
          value={editName}
          onChange={(event) => setEditName(event.target.value)}
          placeholder="Назва категорії"
          className="h-8 text-sm sm:flex-1"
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
              setEditName(category.name);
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
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm font-medium text-foreground">
          {category.name}
        </span>
        <Badge
          variant="secondary"
          className="shrink-0 text-[11px] tabular-nums"
          title={`Акцій у категорії: ${promoCount}`}
        >
          {promoCount}
        </Badge>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          disabled={isBusy}
          onClick={() => {
            setEditName(category.name);
            setIsEditing(true);
          }}
          aria-label="Редагувати категорію"
          title="Перейменувати"
        >
          <Pencil className="h-3.5 w-3.5" />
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
            aria-label="Видалити категорію"
            title={
              promoCount > 0
                ? "Видалити (акції залишаться без категорії)"
                : "Видалити категорію"
            }
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}

export function ManagePromoCategoriesDialog({
  categories,
  promoCountByCategoryId,
  onFeedback,
}: ManagePromoCategoriesDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [localState, setLocalState] = React.useState<PromoActionState | null>(
    null
  );
  const [newName, setNewName] = React.useState("");

  const [, createAction, isCreating] = React.useActionState(
    async (prevState: PromoActionState, formData: FormData) => {
      const result = await createPromoCategoryAction(prevState, formData);
      setLocalState(result);
      onFeedback(result);
      if (result.status === "success") {
        setNewName("");
      }
      return result;
    },
    INITIAL_STATE
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isCreating) {
          return;
        }
        if (nextOpen) {
          setLocalState(null);
        }
        setOpen(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="bg-card">
          <Tag className="h-3.5 w-3.5" />
          <span>Категорії</span>
          <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-secondary-foreground">
            {categories.length}
          </span>
        </Button>
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Категорії акцій</DialogTitle>
          <DialogDescription>
            Додавайте, перейменовуйте або видаляйте категорії для зручної
            фільтрації акцій. При видаленні категорії самі акції не видаляються.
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

          <form
            action={createAction}
            className="space-y-2.5 rounded-lg border bg-muted/30 p-3"
          >
            <Label htmlFor="new-promo-category" className="text-xs font-medium">
              Нова категорія
            </Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="new-promo-category"
                name="name"
                type="text"
                maxLength={80}
                required
                disabled={isCreating}
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="Напр. Планшети або Носимі пристрої"
                className="h-8 text-sm sm:flex-1"
              />
              <Button
                type="submit"
                size="sm"
                disabled={isCreating}
                className="h-8 shrink-0"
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

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Наявні категорії ({categories.length})
            </p>
            {categories.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Категорій ще не додано.
              </p>
            ) : (
              categories.map((category) => (
                <CategoryRow
                  key={category.id}
                  category={category}
                  promoCount={promoCountByCategoryId[category.id] ?? 0}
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
