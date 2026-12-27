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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FULL_NAME_LENGTH = 120;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function mapAdminUserError(
  message: string,
  operation: "create" | "update"
): string {
  const normalized = message.toLowerCase();
  if (
    normalized.includes("already been registered") ||
    normalized.includes("already exists") ||
    normalized.includes("email_exists") ||
    normalized.includes("duplicate") ||
    normalized.includes("unique")
  ) {
    return "Користувач із такою електронною поштою вже існує.";
  }
  if (
    normalized.includes("invalid email") ||
    normalized.includes("unable to validate email")
  ) {
    return "Вкажіть коректну електронну пошту.";
  }
  if (operation === "create" && normalized.includes("password")) {
    return "Пароль не відповідає вимогам безпеки (мінімум 8 символів).";
  }
  return operation === "create"
    ? `Не вдалося створити користувача: ${message}`
    : `Не вдалося оновити дані користувача: ${message}`;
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
  const rawFullName = String(formData.get("fullName") ?? "").trim();
  const fullName = rawFullName || null;
  const password = String(formData.get("password") ?? "");
  const rawRole = String(formData.get("role") ?? "seller");
  const rawStoreId = String(formData.get("storeId") ?? "").trim() || null;

  if (!email || !EMAIL_REGEX.test(email)) {
    return { status: "error", message: "Вкажіть коректну електронну пошту." };
  }

  if (rawFullName.length > MAX_FULL_NAME_LENGTH) {
    return {
      status: "error",
      message: `Ім'я або назва не може перевищувати ${MAX_FULL_NAME_LENGTH} символів.`,
    };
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
      message: mapAdminUserError(
        createError?.message ?? "unknown_error",
        "create"
      ),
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
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const rawFullName = String(formData.get("fullName") ?? "").trim();
  const fullName = rawFullName || null;
  const rawRole = String(formData.get("role") ?? "");
  const rawStoreId = String(formData.get("storeId") ?? "").trim() || null;

  if (!userId || !isUserRole(rawRole)) {
    return { status: "error", message: "Некоректні параметри оновлення." };
  }

  if (!email || !EMAIL_REGEX.test(email)) {
    return { status: "error", message: "Вкажіть коректну електронну пошту." };
  }

  if (rawFullName.length > MAX_FULL_NAME_LENGTH) {
    return {
      status: "error",
      message: `Ім'я або назва не може перевищувати ${MAX_FULL_NAME_LENGTH} символів.`,
    };
  }

  if (userId === currentAdmin.id && rawRole !== "admin") {
    return {
      status: "error",
      message:
        "Ви не можете зняти роль адміністратора з власного облікового запису.",
    };
  }

  const storeId =
    rawRole === "seller" && rawStoreId !== userId ? rawStoreId : null;
  const supabaseAdmin = createAdminClient();

  const { data: existingProfile, error: existingProfileError } =
    await supabaseAdmin
      .from("profiles")
      .select("id, email, full_name, role, store_id")
      .eq("id", userId)
      .maybeSingle();

  if (existingProfileError || !existingProfile) {
    return { status: "error", message: "Користувача не знайдено." };
  }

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

  const emailChanged = email !== existingProfile.email.trim().toLowerCase();
  const fullNameChanged = fullName !== existingProfile.full_name;
  const roleChanged = rawRole !== existingProfile.role;
  const storeChanged = storeId !== existingProfile.store_id;

  if (!emailChanged && !fullNameChanged && !roleChanged && !storeChanged) {
    return { status: "success", message: "Змін не виявлено." };
  }

  if (emailChanged) {
    const { data: duplicateProfile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .ilike("email", escapeLikePattern(email))
      .neq("id", userId)
      .maybeSingle();

    if (duplicateProfile) {
      return {
        status: "error",
        message: "Користувач із такою електронною поштою вже існує.",
      };
    }
  }

  const needsAuthUpdate = emailChanged || fullNameChanged || roleChanged;
  let previousAuthEmail: string | undefined;
  let previousAppMetadata: Record<string, unknown> = {};
  let previousUserMetadata: Record<string, unknown> = {};

  if (needsAuthUpdate) {
    const { data: authUserData, error: getAuthUserError } =
      await supabaseAdmin.auth.admin.getUserById(userId);

    if (getAuthUserError || !authUserData.user) {
      return {
        status: "error",
        message:
          "Не вдалося отримати обліковий запис у системі автентифікації.",
      };
    }

    previousAuthEmail = authUserData.user.email;
    previousAppMetadata = isPlainRecord(authUserData.user.app_metadata)
      ? authUserData.user.app_metadata
      : {};
    previousUserMetadata = isPlainRecord(authUserData.user.user_metadata)
      ? authUserData.user.user_metadata
      : {};

    const authAttributes: {
      email?: string;
      email_confirm?: boolean;
      app_metadata: Record<string, unknown>;
      user_metadata: Record<string, unknown>;
    } = {
      app_metadata: {
        ...previousAppMetadata,
        role: rawRole,
      },
      user_metadata: {
        ...previousUserMetadata,
        full_name: fullName,
      },
    };

    if (emailChanged) {
      authAttributes.email = email;
      authAttributes.email_confirm = true;
    }

    const { error: authUpdateError } =
      await supabaseAdmin.auth.admin.updateUserById(userId, authAttributes);

    if (authUpdateError) {
      return {
        status: "error",
        message: mapAdminUserError(authUpdateError.message, "update"),
      };
    }
  }

  const { error: profileError } = await supabaseAdmin
    .from("profiles")
    .update({
      email,
      full_name: fullName,
      role: rawRole,
      store_id: storeId,
    })
    .eq("id", userId);

  if (profileError) {
    if (needsAuthUpdate) {
      await supabaseAdmin.auth.admin.updateUserById(userId, {
        ...(emailChanged && previousAuthEmail
          ? { email: previousAuthEmail, email_confirm: true }
          : {}),
        app_metadata: previousAppMetadata,
        user_metadata: previousUserMetadata,
      });
    }

    return {
      status: "error",
      message: mapAdminUserError(profileError.message, "update"),
    };
  }

  revalidatePath("/", "layout");
  revalidatePath("/admin/users");
  return {
    status: "success",
    message: emailChanged
      ? `Дані користувача оновлено. Нова пошта для входу: ${email}.`
      : "Дані користувача оновлено.",
  };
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
