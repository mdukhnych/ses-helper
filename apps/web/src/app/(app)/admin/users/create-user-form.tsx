"use client";

import * as React from "react";
import { Eye, EyeOff, Loader2, RefreshCw, UserPlus } from "lucide-react";
import {
  USER_ROLES,
  USER_ROLE_LABELS,
  type UserProfile,
  type UserRole,
} from "@ses-helper/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createUserAction, type AdminActionState } from "./actions";

const INITIAL_STATE: AdminActionState = { status: "idle", message: null };

function generateRandomPassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => chars[value % chars.length]).join("");
}

interface CreateUserFormProps {
  stores: Pick<UserProfile, "id" | "fullName" | "email">[];
  adminConfigured: boolean;
}

export function CreateUserForm({
  stores,
  adminConfigured,
}: CreateUserFormProps) {
  const [role, setRole] = React.useState<UserRole>("seller");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [formKey, setFormKey] = React.useState(0);

  const [state, formAction, isPending] = React.useActionState(
    async (prevState: AdminActionState, formData: FormData) => {
      const result = await createUserAction(prevState, formData);
      if (result.status === "success") {
        setPassword("");
        setShowPassword(false);
        setRole("seller");
        setFormKey((prev) => prev + 1);
      }
      return result;
    },
    INITIAL_STATE
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Реєстрація нового користувача</CardTitle>
        <CardDescription>
          Нові облікові записи створюються одразу підтвердженими. Передайте
          користувачу пошту та початковий пароль.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {state.status !== "idle" && state.message ? (
          <Alert variant={state.status === "error" ? "destructive" : "muted"}>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        ) : null}

        <form key={formKey} action={formAction} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="create-email">Електронна пошта *</Label>
              <Input
                id="create-email"
                name="email"
                type="email"
                placeholder="user@example.com"
                disabled={isPending || !adminConfigured}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-fullname">Ім&apos;я або назва магазину</Label>
              <Input
                id="create-fullname"
                name="fullName"
                type="text"
                maxLength={120}
                placeholder="Напр. Магазин №1 або Олександр"
                disabled={isPending || !adminConfigured}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-password">Початковий пароль *</Label>
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <Input
                    id="create-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    minLength={8}
                    placeholder="Мінімум 8 символів"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={isPending || !adminConfigured}
                    className="pr-9"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showPassword ? "Сховати пароль" : "Показати пароль"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="Згенерувати пароль"
                  aria-label="Згенерувати надійний пароль"
                  disabled={isPending || !adminConfigured}
                  onClick={() => {
                    setPassword(generateRandomPassword());
                    setShowPassword(true);
                  }}
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-role">Роль *</Label>
              <select
                id="create-role"
                name="role"
                value={role}
                onChange={(event) => setRole(event.target.value as UserRole)}
                disabled={isPending || !adminConfigured}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                {USER_ROLES.map((item) => (
                  <option key={item} value={item}>
                    {USER_ROLE_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {role === "seller" ? (
            <div className="space-y-2 sm:max-w-sm">
              <Label htmlFor="create-store">Магазин (опціонально)</Label>
              <select
                id="create-store"
                name="storeId"
                defaultValue=""
                disabled={isPending || !adminConfigured}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="">Без прив&apos;язки до магазину</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.fullName ? `${store.fullName} (${store.email})` : store.email}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="flex justify-end">
            <Button type="submit" disabled={isPending || !adminConfigured}>
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Створення...</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  <span>Створити користувача</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
