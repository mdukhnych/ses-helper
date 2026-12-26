import * as React from "react";
import type { Metadata } from "next";
import { LogOut, Palette, Shield, User } from "lucide-react";
import { USER_ROLE_DESCRIPTIONS, USER_ROLE_LABELS } from "@ses-helper/shared";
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
import { Separator } from "@/components/ui/separator";
import { requireActiveUser } from "@/lib/supabase/auth";
import { ChangePasswordForm } from "./change-password-form";
import { ThemeSelector } from "./theme-selector";

export const metadata: Metadata = {
  title: "Налаштування — SES-helper",
};

async function SettingsContent() {
  const user = await requireActiveUser();

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-page-enter">
      <section className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Налаштування</h1>
        <p className="text-sm text-muted-foreground">
          Керування темою оформлення, паролем та сесією вашого облікового запису.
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
          <CardTitle className="text-base">Інформація облікового запису</CardTitle>
          <CardDescription>
            Дані профілю та роль призначаються адміністратором системи.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-muted-foreground">Ім&apos;я / Назва</span>
            <span className="font-medium">
              {user.fullName || "Не вказано"}
            </span>
          </div>
          <Separator />
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-muted-foreground">Електронна пошта</span>
            <span className="font-medium">{user.email}</span>
          </div>
          <Separator />
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-muted-foreground">Роль</span>
            <div className="flex flex-col items-start gap-1 sm:items-end">
              <Badge variant="secondary">{USER_ROLE_LABELS[user.role]}</Badge>
              <span className="text-xs text-muted-foreground">
                {USER_ROLE_DESCRIPTIONS[user.role]}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="animate-card-enter" style={{ animationDelay: "70ms" }}>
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
            Для підтвердження введіть поточний пароль, а потім задайте новий
            (не менше 8 символів).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>

      <Card className="animate-card-enter" style={{ animationDelay: "150ms" }}>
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
    <React.Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Завантаження налаштувань...
        </div>
      }
    >
      <SettingsContent />
    </React.Suspense>
  );
}
