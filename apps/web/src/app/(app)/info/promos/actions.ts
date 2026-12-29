"use server";

import { revalidatePath } from "next/cache";
import {
  KNOWLEDGE_FILES_BUCKET,
  MAX_KNOWLEDGE_FILE_SIZE_BYTES,
  isAllowedPromoFileMimeType,
  type StorageProviderType,
} from "@ses-helper/shared";
import { requireAdmin } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { createServerStorageProvider } from "@/lib/supabase/storage-server";

export interface PromoActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const PROMOS_PATH = "/info/promos";
const MAX_CATEGORY_NAME = 80;
const MAX_PROMO_TITLE = 200;
const MAX_PROMO_DESCRIPTION = 20000;
const MAX_FILE_NAME_LENGTH = 255;
const MAX_PROMO_FILES = 15;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface UploadedPromoFilePayload {
  storageProvider: StorageProviderType;
  storageBucket: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

function parseOptionalDate(
  raw: FormDataEntryValue | null,
  fieldLabel: string
): { value: string | null; error?: string } {
  const value = String(raw ?? "").trim();
  if (!value) {
    return { value: null };
  }
  if (!ISO_DATE_PATTERN.test(value)) {
    return {
      value: null,
      error: `Поле «${fieldLabel}» має некоректний формат дати.`,
    };
  }
  const [y, m, d] = value.split("-").map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return {
      value: null,
      error: `Поле «${fieldLabel}» містить неіснуючу дату.`,
    };
  }
  return { value };
}

function parseNewFilesPayload(formData: FormData): {
  files: UploadedPromoFilePayload[];
  error?: string;
} {
  const raw = String(formData.get("newFilesJson") ?? "").trim();
  if (!raw) {
    return { files: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { files: [], error: "Некоректний формат списку завантажених файлів." };
  }

  if (!Array.isArray(parsed)) {
    return { files: [], error: "Некоректний список завантажених файлів." };
  }
  if (parsed.length > MAX_PROMO_FILES) {
    return {
      files: [],
      error: `Можна прикріпити не більше ${MAX_PROMO_FILES} файлів до однієї акції.`,
    };
  }

  const files: UploadedPromoFilePayload[] = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== "object") {
      return { files: [], error: "Некоректні метадані прикріпленого файлу." };
    }
    const obj = entry as Record<string, unknown>;
    const rawProvider = String(obj.storageProvider ?? "supabase")
      .trim()
      .toLowerCase();
    const storageProvider: StorageProviderType =
      rawProvider === "r2" ? "r2" : "supabase";
    const storageBucket = String(
      obj.storageBucket ?? KNOWLEDGE_FILES_BUCKET
    ).trim();
    const storageKey = String(obj.storageKey ?? "").trim();
    const originalName = String(obj.originalName ?? "").trim();
    const mimeType = String(obj.mimeType ?? "")
      .trim()
      .toLowerCase();
    const sizeBytes = Number(obj.sizeBytes ?? 0);

    if (storageBucket !== KNOWLEDGE_FILES_BUCKET) {
      return { files: [], error: "Некоректний бакет файлу." };
    }
    if (!storageKey.startsWith("promos/") || storageKey.includes("..")) {
      return { files: [], error: "Некоректний шлях файлу." };
    }
    if (!originalName || originalName.length > MAX_FILE_NAME_LENGTH) {
      return { files: [], error: "Некоректна назва файлу." };
    }
    if (!isAllowedPromoFileMimeType(mimeType)) {
      return {
        files: [],
        error:
          "Непідтримуваний формат файлу. Дозволені PDF, PNG, JPG, WebP, DOC, DOCX, XLSX, XLS, CSV.",
      };
    }
    if (
      !Number.isFinite(sizeBytes) ||
      sizeBytes <= 0 ||
      sizeBytes > MAX_KNOWLEDGE_FILE_SIZE_BYTES
    ) {
      return {
        files: [],
        error: "Розмір кожного файлу має бути від 1 байта до 20 МБ.",
      };
    }

    files.push({
      storageProvider,
      storageBucket,
      storageKey,
      originalName,
      mimeType,
      sizeBytes,
    });
  }

  return { files };
}

function parseUuidList(raw: FormDataEntryValue | null): string[] {
  const str = String(raw ?? "").trim();
  if (!str) {
    return [];
  }
  try {
    const parsed = JSON.parse(str);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((item) => String(item).trim())
      .filter((item) => UUID_PATTERN.test(item));
  } catch {
    return [];
  }
}

