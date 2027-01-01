"use server";

import { revalidatePath } from "next/cache";
import {
  formatEmployeeFullName,
  isUserRole,
  normalizeUaPhone,
  parseStoreRatingsSettings,
} from "@ses-helper/shared";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export interface AdminActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const MISSING_SECRET_MESSAGE =
  "Для цієї дії додайте SUPABASE_SECRET_KEY у apps/web/.env.local (Project Settings -> API Keys -> Secret keys) і перезапустіть dev-сервер.";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NAME_LENGTH = 80;
const MAX_STORE_NAME_LENGTH = 120;
const MAX_POSITION_NAME_LENGTH = 80;
const MAX_ADDRESS_LENGTH = 250;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function parseOptionalText(
  raw: FormDataEntryValue | null,
  maxLength: number,
  label: string
): { value: string | null; error?: string } {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) {
    return { value: null };
  }
  if (trimmed.length > maxLength) {
    return {
      value: null,
      error: `Поле «${label}» не може перевищувати ${maxLength} символів.`,
    };
  }
  return { value: trimmed };
}

function parseOptionalUaPhone(
  raw: FormDataEntryValue | null,
  label: string
): { value: string | null; error?: string } {
  const { value, isValid } = normalizeUaPhone(String(raw ?? ""));
  if (!isValid) {
    return {
      value: null,
      error: `Поле «${label}» має бути у форматі +380 (XX) XXX-XX-XX.`,
    };
  }
  return { value };
}

function parseOptionalDate(
  raw: FormDataEntryValue | null,
  label: string
): { value: string | null; error?: string } {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) {
    return { value: null };
  }
  if (!DATE_REGEX.test(trimmed)) {
    return {
      value: null,
      error: `Поле «${label}» має містити коректну дату.`,
    };
  }
  const [year, month, day] = trimmed.split("-").map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return {
      value: null,
      error: `Поле «${label}» має містити коректну календарну дату.`,
    };
  }
  return { value: trimmed };
}

function parseEmploymentRate(raw: FormDataEntryValue | null): number {
  const num = Number(String(raw ?? "1").replace(",", ".").trim());
  if (!Number.isFinite(num) || num <= 0 || num > 2) {
    return 1;
  }
  return Math.round(num * 100) / 100;
}

