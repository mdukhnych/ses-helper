"use server";

import { revalidatePath } from "next/cache";
import {
  KNOWLEDGE_FILES_BUCKET,
  MAX_KNOWLEDGE_FILE_SIZE_BYTES,
  isAllowedMemoMimeType,
  type StorageProviderType,
  type WarrantyPricingType,
} from "@ses-helper/shared";
import { requireAdmin } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { createServerStorageProvider } from "@/lib/supabase/storage-server";

export interface WarrantyActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const MAX_NAME_LENGTH = 150;
const MAX_DESCRIPTION_LENGTH = 10000;
const MAX_SHORT_META_LENGTH = 80;
const MAX_FILE_NAME_LENGTH = 255;
const WARRANTY_PATH = "/services/warranty";

interface UploadedMemoPayload {
  storageProvider: StorageProviderType;
  storageBucket: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

function parsePercentInput(
  raw: FormDataEntryValue | null
): { value: number | null; error?: string } {
  const normalized = String(raw ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(",", ".");

  if (!normalized) {
    return { value: null, error: "Вкажіть відсоток від вартості пристрою." };
  }

  if (!/^\d{1,3}(\.\d{1,2})?$/.test(normalized)) {
    return {
      value: null,
      error:
        "Відсоток має бути числом до 2 знаків після коми (напр. 12 або 12,5).",
    };
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 100) {
    return {
      value: null,
      error: "Відсоток має бути більшим за 0 і не перевищувати 100%.",
    };
  }

  return { value: parsed };
}

function parseUploadedMemoPayload(formData: FormData): {
  memo: UploadedMemoPayload | null;
  error?: string;
} {
  const storageKey = String(formData.get("memoStorageKey") ?? "").trim();
  if (!storageKey) {
    return { memo: null };
  }

  const rawProvider = String(formData.get("memoStorageProvider") ?? "supabase")
    .trim()
    .toLowerCase();
  const storageProvider: StorageProviderType =
    rawProvider === "r2" ? "r2" : "supabase";
  const storageBucket = String(
    formData.get("memoStorageBucket") ?? KNOWLEDGE_FILES_BUCKET
  ).trim();
  const originalName = String(formData.get("memoOriginalName") ?? "").trim();
  const mimeType = String(formData.get("memoMimeType") ?? "")
    .trim()
    .toLowerCase();
  const sizeBytes = Number(formData.get("memoSizeBytes") ?? 0);

  if (storageBucket !== KNOWLEDGE_FILES_BUCKET) {
    return { memo: null, error: "Некоректний бакет файлу пам'ятки." };
  }
  if (
    !storageKey.startsWith("warranty-memos/") ||
    storageKey.includes("..")
  ) {
    return { memo: null, error: "Некоректний шлях файлу пам'ятки." };
  }
  if (!originalName || originalName.length > MAX_FILE_NAME_LENGTH) {
    return { memo: null, error: "Некоректна назва файлу пам'ятки." };
  }
  if (!isAllowedMemoMimeType(mimeType)) {
    return {
      memo: null,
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
      memo: null,
      error: "Розмір файлу пам'ятки має бути від 1 байта до 20 МБ.",
    };
  }

  return {
    memo: {
      storageProvider,
      storageBucket,
      storageKey,
      originalName,
      mimeType,
      sizeBytes: Math.round(sizeBytes),
    },
  };
}

async function cleanupStoredFileById(
  supabase: Awaited<ReturnType<typeof createClient>>,
  fileId: string
): Promise<void> {
  const { data: fileRow } = await supabase
    .from("stored_files")
    .select("id, storage_provider, storage_bucket, storage_key")
    .eq("id", fileId)
    .maybeSingle();

  if (!fileRow) {
    return;
  }

  const provider: StorageProviderType =
    fileRow.storage_provider === "r2" ? "r2" : "supabase";

  try {
    const storage = await createServerStorageProvider(provider);
    await storage.delete(fileRow.storage_bucket, fileRow.storage_key);
  } catch {
    // Об'єкт міг бути вже видалений у сховищі — все одно прибираємо запис метаданих.
  }

  await supabase.from("stored_files").delete().eq("id", fileId);
}

export async function createWarrantyAction(
  _prevState: WarrantyActionState,
  formData: FormData
): Promise<WarrantyActionState> {
  const admin = await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  const rawPricingType = String(formData.get("pricingType") ?? "percent");
  const pricingType: WarrantyPricingType =
    rawPricingType === "price_list" ? "price_list" : "percent";
  const description = String(formData.get("description") ?? "").trim();
  const term = String(formData.get("term") ?? "").trim() || null;
  const claimsLimit = String(formData.get("claimsLimit") ?? "").trim() || null;
  const isActive = String(formData.get("isActive") ?? "true") === "true";

  if (!name) {
    return { status: "error", message: "Вкажіть назву послуги." };
  }
  if (name.length > MAX_NAME_LENGTH) {
    return {
      status: "error",
      message: `Назва послуги не може перевищувати ${MAX_NAME_LENGTH} символів.`,
    };
  }
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return {
      status: "error",
      message: `Опис не може перевищувати ${MAX_DESCRIPTION_LENGTH} символів.`,
    };
  }
  if (term && term.length > MAX_SHORT_META_LENGTH) {
    return {
      status: "error",
      message: `Поле «Термін» не може перевищувати ${MAX_SHORT_META_LENGTH} символів.`,
    };
  }
  if (claimsLimit && claimsLimit.length > MAX_SHORT_META_LENGTH) {
    return {
      status: "error",
      message: `Поле «Кількість звернень» не може перевищувати ${MAX_SHORT_META_LENGTH} символів.`,
    };
  }

  let percentValue: number | null = null;
  if (pricingType === "percent") {
    const percent = parsePercentInput(formData.get("percent"));
    if (percent.error || percent.value === null) {
      return {
        status: "error",
        message: percent.error ?? "Некоректний відсоток.",
      };
    }
    percentValue = percent.value;
  }

  const parsedMemo =
    pricingType === "percent"
      ? parseUploadedMemoPayload(formData)
      : { memo: null };
  if (parsedMemo.error) {
    return { status: "error", message: parsedMemo.error };
  }

  const supabase = await createClient();

  let memoFileId: string | null = null;
  if (parsedMemo.memo) {
    const { data: createdFile, error: fileError } = await supabase
      .from("stored_files")
      .insert({
        storage_provider: parsedMemo.memo.storageProvider,
        storage_bucket: parsedMemo.memo.storageBucket,
        storage_key: parsedMemo.memo.storageKey,
        original_name: parsedMemo.memo.originalName,
        mime_type: parsedMemo.memo.mimeType,
        size_bytes: parsedMemo.memo.sizeBytes,
        uploaded_by: admin.id,
      })
      .select("id")
      .single();

    if (fileError || !createdFile) {
      return {
        status: "error",
        message: `Не вдалося зберегти метадані пам'ятки: ${fileError?.message ?? "Невідома помилка"}`,
      };
    }
    memoFileId = createdFile.id;
  }

  const { data: lastRow } = await supabase
    .from("warranty_protections")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextSortOrder = (lastRow?.sort_order ?? -1) + 1;

  const { error } = await supabase.from("warranty_protections").insert({
    name,
    pricing_type: pricingType,
    percent: percentValue,
    description,
    term,
    claims_limit: claimsLimit,
    memo_file_id: memoFileId,
    is_active: isActive,
    sort_order: nextSortOrder,
    created_by: admin.id,
    updated_by: admin.id,
  });

  if (error) {
    if (memoFileId) {
      await cleanupStoredFileById(supabase, memoFileId);
    }
    return {
      status: "error",
      message: `Не вдалося додати послугу: ${error.message}`,
    };
  }

  revalidatePath(WARRANTY_PATH);
  return { status: "success", message: `Послугу «${name}» додано.` };
}

export async function updateWarrantyAction(
  _prevState: WarrantyActionState,
  formData: FormData
): Promise<WarrantyActionState> {
  const admin = await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const rawPricingType = String(formData.get("pricingType") ?? "percent");
  const pricingType: WarrantyPricingType =
    rawPricingType === "price_list" ? "price_list" : "percent";
  const description = String(formData.get("description") ?? "").trim();
  const term = String(formData.get("term") ?? "").trim() || null;
  const claimsLimit = String(formData.get("claimsLimit") ?? "").trim() || null;
  const isActive = String(formData.get("isActive") ?? "true") === "true";
  const removeMemo = String(formData.get("removeMemo") ?? "false") === "true";

  if (!id) {
    return { status: "error", message: "Не вказано послугу для оновлення." };
  }
  if (!name) {
    return { status: "error", message: "Вкажіть назву послуги." };
  }
  if (name.length > MAX_NAME_LENGTH) {
    return {
      status: "error",
      message: `Назва послуги не може перевищувати ${MAX_NAME_LENGTH} символів.`,
    };
  }
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return {
      status: "error",
      message: `Опис не може перевищувати ${MAX_DESCRIPTION_LENGTH} символів.`,
    };
  }
  if (term && term.length > MAX_SHORT_META_LENGTH) {
    return {
      status: "error",
      message: `Поле «Термін» не може перевищувати ${MAX_SHORT_META_LENGTH} символів.`,
    };
  }
  if (claimsLimit && claimsLimit.length > MAX_SHORT_META_LENGTH) {
    return {
      status: "error",
      message: `Поле «Кількість звернень» не може перевищувати ${MAX_SHORT_META_LENGTH} символів.`,
    };
  }

