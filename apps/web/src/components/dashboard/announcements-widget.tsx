"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  Globe,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  Store,
  Trash2,
} from "lucide-react";
import {
  formatPromoPeriod,
  getAnnouncementStatus,
  type DashboardAnnouncement,
  type DashboardAnnouncementScope,
  type UserRole,
} from "@ses-helper/shared";
import { deleteDashboardAnnouncementAction } from "@/app/(app)/dashboard-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AnnouncementDialog } from "./announcement-dialog";

export interface AnnouncementsWidgetHandle {
  openCreate: () => void;
}

interface AnnouncementsWidgetProps {
  announcements: DashboardAnnouncement[];
  todayIso: string;
  userRole: UserRole;
  ownStoreId: string | null;
  ownStoreName: string | null;
  stores: Array<{ id: string; storeName: string }>;
  canManage: boolean;
  /** Для адміна на вкладці «Мій магазин» показуємо мережеві + лише цього магазину. */
  filterStoreId?: string | null;
  defaultScope?: DashboardAnnouncementScope;
  widgetRef?: React.Ref<AnnouncementsWidgetHandle>;
}

const STATUS_BADGE_LABELS: Record<string, string> = {
  upcoming: "Заплановано",
  ended: "Завершено",
  inactive: "Приховано",
};

export function AnnouncementsWidget({
  announcements,
  todayIso,
  userRole,
  ownStoreId,
  ownStoreName,
  stores,
  canManage,
  filterStoreId = null,
  defaultScope = "network",
  widgetRef,
}: AnnouncementsWidgetProps) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [dialogKey, setDialogKey] = React.useState(0);
  const [editing, setEditing] = React.useState<DashboardAnnouncement | null>(
    null
  );
  const [showInactive, setShowInactive] = React.useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const openCreate = React.useCallback(() => {
    setEditing(null);
    setDialogKey((k) => k + 1);
    setDialogOpen(true);
  }, []);

  React.useImperativeHandle(
    widgetRef,
    () => ({
      openCreate,
    }),
    [openCreate]
  );

  const filtered = React.useMemo(() => {
    if (!filterStoreId) {
      return announcements;
    }
    return announcements.filter(
      (a) => a.scope === "network" || a.storeId === filterStoreId
    );
  }, [announcements, filterStoreId]);

  const activeItems = React.useMemo(
    () =>
      filtered.filter((a) => getAnnouncementStatus(a, todayIso) === "active"),
    [filtered, todayIso]
  );

  const inactiveItems = React.useMemo(
    () =>
      filtered.filter((a) => getAnnouncementStatus(a, todayIso) !== "active"),
    [filtered, todayIso]
  );

  const canEditItem = (item: DashboardAnnouncement): boolean => {
    if (userRole === "admin") return true;
    if (userRole === "store") {
      return item.scope === "store" && item.storeId === ownStoreId;
    }
    return false;
  };

  const openEdit = (item: DashboardAnnouncement) => {
    setEditing(item);
    setDialogKey((k) => k + 1);
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await deleteDashboardAnnouncementAction(id);
      if (res.success) {
        setConfirmDeleteId(null);
        router.refresh();
      }
    } finally {
      setDeletingId(null);
    }
  };

  // Для працівника не показуємо порожній блок, якщо немає активних оголошень
  if (!canManage && activeItems.length === 0) {
    return null;
  }

  const displayedItems = showInactive
    ? [...activeItems, ...inactiveItems]
    : activeItems;

  return (
    <>
      {displayedItems.length > 0 || (canManage && inactiveItems.length > 0) ? (
        <section className="space-y-2.5 animate-card-enter">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold tracking-tight">
                Фокус дня та оголошення
              </h2>
              {activeItems.length > 0 ? (
                <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                  {activeItems.length}
                </Badge>
              ) : null}
            </div>

            {canManage ? (
              <div className="flex items-center gap-1.5">
                {inactiveItems.length > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-muted-foreground"
                    onClick={() => setShowInactive((prev) => !prev)}
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>
                      {showInactive
                        ? "Сховати неактивні"
                        : `Неактивні (${inactiveItems.length})`}
                    </span>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-xs"
                  onClick={openCreate}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Додати</span>
                </Button>
              </div>
            ) : null}
          </div>

          {displayedItems.length > 0 ? (
            <div className="grid gap-2.5 md:grid-cols-2">
              {displayedItems.map((item) => {
                const status = getAnnouncementStatus(item, todayIso);
                const isImportant = item.priority === "important";
                const editable = canEditItem(item);
                const periodLabel =
                  item.startsAt || item.endsAt
                    ? formatPromoPeriod(item.startsAt, item.endsAt)
                    : null;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-xl border px-3.5 py-3 transition-colors",
                      status !== "active"
                        ? "border-dashed bg-muted/30 opacity-75"
                        : isImportant
                          ? "border-amber-500/40 bg-amber-500/[0.06] dark:border-amber-400/35 dark:bg-amber-400/[0.07]"
                          : "bg-card"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.isPinned ? (
                            <Pin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          ) : null}
                          {isImportant ? (
                            <Badge
                              variant="outline"
                              className="h-5 gap-1 border-amber-500/40 bg-amber-500/15 px-1.5 text-[10px] text-amber-700 dark:text-amber-300"
                            >
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Важливо
                            </Badge>
                          ) : null}
                          <Badge
                            variant="outline"
                            className="h-5 gap-1 px-1.5 text-[10px] font-normal text-muted-foreground"
                          >
                            {item.scope === "network" ? (
                              <>
                                <Globe className="h-2.5 w-2.5" />
                                Мережа
                              </>
                            ) : (
                              <>
                                <Store className="h-2.5 w-2.5" />
                                {item.storeName || "Магазин"}
                              </>
                            )}
                          </Badge>
                          {periodLabel ? (
                            <span className="text-[11px] text-muted-foreground">
                              {periodLabel}
                            </span>
                          ) : null}
                          {status !== "active" ? (
                            <Badge
                              variant="secondary"
                              className="h-5 px-1.5 text-[10px]"
                            >
                              {STATUS_BADGE_LABELS[status] ?? status}
                            </Badge>
                          ) : null}
                        </div>

                        <p className="text-sm font-medium leading-snug text-foreground">
                          {item.title}
                        </p>
                        {item.body ? (
                          <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                            {item.body}
                          </p>
                        ) : null}
                      </div>

                      {editable ? (
                        <div className="flex shrink-0 items-center gap-1">
                          {confirmDeleteId === item.id ? (
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                className="h-6 px-2 text-[11px]"
                                disabled={deletingId === item.id}
                                onClick={() => handleDelete(item.id)}
                              >
                                Так
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-[11px]"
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
                                title="Редагувати"
                                onClick={() => openEdit(item)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                title="Видалити"
                                onClick={() => setConfirmDeleteId(item.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      ) : null}

      {canManage ? (
        <AnnouncementDialog
          key={dialogKey}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          userRole={userRole}
          ownStoreId={ownStoreId}
          ownStoreName={ownStoreName}
          stores={stores}
          editing={editing}
          defaultScope={defaultScope}
          defaultStoreId={filterStoreId ?? ownStoreId}
        />
      ) : null}
    </>
  );
}
