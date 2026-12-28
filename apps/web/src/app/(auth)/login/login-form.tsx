"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, LogIn } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { createClient } from "@/lib/supabase/client";

function mapAuthErrorToUkrainian(message: string): string {
  const normalized = message.toLowerCase();
  if (
    normalized.includes("invalid login credentials") ||
    normalized.includes("invalid_credentials")
  ) {
    return "Невірна електронна пошта або пароль.";
  }
  if (normalized.includes("banned") || normalized.includes("disabled")) {
    return "Ваш обліковий запис деактивовано. Зверніться до адміністратора.";
  }
  if (normalized.includes("email not confirmed")) {
    return "Електронну пошту не підтверджено. Зверніться до адміністратора.";
  }
  if (normalized.includes("too many requests") || normalized.includes("rate limit")) {
    return "Забагато спроб входу. Зачекайте хвилину та спробуйте ще раз.";
  }
  return "Не вдалося виконати вхід. Перевірте дані або спробуйте пізніше.";
}

function getSafeNextPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/";
  }
  return rawNext;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const reason = searchParams.get("reason");
  const resetStatus = searchParams.get("reset");
  const urlError = searchParams.get("error");
  const nextPath = getSafeNextPath(searchParams.get("next"));

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      setErrorMessage("Введіть електронну пошту та пароль.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error || !data.user) {
        setErrorMessage(
          mapAuthErrorToUkrainian(error?.message ?? "unknown_error")
        );
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("is_active")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileError || !profile || !profile.is_active) {
        await supabase.auth.signOut();
        setErrorMessage(
          "Ваш обліковий запис деактивовано або ще не активовано. Зверніться до адміністратора."
        );
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch {
      setErrorMessage("Сталася помилка підключення до сервера авторизації.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl">Вхід у SES-helper</CardTitle>
        <CardDescription>
          Увійдіть за допомогою електронної пошти та пароля, наданих
          адміністратором.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {reason === "deactivated" && !errorMessage ? (
          <Alert variant="destructive">
            <AlertDescription>
              Ваш обліковий запис деактивовано. Зверніться до адміністратора.
            </AlertDescription>
          </Alert>
        ) : null}

        {urlError === "invalid_link" && !errorMessage ? (
          <Alert variant="destructive">
            <AlertDescription>
              Посилання для відновлення пароля недійсне або застаріло. Запитайте
              нове посилання.
            </AlertDescription>
          </Alert>
        ) : null}

        {resetStatus === "success" && !errorMessage ? (
          <Alert variant="muted">
            <AlertDescription>
              Пароль успішно оновлено. Тепер ви можете увійти з новим паролем.
            </AlertDescription>
          </Alert>
        ) : null}

        {errorMessage ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">Електронна пошта</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="password">Пароль</Label>
              <Link
                href="/forgot-password"
                className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Забули пароль?
              </Link>
            </div>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Виконується вхід...</span>
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                <span>Увійти</span>
              </>
            )}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="justify-center border-t pt-4">
        <p className="text-center text-xs text-muted-foreground">
          Самостійна реєстрація вимкнена. Облікові записи створює адміністратор.
        </p>
      </CardFooter>
    </Card>
  );
}