  let percentValue: number | null = null;
  if (pricingType === "percent") {
    const percent = parsePercentInput(formData.get("percent"));
    if (percent.error || percent.value === null) {
      return {
        status: "error",
        message: percent.error ?? "Некоректний відсоток.",
      };
    }
    percentValue = percent.value;
  }

  const parsedMemo =
    pricingType === "percent"
      ? parseUploadedMemoPayload(formData)
      : { memo: null };
  if (parsedMemo.error) {
    return { status: "error", message: parsedMemo.error };
  }

  const supabase = await createClient();

  const { data: existingRow, error: existingError } = await supabase
    .from("warranty_protections")
    .select("memo_file_id")
    .eq("id", id)
    .maybeSingle();

  if (existingError || !existingRow) {
    return { status: "error", message: "Послугу не знайдено." };
  }

  const previousMemoFileId = existingRow.memo_file_id;
  let nextMemoFileId: string | null =
    pricingType === "price_list" ? null : previousMemoFileId;
  let newlyCreatedFileId: string | null = null;

  if (pricingType === "percent" && parsedMemo.memo) {
    const { data: createdFile, error: fileError } = await supabase
      .from("stored_files")
      .insert({
        storage_provider: parsedMemo.memo.storageProvider,
        storage_bucket: parsedMemo.memo.storageBucket,
        storage_key: parsedMemo.memo.storageKey,
        original_name: parsedMemo.memo.originalName,
        mime_type: parsedMemo.memo.mimeType,
        size_bytes: parsedMemo.memo.sizeBytes,
        uploaded_by: admin.id,
      })
      .select("id")
      .single();

    if (fileError || !createdFile) {
      return {
        status: "error",
        message: `Не вдалося зберегти метадані пам'ятки: ${fileError?.message ?? "Невідома помилка"}`,
      };
    }
    newlyCreatedFileId = createdFile.id;
    nextMemoFileId = createdFile.id;
  } else if (pricingType === "percent" && removeMemo) {
    nextMemoFileId = null;
  }

