"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export interface SetupActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SETUP_PATH = "/services/setup";

const MAX_PACKAGE_NAME = 80;
const MAX_PRICE_LABEL = 60;
const MAX_TASK_TITLE = 250;
const MAX_INSTRUCTIONS = 15000;
const MAX_TABLE_TITLE = 120;

export async function saveSetupTableTitleAction(
  _prevState: SetupActionState,
  formData: FormData
): Promise<SetupActionState> {
  const admin = await requireAdmin();

  const tableTitle = String(formData.get("tableTitle") ?? "").trim();
  if (!tableTitle) {
    return { status: "error", message: "Вкажіть заголовок таблиці." };
  }
  if (tableTitle.length > MAX_TABLE_TITLE) {
    return {
      status: "error",
      message: `Заголовок таблиці не може перевищувати ${MAX_TABLE_TITLE} символів.`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("app_page_settings").upsert(
    {
      page_key: "smartphone_setup",
      settings: { tableTitle },
      updated_by: admin.id,
    },
    { onConflict: "page_key" }
  );

  if (error) {
    return {
      status: "error",
      message: `Не вдалося зберегти заголовок: ${error.message}`,
    };
  }

  revalidatePath(SETUP_PATH);
  return { status: "success", message: "Заголовок таблиці оновлено." };
}

export async function createSetupPackageAction(
  _prevState: SetupActionState,
  formData: FormData
): Promise<SetupActionState> {
  const admin = await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  const priceLabel = String(formData.get("priceLabel") ?? "").trim();

  if (!name) {
    return { status: "error", message: "Вкажіть назву пакета." };
  }
  if (name.length > MAX_PACKAGE_NAME) {
    return {
      status: "error",
      message: `Назва пакета не може перевищувати ${MAX_PACKAGE_NAME} символів.`,
    };
  }
  if (priceLabel.length > MAX_PRICE_LABEL) {
    return {
      status: "error",
      message: `Підпис ціни не може перевищувати ${MAX_PRICE_LABEL} символів.`,
    };
  }

  const supabase = await createClient();
  const { data: lastRow } = await supabase
    .from("setup_packages")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextSortOrder = (lastRow?.sort_order ?? -1) + 1;

  const { error } = await supabase.from("setup_packages").insert({
    name,
    price_label: priceLabel,
    sort_order: nextSortOrder,
    is_active: true,
    created_by: admin.id,
    updated_by: admin.id,
  });

  if (error) {
    return {
      status: "error",
      message: `Не вдалося додати пакет: ${error.message}`,
    };
  }

  revalidatePath(SETUP_PATH);
  return { status: "success", message: `Пакет «${name}» додано.` };
}

export async function updateSetupPackageAction(
  _prevState: SetupActionState,
  formData: FormData
): Promise<SetupActionState> {
  const admin = await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const priceLabel = String(formData.get("priceLabel") ?? "").trim();

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор пакета." };
  }
  if (!name) {
    return { status: "error", message: "Вкажіть назву пакета." };
  }
  if (name.length > MAX_PACKAGE_NAME) {
    return {
      status: "error",
      message: `Назва пакета не може перевищувати ${MAX_PACKAGE_NAME} символів.`,
    };
  }
  if (priceLabel.length > MAX_PRICE_LABEL) {
    return {
      status: "error",
      message: `Підпис ціни не може перевищувати ${MAX_PRICE_LABEL} символів.`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("setup_packages")
    .update({
      name,
      price_label: priceLabel,
      updated_by: admin.id,
    })
    .eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося оновити пакет: ${error.message}`,
    };
  }

  revalidatePath(SETUP_PATH);
  return { status: "success", message: `Пакет «${name}» оновлено.` };
}

export async function toggleSetupPackageActiveAction(
  id: string,
  nextActive: boolean
): Promise<SetupActionState> {
  const admin = await requireAdmin();

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор пакета." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("setup_packages")
    .update({ is_active: nextActive, updated_by: admin.id })
    .eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося змінити видимість пакета: ${error.message}`,
    };
  }

  revalidatePath(SETUP_PATH);
  return {
    status: "success",
    message: nextActive ? "Пакет опубліковано." : "Пакет приховано.",
  };
}

export async function reorderSetupPackageAction(
  id: string,
  direction: "left" | "right"
): Promise<SetupActionState> {
  const admin = await requireAdmin();

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор пакета." };
  }

  const supabase = await createClient();
  const { data: rows, error: listError } = await supabase
    .from("setup_packages")
    .select("id")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (listError || !rows) {
    return { status: "error", message: "Не вдалося завантажити пакети." };
  }

  const currentIdx = rows.findIndex((row) => row.id === id);
  if (currentIdx === -1) {
    return { status: "error", message: "Пакет не знайдено." };
  }

  const targetIdx = direction === "left" ? currentIdx - 1 : currentIdx + 1;
  if (targetIdx < 0 || targetIdx >= rows.length) {
    return { status: "idle", message: null };
  }

  const reordered = [...rows];
  const [moved] = reordered.splice(currentIdx, 1);
  reordered.splice(targetIdx, 0, moved);

  const results = await Promise.all(
    reordered.map((row, index) =>
      supabase
        .from("setup_packages")
        .update({ sort_order: index, updated_by: admin.id })
        .eq("id", row.id)
    )
  );
  const failed = results.find((res) => res.error);
  if (failed?.error) {
    return {
      status: "error",
      message: `Не вдалося змінити порядок пакетів: ${failed.error.message}`,
    };
  }

  revalidatePath(SETUP_PATH);
  return { status: "success", message: "Порядок пакетів оновлено." };
}

