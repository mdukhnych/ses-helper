"use client";

import * as React from "react";
import { Eye, EyeOff, Loader2, RefreshCw, UserPlus } from "lucide-react";
import {
  USER_ROLES,
  USER_ROLE_LABELS,
  type PositionItem,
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
import { PhoneInput } from "@/components/ui/phone-input";
import { Separator } from "@/components/ui/separator";
import { createUserAction, type AdminActionState } from "./actions";

const INITIAL_STATE: AdminActionState = { status: "idle", message: null };

function generateRandomPassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => chars[value % chars.length]).join("");
}

export interface StoreOption {
  id: string;
  storeName: string;
  email: string;
}

interface CreateUserFormProps {
  stores: StoreOption[];
  positions: PositionItem[];
  adminConfigured: boolean;
}

export function CreateUserForm({
  stores,
  positions,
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

  const disabled = isPending || !adminConfigured;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Реєстрація нового користувача</CardTitle>
        <CardDescription>
          Оберіть роль — форма підлаштується під поля магазину або працівника
          (продавця / адміністратора). Поля зі зірочкою обов&apos;язкові.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {state.status !== "idle" && state.message ? (
          <Alert variant={state.status === "error" ? "destructive" : "muted"}>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        ) : null}

        <form key={formKey} action={formAction} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="create-role">Роль *</Label>
              <select
                id="create-role"
                name="role"
                value={role}
                onChange={(event) => setRole(event.target.value as UserRole)}
                disabled={disabled}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                {USER_ROLES.map((item) => (
                  <option key={item} value={item}>
                    {USER_ROLE_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-email">Електронна пошта *</Label>
              <Input
                id="create-email"
                name="email"
                type="email"
                placeholder="user@example.com"
                disabled={disabled}
                required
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
                    disabled={disabled}
                    className="pr-9"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={
                      showPassword ? "Сховати пароль" : "Показати пароль"
                    }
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
                  disabled={disabled}
                  onClick={() => {
                    setPassword(generateRandomPassword());
                    setShowPassword(true);
                  }}
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          <Separator />

          {role === "store" ? (
            <div className="space-y-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Дані магазину
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="create-store-name">Назва магазину *</Label>
                  <Input
                    id="create-store-name"
                    name="storeName"
                    type="text"
                    maxLength={120}
                    placeholder="Напр. Магазин Київ-Центр"
                    disabled={disabled}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-opened-at">Дата відкриття</Label>
                  <Input
                    id="create-opened-at"
                    name="openedAt"
                    type="date"
                    disabled={disabled}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-work-phone">Телефон робочий</Label>
                  <PhoneInput
                    id="create-work-phone"
                    name="workPhone"
                    disabled={disabled}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-corp-phone">
                    Телефон корпоративний
                  </Label>
                  <PhoneInput
                    id="create-corp-phone"
                    name="corporatePhone"
                    disabled={disabled}
                  />
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="create-store-address">Адреса магазину</Label>
                  <Input
                    id="create-store-address"
                    name="address"
                    type="text"
                    maxLength={250}
                    placeholder="Місто, вулиця, номер будинку"
                    disabled={disabled}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Дані працівника ({USER_ROLE_LABELS[role]})
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="create-last-name">Прізвище *</Label>
                  <Input
                    id="create-last-name"
                    name="lastName"
                    type="text"
                    maxLength={80}
                    placeholder="Напр. Коваленко"
                    disabled={disabled}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-first-name">Ім&apos;я *</Label>
                  <Input
                    id="create-first-name"
                    name="firstName"
                    type="text"
                    maxLength={80}
                    placeholder="Напр. Олександр"
                    disabled={disabled}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-phone">Телефон</Label>
                  <PhoneInput
                    id="create-phone"
                    name="phone"
                    disabled={disabled}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-store">Магазин (місце роботи)</Label>
                  <select
                    id="create-store"
                    name="storeId"
                    defaultValue=""
                    disabled={disabled}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">Без прив&apos;язки до магазину</option>
                    {stores.map((store) => (
                      <option key={store.id} value={store.id}>
                        {store.storeName} ({store.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-position">Посада</Label>
                  <select
                    id="create-position"
                    name="positionId"
                    defaultValue=""
                    disabled={disabled}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">Не вказано</option>
                    {positions.map((position) => (
                      <option key={position.id} value={position.id}>
                        {position.name}
                      </option>
                    ))}
                  </select>
                  {positions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Спочатку додайте посади через кнопку «Посади» вгорі.
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-birth-date">Дата народження</Label>
                  <Input
                    id="create-birth-date"
                    name="birthDate"
                    type="date"
                    disabled={disabled}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-hired-at">
                    Дата прийняття на роботу
                  </Label>
                  <Input
                    id="create-hired-at"
                    name="hiredAt"
                    type="date"
                    disabled={disabled}
                  />
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="create-residential-address">
                    Адреса проживання
                  </Label>
                  <Input
                    id="create-residential-address"
                    name="residentialAddress"
                    type="text"
                    maxLength={250}
                    placeholder="Місто, вулиця, будинок, квартира"
                    disabled={disabled}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" disabled={disabled}>
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Створення...</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  <span>
                    {role === "store"
                      ? "Створити магазин"
                      : "Створити користувача"}
                  </span>
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