  const { error } = await supabase
    .from("warranty_protections")
    .update({
      name,
      pricing_type: pricingType,
      percent: percentValue,
      description,
      term,
      claims_limit: claimsLimit,
      memo_file_id: nextMemoFileId,
      is_active: isActive,
      updated_by: admin.id,
    })
    .eq("id", id);

  if (error) {
    if (newlyCreatedFileId) {
      await cleanupStoredFileById(supabase, newlyCreatedFileId);
    }
    return {
      status: "error",
      message: `Не вдалося оновити послугу: ${error.message}`,
    };
  }

  if (
    previousMemoFileId &&
    previousMemoFileId !== nextMemoFileId
  ) {
    await cleanupStoredFileById(supabase, previousMemoFileId);
  }

  revalidatePath(WARRANTY_PATH);
  return { status: "success", message: `Послугу «${name}» оновлено.` };
}

export async function toggleWarrantyActiveAction(
  _prevState: WarrantyActionState,
  formData: FormData
): Promise<WarrantyActionState> {
  const admin = await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  const nextActive = String(formData.get("nextActive") ?? "") === "true";

  if (!id) {
    return { status: "error", message: "Не вказано послугу." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("warranty_protections")
    .update({
      is_active: nextActive,
      updated_by: admin.id,
    })
    .eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося змінити видимість: ${error.message}`,
    };
  }

  revalidatePath(WARRANTY_PATH);
  return {
    status: "success",
    message: nextActive
      ? "Послугу опубліковано."
      : "Послугу приховано від користувачів.",
  };
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function reorderWarrantyListAction(
  orderedIds: string[]
): Promise<WarrantyActionState> {
  const admin = await requireAdmin();

  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    return { status: "error", message: "Порожній список для сортування." };
  }

  const normalizedIds = orderedIds.map((id) => String(id).trim());
  const uniqueIds = new Set(normalizedIds);
  if (
    uniqueIds.size !== normalizedIds.length ||
    normalizedIds.some((id) => !UUID_PATTERN.test(id))
  ) {
    return { status: "error", message: "Некоректний список послуг для сортування." };
  }

  const supabase = await createClient();
  const { data: existingRows, error: listError } = await supabase
    .from("warranty_protections")
    .select("id")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (listError || !existingRows) {
    return {
      status: "error",
      message: "Не вдалося завантажити список послуг для сортування.",
    };
  }

  const existingIdSet = new Set(existingRows.map((row) => row.id));
  const validOrdered = normalizedIds.filter((id) => existingIdSet.has(id));
  const remaining = existingRows
    .map((row) => row.id)
    .filter((id) => !uniqueIds.has(id));
  const finalOrder = [...validOrdered, ...remaining];

  const updates = finalOrder.map((id, index) =>
    supabase
      .from("warranty_protections")
      .update({ sort_order: index, updated_by: admin.id })
      .eq("id", id)
  );

  const results = await Promise.all(updates);
  const failed = results.find((res) => res.error);
  if (failed?.error) {
    return {
      status: "error",
      message: `Не вдалося зберегти порядок: ${failed.error.message}`,
    };
  }

  revalidatePath(WARRANTY_PATH);
  return { status: "success", message: null };
}

export async function deleteWarrantyAction(
  _prevState: WarrantyActionState,
  formData: FormData
): Promise<WarrantyActionState> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { status: "error", message: "Не вказано послугу." };
  }

  const supabase = await createClient();
  const { data: existingRow } = await supabase
    .from("warranty_protections")
    .select("memo_file_id")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase
    .from("warranty_protections")
    .delete()
    .eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити послугу: ${error.message}`,
    };
  }

  if (existingRow?.memo_file_id) {
    await cleanupStoredFileById(supabase, existingRow.memo_file_id);
  }

  revalidatePath(WARRANTY_PATH);
  return { status: "success", message: "Послугу видалено." };
}

