"use client";

import * as React from "react";
import { Loader2, Pencil, Save } from "lucide-react";
import {
  USER_ROLES,
  USER_ROLE_LABELS,
  formatUaPhoneInput,
  type PositionItem,
  type UserProfile,
  type UserRole,
} from "@ses-helper/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { Separator } from "@/components/ui/separator";
import { updateUserProfileAction, type AdminActionState } from "./actions";
import type { StoreOption } from "./create-user-form";

const INITIAL_STATE: AdminActionState = { status: "idle", message: null };

interface EditUserDialogProps {
  profile: UserProfile;
  isCurrentUser: boolean;
  stores: StoreOption[];
  positions: PositionItem[];
  adminConfigured: boolean;
  onSuccess: (message: string) => void;
}

interface EditUserFormProps {
  profile: UserProfile;
  isCurrentUser: boolean;
  stores: StoreOption[];
  positions: PositionItem[];
  adminConfigured: boolean;
  onPendingChange: (pending: boolean) => void;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}

function EditUserForm({
  profile,
  isCurrentUser,
  stores,
  positions,
  adminConfigured,
  onPendingChange,
  onCancel,
  onSuccess,
}: EditUserFormProps) {
  const [role, setRole] = React.useState<UserRole>(profile.role);
  const [email, setEmail] = React.useState(profile.email);

  // Поля магазину
  const [storeName, setStoreName] = React.useState(
    profile.store?.storeName ?? profile.fullName ?? ""
  );
  const [workPhone, setWorkPhone] = React.useState(
    formatUaPhoneInput(profile.store?.workPhone ?? "")
  );
  const [corporatePhone, setCorporatePhone] = React.useState(
    formatUaPhoneInput(profile.store?.corporatePhone ?? "")
  );
  const [address, setAddress] = React.useState(profile.store?.address ?? "");
  const [openedAt, setOpenedAt] = React.useState(profile.store?.openedAt ?? "");

  // Поля працівника (працівник / адмін)
  const [lastName, setLastName] = React.useState(
    profile.employee?.lastName ?? ""
  );
  const [firstName, setFirstName] = React.useState(
    profile.employee?.firstName ?? ""
  );
  const [phone, setPhone] = React.useState(
    formatUaPhoneInput(profile.employee?.phone ?? "")
  );
  const [birthDate, setBirthDate] = React.useState(
    profile.employee?.birthDate ?? ""
  );
  const [hiredAt, setHiredAt] = React.useState(profile.employee?.hiredAt ?? "");
  const [storeId, setStoreId] = React.useState(profile.employee?.storeId ?? "");
  const [positionId, setPositionId] = React.useState(
    profile.employee?.positionId ?? ""
  );
  const [residentialAddress, setResidentialAddress] = React.useState(
    profile.employee?.residentialAddress ?? ""
  );

  const [state, formAction, isPending] = React.useActionState(
    async (prevState: AdminActionState, formData: FormData) => {
      onPendingChange(true);
      try {
        const result = await updateUserProfileAction(prevState, formData);
        if (result.status === "success") {
          onSuccess(result.message ?? "Дані користувача оновлено.");
        }
        return result;
      } finally {
        onPendingChange(false);
      }
    },
    INITIAL_STATE
  );

  const normalizedEmail = email.trim().toLowerCase();
  const initialEmail = profile.email.trim().toLowerCase();
  const emailChanged = normalizedEmail !== initialEmail;

  const hasChanges = React.useMemo(() => {
    if (emailChanged || role !== profile.role) {
      return true;
    }
    if (role === "store") {
      return (
        storeName.trim() !== (profile.store?.storeName ?? "") ||
        (workPhone.trim() || null) !== (profile.store?.workPhone ?? null) ||
        (corporatePhone.trim() || null) !==
          (profile.store?.corporatePhone ?? null) ||
        (address.trim() || null) !== (profile.store?.address ?? null) ||
        (openedAt.trim() || null) !== (profile.store?.openedAt ?? null)
      );
    }
    return (
      lastName.trim() !== (profile.employee?.lastName ?? "") ||
      firstName.trim() !== (profile.employee?.firstName ?? "") ||
      (phone.trim() || null) !== (profile.employee?.phone ?? null) ||
      (birthDate.trim() || null) !== (profile.employee?.birthDate ?? null) ||
      (hiredAt.trim() || null) !== (profile.employee?.hiredAt ?? null) ||
      (storeId || null) !== (profile.employee?.storeId ?? null) ||
      (positionId || null) !== (profile.employee?.positionId ?? null) ||
      (residentialAddress.trim() || null) !==
        (profile.employee?.residentialAddress ?? null)
    );
  }, [
    emailChanged,
    role,
    profile,
    storeName,
    workPhone,
    corporatePhone,
    address,
    openedAt,
    lastName,
    firstName,
    phone,
    birthDate,
    hiredAt,
    storeId,
    positionId,
    residentialAddress,
  ]);

  const disabled = isPending || !adminConfigured;
  const roleSwitchingBetweenTypes =
    (profile.role === "store") !== (role === "store");

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="userId" value={profile.id} />

      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`edit-role-${profile.id}`}>Роль *</Label>
          {isCurrentUser ? (
            <input type="hidden" name="role" value={role} />
          ) : null}
          <select
            id={`edit-role-${profile.id}`}
            name={isCurrentUser ? undefined : "role"}
            value={role}
            onChange={(event) => setRole(event.target.value as UserRole)}
            disabled={disabled || isCurrentUser}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            {USER_ROLES.map((item) => (
              <option key={item} value={item}>
                {USER_ROLE_LABELS[item]}
              </option>
            ))}
          </select>
          {isCurrentUser ? (
            <p className="text-xs text-muted-foreground">
              Власну роль адміністратора змінити неможливо.
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`edit-email-${profile.id}`}>
            Електронна пошта *
          </Label>
          <Input
            id={`edit-email-${profile.id}`}
            name="email"
            type="email"
            placeholder="user@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={disabled}
            required
          />
        </div>
      </div>

      {emailChanged ? (
        <p className="rounded-md border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          Нова пошта застосується одразу без підтвердження. Для наступного входу
          користувачу потрібно буде вводити нову адресу.
        </p>
      ) : null}

      {roleSwitchingBetweenTypes ? (
        <p className="rounded-md border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          {role === "store"
            ? "Зміна типу на «Магазин» замінить картку працівника на картку магазину (доступно, якщо за працівником немає замовлень)."
            : "Зміна типу з «Магазин» на працівника відв'яже працівників, які були закріплені за цим магазином."}
        </p>
      ) : null}

      <Separator />

      {role === "store" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`edit-store-name-${profile.id}`}>
              Назва магазину *
            </Label>
            <Input
              id={`edit-store-name-${profile.id}`}
              name="storeName"
              type="text"
              maxLength={120}
              value={storeName}
              onChange={(event) => setStoreName(event.target.value)}
              disabled={disabled}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-opened-at-${profile.id}`}>
              Дата відкриття
            </Label>
            <Input
              id={`edit-opened-at-${profile.id}`}
              name="openedAt"
              type="date"
              value={openedAt}
              onChange={(event) => setOpenedAt(event.target.value)}
              disabled={disabled}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-work-phone-${profile.id}`}>
              Телефон робочий
            </Label>
            <PhoneInput
              id={`edit-work-phone-${profile.id}`}
              name="workPhone"
              value={workPhone}
              onValueChange={setWorkPhone}
              disabled={disabled}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-corp-phone-${profile.id}`}>
              Телефон корпоративний
            </Label>
            <PhoneInput
              id={`edit-corp-phone-${profile.id}`}
              name="corporatePhone"
              value={corporatePhone}
              onValueChange={setCorporatePhone}
              disabled={disabled}
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor={`edit-address-${profile.id}`}>
              Адреса магазину
            </Label>
            <Input
              id={`edit-address-${profile.id}`}
              name="address"
              type="text"
              maxLength={250}
              placeholder="Місто, вулиця, номер будинку"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              disabled={disabled}
            />
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`edit-last-name-${profile.id}`}>Прізвище *</Label>
            <Input
              id={`edit-last-name-${profile.id}`}
              name="lastName"
              type="text"
              maxLength={80}
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              disabled={disabled}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-first-name-${profile.id}`}>
              Ім&apos;я *
            </Label>
            <Input
              id={`edit-first-name-${profile.id}`}
              name="firstName"
              type="text"
              maxLength={80}
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              disabled={disabled}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-phone-${profile.id}`}>Телефон</Label>
            <PhoneInput
              id={`edit-phone-${profile.id}`}
              name="phone"
              value={phone}
              onValueChange={setPhone}
              disabled={disabled}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-store-${profile.id}`}>
              Магазин (місце роботи)
            </Label>
            <select
              id={`edit-store-${profile.id}`}
              name="storeId"
              value={storeId}
              onChange={(event) => setStoreId(event.target.value)}
              disabled={disabled}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">Без прив&apos;язки до магазину</option>
              {stores
                .filter((store) => store.id !== profile.id)
                .map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.storeName} ({store.email})
                  </option>
                ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-position-${profile.id}`}>Посада</Label>
            <select
              id={`edit-position-${profile.id}`}
              name="positionId"
              value={positionId}
              onChange={(event) => setPositionId(event.target.value)}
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
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-birth-date-${profile.id}`}>
              Дата народження
            </Label>
            <Input
              id={`edit-birth-date-${profile.id}`}
              name="birthDate"
              type="date"
              value={birthDate}
              onChange={(event) => setBirthDate(event.target.value)}
              disabled={disabled}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-hired-at-${profile.id}`}>
              Дата прийняття на роботу
            </Label>
            <Input
              id={`edit-hired-at-${profile.id}`}
              name="hiredAt"
              type="date"
              value={hiredAt}
              onChange={(event) => setHiredAt(event.target.value)}
              disabled={disabled}
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor={`edit-residential-address-${profile.id}`}>
              Адреса проживання
            </Label>
            <Input
              id={`edit-residential-address-${profile.id}`}
              name="residentialAddress"
              type="text"
              maxLength={250}
              placeholder="Місто, вулиця, будинок, квартира"
              value={residentialAddress}
              onChange={(event) => setResidentialAddress(event.target.value)}
              disabled={disabled}
            />
          </div>
        </div>
      )}

      <DialogFooter className="pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isPending}
        >
          Скасувати
        </Button>
        <Button
          type="submit"
          disabled={isPending || !adminConfigured || !hasChanges}
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Збереження...</span>
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              <span>Зберегти зміни</span>
            </>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function EditUserDialog({
  profile,
  isCurrentUser,
  stores,
  positions,
  adminConfigured,
  onSuccess,
}: EditUserDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [isPending, setIsPending] = React.useState(false);
  const [sessionKey, setSessionKey] = React.useState(0);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isPending) {
      return;
    }
    if (nextOpen) {
      setSessionKey((prev) => prev + 1);
    }
    setOpen(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!adminConfigured}
        >
          <Pencil className="h-3.5 w-3.5" />
          <span>Редагувати</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Редагувати користувача</DialogTitle>
          <DialogDescription>
            Оновіть реквізити облікового запису, контактні дані, дати або
            прив&apos;язку до магазину.
          </DialogDescription>
        </DialogHeader>

        <EditUserForm
          key={sessionKey}
          profile={profile}
          isCurrentUser={isCurrentUser}
          stores={stores}
          positions={positions}
          adminConfigured={adminConfigured}
          onPendingChange={setIsPending}
          onCancel={() => setOpen(false)}
          onSuccess={(message) => {
            setOpen(false);
            onSuccess(message);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
