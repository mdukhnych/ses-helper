import * as React from "react";
import type { Metadata } from "next";
import {
  Briefcase,
  Calendar,
  MapPin,
  Package,
  Phone,
  Store,
  Users,
} from "lucide-react";
import {
  USER_ROLE_LABELS,
  formatDateUk,
  type OrderSummary,
} from "@ses-helper/shared";
import { UserDetailsDialog } from "@/app/(app)/admin/users/user-details-dialog";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageSkeleton } from "@/components/ui/page-loader";
import {
  PROFILE_WITH_DETAILS_SELECT,
  mapOrderRow,
  mapProfileRow,
  requireStore,
  type ProfileWithDetailsRow,
} from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Мої працівники — SES-helper",
};

async function StoreEmployeesContent() {
  const currentStore = await requireStore();
  const supabase = await createClient();

  const [{ data: employeeRows }, { data: orderRows }] = await Promise.all([
    supabase
      .from("profiles")
      .select(PROFILE_WITH_DETAILS_SELECT)
      .neq("id", currentStore.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false }),
  ]);

  const employees = (
    (employeeRows ?? []) as unknown as ProfileWithDetailsRow[]
  ).map(mapProfileRow);

  const orders = (orderRows ?? []).map(mapOrderRow);
  const ordersByEmployeeId: Record<string, OrderSummary[]> = {};
  for (const order of orders) {
    const list = ordersByEmployeeId[order.employeeId] ?? [];
    list.push(order);
    ordersByEmployeeId[order.employeeId] = list;
  }

  const activeCount = employees.filter((e) => e.isActive).length;
  const storeName =
    currentStore.store?.storeName || currentStore.fullName || currentStore.email;

  return (
    <div className="space-y-6 animate-page-enter">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Мій магазин</Badge>
          <Badge variant="outline">Працівників: {employees.length}</Badge>
          <Badge variant="outline">Активних: {activeCount}</Badge>
          <Badge variant="outline">Замовлень: {orders.length}</Badge>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Мої працівники</h1>
        <p className="text-sm text-muted-foreground">
          Працівники, закріплені за вашим магазином, їхні посади, контакти та
          замовлення.
        </p>
      </section>

      <Card className="animate-card-enter">
        <CardHeader>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Store className="h-4 w-4" />
            <span className="text-xs font-medium uppercase tracking-wide">
              Дані магазину
            </span>
          </div>
          <CardTitle className="text-base">{storeName}</CardTitle>
          <CardDescription>{currentStore.email}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-0.5">
              <p className="text-xs text-muted-foreground">Телефон робочий</p>
              <p className="font-medium">
                {currentStore.store?.workPhone || "Не вказано"}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-muted-foreground">
                Телефон корпоративний
              </p>
              <p className="font-medium">
                {currentStore.store?.corporatePhone || "Не вказано"}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-muted-foreground">Дата відкриття</p>
              <p className="font-medium">
                {formatDateUk(currentStore.store?.openedAt) || "Не вказано"}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-muted-foreground">Адреса</p>
              <p className="font-medium">
                {currentStore.store?.address || "Не вказано"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-base font-semibold">
            Закріплені працівники ({employees.length})
          </h2>
        </div>

        {employees.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center">
            <p className="text-sm font-medium">
              За вашим магазином поки немає закріплених працівників
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Прив&apos;язка працівників до магазину виконується адміністратором
              у розділі «Користувачі».
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {employees.map((employee) => {
              const employeeOrders = ordersByEmployeeId[employee.id] ?? [];
              return (
                <div
                  key={employee.id}
                  className="flex flex-col gap-3 rounded-lg border bg-card p-4 transition-[border-color,box-shadow] duration-200 hover:border-foreground/20 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-medium">
                        {employee.fullName || employee.email}
                      </p>
                      <Badge variant="secondary">
                        {USER_ROLE_LABELS[employee.role]}
                      </Badge>
                      {employee.employee?.positionName ? (
                        <Badge variant="outline">
                          {employee.employee.positionName}
                        </Badge>
                      ) : null}
                      <Badge
                        variant="outline"
                        className={
                          employee.isActive
                            ? undefined
                            : "border-destructive/40 text-destructive"
                        }
                      >
                        {employee.isActive ? "Активний" : "Деактивований"}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="truncate">{employee.email}</span>
                      {employee.employee?.phone ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          <span>{employee.employee.phone}</span>
                        </span>
                      ) : null}
                      {employee.employee?.hiredAt ? (
                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            З {formatDateUk(employee.employee.hiredAt)}
                          </span>
                        </span>
                      ) : null}
                      {employee.employee?.birthDate ? (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            ДН: {formatDateUk(employee.employee.birthDate)}
                          </span>
                        </span>
                      ) : null}
                      {employee.employee?.residentialAddress ? (
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            {employee.employee.residentialAddress}
                          </span>
                        </span>
                      ) : null}
                      <span className="inline-flex items-center gap-1">
                        <Package className="h-3.5 w-3.5 shrink-0" />
                        <span>Замовлень: {employeeOrders.length}</span>
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    <UserDetailsDialog
                      profile={employee}
                      orders={employeeOrders}
                      triggerLabel="Картка та замовлення"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function StoreEmployeesPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <StoreEmployeesContent />
    </React.Suspense>
  );
}
