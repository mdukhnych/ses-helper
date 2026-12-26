"use client";

import * as React from "react";
import { Loader2, Save, ShieldBan, ShieldCheck } from "lucide-react";
import {
  USER_ROLES,
  USER_ROLE_LABELS,
  type UserProfile,
  type UserRole,
} from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  toggleUserActiveAction,
  updateUserProfileAction,
  type AdminActionState,
} from "./actions";

const INITIAL_STATE: AdminActionState = { status: "idle", message: null };

interface UserRowProps {
  profile: UserProfile;
  isCurrentUser: boolean;
  stores: Pick<UserProfile, "id" | "fullName" | "email">[];
  adminConfigured: boolean;
}

export function UserRow({
  profile,
  isCurrentUser,
  stores,
  adminConfigured,
}: UserRowProps) {
  const [draftRole, setDraftRole] = React.useState<UserRole | null>(null);
  const [draftStoreId, setDraftStoreId] = React.useState<string | null>(null);

  const role = draftRole ?? profile.role;
  const storeId = draftStoreId ?? (profile.storeId ?? "");

  const [updateState, updateAction, isUpdating] = React.useActionState(
    async (prevState: AdminActionState, formData: FormData) => {
      const result = await updateUserProfileAction(prevState, formData);
      if (result.status === "success") {
        setDraftRole(null);
        setDraftStoreId(null);
      }
      return result;
    },
    INITIAL_STATE
  );
  const [toggleState, toggleAction, isToggling] = React.useActionState(
    toggleUserActiveAction,
    INITIAL_STATE
  );

  const hasChanges =
    role !== profile.role ||
    (role === "seller" ? (storeId || null) !== profile.storeId : profile.storeId !== null);

  const feedback =
    updateState.status !== "idle" && updateState.message
      ? updateState
      : toggleState.status !== "idle" && toggleState.message
        ? toggleState
        : null;

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 transition-[border-color,box-shadow] duration-200 hover:border-foreground/20">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-medium">
              {profile.fullName || profile.email}
            </p>
            {isCurrentUser ? <Badge variant="outline">Ви</Badge> : null}
            <Badge variant={profile.isActive ? "secondary" : "outline"}>
              {profile.isActive ? "Активний" : "Деактивований"}
            </Badge>
          </div>
          {profile.fullName ? (
            <p className="truncate text-xs text-muted-foreground">
              {profile.email}
            </p>
          ) : null}
        </div>

        <form action={toggleAction}>
          <input type="hidden" name="userId" value={profile.id} />
          <input
            type="hidden"
            name="nextActive"
            value={profile.isActive ? "false" : "true"}
          />
          <Button
            type="submit"
            size="sm"
            variant={profile.isActive ? "outline" : "default"}
            disabled={isToggling || !adminConfigured || (isCurrentUser && profile.isActive)}
          >
            {isToggling ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : profile.isActive ? (
              <ShieldBan className="h-3.5 w-3.5" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" />
            )}
            <span>{profile.isActive ? "Деактивувати" : "Активувати"}</span>
          </Button>
        </form>
      </div>

      <form
        action={updateAction}
        className="flex flex-col gap-2 sm:flex-row sm:items-center"
      >
        <input type="hidden" name="userId" value={profile.id} />

        <select
          name="role"
          aria-label="Роль користувача"
          value={role}
          onChange={(event) => {
            const nextRole = event.target.value as UserRole;
            setDraftRole(nextRole);
            if (nextRole !== "seller") {
              setDraftStoreId("");
            }
          }}
          disabled={isUpdating || !adminConfigured || isCurrentUser}
          className="flex h-8 rounded-md border border-input bg-background px-2.5 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 sm:w-44"
        >
          {USER_ROLES.map((item) => (
            <option key={item} value={item}>
              {USER_ROLE_LABELS[item]}
            </option>
          ))}
        </select>

        {role === "seller" ? (
          <select
            name="storeId"
            aria-label="Прив'язка до магазину"
            value={storeId}
            onChange={(event) => setDraftStoreId(event.target.value)}
            disabled={isUpdating || !adminConfigured}
            className="flex h-8 flex-1 rounded-md border border-input bg-background px-2.5 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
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
        ) : (
          <input type="hidden" name="storeId" value="" />
        )}

        {hasChanges ? (
          <Button
            type="submit"
            size="sm"
            disabled={isUpdating || !adminConfigured}
          >
            {isUpdating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>Зберегти</span>
          </Button>
        ) : null}
      </form>

      {feedback ? (
        <p
          className={
            feedback.status === "error"
              ? "text-xs text-destructive"
              : "text-xs text-muted-foreground"
          }
        >
          {feedback.message}
        </p>
      ) : null}
    </div>
  );
}
