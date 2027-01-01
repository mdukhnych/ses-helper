/**
 * Ролі користувачів і доменні типи профілів та замовлень у системі SES-helper.
 * ВАЖЛИВО: у Supabase ролі зберігаються в таблиці `public.profiles` та `app_metadata`,
 * ніколи не в `user_metadata` (який користувач може змінити самостійно).
 */
export type UserRole = "admin" | "store" | "employee";

export const USER_ROLES: readonly UserRole[] = [
  "admin",
  "store",
  "employee",
] as const;

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: "Адміністратор",
  store: "Магазин",
  employee: "Працівник",
};

export const USER_ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: "Профіль працівника з повними правами адміністрування бази знань і користувачів",
  store: "Обліковий запис магазину з доступом до своїх працівників і замовлень",
  employee: "Обліковий запис працівника, прив'язаний до магазину",
};

export function isUserRole(value: unknown): value is UserRole {
  return value === "admin" || value === "store" || value === "employee";
}

/**
 * Чи дозволено ролі генерувати PDF-документи для друку (адміністратор та магазин).
 * Обліковий запис працівника (`employee`) призначений для швидкого перегляду інформації на смартфоні.
 */
export function canGeneratePdf(role: UserRole): boolean {
  return role === "admin" || role === "store";
}

export interface StoreDetails {
  storeName: string;
  workPhone: string | null;
  corporatePhone: string | null;
  address: string | null;
  openedAt: string | null;
}

export interface AssignedStoreSummary {
  id: string;
  storeName: string;
  workPhone: string | null;
  corporatePhone: string | null;
  address: string | null;
  openedAt: string | null;
}

export interface PositionItem {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeDetails {
  lastName: string;
  firstName: string;
  phone: string | null;
  birthDate: string | null;
  hiredAt: string | null;
  storeId: string | null;
  positionId: string | null;
  positionName: string | null;
  residentialAddress: string | null;
  /** Коефіцієнт зайнятості при оформленні (1.0 / 0.75 / 0.5 / 0.25). */
  employmentRate: number;
  /** Оформлений як парт-таймер: фіксований коефіцієнт ДЗП K = 1,0 (без 0,8..1,1). */
  isPartTime: boolean;
}

export type OrderStatus = "new" | "in_progress" | "completed" | "cancelled";

export const ORDER_STATUSES: readonly OrderStatus[] = [
  "new",
  "in_progress",
  "completed",
  "cancelled",
] as const;

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Нове",
  in_progress: "У роботі",
  completed: "Виконано",
  cancelled: "Скасовано",
};

export function isOrderStatus(value: unknown): value is OrderStatus {
  return (
    value === "new" ||
    value === "in_progress" ||
    value === "completed" ||
    value === "cancelled"
  );
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  title: string;
  status: OrderStatus;
  employeeId: string;
  storeId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  store: StoreDetails | null;
  employee: EmployeeDetails | null;
  assignedStore?: AssignedStoreSummary | null;
}

export function formatEmployeeFullName(
  lastName: string | null | undefined,
  firstName: string | null | undefined
): string {
  return [lastName?.trim(), firstName?.trim()].filter(Boolean).join(" ");
}

/**
 * Детерміновано форматує Postgres `date` (`YYYY-MM-DD`) або ISO-дату у `DD.MM.YYYY`
 * без залежності від локалі/часового поясу браузера (безпечно для SSR-гідратації).
 */
export function formatDateUk(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) {
    return value;
  }
  return `${match[3]}.${match[2]}.${match[1]}`;
}