function parseCheckboxFlag(raw: FormDataEntryValue | null): boolean {
  const str = String(raw ?? "").trim().toLowerCase();
  return str === "true" || str === "on" || str === "1";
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
  const password = String(formData.get("password") ?? "");
  const rawRole = String(formData.get("role") ?? "employee");

  if (!email || !EMAIL_REGEX.test(email)) {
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

  const supabaseAdmin = createAdminClient();

  if (rawRole === "store") {
    const storeName = String(formData.get("storeName") ?? "").trim();
    if (!storeName) {
      return { status: "error", message: "Вкажіть назву магазину." };
    }
    if (storeName.length > MAX_STORE_NAME_LENGTH) {
      return {
        status: "error",
        message: `Назва магазину не може перевищувати ${MAX_STORE_NAME_LENGTH} символів.`,
      };
    }

    const workPhone = parseOptionalUaPhone(
      formData.get("workPhone"),
      "Телефон робочий"
    );
    if (workPhone.error) {
      return { status: "error", message: workPhone.error };
    }

    const corporatePhone = parseOptionalUaPhone(
      formData.get("corporatePhone"),
      "Телефон корпоративний"
    );
    if (corporatePhone.error) {
      return { status: "error", message: corporatePhone.error };
    }

    const address = parseOptionalText(
      formData.get("address"),
      MAX_ADDRESS_LENGTH,
      "Адреса магазину"
    );
    if (address.error) {
      return { status: "error", message: address.error };
    }

    const openedAt = parseOptionalDate(
      formData.get("openedAt"),
      "Дата відкриття"
    );
    if (openedAt.error) {
      return { status: "error", message: openedAt.error };
    }

    const { data: created, error: createError } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { role: "store" },
        user_metadata: { full_name: storeName, store_name: storeName },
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
        full_name: storeName,
        role: "store",
        is_active: true,
      })
      .eq("id", created.user.id);

    if (profileError) {
      return {
        status: "error",
        message: `Акаунт створено, але не вдалося оновити профіль: ${profileError.message}`,
      };
    }

    const { error: storeError } = await supabaseAdmin
      .from("store_profiles")
      .upsert(
        {
          profile_id: created.user.id,
          store_name: storeName,
          work_phone: workPhone.value,
          corporate_phone: corporatePhone.value,
          address: address.value,
          opened_at: openedAt.value,
        },
        { onConflict: "profile_id" }
      );

    if (storeError) {
      return {
        status: "error",
        message: `Акаунт створено, але не вдалося зберегти дані магазину: ${storeError.message}`,
      };
    }

    revalidatePath("/admin/users");
    return {
      status: "success",
      message: `Магазин «${storeName}» (${email}) успішно створено.`,
    };
  }

  // Ролі employee та admin (профіль працівника)
  const lastName = String(formData.get("lastName") ?? "").trim();
  const firstName = String(formData.get("firstName") ?? "").trim();

  if (!lastName || !firstName) {
    return {
      status: "error",
      message: "Вкажіть прізвище та ім'я працівника.",
    };
  }
  if (lastName.length > MAX_NAME_LENGTH || firstName.length > MAX_NAME_LENGTH) {
    return {
      status: "error",
      message: `Прізвище та ім'я не можуть перевищувати ${MAX_NAME_LENGTH} символів.`,
    };
  }

  const phone = parseOptionalUaPhone(formData.get("phone"), "Телефон");
  if (phone.error) {
    return { status: "error", message: phone.error };
  }

  const birthDate = parseOptionalDate(
    formData.get("birthDate"),
    "Дата народження"
  );
  if (birthDate.error) {
    return { status: "error", message: birthDate.error };
  }

  const hiredAt = parseOptionalDate(
    formData.get("hiredAt"),
    "Дата прийняття на роботу"
  );
  if (hiredAt.error) {
    return { status: "error", message: hiredAt.error };
  }

  const residentialAddress = parseOptionalText(
    formData.get("residentialAddress"),
    MAX_ADDRESS_LENGTH,
    "Адреса проживання"
  );
  if (residentialAddress.error) {
    return { status: "error", message: residentialAddress.error };
  }

  const storeId = String(formData.get("storeId") ?? "").trim() || null;
  const positionId = String(formData.get("positionId") ?? "").trim() || null;
  const employmentRate = parseEmploymentRate(formData.get("employmentRate"));
  const isPartTime = parseCheckboxFlag(formData.get("isPartTime"));

  if (storeId) {
    const { data: storeRow } = await supabaseAdmin
      .from("store_profiles")
      .select("profile_id")
      .eq("profile_id", storeId)
      .maybeSingle();

    if (!storeRow) {
      return {
        status: "error",
        message: "Обраний магазин не знайдено.",
      };
    }
  }

  if (positionId) {
    const { data: positionRow } = await supabaseAdmin
      .from("positions")
      .select("id")
      .eq("id", positionId)
      .maybeSingle();

    if (!positionRow) {
      return {
        status: "error",
        message: "Обрану посаду не знайдено.",
      };
    }
  }

  const displayName = formatEmployeeFullName(lastName, firstName);

  const { data: created, error: createError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: rawRole },
      user_metadata: {
        full_name: displayName,
        last_name: lastName,
        first_name: firstName,
      },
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
      full_name: displayName,
      role: rawRole,
      is_active: true,
    })
    .eq("id", created.user.id);

  if (profileError) {
    return {
      status: "error",
      message: `Акаунт створено, але не вдалося оновити профіль: ${profileError.message}`,
    };
  }

  const { error: employeeError } = await supabaseAdmin
    .from("employee_profiles")
    .upsert(
      {
        profile_id: created.user.id,
        last_name: lastName,
        first_name: firstName,
        phone: phone.value,
        birth_date: birthDate.value,
        hired_at: hiredAt.value,
        store_id: storeId,
        position_id: positionId,
        residential_address: residentialAddress.value,
        employment_rate: employmentRate,
        is_part_time: isPartTime,
      },
      { onConflict: "profile_id" }
    );

  if (employeeError) {
    return {
      status: "error",
      message: `Акаунт створено, але не вдалося зберегти дані працівника: ${employeeError.message}`,
    };
  }

  revalidatePath("/admin/users");
  revalidatePath("/store/employees");
  revalidatePath("/info/ratings");
  return {
    status: "success",
    message: `Користувача ${displayName} (${email}) успішно створено.`,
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
  const rawRole = String(formData.get("role") ?? "");

  if (!userId || !isUserRole(rawRole)) {
    return { status: "error", message: "Некоректні параметри оновлення." };
  }

  if (!email || !EMAIL_REGEX.test(email)) {
    return { status: "error", message: "Вкажіть коректну електронну пошту." };
  }

  if (userId === currentAdmin.id && rawRole !== "admin") {
    return {
      status: "error",
      message:
        "Ви не можете зняти роль адміністратора з власного облікового запису.",
    };
  }

  const supabaseAdmin = createAdminClient();

  const { data: existingProfile, error: existingProfileError } =
    await supabaseAdmin
      .from("profiles")
      .select("id, email, full_name, role")
      .eq("id", userId)
      .maybeSingle();

  if (existingProfileError || !existingProfile) {
    return { status: "error", message: "Користувача не знайдено." };
  }

  const previousRole = isUserRole(existingProfile.role)
    ? existingProfile.role
    : "employee";

  // Валідація специфічних полів до будь-яких записів
  let displayName: string;
  let storePayload: {
    store_name: string;
    work_phone: string | null;
    corporate_phone: string | null;
    address: string | null;
    opened_at: string | null;
  } | null = null;
  let employeePayload: {
    last_name: string;
    first_name: string;
    phone: string | null;
    birth_date: string | null;
    hired_at: string | null;
    store_id: string | null;
    position_id: string | null;
    residential_address: string | null;
    employment_rate: number;
    is_part_time: boolean;
  } | null = null;
  let userMetadataPatch: Record<string, unknown> = {};

  if (rawRole === "store") {
    const storeName = String(formData.get("storeName") ?? "").trim();
    if (!storeName) {
      return { status: "error", message: "Вкажіть назву магазину." };
    }
    if (storeName.length > MAX_STORE_NAME_LENGTH) {
      return {
        status: "error",
        message: `Назва магазину не може перевищувати ${MAX_STORE_NAME_LENGTH} символів.`,
      };
    }

    const workPhone = parseOptionalUaPhone(
      formData.get("workPhone"),
      "Телефон робочий"
    );
    if (workPhone.error) {
      return { status: "error", message: workPhone.error };
    }

    const corporatePhone = parseOptionalUaPhone(
      formData.get("corporatePhone"),
      "Телефон корпоративний"
    );
    if (corporatePhone.error) {
      return { status: "error", message: corporatePhone.error };
    }

    const address = parseOptionalText(
      formData.get("address"),
      MAX_ADDRESS_LENGTH,
      "Адреса магазину"
    );
    if (address.error) {
      return { status: "error", message: address.error };
    }

    const openedAt = parseOptionalDate(
      formData.get("openedAt"),
      "Дата відкриття"
    );
    if (openedAt.error) {
      return { status: "error", message: openedAt.error };
    }

    if (previousRole !== "store") {
      const { count: ordersCount } = await supabaseAdmin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("employee_id", userId);

      if ((ordersCount ?? 0) > 0) {
        return {
          status: "error",
          message:
            "Неможливо змінити роль на «Магазин», оскільки за цим працівником закріплені замовлення.",
        };
      }
    }

    displayName = storeName;
    storePayload = {
      store_name: storeName,
      work_phone: workPhone.value,
      corporate_phone: corporatePhone.value,
      address: address.value,
      opened_at: openedAt.value,
    };
    userMetadataPatch = {
      full_name: storeName,
      store_name: storeName,
      last_name: null,
      first_name: null,
    };
  } else {
    const lastName = String(formData.get("lastName") ?? "").trim();
    const firstName = String(formData.get("firstName") ?? "").trim();
    if (!lastName || !firstName) {
      return {
        status: "error",
        message: "Вкажіть прізвище та ім'я працівника.",
      };
    }
    if (
      lastName.length > MAX_NAME_LENGTH ||
      firstName.length > MAX_NAME_LENGTH
    ) {
      return {
        status: "error",
        message: `Прізвище та ім'я не можуть перевищувати ${MAX_NAME_LENGTH} символів.`,
      };
    }

    const phone = parseOptionalUaPhone(formData.get("phone"), "Телефон");
    if (phone.error) {
      return { status: "error", message: phone.error };
    }

    const birthDate = parseOptionalDate(
      formData.get("birthDate"),
      "Дата народження"
    );
    if (birthDate.error) {
      return { status: "error", message: birthDate.error };
    }

    const hiredAt = parseOptionalDate(
      formData.get("hiredAt"),
      "Дата прийняття на роботу"
    );
    if (hiredAt.error) {
      return { status: "error", message: hiredAt.error };
    }

    const residentialAddress = parseOptionalText(
      formData.get("residentialAddress"),
      MAX_ADDRESS_LENGTH,
      "Адреса проживання"
    );
    if (residentialAddress.error) {
      return { status: "error", message: residentialAddress.error };
    }

    const rawStoreId = String(formData.get("storeId") ?? "").trim() || null;
    const storeId = rawStoreId !== userId ? rawStoreId : null;
    const positionId = String(formData.get("positionId") ?? "").trim() || null;
    const employmentRate = parseEmploymentRate(formData.get("employmentRate"));
    const isPartTime = parseCheckboxFlag(formData.get("isPartTime"));

    if (storeId) {
      const { data: storeRow } = await supabaseAdmin
        .from("store_profiles")
        .select("profile_id")
        .eq("profile_id", storeId)
        .maybeSingle();

      if (!storeRow) {
        return {
          status: "error",
          message: "Обраний магазин не знайдено.",
        };
      }
    }

    if (positionId) {
      const { data: positionRow } = await supabaseAdmin
        .from("positions")
        .select("id")
        .eq("id", positionId)
        .maybeSingle();

      if (!positionRow) {
        return {
          status: "error",
          message: "Обрану посаду не знайдено.",
        };
      }
    }

    displayName = formatEmployeeFullName(lastName, firstName);
    employeePayload = {
      last_name: lastName,
      first_name: firstName,
      phone: phone.value,
      birth_date: birthDate.value,
      hired_at: hiredAt.value,
      store_id: storeId,
      position_id: positionId,
      residential_address: residentialAddress.value,
      employment_rate: employmentRate,
      is_part_time: isPartTime,
    };
    userMetadataPatch = {
      full_name: displayName,
      last_name: lastName,
      first_name: firstName,
      store_name: null,
    };
  }

  const emailChanged = email !== existingProfile.email.trim().toLowerCase();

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

  const { data: authUserData, error: getAuthUserError } =
    await supabaseAdmin.auth.admin.getUserById(userId);

  if (getAuthUserError || !authUserData.user) {
    return {
      status: "error",
      message: "Не вдалося отримати обліковий запис у системі автентифікації.",
    };
  }

  const previousAuthEmail = authUserData.user.email;
  const previousAppMetadata = isPlainRecord(authUserData.user.app_metadata)
    ? authUserData.user.app_metadata
    : {};
  const previousUserMetadata = isPlainRecord(authUserData.user.user_metadata)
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
      ...userMetadataPatch,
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

  const rollbackAuth = async () => {
    await supabaseAdmin.auth.admin.updateUserById(userId, {
      ...(emailChanged && previousAuthEmail
        ? { email: previousAuthEmail, email_confirm: true }
        : {}),
      app_metadata: previousAppMetadata,
      user_metadata: previousUserMetadata,
    });
  };

  const { error: profileError } = await supabaseAdmin
    .from("profiles")
    .update({
      email,
      full_name: displayName,
      role: rawRole,
    })
    .eq("id", userId);

  if (profileError) {
    await rollbackAuth();
    return {
      status: "error",
      message: mapAdminUserError(profileError.message, "update"),
    };
  }

  if (rawRole === "store" && storePayload) {
    const { error: storeUpsertError } = await supabaseAdmin
      .from("store_profiles")
      .upsert(
        {
          profile_id: userId,
          ...storePayload,
        },
        { onConflict: "profile_id" }
      );

    if (storeUpsertError) {
      await rollbackAuth();
      return {
        status: "error",
        message: `Не вдалося оновити дані магазину: ${storeUpsertError.message}`,
      };
    }

    if (previousRole !== "store") {
      await supabaseAdmin
        .from("employee_profiles")
        .delete()
        .eq("profile_id", userId);
    }
  } else if (employeePayload) {
    const { error: employeeUpsertError } = await supabaseAdmin
      .from("employee_profiles")
      .upsert(
        {
          profile_id: userId,
          ...employeePayload,
        },
        { onConflict: "profile_id" }
      );

    if (employeeUpsertError) {
      await rollbackAuth();
      return {
        status: "error",
        message: `Не вдалося оновити дані працівника: ${employeeUpsertError.message}`,
      };
    }

    if (previousRole === "store") {
      await supabaseAdmin
        .from("store_profiles")
        .delete()
        .eq("profile_id", userId);
    }

    // Синхронізуємо ставку зайнятості й статус парт-таймера у відкритих (незакритих) місяцях плану
    const { data: settingsRow } = await supabaseAdmin
      .from("app_page_settings")
      .select("settings")
      .eq("page_key", "store_ratings")
      .maybeSingle();
    const closedMonths = new Set(
      parseStoreRatingsSettings(settingsRow?.settings).closedMonths
    );
    const { data: existingAllocs } = await supabaseAdmin
      .from("rating_employee_plan_allocations")
      .select("id, period_month")
      .eq("employee_id", userId);

    const openAllocIds = (existingAllocs ?? [])
      .filter((row) => !closedMonths.has(row.period_month))
      .map((row) => row.id);

    if (openAllocIds.length > 0) {
      await supabaseAdmin
        .from("rating_employee_plan_allocations")
        .update({
          employment_rate: employeePayload.employment_rate,
          is_part_time: employeePayload.is_part_time,
          updated_by: currentAdmin.id,
        })
        .in("id", openAllocIds);
    }
  }

  revalidatePath("/", "layout");
  revalidatePath("/admin/users");
  revalidatePath("/store/employees");
  revalidatePath("/settings");
  revalidatePath("/info/ratings");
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
  revalidatePath("/store/employees");
  return {
    status: "success",
    message: nextActive
      ? "Користувача активовано."
      : "Користувача деактивовано.",
  };
}

