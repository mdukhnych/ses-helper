"use client";

import * as React from "react";
import {
  Briefcase,
  Calendar,
  Eye,
  Mail,
  MapPin,
  Package,
  Phone,
  Store,
  Users,
} from "lucide-react";
import {
  ORDER_STATUS_LABELS,
  USER_ROLE_LABELS,
  formatDateUk,
  type OrderSummary,
  type UserProfile,
} from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";

interface UserDetailsDialogProps {
  profile: UserProfile;
  orders?: OrderSummary[];
  storeEmployees?: UserProfile[];
  triggerLabel?: string;
}

function DetailItem({
  label,
  value,
  icon: Icon,
  mono = false,
}: {
  label: string;
  value: string | null | undefined;
  icon?: React.ComponentType<{ className?: string }>;
  mono?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : null}
        <span>{label}</span>
      </span>
      <span
        className={
          mono
            ? "break-all font-mono text-xs text-foreground sm:text-right"
            : "text-sm font-medium text-foreground sm:text-right"
        }
      >
        {value || "Не вказано"}
      </span>
    </div>
  );
}

export function UserDetailsDialog({
  profile,
  orders = [],
  storeEmployees = [],
  triggerLabel = "Деталі",
}: UserDetailsDialogProps) {
  const displayName =
    profile.role === "store"
      ? profile.store?.storeName || profile.fullName || profile.email
      : profile.fullName || profile.email;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="ghost">
          <Eye className="h-3.5 w-3.5" />
          <span>{triggerLabel}</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{displayName}</DialogTitle>
            <Badge variant="secondary">{USER_ROLE_LABELS[profile.role]}</Badge>
            <Badge
              variant="outline"
              className={
                profile.isActive
                  ? undefined
                  : "border-destructive/40 text-destructive"
              }
            >
              {profile.isActive ? "Активний" : "Деактивований"}
            </Badge>
          </div>
          <DialogDescription>
            Повна картка облікового запису в базі даних SES-helper.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="divide-y rounded-lg border px-3.5">
            <DetailItem label="ID" value={profile.id} mono />
            <DetailItem label="Електронна пошта" value={profile.email} icon={Mail} />

            {profile.role === "store" ? (
              <>
                <DetailItem
                  label="Назва магазину"
                  value={profile.store?.storeName ?? profile.fullName}
                  icon={Store}
                />
                <DetailItem
                  label="Телефон робочий"
                  value={profile.store?.workPhone}
                  icon={Phone}
                />
                <DetailItem
                  label="Телефон корпоративний"
                  value={profile.store?.corporatePhone}
                  icon={Phone}
                />
                <DetailItem
                  label="Адреса"
                  value={profile.store?.address}
                  icon={MapPin}
                />
                <DetailItem
                  label="Дата відкриття"
                  value={formatDateUk(profile.store?.openedAt)}
                  icon={Calendar}
                />
              </>
            ) : (
              <>
                <DetailItem
                  label="Прізвище"
                  value={profile.employee?.lastName}
                />
                <DetailItem
                  label="Ім'я"
                  value={profile.employee?.firstName}
                />
                <DetailItem
                  label="Посада"
                  value={profile.employee?.positionName}
                  icon={Briefcase}
                />
                <DetailItem
                  label="Зайнятість / ДЗП"
                  value={
                    profile.employee
                      ? `${Math.round(profile.employee.employmentRate * 100)}% ставки${profile.employee.isPartTime ? " · Парт-таймер (K = 1,0)" : " · Штатна шкала (0,8–1,1)"}`
                      : null
                  }
                />
                <DetailItem
                  label="Телефон"
                  value={profile.employee?.phone}
                  icon={Phone}
                />
                <DetailItem
                  label="Магазин"
                  value={profile.assignedStore?.storeName}
                  icon={Store}
                />
                <DetailItem
                  label="Дата народження"
                  value={formatDateUk(profile.employee?.birthDate)}
                  icon={Calendar}
                />
                <DetailItem
                  label="Дата прийняття на роботу"
                  value={formatDateUk(profile.employee?.hiredAt)}
                  icon={Briefcase}
                />
                <DetailItem
                  label="Адреса проживання"
                  value={profile.employee?.residentialAddress}
                  icon={MapPin}
                />
              </>
            )}
          </div>

          {profile.role === "store" ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <Users className="h-3.5 w-3.5" />
                <span>Працівники магазину ({storeEmployees.length})</span>
              </div>
              {storeEmployees.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  До цього магазину поки не прив&apos;язано жодного працівника.
                </p>
              ) : (
                <div className="divide-y rounded-lg border">
                  {storeEmployees.map((emp) => (
                    <div
                      key={emp.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {emp.fullName || emp.email}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[emp.employee?.positionName, emp.employee?.phone || emp.email]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="secondary">
                          {USER_ROLE_LABELS[emp.role]}
                        </Badge>
                        {!emp.isActive ? (
                          <Badge
                            variant="outline"
                            className="border-destructive/40 text-destructive"
                          >
                            Деактивований
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <Separator />
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <Package className="h-3.5 w-3.5" />
                <span>Список замовлень ({orders.length})</span>
              </div>
              {orders.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  Замовлень поки немає.
                </p>
              ) : (
                <div className="divide-y rounded-lg border">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          <span className="font-mono text-xs text-muted-foreground">
                            #{order.orderNumber}
                          </span>{" "}
                          {order.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateUk(order.createdAt)}
                        </p>
                      </div>
                      <Badge variant="outline">
                        {ORDER_STATUS_LABELS[order.status]}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