export async function clearAllWarrantiesAction(): Promise<WarrantyActionState> {
  await requireAdmin();

  const supabase = await createClient();
  const { data: rows, error: listError } = await supabase
    .from("warranty_protections")
    .select("id, memo_file_id");

  if (listError) {
    return {
      status: "error",
      message: `Не вдалося отримати список послуг: ${listError.message}`,
    };
  }

  const allRows = rows ?? [];
  if (allRows.length === 0) {
    return { status: "success", message: "Список послуг вже порожній." };
  }

  const ids = allRows.map((row) => row.id);
  const memoFileIds = allRows
    .map((row) => row.memo_file_id)
    .filter((fileId): fileId is string => Boolean(fileId));

  const { error: deleteError } = await supabase
    .from("warranty_protections")
    .delete()
    .in("id", ids);

  if (deleteError) {
    return {
      status: "error",
      message: `Не вдалося очистити послуги: ${deleteError.message}`,
    };
  }

  for (const fileId of memoFileIds) {
    await cleanupStoredFileById(supabase, fileId);
  }

  revalidatePath(WARRANTY_PATH);
  return {
    status: "success",
    message: `Усі послуги очищено (видалено: ${ids.length}).`,
  };
}

export async function saveWarrantyDefaultViewAction(
  _prevState: WarrantyActionState,
  formData: FormData
): Promise<WarrantyActionState> {
  const admin = await requireAdmin();

  const rawLayout = String(formData.get("layout") ?? "");
  const rawColumns = Number(formData.get("columns"));

  if (rawLayout !== "list" && rawLayout !== "grid") {
    return { status: "error", message: "Некоректний режим відображення." };
  }
  if (rawColumns !== 2 && rawColumns !== 3 && rawColumns !== 4) {
    return { status: "error", message: "Некоректна кількість колонок." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("app_page_settings").upsert(
    {
      page_key: "warranty_protections",
      settings: {
        layout: rawLayout,
        columns: rawColumns,
      },
      updated_by: admin.id,
    },
    { onConflict: "page_key" }
  );

  if (error) {
    return {
      status: "error",
      message: `Не вдалося зберегти вигляд за замовчуванням: ${error.message}`,
    };
  }

  revalidatePath(WARRANTY_PATH);
  return {
    status: "success",
    message:
      rawLayout === "list"
        ? "Початковий вигляд для всіх: список."
        : `Початковий вигляд для всіх: плитки по ${rawColumns} в ряд.`,
  };
}

function normalizeOptionalQrUrl(raw: string): {
  value: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: "" };
  }
  if (trimmed.length > 500) {
    return {
      value: "",
      error: "Посилання для QR-коду не може перевищувати 500 символів.",
    };
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        value: "",
        error: "Посилання для QR-коду має починатися з http:// або https://.",
      };
    }
    return { value: parsed.toString() };
  } catch {
    return {
      value: "",
      error: "Вкажіть коректне посилання для QR-коду (напр. https://samsungshop.com.ua).",
    };
  }
}

