"use server";

import { revalidatePath } from "next/cache";
import { isUserRole } from "@ses-helper/shared";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase/env";

export interface AdminActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const MISSING_SECRET_MESSAGE =
  "Для цієї дії додайте SUPABASE_SECRET_KEY у apps/web/.env.local (Project Settings -> API Keys -> Secret keys) і перезапустіть dev-сервер.";

function mapAdminCreateError(message: string): string {
  const normalized = message.toLowerCase();
  if (
    normalized.includes("already been registered") ||
    normalized.includes("already exists") ||
    normalized.includes("duplicate")
  ) {
    return "Користувач із такою електронною поштою вже існує.";
  }
  if (normalized.includes("password")) {
    return "Пароль не відповідає вимогам безпеки (мінімум 8 символів).";
  }
  return `Не вдалося створити користувача: ${message}`;
}

export async function createUserAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    return { status: "error", message: MISSING_SECRET_MESSAGE };
  }

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const fullName = String(formData.get("fullName") ?? "").trim() || null;
  const password = String(formData.get("password") ?? "");
  const rawRole = String(formData.get("role") ?? "seller");
  const rawStoreId = String(formData.get("storeId") ?? "").trim() || null;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: "Вкажіть коректну електронну пошту." };
  }

  if (password.length < 8) {
    return {
      status: "error",
      message: "Початковий пароль має містити щонайменше 8 символів.",
    };
  }

  if (!isUserRole(rawRole)) {
    return { status: "error", message: "Обрано некоректну роль користувача." };
  }

  const storeId = rawRole === "seller" ? rawStoreId : null;
  const supabaseAdmin = createAdminClient();

  if (storeId) {
    const { data: storeProfile } = await supabaseAdmin
      .from("profiles")
      .select("id, role")
      .eq("id", storeId)
      .maybeSingle();

    if (!storeProfile || storeProfile.role !== "store") {
      return {
        status: "error",
        message: "Обраний магазин не знайдено або він не має ролі «Магазин».",
      };
    }
  }

  const { data: created, error: createError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: rawRole },
      user_metadata: fullName ? { full_name: fullName } : undefined,
    });

  if (createError || !created.user) {
    return {
      status: "error",
      message: mapAdminCreateError(createError?.message ?? "unknown_error"),
    };
  }

  const { error: profileError } = await supabaseAdmin
    .from("profiles")
    .update({
      full_name: fullName,
      role: rawRole,
      store_id: storeId,
      is_active: true,
    })
    .eq("id", created.user.id);

  if (profileError) {
    return {
      status: "error",
      message: `Акаунт створено, але не вдалося оновити профіль: ${profileError.message}`,
    };
  }

  revalidatePath("/admin/users");
  return {
    status: "success",
    message: `Користувача ${email} успішно створено.`,
  };
}

export async function updateUserProfileAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  const currentAdmin = await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    return { status: "error", message: MISSING_SECRET_MESSAGE };
  }

  const userId = String(formData.get("userId") ?? "").trim();
  const rawRole = String(formData.get("role") ?? "");
  const rawStoreId = String(formData.get("storeId") ?? "").trim() || null;

  if (!userId || !isUserRole(rawRole)) {
    return { status: "error", message: "Некоректні параметри оновлення." };
  }

  if (userId === currentAdmin.id && rawRole !== "admin") {
    return {
      status: "error",
      message: "Ви не можете зняти роль адміністратора з власного облікового запису.",
    };
  }

  const storeId = rawRole === "seller" && rawStoreId !== userId ? rawStoreId : null;
  const supabaseAdmin = createAdminClient();

  if (storeId) {
    const { data: storeProfile } = await supabaseAdmin
      .from("profiles")
      .select("id, role")
      .eq("id", storeId)
      .maybeSingle();

    if (!storeProfile || storeProfile.role !== "store") {
      return {
        status: "error",
        message: "Обраний магазин не знайдено або він не має ролі «Магазин».",
      };
    }
  }

  const { error: authUpdateError } =
    await supabaseAdmin.auth.admin.updateUserById(userId, {
      app_metadata: { role: rawRole },
    });

  if (authUpdateError) {
    return {
      status: "error",
      message: `Не вдалося оновити метадані Auth: ${authUpdateError.message}`,
    };
  }

  const { error: profileError } = await supabaseAdmin
    .from("profiles")
    .update({
      role: rawRole,
      store_id: storeId,
    })
    .eq("id", userId);

  if (profileError) {
    return {
      status: "error",
      message: `Не вдалося оновити профіль: ${profileError.message}`,
    };
  }

  revalidatePath("/admin/users");
  return { status: "success", message: "Зміни збережено." };
}

export async function toggleUserActiveAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  const currentAdmin = await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    return { status: "error", message: MISSING_SECRET_MESSAGE };
  }

  const userId = String(formData.get("userId") ?? "").trim();
  const nextActive = String(formData.get("nextActive") ?? "") === "true";

  if (!userId) {
    return { status: "error", message: "Не вказано користувача." };
  }

  if (userId === currentAdmin.id && !nextActive) {
    return {
      status: "error",
      message: "Ви не можете деактивувати власний обліковий запис.",
    };
  }

  const supabaseAdmin = createAdminClient();

  const { error: authBanError } =
    await supabaseAdmin.auth.admin.updateUserById(userId, {
      ban_duration: nextActive ? "none" : "876000h",
    });

  if (authBanError) {
    return {
      status: "error",
      message: `Не вдалося оновити статус доступу в Auth: ${authBanError.message}`,
    };
  }

  const { error: profileError } = await supabaseAdmin
    .from("profiles")
    .update({ is_active: nextActive })
    .eq("id", userId);

  if (profileError) {
    return {
      status: "error",
      message: `Не вдалося оновити статус профілю: ${profileError.message}`,
    };
  }

  revalidatePath("/admin/users");
  return {
    status: "success",
    message: nextActive
      ? "Користувача активовано."
      : "Користувача деактивовано.",
  };
}
