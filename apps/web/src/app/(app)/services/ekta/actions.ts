"use server";

import { revalidatePath } from "next/cache";
import {
  KNOWLEDGE_FILES_BUCKET,
  MAX_KNOWLEDGE_FILE_SIZE_BYTES,
  isAllowedMemoMimeType,
  type StorageProviderType,
} from "@ses-helper/shared";
import { requireAdmin } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { createServerStorageProvider } from "@/lib/supabase/storage-server";

export interface EktaActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const EKTA_PATH = "/services/ekta";
const MAX_GROUP_NAME = 120;
const MAX_PRODUCT_CODE = 40;
const MAX_SERVICE_NAME = 240;
const MAX_PRICE = 10_000_000;
const MAX_FILE_NAME_LENGTH = 255;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface UploadedRegulationPayload {
  storageProvider: StorageProviderType;
  storageBucket: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

function parsePriceInput(
  raw: FormDataEntryValue | null
): { value: number | null; error?: string } {
  const normalized = String(raw ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(",", ".");

  if (!normalized) {
    return { value: null, error: "Вкажіть ціну послуги." };
  }

  if (!/^\d{1,8}(\.\d{1,2})?$/.test(normalized)) {
    return {
      value: null,
      error: "Ціна має бути числом до 2 знаків після коми (напр. 2299 або 2299,50).",
    };
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_PRICE) {
    return {
      value: null,
      error: `Ціна має бути від 0 до ${MAX_PRICE.toLocaleString("uk-UA")} грн.`,
    };
  }

  return { value: parsed };
}

function parseUploadedRegulationPayload(formData: FormData): {
  file: UploadedRegulationPayload | null;
  error?: string;
} {
  const storageKey = String(formData.get("regStorageKey") ?? "").trim();
  if (!storageKey) {
    return { file: null };
  }

  const rawProvider = String(formData.get("regStorageProvider") ?? "supabase")
    .trim()
    .toLowerCase();
  const storageProvider: StorageProviderType =
    rawProvider === "r2" ? "r2" : "supabase";
  const storageBucket = String(
    formData.get("regStorageBucket") ?? KNOWLEDGE_FILES_BUCKET
  ).trim();
  const originalName = String(formData.get("regOriginalName") ?? "").trim();
  const mimeType = String(formData.get("regMimeType") ?? "")
    .trim()
    .toLowerCase();
  const sizeBytes = Number(formData.get("regSizeBytes") ?? 0);

  if (storageBucket !== KNOWLEDGE_FILES_BUCKET) {
    return { file: null, error: "Некоректний бакет файлу регламенту." };
  }
  if (
    !storageKey.startsWith("ekta-regulations/") ||
    storageKey.includes("..")
  ) {
    return { file: null, error: "Некоректний шлях файлу регламенту." };
  }
  if (!originalName || originalName.length > MAX_FILE_NAME_LENGTH) {
    return { file: null, error: "Некоректна назва файлу регламенту." };
  }
  if (!isAllowedMemoMimeType(mimeType)) {
    return {
      file: null,
      error:
        "Непідтримуваний формат файлу. Дозволені PDF, PNG, JPG, WebP, DOC, DOCX.",
    };
  }
  if (
    !Number.isFinite(sizeBytes) ||
    sizeBytes <= 0 ||
    sizeBytes > MAX_KNOWLEDGE_FILE_SIZE_BYTES
  ) {
    return {
      file: null,
      error: "Розмір файлу регламенту має бути від 1 байта до 20 МБ.",
    };
  }

  return {
    file: {
      storageProvider,
      storageBucket,
      storageKey,
      originalName,
      mimeType,
      sizeBytes: Math.round(sizeBytes),
    },
  };
}

async function cleanupStoredFilesByIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  fileIds: string[]
): Promise<void> {
  const uniqueIds = Array.from(new Set(fileIds.filter((id) => UUID_PATTERN.test(id))));
  if (uniqueIds.length === 0) {
    return;
  }

  const { data: fileRows } = await supabase
    .from("stored_files")
    .select("id, storage_provider, storage_bucket, storage_key")
    .in("id", uniqueIds);

  if (!fileRows || fileRows.length === 0) {
    return;
  }

  await Promise.all(
    fileRows.map(async (fileRow) => {
      const provider: StorageProviderType =
        fileRow.storage_provider === "r2" ? "r2" : "supabase";
      try {
        const storage = await createServerStorageProvider(provider);
        await storage.delete(fileRow.storage_bucket, fileRow.storage_key);
      } catch {
        // Не блокуємо основну операцію при помилці видалення об'єкта сховища
      }
    })
  );

  await supabase.from("stored_files").delete().in("id", uniqueIds);
}

/* ============================================================================
 * Групи сервісів (акордеони)
 * ============================================================================ */

export async function createEktaGroupAction(
  _prevState: EktaActionState,
  formData: FormData
): Promise<EktaActionState> {
  const admin = await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  const isActive = String(formData.get("isActive") ?? "true") === "true";

  if (!name) {
    return { status: "error", message: "Вкажіть назву групи сервісів." };
  }
  if (name.length > MAX_GROUP_NAME) {
    return {
      status: "error",
      message: `Назва групи не може перевищувати ${MAX_GROUP_NAME} символів.`,
    };
  }

  const supabase = await createClient();
  const { data: lastRow } = await supabase
    .from("ekta_service_groups")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextOrder = (lastRow?.sort_order ?? -1) + 1;

  const { error } = await supabase.from("ekta_service_groups").insert({
    name,
    is_active: isActive,
    sort_order: nextOrder,
    created_by: admin.id,
    updated_by: admin.id,
  });

  if (error) {
    return {
      status: "error",
      message: `Не вдалося створити групу: ${error.message}`,
    };
  }

  revalidatePath(EKTA_PATH);
  return { status: "success", message: `Групу «${name}» додано.` };
}

export async function updateEktaGroupAction(
  _prevState: EktaActionState,
  formData: FormData
): Promise<EktaActionState> {
  const admin = await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const isActive = String(formData.get("isActive") ?? "true") === "true";

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор групи." };
  }
  if (!name) {
    return { status: "error", message: "Вкажіть назву групи сервісів." };
  }
  if (name.length > MAX_GROUP_NAME) {
    return {
      status: "error",
      message: `Назва групи не може перевищувати ${MAX_GROUP_NAME} символів.`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("ekta_service_groups")
    .update({
      name,
      is_active: isActive,
      updated_by: admin.id,
    })
    .eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося оновити групу: ${error.message}`,
    };
  }

  revalidatePath(EKTA_PATH);
  return { status: "success", message: `Групу «${name}» оновлено.` };
}

export async function toggleEktaGroupActiveAction(
  id: string,
  nextActive: boolean
): Promise<EktaActionState> {
  const admin = await requireAdmin();

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор групи." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("ekta_service_groups")
    .update({ is_active: nextActive, updated_by: admin.id })
    .eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося змінити видимість групи: ${error.message}`,
    };
  }

  revalidatePath(EKTA_PATH);
  return {
    status: "success",
    message: nextActive
      ? "Групу відображено для користувачів."
      : "Групу приховано від користувачів.",
  };
}

