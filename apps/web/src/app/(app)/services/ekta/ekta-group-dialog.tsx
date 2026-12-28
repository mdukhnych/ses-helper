"use client";

import * as React from "react";
import { Loader2, Pencil, Plus, Save } from "lucide-react";
import type { EktaServiceGroup } from "@ses-helper/shared";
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
  createEktaGroupAction,
  updateEktaGroupAction,
  type EktaActionState,
} from "./actions";

const INITIAL_STATE: EktaActionState = { status: "idle", message: null };

interface EktaGroupDialogProps {
  mode: "create" | "edit";
  group?: EktaServiceGroup;
  triggerLabel?: string;
  onSuccess?: (message: string) => void;
}

function EktaGroupFormBody({
  mode,
  group,
  onPendingChange,
  onCancel,
  onSuccess,
}: {
  mode: "create" | "edit";
  group?: EktaServiceGroup;
  onPendingChange: (pending: boolean) => void;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [name, setName] = React.useState(group?.name ?? "");
  const [isActive, setIsActive] = React.useState(group?.isActive ?? true);

  const actionFn =
    mode === "create" ? createEktaGroupAction : updateEktaGroupAction;

  const [state, formAction, isPending] = React.useActionState(
    async (prevState: EktaActionState, formData: FormData) => {
      onPendingChange(true);
      try {
        const result = await actionFn(prevState, formData);
        if (result.status === "success") {
          onSuccess(
            result.message ??
              (mode === "create" ? "Групу додано." : "Групу оновлено.")
          );
        }
        return result;
      } finally {
        onPendingChange(false);
      }
    },
    INITIAL_STATE
  );

  return (
    <form action={formAction} className="space-y-4">
      {mode === "edit" && group ? (
        <input type="hidden" name="id" value={group.id} />
      ) : null}
      <input type="hidden" name="isActive" value={isActive ? "true" : "false"} />

      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="ekta-group-name">Назва групи *</Label>
        <Input
          id="ekta-group-name"
          name="name"
          type="text"
          required
          maxLength={120}
          disabled={isPending}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Напр. Встановлення TV"
          autoFocus
        />
      </div>

      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm">
        <input
          type="checkbox"
          checked={isActive}
          disabled={isPending}
          onChange={(event) => setIsActive(event.target.checked)}
          className="h-4 w-4 rounded border-input accent-primary"
        />
        <span>Показувати групу працівникам і магазинам</span>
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
              <span>Створити групу</span>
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

export function EktaGroupDialog({
  mode,
  group,
  triggerLabel,
  onSuccess,
}: EktaGroupDialogProps) {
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
          <Button type="button" size="sm">
            <Plus className="h-3.5 w-3.5" />
            <span>{triggerLabel ?? "Додати групу"}</span>
          </Button>
        ) : (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            aria-label="Редагувати групу"
            title="Редагувати групу"
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? "Нова група сервісів ЕКТА"
              : "Редагувати групу сервісів"}
          </DialogTitle>
          <DialogDescription>
            Група відображається як акордеон на всю ширину екрана з таблицею
            послуг усередині.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <EktaGroupFormBody
            key={sessionId}
            mode={mode}
            group={group}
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
