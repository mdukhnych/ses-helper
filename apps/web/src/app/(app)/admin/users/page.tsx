import * as React from "react";
import type { Metadata } from "next";
import type { OrderSummary, UserProfile } from "@ses-helper/shared";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { AdminUsersSkeleton } from "@/components/ui/page-loader";
import {
  PROFILE_WITH_DETAILS_SELECT,
  mapOrderRow,
  mapPositionRow,
  mapProfileRow,
  requireAdmin,
  type ProfileWithDetailsRow,
} from "@/lib/supabase/auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { CreateUserForm, type StoreOption } from "./create-user-form";
import { ManagePositionsDialog } from "./manage-positions-dialog";
import { UsersList } from "./users-list";

export const metadata: Metadata = {
  title: "Користувачі — SES-helper",
};

async function AdminUsersContent() {
  const currentAdmin = await requireAdmin();
  const adminConfigured = isSupabaseAdminConfigured();

  const supabase = await createClient();
  const [{ data: profileRows }, { data: orderRows }, { data: positionRows }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select(PROFILE_WITH_DETAILS_SELECT)
        .order("created_at", { ascending: false }),
      supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase.from("positions").select("*").order("name", { ascending: true }),
    ]);

  const profiles = ((profileRows ?? []) as unknown as ProfileWithDetailsRow[]).map(
    mapProfileRow
  );
  const orders = (orderRows ?? []).map(mapOrderRow);
  const positions = (positionRows ?? []).map(mapPositionRow);

  const stores: StoreOption[] = profiles
    .filter((item) => item.role === "store")
    .map((item) => ({
      id: item.id,
      storeName: item.store?.storeName || item.fullName || item.email,
      email: item.email,
    }));

  const ordersByEmployeeId: Record<string, OrderSummary[]> = {};
  for (const order of orders) {
    const list = ordersByEmployeeId[order.employeeId] ?? [];
    list.push(order);
    ordersByEmployeeId[order.employeeId] = list;
  }

  const employeesByStoreId: Record<string, UserProfile[]> = {};
  const employeeCountByPositionId: Record<string, number> = {};
  for (const profile of profiles) {
    const storeId = profile.employee?.storeId;
    if (profile.role !== "store" && storeId) {
      const list = employeesByStoreId[storeId] ?? [];
      list.push(profile);
      employeesByStoreId[storeId] = list;
    }
    const positionId = profile.employee?.positionId;
    if (profile.role !== "store" && positionId) {
      employeeCountByPositionId[positionId] =
        (employeeCountByPositionId[positionId] ?? 0) + 1;
    }
  }

  const counts = {
    total: profiles.length,
    admin: profiles.filter((p) => p.role === "admin").length,
    store: profiles.filter((p) => p.role === "store").length,
    employee: profiles.filter((p) => p.role === "employee").length,
  };

  return (
    <div className="space-y-6 animate-page-enter">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Адміністрування</Badge>
            <Badge variant="outline">Всього: {counts.total}</Badge>
            <Badge variant="outline">Магазини: {counts.store}</Badge>
            <Badge variant="outline">Працівники: {counts.employee}</Badge>
            <Badge variant="outline">Адміни: {counts.admin}</Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Користувачі</h1>
          <p className="text-sm text-muted-foreground">
            Реєстрація магазинів, працівників і адміністраторів, керування
            посадами, контактними даними та перегляд замовлень.
          </p>
        </div>

        <div className="shrink-0">
          <ManagePositionsDialog
            positions={positions}
            employeeCountByPositionId={employeeCountByPositionId}
          />
        </div>
      </section>

      {!adminConfigured ? (
        <Alert variant="destructive">
          <AlertTitle>Потрібен серверний ключ SUPABASE_SECRET_KEY</AlertTitle>
          <AlertDescription>
            Щоб створювати, редагувати та деактивувати користувачів прямо з
            інтерфейсу, скопіюйте Secret Key у Supabase Dashboard (Project
            Settings → API Keys → Secret keys), вставте його в{" "}
            <span className="font-mono">apps/web/.env.local</span> у змінну{" "}
            <span className="font-mono">SUPABASE_SECRET_KEY</span> і
            перезапустіть dev-сервер.
          </AlertDescription>
        </Alert>
      ) : null}

      <CreateUserForm
        stores={stores}
        positions={positions}
        adminConfigured={adminConfigured}
      />

      <UsersList
        profiles={profiles}
        currentAdminId={currentAdmin.id}
        stores={stores}
        positions={positions}
        ordersByEmployeeId={ordersByEmployeeId}
        employeesByStoreId={employeesByStoreId}
        adminConfigured={adminConfigured}
      />
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <React.Suspense fallback={<AdminUsersSkeleton />}>
      <AdminUsersContent />
    </React.Suspense>
  );
}
