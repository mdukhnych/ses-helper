"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import {
  KNOWLEDGE_FILES_BUCKET,
  MAX_KNOWLEDGE_FILE_SIZE_BYTES,
  buildInstructionFileStorageKey,
  resolvePromoFileMimeType,
} from "@ses-helper/shared";
import { requireAdmin } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { createServerStorageProvider } from "@/lib/supabase/storage-server";

export interface InstructionActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const INSTRUCTIONS_PATH = "/info/instructions";
const MAX_CATEGORY_NAME = 80;
const MAX_TITLE_LENGTH = 200;
const MAX_NOTES_LENGTH = 500;
const MAX_FILE_NAME_LENGTH = 255;
const MAX_BATCH_FILES = 15;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function revalidateInstructionsPath() {
  revalidatePath(INSTRUCTIONS_PATH);
}

function stripExtensionForTitle(fileName: string): string {
  const trimmed = fileName.trim();
  const lastDot = trimmed.lastIndexOf(".");
  if (lastDot <= 0) {
    return trimmed.slice(0, MAX_TITLE_LENGTH);
  }
  return trimmed.slice(0, lastDot).trim().slice(0, MAX_TITLE_LENGTH);
}

async function deleteStoredFilesBestEffort(
  supabase: Awaited<ReturnType<typeof createClient>>,
  fileIds: string[]
) {
  const uniqueIds = Array.from(
    new Set(fileIds.filter((id) => UUID_PATTERN.test(id)))
  );
  if (uniqueIds.length === 0) return;

  const { data: fileRows } = await supabase
    .from("stored_files")
    .select("id, storage_bucket, storage_key")
    .in("id", uniqueIds);

  if (fileRows && fileRows.length > 0) {
    try {
      const storage = await createServerStorageProvider();
      await Promise.allSettled(
        fileRows.map((file) =>
          storage.delete(file.storage_bucket, file.storage_key)
        )
      );
    } catch {
      // Ігноруємо помилку прибирання об'єкта у сховищі — метадані все одно чистимо
    }

    await supabase.from("stored_files").delete().in("id", uniqueIds);
  }
}

async function uploadInstructionFile(
  supabase: Awaited<ReturnType<typeof createClient>>,
  adminId: string,
  file: File
): Promise<{ fileId: string | null; error: string | null }> {
  if (file.size <= 0) {
    return { fileId: null, error: `Файл «${file.name}» порожній.` };
  }
  if (file.size > MAX_KNOWLEDGE_FILE_SIZE_BYTES) {
    return {
      fileId: null,
      error: `Файл «${file.name}» перевищує обмеження 20 МБ.`,
    };
  }

  const mimeType = resolvePromoFileMimeType(file.name, file.type);
  if (!mimeType) {
    return {
      fileId: null,
      error: `Непідтримуваний формат файлу «${file.name}» (дозволено PDF, PNG/JPG/WebP, Word, Excel/CSV).`,
    };
  }

  const uniqueId = crypto.randomUUID();
  const storageKey = buildInstructionFileStorageKey(file.name, uniqueId);

  try {
    const storage = await createServerStorageProvider();
    const arrayBuffer = await file.arrayBuffer();
    const uploadResult = await storage.upload({
      bucket: KNOWLEDGE_FILES_BUCKET,
      key: storageKey,
      body: new Uint8Array(arrayBuffer),
      contentType: mimeType,
      upsert: false,
    });

    const { data: insertedFile, error: dbFileError } = await supabase
      .from("stored_files")
      .insert({
        storage_provider: uploadResult.provider,
        storage_bucket: uploadResult.bucket,
        storage_key: uploadResult.key,
        original_name: file.name.trim().slice(0, MAX_FILE_NAME_LENGTH),
        mime_type: mimeType,
        size_bytes: file.size,
        uploaded_by: adminId,
      })
      .select("id")
      .single();

    if (dbFileError || !insertedFile) {
      await storage
        .delete(uploadResult.bucket, uploadResult.key)
        .catch(() => undefined);
      return {
        fileId: null,
        error: `Не вдалося зберегти метадані файлу «${file.name}»: ${dbFileError?.message ?? "помилка БД"}`,
      };
    }

    return { fileId: insertedFile.id, error: null };
  } catch (err) {
    return {
      fileId: null,
      error:
        err instanceof Error
          ? `Помилка завантаження «${file.name}»: ${err.message}`
          : `Не вдалося завантажити файл «${file.name}».`,
    };
  }
}

