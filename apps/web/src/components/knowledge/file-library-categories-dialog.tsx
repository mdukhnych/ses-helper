"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Loader2,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import type { FileLibraryCategory } from "@ses-helper/shared";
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
import type {
  FileLibraryActionState,
  FileLibraryActions,
  FileLibraryLabels,
} from "./file-library-types";

interface FileLibraryCategoriesDialogProps {
  categories: FileLibraryCategory[];
  countByCategoryId: Record<string, number>;
  actions: Pick<
    FileLibraryActions,
    "createCategory" | "renameCategory" | "moveCategory" | "deleteCategory"
  >;
  labels: Pick<
    FileLibraryLabels,
    | "categoriesDialogTitle"
    | "categoriesDialogDescription"
    | "categoryNewPlaceholder"
  >;
  onFeedback: (state: FileLibraryActionState) => void;
}

export function FileLibraryCategoriesDialog({
  categories,
  countByCategoryId,
  actions,
  labels,
  onFeedback,
}: FileLibraryCategoriesDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingDraft, setEditingDraft] = React.useState("");
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [localError, setLocalError] = React.useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setEditingId(null);
      setConfirmDeleteId(null);
      setLocalError(null);
    }
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || busyKey) return;
    setLocalError(null);
    setBusyKey("create");
    try {
      const res = await actions.createCategory(trimmed);
      if (res.status === "error") {
        setLocalError(res.message);
        return;
      }
      setNewName("");
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRename = async (categoryId: string) => {
    const trimmed = editingDraft.trim();
    if (!trimmed || busyKey) return;
    setLocalError(null);
    setBusyKey(`rename-${categoryId}`);
    try {
      const res = await actions.renameCategory(categoryId, trimmed);
      if (res.status === "error") {
        setLocalError(res.message);
        return;
      }
      setEditingId(null);
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleMove = async (categoryId: string, direction: "up" | "down") => {
    if (busyKey) return;
    setLocalError(null);
    setBusyKey(`move-${categoryId}-${direction}`);
    try {
      const res = await actions.moveCategory(categoryId, direction);
      if (res.status === "error") {
        setLocalError(res.message);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (categoryId: string) => {
    if (busyKey) return;
    setLocalError(null);
    setBusyKey(`delete-${categoryId}`);
    try {
      const res = await actions.deleteCategory(categoryId);
      if (res.status === "error") {
        setLocalError(res.message);
        return;
      }
      setConfirmDeleteId(null);
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="bg-card">
          <Tag className="h-3.5 w-3.5" />
          <span>Категорії</span>
          <Badge
            variant="secondary"
            className="ml-0.5 h-5 px-1.5 text-[11px] tabular-nums"
          >
            {categories.length}
          </Badge>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{labels.categoriesDialogTitle}</DialogTitle>
          <DialogDescription>
            {labels.categoriesDialogDescription}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {localError ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {localError}
              </AlertDescription>
            </Alert>
          ) : null}

          <form onSubmit={handleCreate} className="flex items-center gap-2">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={labels.categoryNewPlaceholder}
              disabled={busyKey !== null}
              className="h-9 text-sm"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!newName.trim() || busyKey !== null}
              className="h-9 shrink-0"
            >
              {busyKey === "create" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>Додати</span>
            </Button>
          </form>

          {categories.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Категорій ще немає. Додайте першу категорію вище.
            </p>
          ) : (
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {categories.map((cat, idx) => {
                const count = countByCategoryId[cat.id] ?? 0;
                const isEditing = editingId === cat.id;
                const isConfirmingDelete = confirmDeleteId === cat.id;

                return (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-2.5 py-2"
                  >
                    {isEditing ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <Input
                          value={editingDraft}
                          onChange={(e) => setEditingDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleRename(cat.id);
                            } else if (e.key === "Escape") {
                              setEditingId(null);
                            }
                          }}
                          className="h-7 text-sm"
                          autoFocus
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="default"
                          className="h-7 w-7 shrink-0"
                          disabled={busyKey !== null}
                          onClick={() => void handleRename(cat.id)}
                          aria-label="Зберегти назву"
                        >
                          {busyKey === `rename-${cat.id}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 shrink-0"
                          onClick={() => setEditingId(null)}
                          aria-label="Скасувати редагування"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-medium text-foreground">
                            {cat.name}
                          </span>
                          <Badge
                            variant="secondary"
                            className="h-5 shrink-0 px-1.5 text-[11px] tabular-nums"
                          >
                            {count}
                          </Badge>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/5 px-1.5 py-0.5">
                              <span className="text-[11px] font-medium text-destructive">
                                Видалити?
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                className="h-6 px-2 text-xs"
                                disabled={busyKey !== null}
                                onClick={() => void handleDelete(cat.id)}
                              >
                                {busyKey === `delete-${cat.id}` ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  "Так"
                                )}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-6 px-1.5 text-xs"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Ні
                              </Button>
                            </div>
                          ) : (
                            <>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                disabled={idx === 0 || busyKey !== null}
                                onClick={() => void handleMove(cat.id, "up")}
                                aria-label="Підняти вище"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                disabled={
                                  idx === categories.length - 1 ||
                                  busyKey !== null
                                }
                                onClick={() => void handleMove(cat.id, "down")}
                                aria-label="Опустити нижче"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                disabled={busyKey !== null}
                                onClick={() => {
                                  setEditingId(cat.id);
                                  setEditingDraft(cat.name);
                                  setConfirmDeleteId(null);
                                }}
                                aria-label="Перейменувати категорію"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                disabled={busyKey !== null}
                                onClick={() => setConfirmDeleteId(cat.id)}
                                aria-label="Видалити категорію"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