async function cleanupStoredFilesByIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  fileIds: string[]
): Promise<number> {
  const uniqueIds = Array.from(new Set(fileIds)).filter((id) =>
    UUID_PATTERN.test(id)
  );
  if (uniqueIds.length === 0) {
    return 0;
  }

  const { data: fileRows } = await supabase
    .from("stored_files")
    .select("id, storage_provider, storage_bucket, storage_key")
    .in("id", uniqueIds);

  if (!fileRows || fileRows.length === 0) {
    return 0;
  }

  await supabase.from("stored_files").delete().in("id", uniqueIds);

  const storage = await createServerStorageProvider();
  await Promise.allSettled(
    fileRows.map((file) =>
      storage.delete(file.storage_bucket, file.storage_key)
    )
  );

  return fileRows.length;
}

// ---------------------------------------------------------------------------
// Категорії акцій
// ---------------------------------------------------------------------------

export async function createPromoCategoryAction(
  _prevState: PromoActionState,
  formData: FormData
): Promise<PromoActionState> {
  await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  if (!name) {
    return { status: "error", message: "Вкажіть назву категорії." };
  }
  if (name.length > MAX_CATEGORY_NAME) {
    return {
      status: "error",
      message: `Назва категорії не повинна перевищувати ${MAX_CATEGORY_NAME} символів.`,
    };
  }

  const supabase = await createClient();
  const { data: lastRow } = await supabase
    .from("promo_categories")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextSortOrder = (lastRow?.sort_order ?? -1) + 1;

  const { error } = await supabase.from("promo_categories").insert({
    name,
    sort_order: nextSortOrder,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        status: "error",
        message: "Категорія з такою назвою вже існує.",
      };
    }
    return {
      status: "error",
      message: `Не вдалося створити категорію: ${error.message}`,
    };
  }

  revalidatePath(PROMOS_PATH);
  return { status: "success", message: `Категорію «${name}» додано.` };
}

export async function updatePromoCategoryAction(
  _prevState: PromoActionState,
  formData: FormData
): Promise<PromoActionState> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор категорії." };
  }
  if (!name) {
    return { status: "error", message: "Вкажіть назву категорії." };
  }
  if (name.length > MAX_CATEGORY_NAME) {
    return {
      status: "error",
      message: `Назва категорії не повинна перевищувати ${MAX_CATEGORY_NAME} символів.`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("promo_categories")
    .update({ name })
    .eq("id", id);

  if (error) {
    if (error.code === "23505") {
      return {
        status: "error",
        message: "Категорія з такою назвою вже існує.",
      };
    }
    return {
      status: "error",
      message: `Не вдалося оновити категорію: ${error.message}`,
    };
  }

  revalidatePath(PROMOS_PATH);
  return { status: "success", message: `Категорію оновлено на «${name}».` };
}

export async function deletePromoCategoryAction(
  categoryId: string
): Promise<PromoActionState> {
  await requireAdmin();

  const id = categoryId.trim();
  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор категорії." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("promo_categories")
    .delete()
    .eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити категорію: ${error.message}`,
    };
  }

  revalidatePath(PROMOS_PATH);
  return { status: "success", message: "Категорію видалено." };
}

// ---------------------------------------------------------------------------
// Акції та промо
// ---------------------------------------------------------------------------

export async function createPromoAction(
  _prevState: PromoActionState,
  formData: FormData
): Promise<PromoActionState> {
  const admin = await requireAdmin();

  const title = String(formData.get("title") ?? "").trim();
  const rawCategoryId = String(formData.get("categoryId") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const isActive = formData.get("isActive") !== "false";

  if (!title) {
    return { status: "error", message: "Вкажіть назву акції." };
  }
  if (title.length > MAX_PROMO_TITLE) {
    return {
      status: "error",
      message: `Назва акції не повинна перевищувати ${MAX_PROMO_TITLE} символів.`,
    };
  }
  if (description.length > MAX_PROMO_DESCRIPTION) {
    return {
      status: "error",
      message: `Опис акції не повинен перевищувати ${MAX_PROMO_DESCRIPTION} символів.`,
    };
  }

  const categoryId =
    rawCategoryId && UUID_PATTERN.test(rawCategoryId) ? rawCategoryId : null;

  const startsParsed = parseOptionalDate(
    formData.get("startsAt"),
    "Дата початку"
  );
  if (startsParsed.error) {
    return { status: "error", message: startsParsed.error };
  }
  const endsParsed = parseOptionalDate(
    formData.get("endsAt"),
    "Дата закінчення"
  );
  if (endsParsed.error) {
    return { status: "error", message: endsParsed.error };
  }
  if (
    startsParsed.value &&
    endsParsed.value &&
    endsParsed.value < startsParsed.value
  ) {
    return {
      status: "error",
      message: "Дата закінчення не може бути раніше за дату початку.",
    };
  }

  const parsedFiles = parseNewFilesPayload(formData);
  if (parsedFiles.error) {
    return { status: "error", message: parsedFiles.error };
  }

  const supabase = await createClient();

  const { data: insertedPromo, error: promoError } = await supabase
    .from("promos")
    .insert({
      title,
      category_id: categoryId,
      starts_at: startsParsed.value,
      ends_at: endsParsed.value,
      description,
      is_active: isActive,
      created_by: admin.id,
      updated_by: admin.id,
    })
    .select("id")
    .single();

  if (promoError || !insertedPromo) {
    return {
      status: "error",
      message: `Не вдалося створити акцію: ${promoError?.message ?? "невідома помилка"}`,
    };
  }

  if (parsedFiles.files.length > 0) {
    const { data: insertedFiles, error: filesError } = await supabase
      .from("stored_files")
      .insert(
        parsedFiles.files.map((file) => ({
          storage_provider: file.storageProvider,
          storage_bucket: file.storageBucket,
          storage_key: file.storageKey,
          original_name: file.originalName,
          mime_type: file.mimeType,
          size_bytes: file.sizeBytes,
          uploaded_by: admin.id,
        }))
      )
      .select("id");

    if (filesError || !insertedFiles) {
      await supabase.from("promos").delete().eq("id", insertedPromo.id);
      return {
        status: "error",
        message: `Не вдалося зберегти файли акції: ${filesError?.message ?? "невідома помилка"}`,
      };
    }

    const { error: linksError } = await supabase.from("promo_files").insert(
      insertedFiles.map((file, idx) => ({
        promo_id: insertedPromo.id,
        file_id: file.id,
        sort_order: idx,
      }))
    );

    if (linksError) {
      await supabase.from("promos").delete().eq("id", insertedPromo.id);
      await supabase
        .from("stored_files")
        .delete()
        .in(
          "id",
          insertedFiles.map((f) => f.id)
        );
      return {
        status: "error",
        message: `Не вдалося прив'язати файли до акції: ${linksError.message}`,
      };
    }
  }

  revalidatePath(PROMOS_PATH);
  return { status: "success", message: `Акцію «${title}» додано.` };
}