/* ============================================================================
 * Категорії інструкцій (довідник для адміна)
 * ============================================================================ */

export async function createInstructionCategoryAction(
  rawName: string
): Promise<InstructionActionState> {
  await requireAdmin();

  const name = String(rawName ?? "")
    .trim()
    .slice(0, MAX_CATEGORY_NAME);
  if (!name) {
    return { status: "error", message: "Вкажіть назву категорії." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("instruction_categories")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);

  const nextSortOrder =
    existing && existing.length > 0 ? existing[0].sort_order + 1 : 0;

  const { error } = await supabase.from("instruction_categories").insert({
    name,
    sort_order: nextSortOrder,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        status: "error",
        message: `Категорія «${name}» уже існує.`,
      };
    }
    return {
      status: "error",
      message: `Не вдалося створити категорію: ${error.message}`,
    };
  }

  revalidateInstructionsPath();
  return { status: "success", message: `Категорію «${name}» додано.` };
}

export async function renameInstructionCategoryAction(
  categoryId: string,
  rawName: string
): Promise<InstructionActionState> {
  await requireAdmin();
  if (!UUID_PATTERN.test(categoryId)) {
    return { status: "error", message: "Некоректний ідентифікатор категорії." };
  }

  const name = String(rawName ?? "")
    .trim()
    .slice(0, MAX_CATEGORY_NAME);
  if (!name) {
    return { status: "error", message: "Назва категорії не може бути порожньою." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("instruction_categories")
    .update({ name })
    .eq("id", categoryId);

  if (error) {
    if (error.code === "23505") {
      return {
        status: "error",
        message: `Категорія «${name}» уже існує.`,
      };
    }
    return {
      status: "error",
      message: `Не вдалося перейменувати категорію: ${error.message}`,
    };
  }

  revalidateInstructionsPath();
  return { status: "success", message: `Категорію перейменовано на «${name}».` };
}

export async function moveInstructionCategoryAction(
  categoryId: string,
  direction: "up" | "down"
): Promise<InstructionActionState> {
  await requireAdmin();
  if (!UUID_PATTERN.test(categoryId)) {
    return { status: "error", message: "Некоректний ідентифікатор категорії." };
  }

  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("instruction_categories")
    .select("id, sort_order")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error || !rows) {
    return { status: "error", message: "Не вдалося завантажити список категорій." };
  }

  const currentIdx = rows.findIndex((row) => row.id === categoryId);
  const swapIdx = direction === "up" ? currentIdx - 1 : currentIdx + 1;
  if (currentIdx < 0 || swapIdx < 0 || swapIdx >= rows.length) {
    return { status: "success", message: null };
  }

  const reordered = [...rows];
  const [moved] = reordered.splice(currentIdx, 1);
  reordered.splice(swapIdx, 0, moved);

  await Promise.all(
    reordered.map((row, idx) =>
      supabase
        .from("instruction_categories")
        .update({ sort_order: idx })
        .eq("id", row.id)
    )
  );

  revalidateInstructionsPath();
  return { status: "success", message: "Порядок категорій оновлено." };
}

export async function deleteInstructionCategoryAction(
  categoryId: string
): Promise<InstructionActionState> {
  await requireAdmin();
  if (!UUID_PATTERN.test(categoryId)) {
    return { status: "error", message: "Некоректний ідентифікатор категорії." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("instruction_categories")
    .delete()
    .eq("id", categoryId);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити категорію: ${error.message}`,
    };
  }

  revalidateInstructionsPath();
  return { status: "success", message: "Категорію видалено." };
}

/* ============================================================================
 * Інструкції (1 рядок = 1 файл)
 * ============================================================================ */

export async function createInstructionAction(
  formData: FormData
): Promise<InstructionActionState> {
  const admin = await requireAdmin();

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File) || fileEntry.size <= 0) {
    return { status: "error", message: "Оберіть файл інструкції." };
  }

  const rawTitle = String(formData.get("title") ?? "").trim();
  const title = (rawTitle || stripExtensionForTitle(fileEntry.name)).slice(
    0,
    MAX_TITLE_LENGTH
  );
  if (!title) {
    return { status: "error", message: "Вкажіть назву інструкції." };
  }

  const rawCategoryId = String(formData.get("categoryId") ?? "").trim();
  const categoryId = UUID_PATTERN.test(rawCategoryId) ? rawCategoryId : null;
  const notes = String(formData.get("notes") ?? "")
    .trim()
    .slice(0, MAX_NOTES_LENGTH);
  const isActive = String(formData.get("isActive") ?? "true") !== "false";

  const supabase = await createClient();
  const uploaded = await uploadInstructionFile(supabase, admin.id, fileEntry);
  if (uploaded.error || !uploaded.fileId) {
    return {
      status: "error",
      message: uploaded.error ?? "Не вдалося завантажити файл.",
    };
  }

  const { error: insertError } = await supabase.from("instructions").insert({
    title,
    category_id: categoryId,
    notes,
    file_id: uploaded.fileId,
    is_active: isActive,
    created_by: admin.id,
    updated_by: admin.id,
  });

  if (insertError) {
    await deleteStoredFilesBestEffort(supabase, [uploaded.fileId]);
    return {
      status: "error",
      message: `Не вдалося зберегти інструкцію: ${insertError.message}`,
    };
  }

  revalidateInstructionsPath();
  return { status: "success", message: `Інструкцію «${title}» додано.` };
}

export async function batchCreateInstructionsAction(
  formData: FormData
): Promise<InstructionActionState> {
  const admin = await requireAdmin();

  const rawFiles = formData
    .getAll("files")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  if (rawFiles.length === 0) {
    return { status: "error", message: "Додайте хоча б один файл." };
  }
  if (rawFiles.length > MAX_BATCH_FILES) {
    return {
      status: "error",
      message: `Максимум ${MAX_BATCH_FILES} файлів за одне пакетне завантаження.`,
    };
  }

  let titles: string[] = [];
  try {
    const parsed = JSON.parse(String(formData.get("titlesJson") ?? "[]"));
    if (Array.isArray(parsed)) {
      titles = parsed.map((item) => String(item ?? "").trim());
    }
  } catch {
    titles = [];
  }

  const rawCategoryId = String(formData.get("categoryId") ?? "").trim();
  const categoryId = UUID_PATTERN.test(rawCategoryId) ? rawCategoryId : null;
  const isActive = String(formData.get("isActive") ?? "true") !== "false";

  const supabase = await createClient();
  let createdCount = 0;
  const errors: string[] = [];

  for (let i = 0; i < rawFiles.length; i += 1) {
    const file = rawFiles[i];
    const title = (titles[i] || stripExtensionForTitle(file.name)).slice(
      0,
      MAX_TITLE_LENGTH
    );

    const uploaded = await uploadInstructionFile(supabase, admin.id, file);
    if (uploaded.error || !uploaded.fileId) {
      errors.push(uploaded.error ?? `Помилка файлу «${file.name}»`);
      continue;
    }

    const { error: insertError } = await supabase.from("instructions").insert({
      title: title || file.name.slice(0, MAX_TITLE_LENGTH),
      category_id: categoryId,
      notes: "",
      file_id: uploaded.fileId,
      is_active: isActive,
      created_by: admin.id,
      updated_by: admin.id,
    });

    if (insertError) {
      await deleteStoredFilesBestEffort(supabase, [uploaded.fileId]);
      errors.push(`«${file.name}»: ${insertError.message}`);
      continue;
    }

    createdCount += 1;
  }

  revalidateInstructionsPath();

  if (createdCount === 0) {
    return {
      status: "error",
      message: errors[0] ?? "Не вдалося завантажити жодного файлу.",
    };
  }

  if (errors.length > 0) {
    return {
      status: "success",
      message: `Додано ${createdCount} з ${rawFiles.length} інструкцій. Пропущено: ${errors[0]}`,
    };
  }

  return {
    status: "success",
    message: `Успішно завантажено інструкцій: ${createdCount}.`,
  };
}

export async function updateInstructionAction(
  formData: FormData
): Promise<InstructionActionState> {
  const admin = await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  if (!UUID_PATTERN.test(id)) {
    return { status: "error", message: "Некоректний ідентифікатор інструкції." };
  }

  const title = String(formData.get("title") ?? "")
    .trim()
    .slice(0, MAX_TITLE_LENGTH);
  if (!title) {
    return { status: "error", message: "Вкажіть назву інструкції." };
  }

  const rawCategoryId = String(formData.get("categoryId") ?? "").trim();
  const categoryId = UUID_PATTERN.test(rawCategoryId) ? rawCategoryId : null;
  const notes = String(formData.get("notes") ?? "")
    .trim()
    .slice(0, MAX_NOTES_LENGTH);
  const isActive = String(formData.get("isActive") ?? "true") !== "false";

  const supabase = await createClient();
  const { data: existing, error: fetchError } = await supabase
    .from("instructions")
    .select("id, file_id")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return { status: "error", message: "Інструкцію не знайдено." };
  }

  const replacementEntry = formData.get("file");
  let nextFileId = existing.file_id;
  let uploadedNewFileId: string | null = null;

  if (replacementEntry instanceof File && replacementEntry.size > 0) {
    const uploaded = await uploadInstructionFile(
      supabase,
      admin.id,
      replacementEntry
    );
    if (uploaded.error || !uploaded.fileId) {
      return {
        status: "error",
        message: uploaded.error ?? "Не вдалося завантажити новий файл.",
      };
    }
    uploadedNewFileId = uploaded.fileId;
    nextFileId = uploaded.fileId;
  }

  const { error: updateError } = await supabase
    .from("instructions")
    .update({
      title,
      category_id: categoryId,
      notes,
      file_id: nextFileId,
      is_active: isActive,
      updated_by: admin.id,
    })
    .eq("id", id);

  if (updateError) {
    if (uploadedNewFileId) {
      await deleteStoredFilesBestEffort(supabase, [uploadedNewFileId]);
    }
    return {
      status: "error",
      message: `Не вдалося оновити інструкцію: ${updateError.message}`,
    };
  }

  if (uploadedNewFileId && existing.file_id !== uploadedNewFileId) {
    await deleteStoredFilesBestEffort(supabase, [existing.file_id]);
  }

  revalidateInstructionsPath();
  return { status: "success", message: `Інструкцію «${title}» оновлено.` };
}

export async function toggleInstructionActiveAction(
  instructionId: string,
  nextActive: boolean
): Promise<InstructionActionState> {
  const admin = await requireAdmin();
  if (!UUID_PATTERN.test(instructionId)) {
    return { status: "error", message: "Некоректний ідентифікатор інструкції." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("instructions")
    .update({ is_active: nextActive, updated_by: admin.id })
    .eq("id", instructionId);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося змінити видимість: ${error.message}`,
    };
  }

  revalidateInstructionsPath();
  return {
    status: "success",
    message: nextActive ? "Інструкцію знову показано." : "Інструкцію приховано.",
  };
}

export async function deleteInstructionAction(
  instructionId: string
): Promise<InstructionActionState> {
  await requireAdmin();
  if (!UUID_PATTERN.test(instructionId)) {
    return { status: "error", message: "Некоректний ідентифікатор інструкції." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("instructions")
    .select("id, title, file_id")
    .eq("id", instructionId)
    .maybeSingle();

  if (!existing) {
    return { status: "error", message: "Інструкцію не знайдено." };
  }

  const { error } = await supabase
    .from("instructions")
    .delete()
    .eq("id", instructionId);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити інструкцію: ${error.message}`,
    };
  }

  await deleteStoredFilesBestEffort(supabase, [existing.file_id]);
  revalidateInstructionsPath();
  return { status: "success", message: `Інструкцію «${existing.title}» видалено.` };
}

export async function deleteInstructionsByIdsAction(
  rawIds: string[]
): Promise<InstructionActionState> {
  await requireAdmin();

  const ids = Array.from(
    new Set(
      (Array.isArray(rawIds) ? rawIds : []).filter((id) =>
        UUID_PATTERN.test(id)
      )
    )
  );

  if (ids.length === 0) {
    return { status: "error", message: "Немає інструкцій для видалення." };
  }

  const supabase = await createClient();
  const { data: rows, error: fetchError } = await supabase
    .from("instructions")
    .select("id, file_id")
    .in("id", ids);

  if (fetchError) {
    return {
      status: "error",
      message: `Не вдалося підготувати видалення: ${fetchError.message}`,
    };
  }

  const targetIds = (rows ?? []).map((r) => r.id);
  const fileIds = (rows ?? []).map((r) => r.file_id);

  if (targetIds.length === 0) {
    return { status: "success", message: "Список інструкцій уже порожній." };
  }

  const { error: deleteError } = await supabase
    .from("instructions")
    .delete()
    .in("id", targetIds);

  if (deleteError) {
    return {
      status: "error",
      message: `Не вдалося видалити інструкції: ${deleteError.message}`,
    };
  }

  await deleteStoredFilesBestEffort(supabase, fileIds);
  revalidateInstructionsPath();
  return {
    status: "success",
    message: `Видалено інструкцій: ${targetIds.length}.`,
  };
}