export async function createPositionAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  if (!name) {
    return { status: "error", message: "Вкажіть назву посади." };
  }
  if (name.length > MAX_POSITION_NAME_LENGTH) {
    return {
      status: "error",
      message: `Назва посади не може перевищувати ${MAX_POSITION_NAME_LENGTH} символів.`,
    };
  }

  const supabase = await createClient();
  const { data: duplicate } = await supabase
    .from("positions")
    .select("id")
    .ilike("name", escapeLikePattern(name))
    .maybeSingle();

  if (duplicate) {
    return { status: "error", message: "Така посада вже існує." };
  }

  const { error } = await supabase.from("positions").insert({ name });
  if (error) {
    if (error.message.toLowerCase().includes("duplicate") || error.message.toLowerCase().includes("unique")) {
      return { status: "error", message: "Така посада вже існує." };
    }
    return {
      status: "error",
      message: `Не вдалося створити посаду: ${error.message}`,
    };
  }

  revalidatePath("/admin/users");
  revalidatePath("/store/employees");
  revalidatePath("/settings");
  return { status: "success", message: `Посаду «${name}» додано.` };
}

export async function updatePositionAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();

  const positionId = String(formData.get("positionId") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();

  if (!positionId) {
    return { status: "error", message: "Не вказано посаду." };
  }
  if (!name) {
    return { status: "error", message: "Вкажіть назву посади." };
  }
  if (name.length > MAX_POSITION_NAME_LENGTH) {
    return {
      status: "error",
      message: `Назва посади не може перевищувати ${MAX_POSITION_NAME_LENGTH} символів.`,
    };
  }

  const supabase = await createClient();
  const { data: duplicate } = await supabase
    .from("positions")
    .select("id")
    .ilike("name", escapeLikePattern(name))
    .neq("id", positionId)
    .maybeSingle();

  if (duplicate) {
    return { status: "error", message: "Посада з такою назвою вже існує." };
  }

  const { error } = await supabase
    .from("positions")
    .update({ name })
    .eq("id", positionId);

  if (error) {
    if (error.message.toLowerCase().includes("duplicate") || error.message.toLowerCase().includes("unique")) {
      return { status: "error", message: "Посада з такою назвою вже існує." };
    }
    return {
      status: "error",
      message: `Не вдалося оновити посаду: ${error.message}`,
    };
  }

  revalidatePath("/admin/users");
  revalidatePath("/store/employees");
  revalidatePath("/settings");
  return { status: "success", message: `Посаду оновлено на «${name}».` };
}

export async function deletePositionAction(
  _prevState: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();

  const positionId = String(formData.get("positionId") ?? "").trim();
  if (!positionId) {
    return { status: "error", message: "Не вказано посаду." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("positions")
    .delete()
    .eq("id", positionId);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити посаду: ${error.message}`,
    };
  }

  revalidatePath("/admin/users");
  revalidatePath("/store/employees");
  revalidatePath("/settings");
  return { status: "success", message: "Посаду видалено." };
}