export async function updatePromoAction(
  _prevState: PromoActionState,
  formData: FormData
): Promise<PromoActionState> {
  const admin = await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const rawCategoryId = String(formData.get("categoryId") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const isActive = formData.get("isActive") !== "false";

  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор акції." };
  }
  if (!title) {
    return { status: "error", message: "Вкажіть назву акції." };
  }
  if (title.length > MAX_PROMO_TITLE) {
    return {
      status: "error",
      message: `Назва акції не повинна перевищувати ${MAX_PROMO_TITLE} символів.`,
    };
  }
  if (description.length > MAX_PROMO_DESCRIPTION) {
    return {
      status: "error",
      message: `Опис акції не повинен перевищувати ${MAX_PROMO_DESCRIPTION} символів.`,
    };
  }

  const categoryId =
    rawCategoryId && UUID_PATTERN.test(rawCategoryId) ? rawCategoryId : null;

  const startsParsed = parseOptionalDate(
    formData.get("startsAt"),
    "Дата початку"
  );
  if (startsParsed.error) {
    return { status: "error", message: startsParsed.error };
  }
  const endsParsed = parseOptionalDate(
    formData.get("endsAt"),
    "Дата закінчення"
  );
  if (endsParsed.error) {
    return { status: "error", message: endsParsed.error };
  }
  if (
    startsParsed.value &&
    endsParsed.value &&
    endsParsed.value < startsParsed.value
  ) {
    return {
      status: "error",
      message: "Дата закінчення не може бути раніше за дату початку.",
    };
  }

  const parsedNewFiles = parseNewFilesPayload(formData);
  if (parsedNewFiles.error) {
    return { status: "error", message: parsedNewFiles.error };
  }
  const requestedRemoveIds = parseUuidList(formData.get("removeFileIdsJson"));

  const supabase = await createClient();

  const { data: existingLinks } = await supabase
    .from("promo_files")
    .select("file_id, sort_order")
    .eq("promo_id", id);

  const ownedFileIds = new Set((existingLinks ?? []).map((row) => row.file_id));
  const safeRemoveIds = requestedRemoveIds.filter((fileId) =>
    ownedFileIds.has(fileId)
  );
  const remainingCount = ownedFileIds.size - safeRemoveIds.length;
  if (remainingCount + parsedNewFiles.files.length > MAX_PROMO_FILES) {
    return {
      status: "error",
      message: `До однієї акції можна прикріпити не більше ${MAX_PROMO_FILES} файлів.`,
    };
  }

  const { error: updateError } = await supabase
    .from("promos")
    .update({
      title,
      category_id: categoryId,
      starts_at: startsParsed.value,
      ends_at: endsParsed.value,
      description,
      is_active: isActive,
      updated_by: admin.id,
    })
    .eq("id", id);

  if (updateError) {
    return {
      status: "error",
      message: `Не вдалося оновити акцію: ${updateError.message}`,
    };
  }

  if (parsedNewFiles.files.length > 0) {
    const maxSort = (existingLinks ?? []).reduce(
      (max, row) => Math.max(max, row.sort_order),
      -1
    );

    const { data: insertedFiles, error: filesError } = await supabase
      .from("stored_files")
      .insert(
        parsedNewFiles.files.map((file) => ({
          storage_provider: file.storageProvider,
          storage_bucket: file.storageBucket,
          storage_key: file.storageKey,
          original_name: file.originalName,
          mime_type: file.mimeType,
          size_bytes: file.sizeBytes,
          uploaded_by: admin.id,
        }))
      )
      .select("id");

    if (filesError || !insertedFiles) {
      return {
        status: "error",
        message: `Акцію оновлено, але не вдалося зберегти нові файли: ${filesError?.message ?? "невідома помилка"}`,
      };
    }

    const { error: linksError } = await supabase.from("promo_files").insert(
      insertedFiles.map((file, idx) => ({
        promo_id: id,
        file_id: file.id,
        sort_order: maxSort + 1 + idx,
      }))
    );

    if (linksError) {
      await supabase
        .from("stored_files")
        .delete()
        .in(
          "id",
          insertedFiles.map((f) => f.id)
        );
      return {
        status: "error",
        message: `Не вдалося прив'язати нові файли: ${linksError.message}`,
      };
    }
  }

  if (safeRemoveIds.length > 0) {
    await supabase
      .from("promo_files")
      .delete()
      .eq("promo_id", id)
      .in("file_id", safeRemoveIds);

    await cleanupStoredFilesByIds(supabase, safeRemoveIds);
  }

  revalidatePath(PROMOS_PATH);
  return { status: "success", message: `Акцію «${title}» оновлено.` };
}

