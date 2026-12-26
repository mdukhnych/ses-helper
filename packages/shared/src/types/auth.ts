/**
 * Ролі користувачів у системі SES-helper.
 * ВАЖЛИВО: у Supabase ролі зберігаються в таблиці `public.profiles` та `app_metadata`,
 * ніколи не в `user_metadata` (який користувач може змінити самостійно).
 */
export type UserRole = "admin" | "store" | "seller";

export const USER_ROLES: readonly UserRole[] = ["admin", "store", "seller"] as const;

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: "Адміністратор",
  store: "Магазин",
  seller: "Продавець",
};

export const USER_ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: "Повний доступ до бази знань і керування користувачами",
  store: "Доступ до матеріалів магазину та своїх продавців",
  seller: "Доступ до матеріалів, дозволених адміністратором",
};

export function isUserRole(value: unknown): value is UserRole {
  return value === "admin" || value === "store" || value === "seller";
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  storeId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
