import * as React from "react";
import type { Metadata } from "next";
import { LogOut, Package, Palette, Shield, User } from "lucide-react";
import {
  ORDER_STATUS_LABELS,
  USER_ROLE_DESCRIPTIONS,
  USER_ROLE_LABELS,
  formatDateUk,
  type OrderSummary,
} from "@ses-helper/shared";
import { signOutAction } from "@/app/(auth)/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SettingsSkeleton } from "@/components/ui/page-loader";
import { Separator } from "@/components/ui/separator";
import { mapOrderRow, requireActiveUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { ChangePasswordForm } from "./change-password-form";
import { ThemeSelector } from "./theme-selector";

export const metadata: Metadata = {
  title: "Налаштування — SES-helper",
};

function ProfileRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={
          mono
            ? "break-all font-mono text-xs font-medium sm:text-right"
            : "font-medium sm:text-right"
        }
      >
        {value || "Не вказано"}
      </span>
    </div>
  );
}

async function SettingsContent() {
  const user = await requireActiveUser();

  let myOrders: OrderSummary[] = [];
  if (user.role !== "store") {
    const supabase = await createClient();
    const { data: orderRows } = await supabase
      .from("orders")
      .select("*")
      .eq("employee_id", user.id)
      .order("created_at", { ascending: false });

    myOrders = (orderRows ?? []).map(mapOrderRow);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-page-enter">
      <section className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Налаштування</h1>
        <p className="text-sm text-muted-foreground">
          Перегляд даних профілю, керування темою оформлення, паролем та сесією
          вашого облікового запису.
        </p>
      </section>

      <Card className="animate-card-enter" style={{ animationDelay: "30ms" }}>
        <CardHeader>
          <div className="flex items-center gap-2 text-muted-foreground">
            <User className="h-4 w-4" />
            <span className="text-xs font-medium uppercase tracking-wide">
              Профіль
            </span>
          </div>
          <CardTitle className="text-base">
            {user.role === "store"
              ? "Інформація про магазин"
              : "Інформація облікового запису"}
          </CardTitle>
          <CardDescription>
            Дані профілю та роль призначаються адміністратором системи.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm">
          <div className="divide-y">
            <ProfileRow label="ID" value={user.id} mono />
            <ProfileRow label="Електронна пошта" value={user.email} />

            {user.role === "store" ? (
              <>
                <ProfileRow
                  label="Назва магазину"
                  value={user.store?.storeName ?? user.fullName}
                />
                <ProfileRow
                  label="Телефон робочий"
                  value={user.store?.workPhone}
                />
                <ProfileRow
                  label="Телефон корпоративний"
                  value={user.store?.corporatePhone}
                />
                <ProfileRow label="Адреса" value={user.store?.address} />
                <ProfileRow
                  label="Дата відкриття"
                  value={formatDateUk(user.store?.openedAt)}
                />
              </>
            ) : (
              <>
                <ProfileRow
                  label="Прізвище"
                  value={user.employee?.lastName}
                />
                <ProfileRow label="Ім'я" value={user.employee?.firstName} />
                <ProfileRow
                  label="Посада"
                  value={user.employee?.positionName}
                />
                <ProfileRow label="Телефон" value={user.employee?.phone} />
                <ProfileRow
                  label="Магазин"
                  value={user.assignedStore?.storeName}
                />
                <ProfileRow
                  label="Дата народження"
                  value={formatDateUk(user.employee?.birthDate)}
                />
                <ProfileRow
                  label="Дата прийняття на роботу"
                  value={formatDateUk(user.employee?.hiredAt)}
                />
                <ProfileRow
                  label="Адреса проживання"
                  value={user.employee?.residentialAddress}
                />
              </>
            )}

            <div className="flex flex-col gap-1 pt-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-muted-foreground">Роль</span>
              <div className="flex flex-col items-start gap-1 sm:items-end">
                <Badge variant="secondary">{USER_ROLE_LABELS[user.role]}</Badge>
                <span className="text-xs text-muted-foreground">
                  {USER_ROLE_DESCRIPTIONS[user.role]}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {user.role !== "store" ? (
        <Card className="animate-card-enter" style={{ animationDelay: "55ms" }}>
          <CardHeader>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Package className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">
                Замовлення
              </span>
            </div>
            <CardTitle className="text-base">
              Мої замовлення ({myOrders.length})
            </CardTitle>
            <CardDescription>
              Список замовлень, закріплених за вашим обліковим записом.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {myOrders.length === 0 ? (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                Замовлень поки немає.
              </p>
            ) : (
              <div className="divide-y rounded-lg border">
                {myOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        <span className="font-mono text-xs text-muted-foreground">
                          #{order.orderNumber}
                        </span>{" "}
                        {order.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateUk(order.createdAt)}
                      </p>
                    </div>
                    <Badge variant="outline">
                      {ORDER_STATUS_LABELS[order.status]}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card className="animate-card-enter" style={{ animationDelay: "80ms" }}>
        <CardHeader>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Palette className="h-4 w-4" />
            <span className="text-xs font-medium uppercase tracking-wide">
              Оформлення
            </span>
          </div>
          <CardTitle className="text-base">Тема інтерфейсу</CardTitle>
          <CardDescription>
            Оберіть світлу, темну або системну тему. Вибір зберігається на цьому
            пристрої.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ThemeSelector />
        </CardContent>
      </Card>

      <Card className="animate-card-enter" style={{ animationDelay: "110ms" }}>
        <CardHeader>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Shield className="h-4 w-4" />
            <span className="text-xs font-medium uppercase tracking-wide">
              Безпека
            </span>
          </div>
          <CardTitle className="text-base">Зміна пароля</CardTitle>
          <CardDescription>
            Для підтвердження введіть поточний пароль, а потім задайте новий (не
            менше 8 символів).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>

      <Card className="animate-card-enter" style={{ animationDelay: "140ms" }}>
        <CardHeader>
          <div className="flex items-center gap-2 text-muted-foreground">
            <LogOut className="h-4 w-4" />
            <span className="text-xs font-medium uppercase tracking-wide">
              Сесія
            </span>
          </div>
          <CardTitle className="text-base">Вихід з облікового запису</CardTitle>
          <CardDescription>
            Завершить поточну сесію на цьому пристрої та поверне на екран входу.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Separator className="mb-4" />
          <form action={signOutAction}>
            <Button type="submit" variant="outline">
              <LogOut className="h-4 w-4" />
              <span>Вийти з облікового запису</span>
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <React.Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </React.Suspense>
  );
}
