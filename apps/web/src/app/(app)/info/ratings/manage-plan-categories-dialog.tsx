"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  PieChart,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  getActivePlanRootCategories,
  type RatingPlanCategory,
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
import {
  createPlanCategoryAction,
  deletePlanCategoryAction,
  movePlanCategoryAction,
  updatePlanCategoryAction,
  type RatingsActionState,
} from "./actions";

interface ManagePlanCategoriesDialogProps {
  categories: RatingPlanCategory[];
  trigger?: React.ReactNode;
  onFeedback: (state: RatingsActionState) => void;
}

export function ManagePlanCategoriesDialog({
  categories,
  trigger,
  onFeedback,
}: ManagePlanCategoriesDialogProps) {
  const [open, setOpen] = React.useState(false);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingName, setEditingName] = React.useState("");
  const [editingParentId, setEditingParentId] = React.useState<string>("root");

  const [newName, setNewName] = React.useState("");
  const [newParentId, setNewParentId] = React.useState<string>("root");

  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setEditingId(null);
      setEditingParentId("root");
      setConfirmDeleteId(null);
      setErrorMessage(null);
      setNewName("");
      setNewParentId("root");
    }
  };

  // Планові (кореневі) категорії — для вибору батька підкатегорій
  const activeRootCategories = React.useMemo(
    () => getActivePlanRootCategories(categories),
    [categories]
  );

  const activeTotalCount = React.useMemo(
    () => categories.filter((c) => c.isActive).length,
    [categories]
  );

  const categoryNameById = React.useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const childrenCountById = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const c of categories) {
      if (c.parentCategoryId) {
        map.set(c.parentCategoryId, (map.get(c.parentCategoryId) ?? 0) + 1);
      }
    }
    return map;
  }, [categories]);

  const rootParentOptions = React.useMemo(
    () => [
      { value: "root", label: "Окрема категорія плану (власна частка %)" },
      ...activeRootCategories.map((c) => ({
        value: c.id,
        label: `У складі плану: ${c.name} (окремий % ЗП)`,
      })),
    ],
    [activeRootCategories]
  );

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    if (!newName.trim()) {
      setErrorMessage("Вкажіть назву нової категорії.");
      return;
    }
    setBusyKey("create");
    try {
      const res = await createPlanCategoryAction({
        name: newName,
        defaultSharePercent: 0,
        parentCategoryId: newParentId === "root" ? null : newParentId,
        isActive: true,
      });
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      setNewName("");
      setNewParentId("root");
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveRename = async (cat: RatingPlanCategory) => {
    setErrorMessage(null);
    setBusyKey(`edit:${cat.id}`);
    try {
      const nextParentId =
        editingParentId === "root" ? null : editingParentId;
      const res = await updatePlanCategoryAction({
        id: cat.id,
        name: editingName,
        defaultSharePercent: nextParentId ? 0 : cat.defaultSharePercent,
        parentCategoryId: nextParentId,
        isActive: cat.isActive,
      });
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      setEditingId(null);
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleActive = async (cat: RatingPlanCategory) => {
    setErrorMessage(null);
    setBusyKey(`toggle:${cat.id}`);
    try {
      const res = await updatePlanCategoryAction({
        id: cat.id,
        name: cat.name,
        defaultSharePercent: cat.defaultSharePercent,
        parentCategoryId: cat.parentCategoryId,
        isActive: !cat.isActive,
      });
      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }
      onFeedback(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleMove = async (id: string, dir: "up" | "down") => {
    setErrorMessage(null);
    setBusyKey(`move:${id}`);
    try {
      const res = await movePlanCategoryAction(id, dir);
      if (res.status === "error") setErrorMessage(res.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMessage(null);
    setBusyKey(`del:${id}`);
    try {
      const res = await deletePlanCategoryAction(id);
      if (res.status === "error") {
        setErrorMessage(res.message);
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
        {trigger ?? (
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <PieChart className="h-3.5 w-3.5" />
            <span>Категорії плану</span>
            <Badge variant="secondary" className="ml-0.5 h-4 px-1 text-[10px]">
              {activeTotalCount}
            </Badge>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <PieChart className="h-4 w-4 text-primary" />
            <span>Категорії плану та оплати</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Довідник категорій для розрахунку плану й ЗП. Помісячні частки (%)
            та суми плану задаються в одному вікні{" "}
            <strong className="text-foreground">«План і частки»</strong>, а
            відсотки оплати (ДЗП) — у{" "}
            <strong className="text-foreground">«Налаштуваннях ЗП»</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {errorMessage}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="rounded-xl border border-border/80 bg-muted/20 px-3.5 py-2.5 text-xs text-muted-foreground">
            <strong className="text-foreground">Окрема категорія плану</strong>{" "}
            має власну частку (%) у плані місяця.{" "}
            <strong className="text-foreground">Підкатегорія оплати</strong>{" "}
            (напр. «Смартфони преміум» у складі «Основного товару») вводиться
            окремо для іншого % ЗП, а її продажі автоматично сумуються у
            виконання плану батьківської категорії.
          </div>

          {/* Список категорій */}
          <div className="space-y-2">
            {categories.map((cat, idx) => {
              const isEditing = editingId === cat.id;
              const isConfirmDel = confirmDeleteId === cat.id;
              const parentName = cat.parentCategoryId
                ? categoryNameById.get(cat.parentCategoryId)
                : null;
              const hasChildren = (childrenCountById.get(cat.id) ?? 0) > 0;
              const editParentOptions = [
                {
                  value: "root",
                  label: "Окрема категорія плану",
                },
                ...activeRootCategories
                  .filter((c) => c.id !== cat.id)
                  .map((c) => ({
                    value: c.id,
                    label: `У складі плану: ${c.name}`,
                  })),
              ];

              return (
                <div
                  key={cat.id}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2",
                    !cat.isActive && "opacity-60"
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <div className="flex flex-col">
                      <button
                        type="button"
                        disabled={idx === 0 || busyKey !== null}
                        onClick={() => void handleMove(cat.id, "up")}
                        aria-label="Вгору"
                        className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={
                          idx === categories.length - 1 || busyKey !== null
                        }
                        onClick={() => void handleMove(cat.id, "down")}
                        aria-label="Вниз"
                        className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>

                    {isEditing ? (
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center">
                        <Input
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          className="h-7 min-w-[140px] flex-1 text-xs"
                          maxLength={80}
                          autoFocus
                        />
                        {!hasChildren ? (
                          <AppSelect
                            ariaLabel={`Участь у плані для ${cat.name}`}
                            size="sm"
                            value={editingParentId}
                            onValueChange={setEditingParentId}
                            className="h-7 w-full text-[11px] sm:w-52"
                            options={editParentOptions}
                          />
                        ) : null}
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            disabled={busyKey !== null}
                            onClick={() => void handleSaveRename(cat)}
                          >
                            Ок
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => setEditingId(null)}
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-foreground">
                            {cat.name}
                          </span>
                          {parentName ? (
                            <Badge
                              variant="outline"
                              className="h-4 border-sky-500/35 bg-sky-500/10 px-1.5 text-[10px] font-medium text-sky-700 dark:text-sky-300"
                            >
                              У плані: {parentName} · окремий % ЗП
                            </Badge>
                          ) : (
                            <Badge
                              variant="secondary"
                              className="h-4 px-1.5 text-[10px] font-normal"
                            >
                              Категорія плану
                            </Badge>
                          )}
                          {!cat.isActive ? (
                            <Badge
                              variant="outline"
                              className="h-4 px-1 text-[10px]"
                            >
                              Прихована
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {isConfirmDel ? (
                      <div className="inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/5 px-1.5 py-0.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          className="h-6 px-2 text-[11px]"
                          disabled={busyKey !== null}
                          onClick={() => void handleDelete(cat.id)}
                        >
                          Видалити
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 px-1.5 text-[11px]"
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
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setEditingId(cat.id);
                            setEditingName(cat.name);
                            setEditingParentId(cat.parentCategoryId ?? "root");
                          }}
                          title="Редагувати назву та участь у плані"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          disabled={busyKey !== null}
                          onClick={() => void handleToggleActive(cat)}
                          title={cat.isActive ? "Приховати" : "Активувати"}
                        >
                          {cat.isActive ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => setConfirmDeleteId(cat.id)}
                          title="Видалити категорію"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Додати нову категорію */}
          <form
            onSubmit={handleCreate}
            className="space-y-2.5 rounded-xl border border-dashed border-border bg-muted/20 p-3"
          >
            <p className="text-xs font-semibold text-foreground">
              Додати нову категорію або підкатегорію оплати
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="new-plan-cat-name" className="text-[11px]">
                  Назва категорії
                </Label>
                <Input
                  id="new-plan-cat-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Напр.: Смартфони преміум"
                  className="h-8 text-xs"
                  maxLength={80}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Участь у плані</Label>
                <AppSelect
                  ariaLabel="Участь нової категорії у плані"
                  size="sm"
                  value={newParentId}
                  onValueChange={setNewParentId}
                  className="h-8 w-full text-xs"
                  options={rootParentOptions}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                className="h-8 gap-1 text-xs"
                disabled={busyKey !== null}
              >
                {busyKey === "create" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Додати</span>
              </Button>
            </div>
          </form>
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-5 py-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpen(false)}
          >
            Закрити
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