export async function reorderEktaGroupsAction(
  orderedIds: string[]
): Promise<EktaActionState> {
  const admin = await requireAdmin();

  const normalized = orderedIds
    .map((id) => id.trim())
    .filter((id) => UUID_PATTERN.test(id));
  const uniqueIds = new Set(normalized);

  if (normalized.length === 0 || uniqueIds.size !== normalized.length) {
    return { status: "error", message: "Некоректний список для сортування." };
  }

  const supabase = await createClient();
  const { data: existingRows, error: fetchError } = await supabase
    .from("ekta_service_groups")
    .select("id")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (fetchError || !existingRows) {
    return { status: "error", message: "Не вдалося завантажити групи." };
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
        .from("ekta_service_groups")
        .update({ sort_order: index, updated_by: admin.id })
        .eq("id", id)
    )
  );

  const failed = results.find((res) => res.error);
  if (failed?.error) {
    return {
      status: "error",
      message: `Не вдалося зберегти порядок груп: ${failed.error.message}`,
    };
  }

  revalidatePath(EKTA_PATH);
  return { status: "success", message: null };
}

export async function deleteEktaGroupAction(
  id: string
): Promise<EktaActionState> {
  await requireAdmin();

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор групи." };
  }

  const supabase = await createClient();
  const { data: serviceFiles } = await supabase
    .from("ekta_services")
    .select("regulation_file_id")
    .eq("group_id", id)
    .not("regulation_file_id", "is", null);

  const fileIds = (serviceFiles ?? [])
    .map((row) => row.regulation_file_id)
    .filter((fid): fid is string => Boolean(fid));

  const { error } = await supabase
    .from("ekta_service_groups")
    .delete()
    .eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити групу: ${error.message}`,
    };
  }

  await cleanupStoredFilesByIds(supabase, fileIds);
  revalidatePath(EKTA_PATH);
  return { status: "success", message: "Групу та її послуги видалено." };
}

export async function clearAllEktaGroupsAction(): Promise<EktaActionState> {
  await requireAdmin();

  const supabase = await createClient();
  const { data: serviceFiles } = await supabase
    .from("ekta_services")
    .select("regulation_file_id")
    .not("regulation_file_id", "is", null);

  const fileIds = (serviceFiles ?? [])
    .map((row) => row.regulation_file_id)
    .filter((fid): fid is string => Boolean(fid));

  const { data: deletedGroups, error } = await supabase
    .from("ekta_service_groups")
    .delete()
    .not("id", "is", null)
    .select("id");

  if (error) {
    return {
      status: "error",
      message: `Не вдалося очистити сервіси ЕКТА: ${error.message}`,
    };
  }

  await cleanupStoredFilesByIds(supabase, fileIds);
  revalidatePath(EKTA_PATH);
  const count = deletedGroups?.length ?? 0;
  return {
    status: "success",
    message:
      count > 0
        ? `Очищено всі групи сервісів ЕКТА (${count}).`
        : "Список груп уже порожній.",
  };
}

/* ============================================================================
 * Позиції послуг усередині груп
 * ============================================================================ */

export async function createEktaServiceAction(
  _prevState: EktaActionState,
  formData: FormData
): Promise<EktaActionState> {
  const admin = await requireAdmin();

  const groupId = String(formData.get("groupId") ?? "").trim();
  const productCode = String(formData.get("productCode") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const isActive = String(formData.get("isActive") ?? "true") === "true";

  if (!UUID_PATTERN.test(groupId)) {
    return { status: "error", message: "Оберіть коректну групу сервісів." };
  }
  if (!productCode) {
    return { status: "error", message: "Вкажіть код товару." };
  }
  if (productCode.length > MAX_PRODUCT_CODE) {
    return {
      status: "error",
      message: `Код товару не може перевищувати ${MAX_PRODUCT_CODE} символів.`,
    };
  }
  if (!name) {
    return { status: "error", message: "Вкажіть найменування послуги." };
  }
  if (name.length > MAX_SERVICE_NAME) {
    return {
      status: "error",
      message: `Найменування не може перевищувати ${MAX_SERVICE_NAME} символів.`,
    };
  }

  const parsedPrice = parsePriceInput(formData.get("price"));
  if (parsedPrice.value === null) {
    return {
      status: "error",
      message: parsedPrice.error ?? "Некоректна ціна.",
    };
  }

  const parsedFile = parseUploadedRegulationPayload(formData);
  if (parsedFile.error) {
    return { status: "error", message: parsedFile.error };
  }

  const supabase = await createClient();
  let regulationFileId: string | null = null;

  if (parsedFile.file) {
    const { data: createdFile, error: fileError } = await supabase
      .from("stored_files")
      .insert({
        storage_provider: parsedFile.file.storageProvider,
        storage_bucket: parsedFile.file.storageBucket,
        storage_key: parsedFile.file.storageKey,
        original_name: parsedFile.file.originalName,
        mime_type: parsedFile.file.mimeType,
        size_bytes: parsedFile.file.sizeBytes,
        uploaded_by: admin.id,
      })
      .select("id")
      .single();

    if (fileError || !createdFile) {
      return {
        status: "error",
        message: `Не вдалося зберегти файл регламенту: ${fileError?.message ?? "Невідома помилка"}`,
      };
    }

    regulationFileId = createdFile.id;
  }

  const { data: lastRow } = await supabase
    .from("ekta_services")
    .select("sort_order")
    .eq("group_id", groupId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextOrder = (lastRow?.sort_order ?? -1) + 1;

  const { error: insertError } = await supabase.from("ekta_services").insert({
    group_id: groupId,
    product_code: productCode,
    name,
    price: parsedPrice.value,
    regulation_file_id: regulationFileId,
    sort_order: nextOrder,
    is_active: isActive,
    created_by: admin.id,
    updated_by: admin.id,
  });

  if (insertError) {
    if (regulationFileId) {
      await supabase.from("stored_files").delete().eq("id", regulationFileId);
    }
    return {
      status: "error",
      message: `Не вдалося додати послугу: ${insertError.message}`,
    };
  }

  revalidatePath(EKTA_PATH);
  return { status: "success", message: `Послугу «${name}» додано.` };
}

export async function updateEktaServiceAction(
  _prevState: EktaActionState,
  formData: FormData
): Promise<EktaActionState> {
  const admin = await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  const groupId = String(formData.get("groupId") ?? "").trim();
  const productCode = String(formData.get("productCode") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const isActive = String(formData.get("isActive") ?? "true") === "true";
  const removeExistingFile =
    String(formData.get("removeRegulationFile") ?? "false") === "true";

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор послуги." };
  }
  if (!UUID_PATTERN.test(groupId)) {
    return { status: "error", message: "Оберіть коректну групу сервісів." };
  }
  if (!productCode) {
    return { status: "error", message: "Вкажіть код товару." };
  }
  if (productCode.length > MAX_PRODUCT_CODE) {
    return {
      status: "error",
      message: `Код товару не може перевищувати ${MAX_PRODUCT_CODE} символів.`,
    };
  }
  if (!name) {
    return { status: "error", message: "Вкажіть найменування послуги." };
  }
  if (name.length > MAX_SERVICE_NAME) {
    return {
      status: "error",
      message: `Найменування не може перевищувати ${MAX_SERVICE_NAME} символів.`,
    };
  }

  const parsedPrice = parsePriceInput(formData.get("price"));
  if (parsedPrice.value === null) {
    return {
      status: "error",
      message: parsedPrice.error ?? "Некоректна ціна.",
    };
  }

  const parsedFile = parseUploadedRegulationPayload(formData);
  if (parsedFile.error) {
    return { status: "error", message: parsedFile.error };
  }

  const supabase = await createClient();
  const { data: existing, error: fetchError } = await supabase
    .from("ekta_services")
    .select("id, regulation_file_id")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return { status: "error", message: "Послугу не знайдено." };
  }

  let nextFileId: string | null = existing.regulation_file_id;
  let newCreatedFileId: string | null = null;
  let oldFileToCleanup: string | null = null;

  if (parsedFile.file) {
    const { data: createdFile, error: fileError } = await supabase
      .from("stored_files")
      .insert({
        storage_provider: parsedFile.file.storageProvider,
        storage_bucket: parsedFile.file.storageBucket,
        storage_key: parsedFile.file.storageKey,
        original_name: parsedFile.file.originalName,
        mime_type: parsedFile.file.mimeType,
        size_bytes: parsedFile.file.sizeBytes,
        uploaded_by: admin.id,
      })
      .select("id")
      .single();

    if (fileError || !createdFile) {
      return {
        status: "error",
        message: `Не вдалося зберегти файл регламенту: ${fileError?.message ?? "Невідома помилка"}`,
      };
    }

    newCreatedFileId = createdFile.id;
    nextFileId = createdFile.id;
    if (existing.regulation_file_id) {
      oldFileToCleanup = existing.regulation_file_id;
    }
  } else if (removeExistingFile && existing.regulation_file_id) {
    nextFileId = null;
    oldFileToCleanup = existing.regulation_file_id;
  }

  const { error: updateError } = await supabase
    .from("ekta_services")
    .update({
      group_id: groupId,
      product_code: productCode,
      name,
      price: parsedPrice.value,
      regulation_file_id: nextFileId,
      is_active: isActive,
      updated_by: admin.id,
    })
    .eq("id", id);

  if (updateError) {
    if (newCreatedFileId) {
      await supabase.from("stored_files").delete().eq("id", newCreatedFileId);
    }
    return {
      status: "error",
      message: `Не вдалося оновити послугу: ${updateError.message}`,
    };
  }

  if (oldFileToCleanup) {
    await cleanupStoredFilesByIds(supabase, [oldFileToCleanup]);
  }

  revalidatePath(EKTA_PATH);
  return { status: "success", message: `Послугу «${name}» оновлено.` };
}

export async function toggleEktaServiceActiveAction(
  id: string,
  nextActive: boolean
): Promise<EktaActionState> {
  const admin = await requireAdmin();

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор послуги." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("ekta_services")
    .update({ is_active: nextActive, updated_by: admin.id })
    .eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося змінити видимість послуги: ${error.message}`,
    };
  }

  revalidatePath(EKTA_PATH);
  return {
    status: "success",
    message: nextActive ? "Послугу відображено." : "Послугу приховано.",
  };
}