export async function togglePromoActiveAction(
  promoId: string,
  nextActive: boolean
): Promise<PromoActionState> {
  const admin = await requireAdmin();

  const id = promoId.trim();
  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор акції." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("promos")
    .update({ is_active: nextActive, updated_by: admin.id })
    .eq("id", id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося змінити видимість акції: ${error.message}`,
    };
  }

  revalidatePath(PROMOS_PATH);
  return {
    status: "success",
    message: nextActive
      ? "Акцію показано користувачам."
      : "Акцію приховано від користувачів.",
  };
}

export async function deletePromoAction(
  promoId: string
): Promise<PromoActionState> {
  await requireAdmin();

  const id = promoId.trim();
  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор акції." };
  }

  const supabase = await createClient();

  const { data: linkRows } = await supabase
    .from("promo_files")
    .select("file_id")
    .eq("promo_id", id);

  const fileIds = (linkRows ?? []).map((row) => row.file_id);

  const { error } = await supabase.from("promos").delete().eq("id", id);
  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити акцію: ${error.message}`,
    };
  }

  await cleanupStoredFilesByIds(supabase, fileIds);

  revalidatePath(PROMOS_PATH);
  return { status: "success", message: "Акцію видалено." };
}

/**
 * Масове видалення відфільтрованого набору акцій (напр., усіх завершених)
 * із повним прибиранням прикріплених файлів у БД та сховищі.
 */
export async function deletePromosByIdsAction(
  promoIds: string[]
): Promise<PromoActionState> {
  await requireAdmin();

  const validIds = Array.from(new Set(promoIds))
    .map((id) => id.trim())
    .filter((id) => UUID_PATTERN.test(id));

  if (validIds.length === 0) {
    return { status: "error", message: "Немає акцій для видалення." };
  }
  if (validIds.length > 500) {
    return {
      status: "error",
      message: "За один раз можна видалити не більше 500 акцій.",
    };
  }

  const supabase = await createClient();

  const { data: linkRows } = await supabase
    .from("promo_files")
    .select("file_id")
    .in("promo_id", validIds);

  const fileIds = (linkRows ?? []).map((row) => row.file_id);

  const { error } = await supabase.from("promos").delete().in("id", validIds);
  if (error) {
    return {
      status: "error",
      message: `Не вдалося очистити акції: ${error.message}`,
    };
  }

  const removedFilesCount = await cleanupStoredFilesByIds(supabase, fileIds);

  revalidatePath(PROMOS_PATH);
  return {
    status: "success",
    message:
      removedFilesCount > 0
        ? `Видалено акцій: ${validIds.length} (та прикріплених файлів: ${removedFilesCount}).`
        : `Видалено акцій: ${validIds.length}.`,
  };
}
