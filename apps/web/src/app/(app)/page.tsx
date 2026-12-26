import * as React from "react";
import Link from "next/link";
import { ArrowRight, Database, ShieldCheck, Smartphone, Users } from "lucide-react";
import { USER_ROLE_DESCRIPTIONS, USER_ROLE_LABELS } from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireActiveUser } from "@/lib/supabase/auth";
import { getActiveStorageProviderType } from "@/lib/supabase/storage";

async function HomeContent() {
  const user = await requireActiveUser();
  const storageProvider = getActiveStorageProviderType();

  return (
    <div className="space-y-6 animate-page-enter">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{USER_ROLE_LABELS[user.role]}</Badge>
          <Badge variant="outline">Supabase підключено</Badge>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Вітаємо{user.fullName ? `, ${user.fullName}` : ""}!
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          {USER_ROLE_DESCRIPTIONS[user.role]}. Основні розділи інформаційної
          бази будуть додані на наступних етапах.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="animate-card-enter hover:border-foreground/20" style={{ animationDelay: "30ms" }}>
          <CardHeader>
            <div className="flex items-center gap-2 text-muted-foreground">
              <ShieldCheck className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">
                Доступ і сесія
              </span>
            </div>
            <CardTitle className="text-base">Авторизація активна</CardTitle>
            <CardDescription>
              Поточний акаунт: <span className="text-foreground">{user.email}</span>.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Сесія збережена на цьому пристрої та оновлюється автоматично.
          </CardContent>
        </Card>

        <Card className="animate-card-enter hover:border-foreground/20" style={{ animationDelay: "70ms" }}>
          <CardHeader>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Database className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">
                БД та файли
              </span>
            </div>
            <CardTitle className="text-base">Supabase + StorageProvider</CardTitle>
            <CardDescription>
              Активний провайдер файлів:{" "}
              <span className="font-mono text-foreground">{storageProvider}</span>.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Абстракція дозволяє швидко перевести важкі файли на Cloudflare R2.
          </CardContent>
        </Card>

        {user.role === "admin" ? (
          <Card
            className="animate-card-enter hover:border-foreground/20 sm:col-span-2 lg:col-span-1"
            style={{ animationDelay: "110ms" }}
          >
            <CardHeader>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Users className="h-4 w-4" />
                <span className="text-xs font-medium uppercase tracking-wide">
                  Адміністрування
                </span>
              </div>
              <CardTitle className="text-base">Керування користувачами</CardTitle>
              <CardDescription>
                Реєстрація нових облікових записів, призначення ролей і
                деактивація доступу.
              </CardDescription>
            </CardHeader>
            <CardFooter>
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/users">
                  <span>Відкрити список</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardFooter>
          </Card>
        ) : (
          <Card
            className="animate-card-enter hover:border-foreground/20 sm:col-span-2 lg:col-span-1"
            style={{ animationDelay: "110ms" }}
          >
            <CardHeader>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Smartphone className="h-4 w-4" />
                <span className="text-xs font-medium uppercase tracking-wide">
                  Android
                </span>
              </div>
              <CardTitle className="text-base">Мобільна версія</CardTitle>
              <CardDescription>
                Каркас Android (`apps/mobile`) синхронізовано з тим самим
                проєктом Supabase.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Адаптація екранів під Android запланована після запуску Web-бази.
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}

export default function HomePage() {
  return (
    <React.Suspense
      fallback={
        <div className="text-sm text-muted-foreground">Завантаження...</div>
      }
    >
      <HomeContent />
    </React.Suspense>
  );
}
