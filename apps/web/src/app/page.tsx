import { Database, Layers, Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getActiveStorageProviderType } from "@/lib/supabase/storage";

export default function HomePage() {
  const supabaseReady = isSupabaseConfigured();
  const storageProvider = getActiveStorageProviderType();

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Порожній каркас</Badge>
          <Badge variant="outline">
            {supabaseReady ? "Supabase підключено" : "Supabase очікує .env.local"}
          </Badge>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          SES-helper
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Стартовий каркас інформаційної бази готовий до розробки. Навігація,
          адаптивна верстка та світла/темна теми налаштовані.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Layers className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">
                Web-версія
              </span>
            </div>
            <CardTitle className="text-base">Next.js + shadcn/ui</CardTitle>
            <CardDescription>
              App Router, TypeScript, Tailwind CSS v4, нейтральна тема та
              адаптивний shell.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Готово до додавання сторінок, пошуку та авторизації.
          </CardContent>
        </Card>

        <Card>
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

        <Card className="sm:col-span-2 lg:col-span-1">
          <CardHeader>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Smartphone className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">
                Android
              </span>
            </div>
            <CardTitle className="text-base">Expo CNG + NativeWind</CardTitle>
            <CardDescription>
              Спільні типи й палітра з Web, підготовка під нативний PDF та
              офлайн-кеш.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Розташування:{" "}
            <span className="font-mono text-foreground">apps/mobile</span>.
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
