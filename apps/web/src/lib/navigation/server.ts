import * as React from "react";
import { redirect } from "next/navigation";
import {
  NAVIGATION_SETTINGS_KEY,
  parseNavigationCustomization,
  type NavigationCustomization,
  type UserProfile,
} from "@ses-helper/shared";
import { isNavEntryHidden } from "@/config/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Завантажує налаштування назв та видимості розділів «Бази знань»
 * (кешується на рівні одного серверного запиту через `React.cache`).
 */
export const getNavigationCustomization = React.cache(
  async (): Promise<NavigationCustomization> => {
    const supabase = await createClient();
    const { data } = await supabase
      .from("app_page_settings")
      .select("settings")
      .eq("page_key", NAVIGATION_SETTINGS_KEY)
      .maybeSingle();

    return parseNavigationCustomization(data?.settings);
  }
);

/**
 * Перевіряє доступ до сторінки «Бази знань» з урахуванням прапорця приховування:
 * адміністратор завжди має доступ; звичайних користувачів перенаправляє на `/`.
 */
export async function requireKnowledgeItemAccess(
  user: UserProfile,
  itemId: string
): Promise<NavigationCustomization> {
  const customization = await getNavigationCustomization();
  if (user.role !== "admin" && isNavEntryHidden(itemId, customization)) {
    redirect("/");
  }
  return customization;
}