export async function deleteSetupPackageAction(
  id: string
): Promise<SetupActionState> {
  await requireAdmin();

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор пакета." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("setup_packages").delete().eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити пакет: ${error.message}`,
    };
  }

  revalidatePath(SETUP_PATH);
  return { status: "success", message: "Пакет видалено." };
}

function parsePackageIdsFromFormData(formData: FormData): string[] {
  const rawValues = formData.getAll("packageIds").map((val) => String(val).trim());
  return Array.from(new Set(rawValues.filter((id) => UUID_PATTERN.test(id))));
}

export async function createSetupTaskAction(
  _prevState: SetupActionState,
  formData: FormData
): Promise<SetupActionState> {
  const admin = await requireAdmin();

  const title = String(formData.get("title") ?? "").trim();
  const instructions = String(formData.get("instructions") ?? "").trim();
  const isActive = String(formData.get("isActive") ?? "true") === "true";
  const packageIds = parsePackageIdsFromFormData(formData);

  if (!title) {
    return { status: "error", message: "Вкажіть назву пункту робіт." };
  }
  if (title.length > MAX_TASK_TITLE) {
    return {
      status: "error",
      message: `Назва не може перевищувати ${MAX_TASK_TITLE} символів.`,
    };
  }
  if (instructions.length > MAX_INSTRUCTIONS) {
    return {
      status: "error",
      message: `Опис дій не може перевищувати ${MAX_INSTRUCTIONS} символів.`,
    };
  }

  const supabase = await createClient();
  const { data: lastRow } = await supabase
    .from("setup_tasks")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextSortOrder = (lastRow?.sort_order ?? -1) + 1;

  const { data: created, error } = await supabase
    .from("setup_tasks")
    .insert({
      title,
      instructions,
      sort_order: nextSortOrder,
      is_active: isActive,
      created_by: admin.id,
      updated_by: admin.id,
    })
    .select("id")
    .single();

  if (error || !created) {
    return {
      status: "error",
      message: `Не вдалося додати роботу: ${error?.message ?? "Невідома помилка"}`,
    };
  }

  if (packageIds.length > 0) {
    const { error: linksError } = await supabase
      .from("setup_package_tasks")
      .insert(
        packageIds.map((packageId) => ({
          package_id: packageId,
          task_id: created.id,
        }))
      );

    if (linksError) {
      return {
        status: "error",
        message: `Роботу створено, але не вдалося прив'язати пакети: ${linksError.message}`,
      };
    }
  }

  revalidatePath(SETUP_PATH);
  return { status: "success", message: "Пункт робіт додано." };
}

export async function updateSetupTaskAction(
  _prevState: SetupActionState,
  formData: FormData
): Promise<SetupActionState> {
  const admin = await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const instructions = String(formData.get("instructions") ?? "").trim();
  const isActive = String(formData.get("isActive") ?? "true") === "true";
  const packageIds = parsePackageIdsFromFormData(formData);

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор роботи." };
  }
  if (!title) {
    return { status: "error", message: "Вкажіть назву пункту робіт." };
  }
  if (title.length > MAX_TASK_TITLE) {
    return {
      status: "error",
      message: `Назва не може перевищувати ${MAX_TASK_TITLE} символів.`,
    };
  }
  if (instructions.length > MAX_INSTRUCTIONS) {
    return {
      status: "error",
      message: `Опис дій не може перевищувати ${MAX_INSTRUCTIONS} символів.`,
    };
  }

  const supabase = await createClient();
  const { error: updateError } = await supabase
    .from("setup_tasks")
    .update({
      title,
      instructions,
      is_active: isActive,
      updated_by: admin.id,
    })
    .eq("id", id);

  if (updateError) {
    return {
      status: "error",
      message: `Не вдалося оновити роботу: ${updateError.message}`,
    };
  }

  const { error: clearLinksError } = await supabase
    .from("setup_package_tasks")
    .delete()
    .eq("task_id", id);

  if (clearLinksError) {
    return {
      status: "error",
      message: `Не вдалося оновити прив'язки пакетів: ${clearLinksError.message}`,
    };
  }

  if (packageIds.length > 0) {
    const { error: insertLinksError } = await supabase
      .from("setup_package_tasks")
      .insert(
        packageIds.map((packageId) => ({
          package_id: packageId,
          task_id: id,
        }))
      );

    if (insertLinksError) {
      return {
        status: "error",
        message: `Не вдалося зберегти прив'язки пакетів: ${insertLinksError.message}`,
      };
    }
  }

  revalidatePath(SETUP_PATH);
  return { status: "success", message: "Пункт робіт оновлено." };
}

