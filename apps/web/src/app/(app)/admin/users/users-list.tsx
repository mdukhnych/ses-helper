"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import {
  extractPhoneDigits,
  type OrderSummary,
  type PositionItem,
  type UserProfile,
  type UserRole,
} from "@ses-helper/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { StoreOption } from "./create-user-form";
import { UserRow } from "./user-row";

type RoleFilter = "all" | UserRole;

interface UsersListProps {
  profiles: UserProfile[];
  currentAdminId: string;
  stores: StoreOption[];
  positions: PositionItem[];
  ordersByEmployeeId: Record<string, OrderSummary[]>;
  employeesByStoreId: Record<string, UserProfile[]>;
  adminConfigured: boolean;
}

const FILTER_OPTIONS: { value: RoleFilter; label: string }[] = [
  { value: "all", label: "Усі" },
  { value: "store", label: "Магазини" },
  { value: "employee", label: "Працівники" },
  { value: "admin", label: "Адміністратори" },
];

export function UsersList({
  profiles,
  currentAdminId,
  stores,
  positions,
  ordersByEmployeeId,
  employeesByStoreId,
  adminConfigured,
}: UsersListProps) {
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const [roleFilter, setRoleFilter] = React.useState<RoleFilter>("all");
  const [queryOverride, setQueryOverride] = React.useState<{
    baseUrlQuery: string;
    value: string;
  } | null>(null);
  const searchQuery =
    queryOverride && queryOverride.baseUrlQuery === urlQuery
      ? queryOverride.value
      : urlQuery;
  const setSearchQuery = (nextValue: string) => {
    setQueryOverride({ baseUrlQuery: urlQuery, value: nextValue });
  };

  const counts = React.useMemo(
    () => ({
      all: profiles.length,
      store: profiles.filter((p) => p.role === "store").length,
      employee: profiles.filter((p) => p.role === "employee").length,
      admin: profiles.filter((p) => p.role === "admin").length,
    }),
    [profiles]
  );

  const filteredProfiles = React.useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();

    return profiles.filter((profile) => {
      if (roleFilter !== "all" && profile.role !== roleFilter) {
        return false;
      }
      if (!normalized) {
        return true;
      }

      const phoneDigits = [
        profile.store?.workPhone,
        profile.store?.corporatePhone,
        profile.employee?.phone,
      ]
        .map((value) => extractPhoneDigits(value))
        .filter(Boolean);

      const haystack = [
        profile.id,
        profile.email,
        profile.fullName,
        profile.store?.storeName,
        profile.store?.workPhone,
        profile.store?.corporatePhone,
        profile.store?.address,
        profile.employee?.lastName,
        profile.employee?.firstName,
        profile.employee?.phone,
        profile.employee?.positionName,
        profile.employee?.residentialAddress,
        profile.assignedStore?.storeName,
        ...phoneDigits,
        ...phoneDigits.map((digits) =>
          digits.startsWith("380") ? `0${digits.slice(3)}` : digits
        ),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const queryDigits = extractPhoneDigits(normalized);
      return (
        haystack.includes(normalized) ||
        (queryDigits.length >= 3 &&
          phoneDigits.some(
            (digits) =>
              digits.includes(queryDigits) ||
              (digits.startsWith("380") &&
                `0${digits.slice(3)}`.includes(queryDigits))
          ))
      );
    });
  }, [profiles, roleFilter, searchQuery]);

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((option) => (
            <Button
              key={option.value}
              type="button"
              size="sm"
              variant={roleFilter === option.value ? "default" : "outline"}
              onClick={() => setRoleFilter(option.value)}
            >
              <span>{option.label}</span>
              <span className="ml-1 opacity-75">({counts[option.value]})</span>
            </Button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Пошук за ім'ям, поштою, тел..."
            className="h-8 pl-8 pr-8 text-xs"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Очистити пошук"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {filteredProfiles.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          {profiles.length === 0
            ? "Користувачів поки немає."
            : "За обраним фільтром або пошуком користувачів не знайдено."}
        </p>
      ) : (
        <div className="space-y-3">
          {filteredProfiles.map((profile) => (
            <UserRow
              key={profile.id}
              profile={profile}
              isCurrentUser={profile.id === currentAdminId}
              stores={stores}
              positions={positions}
              orders={ordersByEmployeeId[profile.id] ?? []}
              storeEmployees={employeesByStoreId[profile.id] ?? []}
              adminConfigured={adminConfigured}
            />
          ))}
        </div>
      )}
    </section>
  );
}
