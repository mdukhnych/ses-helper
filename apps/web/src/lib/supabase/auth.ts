import { redirect } from "next/navigation";
import {
  isUserRole,
  type Tables,
  type UserProfile,
  type UserRole,
} from "@ses-helper/shared";
import { isSupabaseConfigured } from "./env";
import { createClient } from "./server";

export function mapProfileRow(row: Tables<"profiles">): UserProfile {
  const role: UserRole = isUserRole(row.role) ? row.role : "seller";
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role,
    storeId: row.store_id,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Повертає профіль поточного авторизованого користувача або null.
 * Для перевірки сесії на сервері використовує `getClaims()` (ніколи не `getSession()`).
 */
export async function getCurrentUserProfile(): Promise<UserProfile | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();

  const userId = claimsData?.claims?.sub;
  if (claimsError || typeof userId !== "string" || !userId) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile) {
    return null;
  }

  return mapProfileRow(profile);
}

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
