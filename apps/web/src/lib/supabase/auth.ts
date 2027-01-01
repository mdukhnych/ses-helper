import { cache } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import {
  formatEmployeeFullName,
  isOrderStatus,
  isUserRole,
  type AssignedStoreSummary,
  type EmployeeDetails,
  type OrderSummary,
  type PositionItem,
  type StoreDetails,
  type Tables,
  type UserProfile,
  type UserRole,
} from "@ses-helper/shared";
import { isSupabaseConfigured } from "./env";
import { createClient } from "./server";

type StoreProfileSubset = Pick<
  Tables<"store_profiles">,
  | "profile_id"
  | "store_name"
  | "work_phone"
  | "corporate_phone"
  | "address"
  | "opened_at"
>;

type PositionSubset = Pick<Tables<"positions">, "id" | "name">;

type EmployeeProfileSubset = Pick<
  Tables<"employee_profiles">,
  | "profile_id"
  | "last_name"
  | "first_name"
  | "phone"
  | "birth_date"
  | "hired_at"
  | "store_id"
  | "position_id"
  | "residential_address"
  | "employment_rate"
  | "is_part_time"
> & {
  store_profiles?: StoreProfileSubset | StoreProfileSubset[] | null;
  positions?: PositionSubset | PositionSubset[] | null;
};

export type ProfileWithDetailsRow = Tables<"profiles"> & {
  store_profiles?: StoreProfileSubset | StoreProfileSubset[] | null;
  employee_profiles?: EmployeeProfileSubset | EmployeeProfileSubset[] | null;
};

export const PROFILE_WITH_DETAILS_SELECT = `
  id,
  email,
  full_name,
  role,
  is_active,
  created_at,
  updated_at,
  store_profiles (
    profile_id,
    store_name,
    work_phone,
    corporate_phone,
    address,
    opened_at
  ),
  employee_profiles (
    profile_id,
    last_name,
    first_name,
    phone,
    birth_date,
    hired_at,
    store_id,
    position_id,
    residential_address,
    employment_rate,
    is_part_time,
    positions:position_id (
      id,
      name
    ),
    store_profiles:store_id (
      profile_id,
      store_name,
      work_phone,
      corporate_phone,
      address,
      opened_at
    )
  )
` as const;

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) {
    return null;
  }
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export function mapProfileRow(row: ProfileWithDetailsRow): UserProfile {
  const role: UserRole = isUserRole(row.role) ? row.role : "employee";
  const rawStore = unwrapSingle(row.store_profiles);
  const rawEmployee = unwrapSingle(row.employee_profiles);
  const rawAssignedStore = unwrapSingle(rawEmployee?.store_profiles);
  const rawPosition = unwrapSingle(rawEmployee?.positions);

  const store: StoreDetails | null =
    role === "store" && rawStore
      ? {
          storeName: rawStore.store_name,
          workPhone: rawStore.work_phone,
          corporatePhone: rawStore.corporate_phone,
          address: rawStore.address,
          openedAt: rawStore.opened_at,
        }
      : null;

  const employee: EmployeeDetails | null =
    role !== "store" && rawEmployee
      ? {
          lastName: rawEmployee.last_name,
          firstName: rawEmployee.first_name,
          phone: rawEmployee.phone,
          birthDate: rawEmployee.birth_date,
          hiredAt: rawEmployee.hired_at,
          storeId: rawEmployee.store_id,
          positionId: rawEmployee.position_id,
          positionName: rawPosition?.name ?? null,
          residentialAddress: rawEmployee.residential_address,
          employmentRate: Number(rawEmployee.employment_rate ?? 1) || 1,
          isPartTime: Boolean(rawEmployee.is_part_time),
        }
      : null;

  const assignedStore: AssignedStoreSummary | null =
    role !== "store" && rawAssignedStore
      ? {
          id: rawAssignedStore.profile_id,
          storeName: rawAssignedStore.store_name,
          workPhone: rawAssignedStore.work_phone,
          corporatePhone: rawAssignedStore.corporate_phone,
          address: rawAssignedStore.address,
          openedAt: rawAssignedStore.opened_at,
        }
      : null;

  const computedFullName =
    role === "store"
      ? (store?.storeName || row.full_name)
      : (formatEmployeeFullName(employee?.lastName, employee?.firstName) ||
        row.full_name);

  return {
    id: row.id,
    email: row.email,
    fullName: computedFullName || null,
    role,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    store,
    employee,
    assignedStore,
  };
}

export function mapPositionRow(row: Tables<"positions">): PositionItem {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapOrderRow(row: Tables<"orders">): OrderSummary {
  return {
    id: row.id,
    orderNumber: row.order_number,
    title: row.title,
    status: isOrderStatus(row.status) ? row.status : "new",
    employeeId: row.employee_id,
    storeId: row.store_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Повертає профіль поточного авторизованого користувача (разом із даними
 * магазину або працівника) або null.
 * Використовує `await io()` перед `getClaims()`, оскільки Next.js 16
 * (cacheComponents + partialPrefetching) блокує внутрішній `Date.now()` у JWT-перевірці під час пререндеру.
 */
export const getCurrentUserProfile = cache(
  async (): Promise<UserProfile | null> => {
    await io();

    if (!isSupabaseConfigured()) {
      return null;
    }

    const supabase = await createClient();
    const { data: claimsData, error: claimsError } =
      await supabase.auth.getClaims();

    const userId = claimsData?.claims?.sub;
    if (claimsError || typeof userId !== "string" || !userId) {
      return null;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select(PROFILE_WITH_DETAILS_SELECT)
      .eq("id", userId)
      .maybeSingle();

    if (profileError || !profile) {
      return null;
    }

    return mapProfileRow(profile as unknown as ProfileWithDetailsRow);
  }
);

/**
 * Гарантує наявність активного авторизованого користувача в захищених маршрутах.
 * Неавторизованих перенаправляє на `/login`, деактивованих — на `/auth/deactivated` (очищення сесії).
 */
export async function requireActiveUser(): Promise<UserProfile> {
  const profile = await getCurrentUserProfile();

  if (!profile) {
    redirect("/login");
  }

  if (!profile.isActive) {
    redirect("/auth/deactivated");
  }

  return profile;
}

/**
 * Гарантує, що поточний користувач — активний адміністратор.
 */
export async function requireAdmin(): Promise<UserProfile> {
  const profile = await requireActiveUser();

  if (profile.role !== "admin") {
    redirect("/");
  }

  return profile;
}

/**
 * Гарантує, що поточний користувач — активний обліковий запис магазину.
 */
export async function requireStore(): Promise<UserProfile> {
  const profile = await requireActiveUser();

  if (profile.role !== "store") {
    redirect("/");
  }

  return profile;
}
