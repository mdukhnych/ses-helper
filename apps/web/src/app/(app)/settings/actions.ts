"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@ses-helper/shared";
import { requireActiveUser } from "@/lib/supabase/auth";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export interface ChangePasswordState {
  status: "idle" | "success" | "error";
  message: string | null;
}

export async function changePasswordAction(
  _prevState: ChangePasswordState,
  formData: FormData
): Promise<ChangePasswordState> {
  const user = await requireActiveUser();

  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!currentPassword) {
    return { status: "error", message: "Введіть поточний пароль." };
  }

  if (newPassword.length < 8) {
    return {
      status: "error",
      message: "Новий пароль має містити щонайменше 8 символів.",
    };
  }

  if (newPassword !== confirmPassword) {
    return { status: "error", message: "Новий пароль і підтвердження не збігаються." };
  }

  if (newPassword === currentPassword) {
    return {
      status: "error",
      message: "Новий пароль має відрізнятися від поточного.",
    };
  }

  const env = getSupabasePublicEnv();
  if (!env) {
    return {
      status: "error",
      message: "Підключення до Supabase не налаштовано.",
    };
  }

  // Перевіряємо поточний пароль через окремий безсесійний клієнт,
  // щоб невдала спроба не зачепила поточні cookies користувача.
  const verifyClient = createSupabaseClient<Database>(
    env.url,
    env.publishableKey,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );

  const { error: verifyError } = await verifyClient.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });

  if (verifyError) {
    if (verifyError.message.toLowerCase().includes("rate limit")) {
      return {
        status: "error",
        message: "Забагато спроб. Зачекайте хвилину та спробуйте ще раз.",
      };
    }
    return { status: "error", message: "Невірний поточний пароль." };
  }

  const supabase = await createClient();
  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateError) {
    const normalized = updateError.message.toLowerCase();
    if (normalized.includes("same") || normalized.includes("different")) {
      return {
        status: "error",
        message: "Новий пароль має відрізнятися від поточного.",
      };
    }
    return {
      status: "error",
      message: "Не вдалося оновити пароль. Спробуйте ще раз.",
    };
  }

  return {
    status: "success",
    message: "Пароль успішно змінено.",
  };
}