export async function saveWarrantyBookletSettingsAction(
  _prevState: WarrantyActionState,
  formData: FormData
): Promise<WarrantyActionState> {
  const admin = await requireAdmin();

  const title = String(formData.get("title") ?? "").trim();
  const hotline = String(formData.get("hotline") ?? "").trim();
  const qrLabel = String(formData.get("qrLabel") ?? "").trim();
  const qrCaption = String(formData.get("qrCaption") ?? "").trim();
  const rawFormat = String(formData.get("defaultFormat") ?? "a4");
  const defaultFormat = rawFormat === "a5" ? "a5" : "a4";
  const autoPack = String(formData.get("autoPack") ?? "false") === "true";
  const qrUrlResult = normalizeOptionalQrUrl(
    String(formData.get("qrUrl") ?? "")
  );

  if (!title) {
    return { status: "error", message: "Вкажіть заголовок шапки буклета." };
  }
  if (title.length > 160) {
    return {
      status: "error",
      message: "Заголовок шапки не може перевищувати 160 символів.",
    };
  }
  if (hotline.length > 160) {
    return {
      status: "error",
      message: "Рядок контактів не може перевищувати 160 символів.",
    };
  }
  if (qrLabel.length > 80 || qrCaption.length > 120) {
    return {
      status: "error",
      message: "Підпис біля QR-коду занадто довгий.",
    };
  }
  if (qrUrlResult.error) {
    return { status: "error", message: qrUrlResult.error };
  }

  const highlights = [0, 1, 2].map((index) => ({
    title: String(formData.get(`highlightTitle${index}`) ?? "").trim().slice(0, 100),
    subtitle: String(formData.get(`highlightSubtitle${index}`) ?? "").trim().slice(0, 140),
  }));

  const supabase = await createClient();
  const { error } = await supabase.from("app_page_settings").upsert(
    {
      page_key: "warranty_booklet",
      settings: {
        title,
        hotline,
        qrLabel,
        qrCaption,
        qrUrl: qrUrlResult.value,
        defaultFormat,
        autoPack,
        highlights,
      },
      updated_by: admin.id,
    },
    { onConflict: "page_key" }
  );

  if (error) {
    return {
      status: "error",
      message: `Не вдалося зберегти налаштування буклета: ${error.message}`,
    };
  }

  revalidatePath(WARRANTY_PATH);
  return {
    status: "success",
    message: "Налаштування PDF-буклета збережено.",
  };
}
