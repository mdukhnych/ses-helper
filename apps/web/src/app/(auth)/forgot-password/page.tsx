"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Mail } from "lucide-react";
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
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isSent, setIsSent] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setErrorMessage("Введіть вашу електронну пошту.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(
        normalizedEmail,
        { redirectTo }
      );

      if (error && error.message.toLowerCase().includes("rate limit")) {
        setErrorMessage(
          "Занадто багато запитів. Зачекайте хвилину та спробуйте ще раз."
        );
        return;
      }

      // Нейтральна відповідь захищає від перебору існуючих email-адрес.
      setIsSent(true);
    } catch {
      setErrorMessage("Не вдалося надіслати запит. Спробуйте пізніше.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl">Відновлення пароля</CardTitle>
        <CardDescription>
          Введіть електронну пошту вашого облікового запису — ми надішлемо
          посилання для встановлення нового пароля.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {errorMessage ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        {isSent ? (
          <Alert variant="muted">
            <AlertDescription>
              Якщо обліковий запис із поштою{" "}
              <span className="font-medium">{email.trim()}</span> зареєстровано
              в системі, на неї надіслано лист із посиланням для скидання
              пароля. Перевірте також папку «Спам».
            </AlertDescription>
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="reset-email">Електронна пошта</Label>
              <Input
                id="reset-email"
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

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Надсилання...</span>
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" />
                  <span>Надіслати посилання</span>
                </>
              )}
            </Button>
          </form>
        )}
      </CardContent>

      <CardFooter className="justify-center border-t pt-4">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Повернутися до входу</span>
        </Link>
      </CardFooter>
    </Card>
  );
}
