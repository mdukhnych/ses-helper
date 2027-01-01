"use client";

import * as React from "react";
import {
  Briefcase,
  Loader2,
  MapPin,
  Package,
  Phone,
  ShieldBan,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import {
  USER_ROLE_LABELS,
  type OrderSummary,
  type PositionItem,
  type UserProfile,
} from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toggleUserActiveAction, type AdminActionState } from "./actions";
import type { StoreOption } from "./create-user-form";
import { EditUserDialog } from "./edit-user-dialog";
import { UserDetailsDialog } from "./user-details-dialog";

const INITIAL_STATE: AdminActionState = { status: "idle", message: null };

interface UserRowProps {
  profile: UserProfile;
  isCurrentUser: boolean;
  stores: StoreOption[];
  positions: PositionItem[];
  orders: OrderSummary[];
  storeEmployees: UserProfile[];
  adminConfigured: boolean;
}

export function UserRow({
  profile,
  isCurrentUser,
  stores,
  positions,
  orders,
  storeEmployees,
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

  const displayName =
    profile.role === "store"
      ? profile.store?.storeName || profile.fullName || profile.email
      : profile.fullName || profile.email;

  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-4 transition-[border-color,box-shadow] duration-200 hover:border-foreground/20">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="truncate text-sm font-medium">{displayName}</p>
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
            {profile.role !== "store" &&
            profile.employee &&
            profile.employee.employmentRate !== 1 ? (
              <Badge variant="outline" className="tabular-nums text-[11px]">
                {Math.round(profile.employee.employmentRate * 100)}% ставки
              </Badge>
            ) : null}
            {profile.role !== "store" && profile.employee?.isPartTime ? (
              <Badge
                variant="outline"
                className="border-sky-500/40 bg-sky-500/10 text-[11px] text-sky-700 dark:text-sky-300"
              >
                Парт-таймер (K=1)
              </Badge>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="truncate">{profile.email}</span>

            {profile.role === "store" ? (
              <>
                {profile.store?.workPhone ? (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    <span>{profile.store.workPhone}</span>
                  </span>
                ) : null}
                {profile.store?.address ? (
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{profile.store.address}</span>
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  <span>Працівників: {storeEmployees.length}</span>
                </span>
              </>
            ) : (
              <>
                {profile.employee?.positionName ? (
                  <span className="inline-flex items-center gap-1 truncate">
                    <Briefcase className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {profile.employee.positionName}
                    </span>
                  </span>
                ) : null}
                {profile.employee?.phone ? (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    <span>{profile.employee.phone}</span>
                  </span>
                ) : null}
                {profile.assignedStore ? (
                  <span className="inline-flex items-center gap-1 truncate">
                    <Store className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {profile.assignedStore.storeName}
                    </span>
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1">
                  <Package className="h-3.5 w-3.5 shrink-0" />
                  <span>Замовлень: {orders.length}</span>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          <UserDetailsDialog
            profile={profile}
            orders={orders}
            storeEmployees={storeEmployees}
          />

          <EditUserDialog
            profile={profile}
            isCurrentUser={isCurrentUser}
            stores={stores}
            positions={positions}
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
