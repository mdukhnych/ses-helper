"use client";

import * as React from "react";
import {
  Briefcase,
  Check,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { PositionItem } from "@ses-helper/shared";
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
import { Separator } from "@/components/ui/separator";
import {
  createPositionAction,
  deletePositionAction,
  updatePositionAction,
  type AdminActionState,
} from "./actions";

const INITIAL_STATE: AdminActionState = { status: "idle", message: null };

interface ManagePositionsDialogProps {
  positions: PositionItem[];
  employeeCountByPositionId: Record<string, number>;
}

interface PositionRowProps {
  position: PositionItem;
  employeeCount: number;
  onFeedback: (state: AdminActionState) => void;
}

function PositionRow({
  position,
  employeeCount,
  onFeedback,
}: PositionRowProps) {
  const [isEditing, setIsEditing] = React.useState(false);
  const [draftName, setDraftName] = React.useState(position.name);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const [, updateAction, isUpdating] = React.useActionState(
    async (prevState: AdminActionState, formData: FormData) => {
      const result = await updatePositionAction(prevState, formData);
      onFeedback(result);
      if (result.status === "success") {
        setIsEditing(false);
      }
      return result;
    },
    INITIAL_STATE
  );

  const [, deleteAction, isDeleting] = React.useActionState(
    async (prevState: AdminActionState, formData: FormData) => {
      const result = await deletePositionAction(prevState, formData);
      onFeedback(result);
      if (result.status === "success") {
        setConfirmDelete(false);
      }
      return result;
    },
    INITIAL_STATE
  );

  if (isEditing) {
    return (
      <form
        action={updateAction}
        className="flex items-center gap-2 px-3 py-2"
      >
        <input type="hidden" name="positionId" value={position.id} />
        <Input
          name="name"
          type="text"
          maxLength={80}
          value={draftName}
          onChange={(event) => setDraftName(event.target.value)}
          disabled={isUpdating}
          autoFocus
          required
          className="h-8 flex-1 text-sm"
        />
        <Button
          type="submit"
          size="icon"
          variant="default"
          className="h-8 w-8 shrink-0"
          disabled={
            isUpdating ||
            !draftName.trim() ||
            draftName.trim() === position.name
          }
          aria-label="Зберегти назву посади"
        >
          {isUpdating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Check className="h-3.5 w-3.5" />
          )}
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="h-8 w-8 shrink-0"
          disabled={isUpdating}
          onClick={() => {
            setDraftName(position.name);
            setIsEditing(false);
          }}
          aria-label="Скасувати редагування"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate text-sm font-medium">{position.name}</span>
        <Badge variant="outline" className="shrink-0">
          Працівників: {employeeCount}
        </Badge>
      </div>

      {confirmDelete ? (
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground">
            {employeeCount > 0
              ? "Зняти у працівників і видалити?"
              : "Видалити?"}
          </span>
          <form action={deleteAction}>
            <input type="hidden" name="positionId" value={position.id} />
            <Button
              type="submit"
              size="sm"
              variant="destructive"
              className="h-7 px-2 text-xs"
              disabled={isDeleting}
            >
              {isDeleting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                "Так"
              )}
            </Button>
          </form>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={isDeleting}
            onClick={() => setConfirmDelete(false)}
          >
            Ні
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={() => {
              setDraftName(position.name);
              setIsEditing(true);
            }}
            aria-label={`Перейменувати посаду ${position.name}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-muted-foreground hover:text-destructive"
            onClick={() => setConfirmDelete(true)}
            aria-label={`Видалити посаду ${position.name}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}

export function ManagePositionsDialog({
  positions,
  employeeCountByPositionId,
}: ManagePositionsDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [formKey, setFormKey] = React.useState(0);
  const [feedback, setFeedback] = React.useState<AdminActionState | null>(null);

  const [, createAction, isCreating] = React.useActionState(
    async (prevState: AdminActionState, formData: FormData) => {
      const result = await createPositionAction(prevState, formData);
      setFeedback(result);
      if (result.status === "success") {
        setFormKey((prev) => prev + 1);
      }
      return result;
    },
    INITIAL_STATE
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          setFeedback(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Briefcase className="h-4 w-4" />
          <span>Посади ({positions.length})</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Довідник посад</DialogTitle>
          <DialogDescription>
            Створюйте, перейменовуйте або видаляйте посади, які призначаються
            працівникам та адміністраторам.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {feedback && feedback.status !== "idle" && feedback.message ? (
            <Alert
              variant={feedback.status === "error" ? "destructive" : "muted"}
            >
              <AlertDescription>{feedback.message}</AlertDescription>
            </Alert>
          ) : null}

          <form
            key={formKey}
            action={createAction}
            className="flex items-center gap-2"
          >
            <Input
              name="name"
              type="text"
              maxLength={80}
              placeholder="Назва нової посади (напр. Старший продавець)"
              disabled={isCreating}
              required
              className="flex-1"
            />
            <Button type="submit" size="sm" disabled={isCreating}>
              {isCreating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>Додати</span>
            </Button>
          </form>

          <Separator />

          {positions.length === 0 ? (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              Посад поки немає. Додайте першу посаду вище.
            </p>
          ) : (
            <div className="max-h-72 divide-y overflow-y-auto rounded-lg border">
              {positions.map((position) => (
                <PositionRow
                  key={position.id}
                  position={position}
                  employeeCount={employeeCountByPositionId[position.id] ?? 0}
                  onFeedback={setFeedback}
                />
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
