"use client";

import * as React from "react";
import { Eye, EyeOff, Loader2, Pencil, RotateCcw, Save } from "lucide-react";
import {
  MAX_NAV_LABEL_LENGTH,
  type NavigationCustomization,
  type NavigationItemOverride,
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
import {
  getEditableKnowledgeBaseEntries,
  type EditableNavEntry,
} from "@/config/navigation";
import {
  saveNavigationCustomizationAction,
  type NavigationActionState,
} from "@/app/(app)/navigation-actions";
import { cn } from "@/lib/utils";

const INITIAL_STATE: NavigationActionState = { status: "idle", message: null };

interface DraftEntryState {
  title: string;
  hidden: boolean;
}

function buildInitialDraft(
  entries: EditableNavEntry[],
  customization: NavigationCustomization
): Record<string, DraftEntryState> {
  const draft: Record<string, DraftEntryState> = {};

  for (const entry of entries) {
    const parentOverride = customization.items[entry.id];
    draft[entry.id] = {
      title: parentOverride?.title ?? entry.defaultTitle,
      hidden: parentOverride?.hidden === true,
    };

    for (const sub of entry.subItems) {
      const subOverride = customization.items[sub.id];
      draft[sub.id] = {
        title: subOverride?.title ?? sub.defaultTitle,
        hidden: subOverride?.hidden === true,
      };
    }
  }

  return draft;
}

function buildDefaultDraft(
  entries: EditableNavEntry[]
): Record<string, DraftEntryState> {
  const draft: Record<string, DraftEntryState> = {};

  for (const entry of entries) {
    draft[entry.id] = {
      title: entry.defaultTitle,
      hidden: false,
    };
    for (const sub of entry.subItems) {
      draft[sub.id] = {
        title: sub.defaultTitle,
        hidden: false,
      };
    }
  }

  return draft;
}

function ManageNavigationFormBody({
  entries,
  customization,
  onPendingChange,
  onCancel,
  onSaved,
}: {
  entries: EditableNavEntry[];
  customization: NavigationCustomization;
  onPendingChange: (pending: boolean) => void;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = React.useState<Record<string, DraftEntryState>>(
    () => buildInitialDraft(entries, customization)
  );

  const [state, formAction, isPending] = React.useActionState(
    async (prevState: NavigationActionState, formData: FormData) => {
      onPendingChange(true);
      try {
        const result = await saveNavigationCustomizationAction(
          prevState,
          formData
        );
        if (result.status === "success") {
          onSaved();
        }
        return result;
      } finally {
        onPendingChange(false);
      }
    },
    INITIAL_STATE
  );

  const serializedPayload = React.useMemo(() => {
    const items: Record<string, NavigationItemOverride> = {};
    for (const [id, entry] of Object.entries(draft)) {
      items[id] = {
        title: entry.title,
        hidden: entry.hidden,
      };
    }
    return JSON.stringify({ items });
  }, [draft]);

  const handleTitleChange = (id: string, nextTitle: string) => {
    setDraft((prev) => ({
      ...prev,
      [id]: {
        title: nextTitle,
        hidden: prev[id]?.hidden ?? false,
      },
    }));
  };

  const handleToggleHidden = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      [id]: {
        title: prev[id]?.title ?? "",
        hidden: !(prev[id]?.hidden ?? false),
      },
    }));
  };

  const handleResetDefaults = () => {
    setDraft(buildDefaultDraft(entries));
  };

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="payload" value={serializedPayload} />

      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-3">
        {entries.map((entry) => {
          const parentState = draft[entry.id] ?? {
            title: entry.defaultTitle,
            hidden: false,
          };

          return (
            <div
              key={entry.id}
              className="rounded-lg border border-border bg-muted/25 p-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Розділ
                  </span>
                  {parentState.hidden ? (
                    <Badge
                      variant="outline"
                      className="h-5 px-1.5 text-[10px] text-muted-foreground"
                    >
                      Приховано від користувачів
                    </Badge>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <Input
                    type="text"
                    maxLength={MAX_NAV_LABEL_LENGTH}
                    disabled={isPending}
                    value={parentState.title}
                    onChange={(event) =>
                      handleTitleChange(entry.id, event.target.value)
                    }
                    placeholder={entry.defaultTitle}
                    aria-label={`Назва розділу «${entry.defaultTitle}»`}
                    className={cn(
                      "h-8 bg-card text-sm font-medium",
                      parentState.hidden && "opacity-70"
                    )}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => handleToggleHidden(entry.id)}
                    title={
                      parentState.hidden
                        ? "Показати розділ користувачам"
                        : "Приховати весь розділ від користувачів"
                    }
                    className={cn(
                      "h-8 shrink-0 gap-1.5 bg-card px-2.5 text-xs",
                      parentState.hidden &&
                        "border-dashed text-muted-foreground"
                    )}
                  >
                    {parentState.hidden ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Приховано</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Видимий</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {entry.subItems.length > 0 ? (
                <div className="mt-3 space-y-2 border-l-2 border-border pl-3">
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Підпункти
                  </span>

                  {entry.subItems.map((sub) => {
                    const subState = draft[sub.id] ?? {
                      title: sub.defaultTitle,
                      hidden: false,
                    };
                    const effectivelyHidden =
                      parentState.hidden || subState.hidden;

                    return (
                      <div key={sub.id} className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Input
                            type="text"
                            maxLength={MAX_NAV_LABEL_LENGTH}
                            disabled={isPending}
                            value={subState.title}
                            onChange={(event) =>
                              handleTitleChange(sub.id, event.target.value)
                            }
                            placeholder={sub.defaultTitle}
                            aria-label={`Назва підпункту «${sub.defaultTitle}»`}
                            className={cn(
                              "h-8 bg-card text-sm",
                              effectivelyHidden && "opacity-70"
                            )}
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isPending || parentState.hidden}
                            onClick={() => handleToggleHidden(sub.id)}
                            title={
                              parentState.hidden
                                ? "Приховано разом із батьківським розділом"
                                : subState.hidden
                                  ? "Показати підпункт користувачам"
                                  : "Приховати підпункт від користувачів"
                            }
                            className={cn(
                              "h-8 shrink-0 gap-1.5 bg-card px-2.5 text-xs",
                              effectivelyHidden &&
                                "border-dashed text-muted-foreground"
                            )}
                          >
                            {effectivelyHidden ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">
                                  Приховано
                                </span>
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">
                                  Видимий
                                </span>
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">
        Змінені назви автоматично оновляться у сайдбарі, хлібних крихтах,
        швидкому пошуку та заголовках сторінок. Приховані розділи бачить лише
        адміністратор; для решти ролей прямий перехід за посиланням теж
        закритий. Якщо залишити поле порожнім, повернеться стандартна назва.
      </p>

      <DialogFooter className="flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isPending}
          onClick={handleResetDefaults}
          className="text-muted-foreground"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Скинути за замовчуванням</span>
        </Button>

        <div className="flex flex-col-reverse gap-2 sm:flex-row">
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
                <Save className="h-4 w-4" />
                <span>Зберегти</span>
              </>
            )}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}

interface ManageNavigationDialogProps {
  customization: NavigationCustomization;
}

export function ManageNavigationDialog({
  customization,
}: ManageNavigationDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [isPending, setIsPending] = React.useState(false);
  const [sessionId, setSessionId] = React.useState(0);
  const entries = React.useMemo(() => getEditableKnowledgeBaseEntries(), []);

  if (entries.length === 0) {
    return null;
  }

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
        <button
          type="button"
          aria-label="Налаштувати розділи бази знань"
          title="Перейменувати або приховати розділи"
          className="flex size-5 shrink-0 items-center justify-center rounded-md text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:hidden"
        >
          <Pencil className="size-3.5" />
        </button>
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Налаштування розділів «Бази знань»</DialogTitle>
          <DialogDescription>
            Перейменовуйте пункти меню або тимчасово приховуйте сторінки від
            працівників та магазинів.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <ManageNavigationFormBody
            key={sessionId}
            entries={entries}
            customization={customization}
            onPendingChange={setIsPending}
            onCancel={() => setOpen(false)}
            onSaved={() => setOpen(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
