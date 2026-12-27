"use client";

import * as React from "react";
import { Loader2, Pencil, Save } from "lucide-react";
import {
  USER_ROLES,
  USER_ROLE_LABELS,
  type UserProfile,
  type UserRole,
} from "@ses-helper/shared";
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
import { updateUserProfileAction, type AdminActionState } from "./actions";

const INITIAL_STATE: AdminActionState = { status: "idle", message: null };

interface EditUserDialogProps {
  profile: UserProfile;
  isCurrentUser: boolean;
  stores: Pick<UserProfile, "id" | "fullName" | "email">[];
  adminConfigured: boolean;
  onSuccess: (message: string) => void;
}

interface EditUserFormProps {
  profile: UserProfile;
  isCurrentUser: boolean;
  stores: Pick<UserProfile, "id" | "fullName" | "email">[];
  adminConfigured: boolean;
  onPendingChange: (pending: boolean) => void;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}

function EditUserForm({
  profile,
  isCurrentUser,
  stores,
  adminConfigured,
  onPendingChange,
  onCancel,
  onSuccess,
}: EditUserFormProps) {
  const [fullName, setFullName] = React.useState(profile.fullName ?? "");
  const [email, setEmail] = React.useState(profile.email);
  const [role, setRole] = React.useState<UserRole>(profile.role);
  const [storeId, setStoreId] = React.useState(profile.storeId ?? "");

  const [state, formAction, isPending] = React.useActionState(
    async (prevState: AdminActionState, formData: FormData) => {
      onPendingChange(true);
      try {
        const result = await updateUserProfileAction(prevState, formData);
        if (result.status === "success") {
          onSuccess(result.message ?? "Дані користувача оновлено.");
        }
        return result;
      } finally {
        onPendingChange(false);
      }
    },
    INITIAL_STATE
  );

  const normalizedFullName = fullName.trim() || null;
  const normalizedEmail = email.trim().toLowerCase();
  const initialEmail = profile.email.trim().toLowerCase();
  const normalizedStoreId = role === "seller" ? storeId || null : null;

  const emailChanged = normalizedEmail !== initialEmail;
  const hasChanges =
    normalizedFullName !== (profile.fullName ?? null) ||
    emailChanged ||
    role !== profile.role ||
    normalizedStoreId !== profile.storeId;

  const fullNameInputId = `edit-fullname-${profile.id}`;
  const emailInputId = `edit-email-${profile.id}`;
  const roleSelectId = `edit-role-${profile.id}`;
  const storeSelectId = `edit-store-${profile.id}`;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="userId" value={profile.id} />

      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={fullNameInputId}>Ім&apos;я або назва магазину</Label>
        <Input
          id={fullNameInputId}
          name="fullName"
          type="text"
          maxLength={120}
          placeholder="Напр. Магазин №1 або Олександр"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          disabled={isPending || !adminConfigured}
        />
        <p className="text-xs text-muted-foreground">
          Якщо залишити порожнім, у профілі відображатиметься електронна пошта.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor={emailInputId}>Електронна пошта *</Label>
        <Input
          id={emailInputId}
          name="email"
          type="email"
          placeholder="user@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={isPending || !adminConfigured}
          required
        />
        {emailChanged ? (
          <p className="rounded-md border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            Нова пошта застосується одразу без підтвердження. Для наступного
            входу користувачу потрібно буде вводити нову адресу.
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor={roleSelectId}>Роль *</Label>
        {isCurrentUser ? (
          <input type="hidden" name="role" value={role} />
        ) : null}
        <select
          id={roleSelectId}
          name={isCurrentUser ? undefined : "role"}
          value={role}
          onChange={(event) => {
            const nextRole = event.target.value as UserRole;
            setRole(nextRole);
            if (nextRole !== "seller") {
              setStoreId("");
            }
          }}
          disabled={isPending || !adminConfigured || isCurrentUser}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          {USER_ROLES.map((item) => (
            <option key={item} value={item}>
              {USER_ROLE_LABELS[item]}
            </option>
          ))}
        </select>
        {isCurrentUser ? (
          <p className="text-xs text-muted-foreground">
            Власну роль адміністратора змінити неможливо.
          </p>
        ) : null}
      </div>

      {role === "seller" ? (
        <div className="space-y-2">
          <Label htmlFor={storeSelectId}>Магазин (опціонально)</Label>
          <select
            id={storeSelectId}
            name="storeId"
            value={storeId}
            onChange={(event) => setStoreId(event.target.value)}
            disabled={isPending || !adminConfigured}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="">Без прив&apos;язки до магазину</option>
            {stores
              .filter((store) => store.id !== profile.id)
              .map((store) => (
                <option key={store.id} value={store.id}>
                  {store.fullName
                    ? `${store.fullName} (${store.email})`
                    : store.email}
                </option>
              ))}
          </select>
        </div>
      ) : (
        <input type="hidden" name="storeId" value="" />
      )}

      <DialogFooter className="pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isPending}
        >
          Скасувати
        </Button>
        <Button
          type="submit"
          disabled={isPending || !adminConfigured || !hasChanges}
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Збереження...</span>
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              <span>Зберегти зміни</span>
            </>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function EditUserDialog({
  profile,
  isCurrentUser,
  stores,
  adminConfigured,
  onSuccess,
}: EditUserDialogProps) {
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
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!adminConfigured}
        >
          <Pencil className="h-3.5 w-3.5" />
          <span>Редагувати</span>
        </Button>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Редагувати користувача</DialogTitle>
          <DialogDescription>
            Змініть ім&apos;я, електронну пошту, роль або прив&apos;язку до
            магазину.
          </DialogDescription>
        </DialogHeader>

        <EditUserForm
          key={sessionKey}
          profile={profile}
          isCurrentUser={isCurrentUser}
          stores={stores}
          adminConfigured={adminConfigured}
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
