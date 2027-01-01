"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Megaphone } from "lucide-react";
import {
  DASHBOARD_ANNOUNCEMENT_PRIORITY_LABELS,
  type DashboardAnnouncement,
  type DashboardAnnouncementPriority,
  type DashboardAnnouncementScope,
  type UserRole,
} from "@ses-helper/shared";
import { saveDashboardAnnouncementAction } from "@/app/(app)/dashboard-actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";

interface AnnouncementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userRole: UserRole;
  ownStoreId: string | null;
  ownStoreName: string | null;
  stores: Array<{ id: string; storeName: string }>;
  editing: DashboardAnnouncement | null;
  defaultScope?: DashboardAnnouncementScope;
  defaultStoreId?: string | null;
}

export function AnnouncementDialog({
  open,
  onOpenChange,
  userRole,
  ownStoreId,
  ownStoreName,
  stores,
  editing,
  defaultScope = "network",
  defaultStoreId = null,
}: AnnouncementDialogProps) {
  const router = useRouter();
  const isAdmin = userRole === "admin";

  const initialScope: DashboardAnnouncementScope = isAdmin
    ? (editing?.scope ?? defaultScope)
    : "store";
  const initialStoreId = isAdmin
    ? (editing?.storeId ??
        (initialScope === "store"
          ? (defaultStoreId ?? ownStoreId ?? stores[0]?.id ?? "")
          : ""))
    : (ownStoreId ?? "");

  const [scope, setScope] = React.useState<DashboardAnnouncementScope>(initialScope);
  const [storeId, setStoreId] = React.useState<string>(initialStoreId);
  const [title, setTitle] = React.useState<string>(editing?.title ?? "");
  const [body, setBody] = React.useState<string>(editing?.body ?? "");
  const [priority, setPriority] = React.useState<DashboardAnnouncementPriority>(
    editing?.priority ?? "normal"
  );
  const [startsAt, setStartsAt] = React.useState<string>(editing?.startsAt ?? "");
  const [endsAt, setEndsAt] = React.useState<string>(editing?.endsAt ?? "");
  const [isPinned, setIsPinned] = React.useState<boolean>(
    editing?.isPinned ?? false
  );
  const [isActive, setIsActive] = React.useState<boolean>(
    editing?.isActive ?? true
  );
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await saveDashboardAnnouncementAction({
        id: editing?.id,
        scope: isAdmin ? scope : "store",
        storeId:
          (isAdmin ? scope : "store") === "store"
            ? isAdmin
              ? storeId || null
              : ownStoreId
            : null,
        title,
        body,
        priority,
        startsAt: startsAt.trim() || null,
        endsAt: endsAt.trim() || null,
        isPinned,
        isActive,
      });

      if (!result.success) {
        setError(result.error ?? "Не вдалося зберегти оголошення.");
        return;
      }

      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-muted-foreground" />
            <span>
              {editing ? "Редагувати «Фокус дня»" : "Новий «Фокус дня»"}
            </span>
          </DialogTitle>
          <DialogDescription>
            {isAdmin
              ? "Короткий акцент або оголошення на головному екрані для всієї мережі чи обраного магазину."
              : `Оголошення відобразиться на головному екрані для команди магазину${ownStoreName ? ` «${ownStoreName}»` : ""}.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          {isAdmin ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Область показу</Label>
                <AppSelect
                  value={scope}
                  onValueChange={(next) => {
                    const nextScope =
                      next === "store" ? "store" : "network";
                    setScope(nextScope);
                    if (nextScope === "store" && !storeId) {
                      setStoreId(ownStoreId ?? stores[0]?.id ?? "");
                    }
                  }}
                  options={[
                    { value: "network", label: "Уся мережа" },
                    { value: "store", label: "Конкретний магазин" },
                  ]}
                  className="w-full"
                />
              </div>

              {scope === "store" ? (
                <div className="space-y-1.5">
                  <Label>Магазин</Label>
                  <AppSelect
                    value={storeId}
                    onValueChange={setStoreId}
                    placeholder="Оберіть магазин"
                    options={stores.map((s) => ({
                      value: s.id,
                      label: s.storeName,
                    }))}
                    className="w-full"
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="announcement-title">Заголовок *</Label>
            <Input
              id="announcement-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Напр.: Фокус сьогодні — послуги та серія S26"
              maxLength={160}
              required
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="announcement-body">Деталі (необовʼязково)</Label>
            <textarea
              id="announcement-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Коротке пояснення або нагадування для команди..."
              maxLength={2000}
              rows={3}
              className="flex min-h-[76px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Важливість</Label>
              <div className="grid grid-cols-2 gap-1.5 rounded-md border bg-muted/40 p-1">
                {(["normal", "important"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setPriority(option)}
                    className={cn(
                      "rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors",
                      priority === option
                        ? option === "important"
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 shadow-xs"
                          : "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {DASHBOARD_ANNOUNCEMENT_PRIORITY_LABELS[option]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-end gap-2 pb-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-input accent-primary"
                />
                <span>Закріпити зверху</span>
              </label>

              {editing ? (
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-input accent-primary"
                  />
                  <span>Показувати на головній</span>
                </label>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="announcement-starts-at">Діє з (необовʼязково)</Label>
              <Input
                id="announcement-starts-at"
                type="date"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="announcement-ends-at">Діє до (необовʼязково)</Label>
              <Input
                id="announcement-ends-at"
                type="date"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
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
              ) : editing ? (
                "Зберегти зміни"
              ) : (
                "Опублікувати"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
