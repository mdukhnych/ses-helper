"use client";

import * as React from "react";
import { Eye, EyeOff, Loader2, RefreshCw, UserPlus } from "lucide-react";
import {
  EMPLOYMENT_RATE_PRESETS,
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
import { AppSelect } from "@/components/ui/select";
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
  const [role, setRole] = React.useState<UserRole>("employee");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [formKey, setFormKey] = React.useState(0);

  const [state, formAction, isPending] = React.useActionState(
    async (prevState: AdminActionState, formData: FormData) => {
      const result = await createUserAction(prevState, formData);
      if (result.status === "success") {
        setPassword("");
        setShowPassword(false);
        setRole("employee");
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
          Оберіть роль — форма підлаштується під поля магазину або працівника.
          Поля зі зірочкою обов&apos;язкові.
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
              <AppSelect
                id="create-role"
                name="role"
                value={role}
                onValueChange={(next) => setRole(next as UserRole)}
                disabled={disabled}
                options={USER_ROLES.map((item) => ({
                  value: item,
                  label: USER_ROLE_LABELS[item],
                }))}
              />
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
                  <AppSelect
                    id="create-store"
                    name="storeId"
                    defaultValue=""
                    disabled={disabled}
                    options={[
                      { value: "", label: "Без прив'язки до магазину" },
                      ...stores.map((store) => ({
                        value: store.id,
                        label: `${store.storeName} (${store.email})`,
                      })),
                    ]}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-position">Посада</Label>
                  <AppSelect
                    id="create-position"
                    name="positionId"
                    defaultValue=""
                    disabled={disabled}
                    options={[
                      { value: "", label: "Не вказано" },
                      ...positions.map((position) => ({
                        value: position.id,
                        label: position.name,
                      })),
                    ]}
                  />
                  {positions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Спочатку додайте посади через кнопку «Посади» вгорі.
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-employment-rate">
                    Зайнятість (ставка оформлення)
                  </Label>
                  <AppSelect
                    id="create-employment-rate"
                    name="employmentRate"
                    defaultValue="1"
                    disabled={disabled}
                    options={EMPLOYMENT_RATE_PRESETS.map((preset) => ({
                      value: String(preset.value),
                      label: preset.label,
                    }))}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Впливає на розрахунок окладу та особистого плану продажів.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-part-time">Умови ДЗП</Label>
                  <label className="flex cursor-pointer select-none items-start gap-2.5 rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs text-foreground">
                    <input
                      id="create-part-time"
                      name="isPartTime"
                      type="checkbox"
                      value="true"
                      disabled={disabled}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-input accent-primary"
                    />
                    <span className="leading-snug">
                      <span className="font-medium">
                        Парт-таймер (завжди K = 1,0)
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        Коефіцієнт ДЗП фіксований 1,0 без мінусів (0,8–0,9) і
                        плюсів (до 1,1).
                      </span>
                    </span>
                  </label>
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
