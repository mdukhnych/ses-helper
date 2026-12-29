"use server";

import { revalidatePath } from "next/cache";
import {
  MAX_NAV_LABEL_LENGTH,
  NAVIGATION_SETTINGS_KEY,
  type Json,
  type NavigationItemOverride,
} from "@ses-helper/shared";
import { getEditableKnowledgeBaseEntries } from "@/config/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export interface NavigationActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

export async function saveNavigationCustomizationAction(
  _prevState: NavigationActionState,
  formData: FormData
): Promise<NavigationActionState> {
  const admin = await requireAdmin();

  const rawPayload = String(formData.get("payload") ?? "").trim();
  if (!rawPayload) {
    return {
      status: "error",
      message: "Не передано дані налаштувань меню.",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawPayload);
  } catch {
    return {
      status: "error",
      message: "Некоректний формат даних налаштувань меню.",
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      status: "error",
      message: "Некоректна структура налаштувань меню.",
    };
  }

  const submittedItems = (parsed as Record<string, unknown>).items;
  if (
    !submittedItems ||
    typeof submittedItems !== "object" ||
    Array.isArray(submittedItems)
  ) {
    return {
      status: "error",
      message: "Відсутній список пунктів меню.",
    };
  }

  // Збираємо білий список валідних ID та їхніх стандартних назв
  const defaultTitleById = new Map<string, string>();
  for (const entry of getEditableKnowledgeBaseEntries()) {
    defaultTitleById.set(entry.id, entry.defaultTitle);
    for (const sub of entry.subItems) {
      defaultTitleById.set(sub.id, sub.defaultTitle);
    }
  }

  const sanitizedItems: Record<string, NavigationItemOverride> = {};

  for (const [id, defaultTitle] of defaultTitleById.entries()) {
    const rawEntry = (submittedItems as Record<string, unknown>)[id];
    if (!rawEntry || typeof rawEntry !== "object" || Array.isArray(rawEntry)) {
      continue;
    }

    const record = rawEntry as Record<string, unknown>;
    const rawTitle =
      typeof record.title === "string" ? record.title.trim() : "";

    if (rawTitle.length > MAX_NAV_LABEL_LENGTH) {
      return {
        status: "error",
        message: `Назва пункту меню не може перевищувати ${MAX_NAV_LABEL_LENGTH} символів.`,
      };
    }

    const hidden = record.hidden === true;
    const override: NavigationItemOverride = {};

    if (rawTitle.length > 0 && rawTitle !== defaultTitle) {
      override.title = rawTitle;
    }
    if (hidden) {
      override.hidden = true;
    }

    if (override.title !== undefined || override.hidden === true) {
      sanitizedItems[id] = override;
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.from("app_page_settings").upsert(
    {
      page_key: NAVIGATION_SETTINGS_KEY,
      settings: { items: sanitizedItems } as unknown as NonNullable<Json>,
      updated_by: admin.id,
    },
    { onConflict: "page_key" }
  );

  if (error) {
    return {
      status: "error",
      message: `Не вдалося зберегти налаштування меню: ${error.message}`,
    };
  }

  revalidatePath("/", "layout");
  return {
    status: "success",
    message: "Налаштування меню збережено.",
  };
}
