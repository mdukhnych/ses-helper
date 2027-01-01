"use server";

import { revalidatePath } from "next/cache";
import type {
  DashboardAnnouncementPriority,
  DashboardAnnouncementScope,
} from "@ses-helper/shared";
import { requireActiveUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export interface DashboardActionResult<T = undefined> {
  success: boolean;
  error?: string;
  data?: T;
}

export interface SaveDashboardAnnouncementInput {
  id?: string;
  scope: DashboardAnnouncementScope;
  storeId: string | null;
  title: string;
  body: string;
  priority: DashboardAnnouncementPriority;
  startsAt: string | null;
  endsAt: string | null;
  isPinned: boolean;
  isActive: boolean;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeOptionalDate(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  if (!trimmed) {
    return null;
  }
  return ISO_DATE_RE.test(trimmed) ? trimmed : null;
}

function validateAnnouncementPayload(
  input: SaveDashboardAnnouncementInput,
  role: "admin" | "store",
  currentUserId: string
):
  | {
      ok: true;
      scope: DashboardAnnouncementScope;
      storeId: string | null;
      title: string;
      body: string;
      priority: DashboardAnnouncementPriority;
      startsAt: string | null;
      endsAt: string | null;
      isPinned: boolean;
      isActive: boolean;
    }
  | { ok: false; error: string } {
  const title = input.title.trim();
  if (!title) {
    return { ok: false, error: "Вкажіть заголовок оголошення." };
  }
  if (title.length > 160) {
    return {
      ok: false,
      error: "Заголовок не може перевищувати 160 символів.",
    };
  }

  const body = input.body.trim();
  if (body.length > 2000) {
    return {
      ok: false,
      error: "Текст оголошення не може перевищувати 2000 символів.",
    };
  }

  const priority: DashboardAnnouncementPriority =
    input.priority === "important" ? "important" : "normal";

  const rawStartsAt = (input.startsAt ?? "").trim();
  const rawEndsAt = (input.endsAt ?? "").trim();
  if (rawStartsAt && !ISO_DATE_RE.test(rawStartsAt)) {
    return { ok: false, error: "Некоректна дата початку." };
  }
  if (rawEndsAt && !ISO_DATE_RE.test(rawEndsAt)) {
    return { ok: false, error: "Некоректна дата завершення." };
  }
  const startsAt = normalizeOptionalDate(rawStartsAt);
  const endsAt = normalizeOptionalDate(rawEndsAt);
  if (startsAt && endsAt && endsAt < startsAt) {
    return {
      ok: false,
      error: "Дата завершення не може бути раніше дати початку.",
    };
  }

  // Для профілю магазину область дії завжди жорстко фіксується на власному магазині
  const scope: DashboardAnnouncementScope =
    role === "store"
      ? "store"
      : input.scope === "store"
        ? "store"
        : "network";

  const storeId =
    scope === "store"
      ? role === "store"
        ? currentUserId
        : (input.storeId?.trim() || null)
      : null;

  if (scope === "store" && !storeId) {
    return { ok: false, error: "Оберіть магазин для оголошення." };
  }

  return {
    ok: true,
    scope,
    storeId,
    title,
    body,
    priority,
    startsAt,
    endsAt,
    isPinned: Boolean(input.isPinned),
    isActive: Boolean(input.isActive),
  };
}

export async function saveDashboardAnnouncementAction(
  input: SaveDashboardAnnouncementInput
): Promise<DashboardActionResult<{ id: string }>> {
  const user = await requireActiveUser();
  if (user.role !== "admin" && user.role !== "store") {
    return {
      success: false,
      error: "Недостатньо прав для керування оголошеннями.",
    };
  }

  const parsed = validateAnnouncementPayload(input, user.role, user.id);
  if (!parsed.ok) {
    return { success: false, error: parsed.error };
  }

  const supabase = await createClient();

  if (input.id) {
    const { data, error } = await supabase
      .from("dashboard_announcements")
      .update({
        scope: parsed.scope,
        store_id: parsed.storeId,
        title: parsed.title,
        body: parsed.body,
        priority: parsed.priority,
        starts_at: parsed.startsAt,
        ends_at: parsed.endsAt,
        is_pinned: parsed.isPinned,
        is_active: parsed.isActive,
        updated_by: user.id,
      })
      .eq("id", input.id)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      return {
        success: false,
        error:
          error?.message ||
          "Не вдалося оновити оголошення (перевірте права доступу).",
      };
    }

    revalidatePath("/");
    return { success: true, data: { id: data.id } };
  }

  const { data, error } = await supabase
    .from("dashboard_announcements")
    .insert({
      scope: parsed.scope,
      store_id: parsed.storeId,
      title: parsed.title,
      body: parsed.body,
      priority: parsed.priority,
      starts_at: parsed.startsAt,
      ends_at: parsed.endsAt,
      is_pinned: parsed.isPinned,
      is_active: parsed.isActive,
      created_by: user.id,
      updated_by: user.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      success: false,
      error: error?.message || "Не вдалося створити оголошення.",
    };
  }

  revalidatePath("/");
  return { success: true, data: { id: data.id } };
}

export async function deleteDashboardAnnouncementAction(
  announcementId: string
): Promise<DashboardActionResult> {
  const user = await requireActiveUser();
  if (user.role !== "admin" && user.role !== "store") {
    return {
      success: false,
      error: "Недостатньо прав для видалення оголошення.",
    };
  }

  const id = announcementId.trim();
  if (!id) {
    return { success: false, error: "Не вказано ідентифікатор оголошення." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("dashboard_announcements")
    .delete()
    .eq("id", id);

  if (error) {
    return {
      success: false,
      error: error.message || "Не вдалося видалити оголошення.",
    };
  }

  revalidatePath("/");
  return { success: true };
}
