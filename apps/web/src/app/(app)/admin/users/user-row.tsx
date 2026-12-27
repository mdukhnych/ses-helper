"use client";

import * as React from "react";
import { Loader2, ShieldBan, ShieldCheck, Store } from "lucide-react";
import { USER_ROLE_LABELS, type UserProfile } from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toggleUserActiveAction, type AdminActionState } from "./actions";
import { EditUserDialog } from "./edit-user-dialog";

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
  const [feedback, setFeedback] = React.useState<AdminActionState | null>(null);

  const [, toggleAction, isToggling] = React.useActionState(
    async (prevState: AdminActionState, formData: FormData) => {
      const result = await toggleUserActiveAction(prevState, formData);
      if (result.status !== "idle" && result.message) {
        setFeedback(result);
      }
      return result;
    },
    INITIAL_STATE
  );

  const assignedStore =
    profile.role === "seller" && profile.storeId
      ? stores.find((store) => store.id === profile.storeId) ?? null
      : null;

  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-4 transition-[border-color,box-shadow] duration-200 hover:border-foreground/20">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="truncate text-sm font-medium">
              {profile.fullName || profile.email}
            </p>
            {isCurrentUser ? <Badge variant="outline">Ви</Badge> : null}
            <Badge variant="secondary">{USER_ROLE_LABELS[profile.role]}</Badge>
            <Badge
              variant="outline"
              className={
                profile.isActive
                  ? undefined
                  : "border-destructive/40 text-destructive"
              }
            >
              {profile.isActive ? "Активний" : "Деактивований"}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {profile.fullName ? (
              <span className="truncate">{profile.email}</span>
            ) : null}
            {assignedStore ? (
              <span className="inline-flex items-center gap-1 truncate">
                <Store className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {assignedStore.fullName
                    ? `${assignedStore.fullName} (${assignedStore.email})`
                    : assignedStore.email}
                </span>
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <EditUserDialog
            profile={profile}
            isCurrentUser={isCurrentUser}
            stores={stores}
            adminConfigured={adminConfigured}
            onSuccess={(message) =>
              setFeedback({ status: "success", message })
            }
          />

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
              disabled={
                isToggling ||
                !adminConfigured ||
                (isCurrentUser && profile.isActive)
              }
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
      </div>

      {feedback && feedback.message ? (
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