export async function reorderEktaServicesAction(
  groupId: string,
  orderedIds: string[]
): Promise<EktaActionState> {
  const admin = await requireAdmin();

  if (!UUID_PATTERN.test(groupId)) {
    return { status: "error", message: "Некоректний ідентифікатор групи." };
  }

  const normalized = orderedIds
    .map((id) => id.trim())
    .filter((id) => UUID_PATTERN.test(id));
  const uniqueIds = new Set(normalized);

  if (normalized.length === 0 || uniqueIds.size !== normalized.length) {
    return { status: "error", message: "Некоректний список для сортування." };
  }

  const supabase = await createClient();
  const { data: existingRows, error: fetchError } = await supabase
    .from("ekta_services")
    .select("id")
    .eq("group_id", groupId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (fetchError || !existingRows) {
    return { status: "error", message: "Не вдалося завантажити послуги." };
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
        .from("ekta_services")
        .update({ sort_order: index, updated_by: admin.id })
        .eq("id", id)
        .eq("group_id", groupId)
    )
  );

  const failed = results.find((res) => res.error);
  if (failed?.error) {
    return {
      status: "error",
      message: `Не вдалося зберегти порядок послуг: ${failed.error.message}`,
    };
  }

  revalidatePath(EKTA_PATH);
  return { status: "success", message: null };
}

export async function deleteEktaServiceAction(
  id: string
): Promise<EktaActionState> {
  await requireAdmin();

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор послуги." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("ekta_services")
    .select("regulation_file_id")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("ekta_services").delete().eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити послугу: ${error.message}`,
    };
  }

  if (existing?.regulation_file_id) {
    await cleanupStoredFilesByIds(supabase, [existing.regulation_file_id]);
  }

  revalidatePath(EKTA_PATH);
  return { status: "success", message: "Послугу видалено." };
}