export async function toggleSetupTaskActiveAction(
  id: string,
  nextActive: boolean
): Promise<SetupActionState> {
  const admin = await requireAdmin();

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор роботи." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("setup_tasks")
    .update({ is_active: nextActive, updated_by: admin.id })
    .eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося змінити видимість: ${error.message}`,
    };
  }

  revalidatePath(SETUP_PATH);
  return {
    status: "success",
    message: nextActive ? "Пункт робіт опубліковано." : "Пункт робіт приховано.",
  };
}

export async function deleteSetupTaskAction(
  id: string
): Promise<SetupActionState> {
  await requireAdmin();

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор роботи." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("setup_tasks").delete().eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити пункт робіт: ${error.message}`,
    };
  }

  revalidatePath(SETUP_PATH);
  return { status: "success", message: "Пункт робіт видалено." };
}

export async function reorderSetupTasksAction(
  orderedIds: string[]
): Promise<SetupActionState> {
  const admin = await requireAdmin();

  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    return { status: "error", message: "Порожній список для сортування." };
  }

  const normalized = orderedIds.map((id) => String(id).trim());
  const uniqueIds = new Set(normalized);
  if (
    uniqueIds.size !== normalized.length ||
    normalized.some((id) => !UUID_PATTERN.test(id))
  ) {
    return { status: "error", message: "Некоректний список робіт." };
  }

  const supabase = await createClient();
  const { data: existingRows, error: listError } = await supabase
    .from("setup_tasks")
    .select("id")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (listError || !existingRows) {
    return { status: "error", message: "Не вдалося завантажити роботи." };
  }

  const existingSet = new Set(existingRows.map((row) => row.id));
  const validOrdered = normalized.filter((id) => existingSet.has(id));
  const remaining = existingRows
    .map((row) => row.id)
    .filter((id) => !uniqueIds.has(id));
  const finalOrder = [...validOrdered, ...remaining];

  const results = await Promise.all(
    finalOrder.map((id, index) =>
      supabase
        .from("setup_tasks")
        .update({ sort_order: index, updated_by: admin.id })
        .eq("id", id)
    )
  );
  const failed = results.find((res) => res.error);
  if (failed?.error) {
    return {
      status: "error",
      message: `Не вдалося зберегти порядок робіт: ${failed.error.message}`,
    };
  }

  revalidatePath(SETUP_PATH);
  return { status: "success", message: null };
}

export async function toggleSetupMatrixCellAction(
  packageId: string,
  taskId: string,
  nextIncluded: boolean
): Promise<SetupActionState> {
  await requireAdmin();

  if (!UUID_PATTERN.test(packageId) || !UUID_PATTERN.test(taskId)) {
    return { status: "error", message: "Некоректні параметри матриці." };
  }

  const supabase = await createClient();

  if (nextIncluded) {
    const { error } = await supabase
      .from("setup_package_tasks")
      .upsert(
        { package_id: packageId, task_id: taskId },
        { onConflict: "package_id,task_id" }
      );

    if (error) {
      return {
        status: "error",
        message: `Не вдалося додати галочку: ${error.message}`,
      };
    }
  } else {
    const { error } = await supabase
      .from("setup_package_tasks")
      .delete()
      .eq("package_id", packageId)
      .eq("task_id", taskId);

    if (error) {
      return {
        status: "error",
        message: `Не вдалося зняти галочку: ${error.message}`,
      };
    }
  }

  revalidatePath(SETUP_PATH);
  return { status: "success", message: null };
}

export async function clearAllSetupTasksAction(): Promise<SetupActionState> {
  await requireAdmin();

  const supabase = await createClient();
  const { data: deletedRows, error } = await supabase
    .from("setup_tasks")
    .delete()
    .not("id", "is", null)
    .select("id");

  if (error) {
    return {
      status: "error",
      message: `Не вдалося очистити список робіт: ${error.message}`,
    };
  }

  revalidatePath(SETUP_PATH);
  const count = deletedRows?.length ?? 0;
  return {
    status: "success",
    message:
      count > 0
        ? `Список робіт очищено (видалено ${count}).`
        : "Список робіт уже порожній.",
  };
}

export async function clearAllSetupPackagesAction(): Promise<SetupActionState> {
  await requireAdmin();

  const supabase = await createClient();
  const { data: deletedRows, error } = await supabase
    .from("setup_packages")
    .delete()
    .not("id", "is", null)
    .select("id");

  if (error) {
    return {
      status: "error",
      message: `Не вдалося очистити пакети: ${error.message}`,
    };
  }

  revalidatePath(SETUP_PATH);
  const count = deletedRows?.length ?? 0;
  return {
    status: "success",
    message:
      count > 0
        ? `Усі пакети видалено (${count}).`
        : "Список пакетів уже порожній.",
  };
}
