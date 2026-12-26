import * as React from "react";
import type { Metadata } from "next";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { mapProfileRow, requireAdmin } from "@/lib/supabase/auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { CreateUserForm } from "./create-user-form";
import { UserRow } from "./user-row";

export const metadata: Metadata = {
  title: "Користувачі — SES-helper",
};

async function AdminUsersContent() {
  const currentAdmin = await requireAdmin();
  const adminConfigured = isSupabaseAdminConfigured();

  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });

  const profiles = (rows ?? []).map(mapProfileRow);
  const stores = profiles
    .filter((item) => item.role === "store")
    .map(({ id, fullName, email }) => ({ id, fullName, email }));

  const counts = {
    total: profiles.length,
    admin: profiles.filter((p) => p.role === "admin").length,
    store: profiles.filter((p) => p.role === "store").length,
    seller: profiles.filter((p) => p.role === "seller").length,
  };

  return (
    <div className="space-y-6 animate-page-enter">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Адміністрування</Badge>
          <Badge variant="outline">Всього: {counts.total}</Badge>
          <Badge variant="outline">Адміни: {counts.admin}</Badge>
          <Badge variant="outline">Магазини: {counts.store}</Badge>
          <Badge variant="outline">Продавці: {counts.seller}</Badge>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Користувачі</h1>
        <p className="text-sm text-muted-foreground">
          Реєстрація нових облікових записів, призначення ролей і керування
          доступом до інформаційної бази.
        </p>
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

      <CreateUserForm stores={stores} adminConfigured={adminConfigured} />

      <section className="space-y-3">
        <h2 className="text-base font-semibold">
          Зареєстровані облікові записи ({profiles.length})
        </h2>

        {profiles.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Користувачів поки немає.
          </p>
        ) : (
          <div className="space-y-3">
            {profiles.map((profile) => (
              <UserRow
                key={profile.id}
                profile={profile}
                isCurrentUser={profile.id === currentAdmin.id}
                stores={stores}
                adminConfigured={adminConfigured}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <React.Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Завантаження списку користувачів...
        </div>
      }
    >
      <AdminUsersContent />
    </React.Suspense>
  );
}
