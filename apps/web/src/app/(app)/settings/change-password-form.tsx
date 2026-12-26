"use client";

import * as React from "react";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePasswordAction, type ChangePasswordState } from "./actions";

const INITIAL_STATE: ChangePasswordState = { status: "idle", message: null };

interface PasswordFieldProps {
  id: string;
  name: string;
  label: string;
  autoComplete: string;
  placeholder: string;
  minLength?: number;
  disabled: boolean;
}

function PasswordField({
  id,
  name,
  label,
  autoComplete,
  placeholder,
  minLength,
  disabled,
}: PasswordFieldProps) {
  const [visible, setVisible] = React.useState(false);

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          minLength={minLength}
          disabled={disabled}
          className="pr-9"
          required
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          disabled={disabled}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors duration-150 hover:text-foreground disabled:opacity-50"
          aria-label={visible ? "Сховати пароль" : "Показати пароль"}
        >
          {visible ? (
            <EyeOff className="h-4 w-4" />
          ) : (
            <Eye className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}

export function ChangePasswordForm() {
  const [formKey, setFormKey] = React.useState(0);
  const [state, formAction, isPending] = React.useActionState(
    async (prevState: ChangePasswordState, formData: FormData) => {
      const result = await changePasswordAction(prevState, formData);
      if (result.status === "success") {
        setFormKey((prev) => prev + 1);
      }
      return result;
    },
    INITIAL_STATE
  );

  return (
    <div className="space-y-4">
      {state.status !== "idle" && state.message ? (
        <Alert variant={state.status === "error" ? "destructive" : "muted"}>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <form key={formKey} action={formAction} className="space-y-4">
        <PasswordField
          id="current-password"
          name="currentPassword"
          label="Поточний пароль"
          autoComplete="current-password"
          placeholder="Введіть поточний пароль"
          disabled={isPending}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordField
            id="new-password"
            name="newPassword"
            label="Новий пароль"
            autoComplete="new-password"
            placeholder="Мінімум 8 символів"
            minLength={8}
            disabled={isPending}
          />

          <PasswordField
            id="confirm-password"
            name="confirmPassword"
            label="Підтвердження нового пароля"
            autoComplete="new-password"
            placeholder="Повторіть новий пароль"
            minLength={8}
            disabled={isPending}
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Оновлення...</span>
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                <span>Змінити пароль</span>
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
