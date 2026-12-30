"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import {
  KNOWLEDGE_FILES_BUCKET,
  MAX_KNOWLEDGE_FILE_SIZE_BYTES,
  buildPromoTableSourceStorageKey,
  normalizePromoTableColor,
  normalizePromoTableColumnStyles,
  resolvePromoFileMimeType,
  type Json,
  type PromoTableColor,
  type PromoTableColumnStyle,
} from "@ses-helper/shared";
import { requireAdmin } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { createServerStorageProvider } from "@/lib/supabase/storage-server";

export interface PromoTableActionState {
  status: "idle" | "success" | "error";
  message: string | null;
  sheetId?: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_COLUMNS = 30;
const MAX_ROWS = 5000;
const MAX_SHEET_NAME_LENGTH = 120;
const MAX_HEADER_LENGTH = 120;
const MAX_CELL_LENGTH = 800;
const INSERT_BATCH_SIZE = 500;
const PROMOS_PATH = "/info/promos";
const PROMO_TABLE_PATH = "/info/promos/table";

function revalidatePromoTablePaths() {
  revalidatePath(PROMOS_PATH);
  revalidatePath(PROMO_TABLE_PATH);
}

function buildSearchText(cells: string[]): string {
  return cells
    .map((cell) => cell.trim())
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function normalizeCells(rawCells: unknown[], expectedLength: number): string[] {
  const normalized: string[] = [];
  for (let i = 0; i < expectedLength; i += 1) {
    const raw = rawCells[i];
    const text =
      raw === null || raw === undefined
        ? ""
        : String(raw).trim().slice(0, MAX_CELL_LENGTH);
    normalized.push(text);
  }
  return normalized;
}

async function deleteStoredFilesBestEffort(
  supabase: Awaited<ReturnType<typeof createClient>>,
  fileIds: string[]
) {
  const uniqueIds = Array.from(
    new Set(fileIds.filter((id) => UUID_PATTERN.test(id)))
  );
  if (uniqueIds.length === 0) {
    return;
  }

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
      // Ігноруємо помилку прибирання об'єкта у сховищі — запис із БД видаляємо все одно
    }

    await supabase.from("stored_files").delete().in("id", uniqueIds);
  }
}

async function uploadSourceFileIfProvided(
  supabase: Awaited<ReturnType<typeof createClient>>,
  adminId: string,
  fileEntry: FormDataEntryValue | null
): Promise<{ fileId: string | null; error: string | null }> {
  if (!(fileEntry instanceof File) || fileEntry.size <= 0) {
    return { fileId: null, error: null };
  }

  if (fileEntry.size > MAX_KNOWLEDGE_FILE_SIZE_BYTES) {
    return {
      fileId: null,
      error: "Розмір файлу-оригіналу перевищує 20 МБ.",
    };
  }

  const mimeType = resolvePromoFileMimeType(fileEntry.name, fileEntry.type);
  if (!mimeType) {
    return {
      fileId: null,
      error: "Непідтримуваний формат файлу-оригіналу.",
    };
  }

  const uniqueId = crypto.randomUUID();
  const storageKey = buildPromoTableSourceStorageKey(fileEntry.name, uniqueId);

  try {
    const storage = await createServerStorageProvider();
    const arrayBuffer = await fileEntry.arrayBuffer();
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
        original_name: fileEntry.name.slice(0, 255),
        mime_type: mimeType,
        size_bytes: fileEntry.size,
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
        error: `Не вдалося зберегти файл-оригінал: ${dbFileError?.message ?? "помилка БД"}`,
      };
    }

    return { fileId: insertedFile.id, error: null };
  } catch (err) {
    return {
      fileId: null,
      error:
        err instanceof Error
          ? `Помилка завантаження файлу-оригіналу: ${err.message}`
          : "Не вдалося завантажити файл-оригінал.",
    };
  }
}

/**
 * Створює новий аркуш таблиці акцій або оновлює/доповнює існуючий (зі скріншота AI чи Excel/CSV).
 */
export async function savePromoTableSheetAction(
  formData: FormData
): Promise<PromoTableActionState> {
  const admin = await requireAdmin();

  const rawSheetId = String(formData.get("sheetId") ?? "").trim();
  const rawMode = String(formData.get("mode") ?? "replace").trim();
  const mode: "replace" | "append" | "append_columns" =
    rawMode === "append"
      ? "append"
      : rawMode === "append_columns"
        ? "append_columns"
        : "replace";
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, MAX_SHEET_NAME_LENGTH);

  let rawColumns: unknown[] = [];
  let rawColumnStyles: unknown = [];
  let rawRows: unknown[] = [];
  let rawRowColors: unknown[] = [];

  try {
    const parsedCols = JSON.parse(String(formData.get("columnsJson") ?? "[]"));
    if (Array.isArray(parsedCols)) {
      rawColumns = parsedCols;
    }
  } catch {
    return { status: "error", message: "Некоректний формат колонок таблиці." };
  }

  try {
    const stylesEntry = formData.get("columnStylesJson");
    if (typeof stylesEntry === "string" && stylesEntry.trim()) {
      rawColumnStyles = JSON.parse(stylesEntry);
    }
  } catch {
    rawColumnStyles = [];
  }

  try {
    const parsedRows = JSON.parse(String(formData.get("rowsJson") ?? "[]"));
    if (Array.isArray(parsedRows)) {
      rawRows = parsedRows;
    }
  } catch {
    return { status: "error", message: "Некоректний формат рядків таблиці." };
  }

  try {
    const rowColorsEntry = formData.get("rowColorsJson");
    if (typeof rowColorsEntry === "string" && rowColorsEntry.trim()) {
      const parsedColors = JSON.parse(rowColorsEntry);
      if (Array.isArray(parsedColors)) {
        rawRowColors = parsedColors;
      }
    }
  } catch {
    rawRowColors = [];
  }

  if (rawColumns.length === 0) {
    return {
      status: "error",
      message: "Таблиця повинна містити хоча б одну колонку.",
    };
  }
  if (rawColumns.length > MAX_COLUMNS) {
    return {
      status: "error",
      message: `Забагато колонок (максимум ${MAX_COLUMNS}).`,
    };
  }

  const columns = rawColumns.map((col, idx) => {
    const label = String(col ?? "").trim().slice(0, MAX_HEADER_LENGTH);
    return label || `Колонка ${idx + 1}`;
  });
  const columnStyles = normalizePromoTableColumnStyles(
    rawColumnStyles,
    columns.length
  );

  if (rawRows.length > MAX_ROWS) {
    return {
      status: "error",
      message: `Таблиця перевищує ліміт у ${MAX_ROWS} рядків.`,
    };
  }

  const normalizedRows: {
    cells: string[];
    searchText: string;
    rowColor: PromoTableColor;
  }[] = [];
  for (let i = 0; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    if (!Array.isArray(row)) continue;
    const cells = normalizeCells(row, columns.length);
    const searchText = buildSearchText(cells);
    if (!searchText) continue;
    normalizedRows.push({
      cells,
      searchText,
      rowColor: normalizePromoTableColor(rawRowColors[i]),
    });
  }

  const supabase = await createClient();

  // Створення нового аркуша
  if (!rawSheetId) {
    if (!name) {
      return { status: "error", message: "Вкажіть назву нового аркуша." };
    }

    const uploaded = await uploadSourceFileIfProvided(
      supabase,
      admin.id,
      formData.get("sourceFile")
    );
    if (uploaded.error) {
      return { status: "error", message: uploaded.error };
    }

    const { data: existingSheets } = await supabase
      .from("promo_table_sheets")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1);

    const nextSortOrder =
      existingSheets && existingSheets.length > 0
        ? existingSheets[0].sort_order + 1
        : 0;

    const { data: createdSheet, error: insertSheetError } = await supabase
      .from("promo_table_sheets")
      .insert({
        name,
        columns,
        column_styles: columnStyles as unknown as NonNullable<Json>,
        row_count: normalizedRows.length,
        source_file_id: uploaded.fileId,
        sort_order: nextSortOrder,
        created_by: admin.id,
        updated_by: admin.id,
      })
      .select("id")
      .single();

    if (insertSheetError || !createdSheet) {
      if (uploaded.fileId) {
        await deleteStoredFilesBestEffort(supabase, [uploaded.fileId]);
      }
      return {
        status: "error",
        message: `Не вдалося створити аркуш: ${insertSheetError?.message ?? "помилка БД"}`,
      };
    }

    for (let start = 0; start < normalizedRows.length; start += INSERT_BATCH_SIZE) {
      const batch = normalizedRows
        .slice(start, start + INSERT_BATCH_SIZE)
        .map((row, offset) => ({
          sheet_id: createdSheet.id,
          row_index: start + offset,
          cells: row.cells,
          search_text: row.searchText,
          row_color: row.rowColor,
        }));

      const { error: batchError } = await supabase
        .from("promo_table_rows")
        .insert(batch);

      if (batchError) {
        await supabase
          .from("promo_table_sheets")
          .delete()
          .eq("id", createdSheet.id);
        if (uploaded.fileId) {
          await deleteStoredFilesBestEffort(supabase, [uploaded.fileId]);
        }
        return {
          status: "error",
          message: `Не вдалося зберегти рядки аркуша: ${batchError.message}`,
        };
      }
    }

    revalidatePromoTablePaths();
    return {
      status: "success",
      message: `Аркуш «${name}» створено (${normalizedRows.length} рядків).`,
      sheetId: createdSheet.id,
    };
  }

  // Оновлення або доповнення існуючого аркуша
  if (!UUID_PATTERN.test(rawSheetId)) {
    return { status: "error", message: "Некоректний ідентифікатор аркуша." };
  }

  const { data: existingSheet, error: fetchError } = await supabase
    .from("promo_table_sheets")
    .select("id, name, columns, column_styles, row_count, source_file_id")
    .eq("id", rawSheetId)
    .maybeSingle();

  if (fetchError || !existingSheet) {
    return { status: "error", message: "Аркуш не знайдено." };
  }

  const uploaded = await uploadSourceFileIfProvided(
    supabase,
    admin.id,
    formData.get("sourceFile")
  );
  if (uploaded.error) {
    return { status: "error", message: uploaded.error };
  }

  const nextName = name || existingSheet.name;
  const oldSourceFileId = existingSheet.source_file_id;
  const nextSourceFileId = uploaded.fileId ?? oldSourceFileId;

  if (mode === "append_columns") {
    const existingColumns = Array.isArray(existingSheet.columns)
      ? existingSheet.columns.map(
          (col, idx) => String(col ?? "").trim() || `Колонка ${idx + 1}`
        )
      : [];
    const existingColStyles = normalizePromoTableColumnStyles(
      existingSheet.column_styles,
      existingColumns.length
    );

    // Шукаємо спільну колонку-якір (напр. Модель або Short) та колонки-дублікати, щоб не дублювати їх
    const existingColIndexByLower = new Map<string, number>();
    existingColumns.forEach((col, idx) => {
      const key = col.trim().toLowerCase();
      if (key && !existingColIndexByLower.has(key)) {
        existingColIndexByLower.set(key, idx);
      }
    });

    let anchorExistingIdx = -1;
    let anchorIncomingIdx = -1;
    const duplicateIncomingIndices = new Set<number>();

    columns.forEach((col, inIdx) => {
      const key = col.trim().toLowerCase();
      const exIdx = existingColIndexByLower.get(key);
      if (exIdx !== undefined) {
        duplicateIncomingIndices.add(inIdx);
        const isPreferredAnchor = /(модел|short|артикул|код|товар|model)/.test(
          key
        );
        if (anchorExistingIdx === -1 || isPreferredAnchor) {
          anchorExistingIdx = exIdx;
          anchorIncomingIdx = inIdx;
        }
      }
    });

    const newColIndices = columns
      .map((_, idx) => idx)
      .filter((idx) => !duplicateIncomingIndices.has(idx));

    if (newColIndices.length === 0) {
      if (uploaded.fileId) {
        await deleteStoredFilesBestEffort(supabase, [uploaded.fileId]);
      }
      return {
        status: "error",
        message:
          "Усі колонки з імпорту вже є в цьому аркуші — немає нових колонок для додавання.",
      };
    }

    if (existingColumns.length + newColIndices.length > MAX_COLUMNS) {
      if (uploaded.fileId) {
        await deleteStoredFilesBestEffort(supabase, [uploaded.fileId]);
      }
      return {
        status: "error",
        message: `Загальна кількість колонок перевищить ліміт (${MAX_COLUMNS}).`,
      };
    }

    const appendedColumns = newColIndices.map((idx) => columns[idx]);
    const appendedStyles = newColIndices.map((idx) => columnStyles[idx]);
    const mergedColumns = [...existingColumns, ...appendedColumns];
    const mergedStyles = [...existingColStyles, ...appendedStyles];

    const { data: existingRowsData, error: existingRowsError } = await supabase
      .from("promo_table_rows")
      .select("id, row_index, cells")
      .eq("sheet_id", rawSheetId)
      .order("row_index", { ascending: true });

    if (existingRowsError) {
      if (uploaded.fileId) {
        await deleteStoredFilesBestEffort(supabase, [uploaded.fileId]);
      }
      return {
        status: "error",
        message: `Не вдалося прочитати рядки аркуша: ${existingRowsError.message}`,
      };
    }

    const existingRows = existingRowsData ?? [];

    // Якщо є колонка-якір, будуємо FIFO-чергу рядків по нормалізованому ключу якоря
    // (щоб повторювані моделі, напр. Fold 8 Прайс + Fold 8 Trade-in, зшилися у точному порядку)
    const incomingQueues = new Map<string, string[][]>();
    const usedIncomingIndices = new Set<number>();

    if (anchorExistingIdx >= 0 && anchorIncomingIdx >= 0) {
      normalizedRows.forEach((row) => {
        const key = (row.cells[anchorIncomingIdx] ?? "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " ");
        const extracted = newColIndices.map((idx) => row.cells[idx] ?? "");
        const queue = incomingQueues.get(key) ?? [];
        queue.push(extracted);
        incomingQueues.set(key, queue);
      });
    }

    for (let i = 0; i < existingRows.length; i += 1) {
      const existingRow = existingRows[i];
      const baseCells = normalizeCells(
        Array.isArray(existingRow.cells) ? existingRow.cells : [],
        existingColumns.length
      );

      let extraCells: string[] | undefined;

      if (anchorExistingIdx >= 0 && anchorIncomingIdx >= 0) {
        const key = (baseCells[anchorExistingIdx] ?? "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " ");
        const queue = incomingQueues.get(key);
        if (queue && queue.length > 0) {
          extraCells = queue.shift();
        }
      } else if (i < normalizedRows.length) {
        extraCells = newColIndices.map(
          (idx) => normalizedRows[i].cells[idx] ?? ""
        );
        usedIncomingIndices.add(i);
      }

      const paddedExtra =
        extraCells ?? Array.from({ length: newColIndices.length }, () => "");
      const mergedCells = [...baseCells, ...paddedExtra];

      await supabase
        .from("promo_table_rows")
        .update({
          cells: mergedCells,
          search_text: buildSearchText(mergedCells),
        })
        .eq("id", existingRow.id);
    }

    // Якщо без якоря прийшло більше рядків, ніж було в аркуші — дописуємо залишок знизу
    if (anchorExistingIdx < 0 && normalizedRows.length > existingRows.length) {
      const startIndex =
        existingRows.length > 0
          ? existingRows[existingRows.length - 1].row_index + 1
          : 0;
      const tailBatch = normalizedRows
        .slice(existingRows.length)
        .filter((_, idx) => !usedIncomingIndices.has(existingRows.length + idx))
        .map((row, offset) => {
          const mergedCells = [
            ...Array.from({ length: existingColumns.length }, () => ""),
            ...newColIndices.map((idx) => row.cells[idx] ?? ""),
          ];
          return {
            sheet_id: rawSheetId,
            row_index: startIndex + offset,
            cells: mergedCells,
            search_text: buildSearchText(mergedCells),
            row_color: row.rowColor,
          };
        });

      if (tailBatch.length > 0) {
        await supabase.from("promo_table_rows").insert(tailBatch);
      }
    }

    const { count: totalCount } = await supabase
      .from("promo_table_rows")
      .select("id", { count: "exact", head: true })
      .eq("sheet_id", rawSheetId);

    await supabase
      .from("promo_table_sheets")
      .update({
        name: nextName,
        columns: mergedColumns,
        column_styles: mergedStyles as unknown as NonNullable<Json>,
        row_count: totalCount ?? existingRows.length,
        source_file_id: nextSourceFileId,
        updated_by: admin.id,
      })
      .eq("id", rawSheetId);

    if (
      uploaded.fileId &&
      oldSourceFileId &&
      oldSourceFileId !== uploaded.fileId
    ) {
      await deleteStoredFilesBestEffort(supabase, [oldSourceFileId]);
    }

    revalidatePromoTablePaths();
    return {
      status: "success",
      message: `До аркуша «${nextName}» додано ${appendedColumns.length} нових колонок.`,
      sheetId: rawSheetId,
    };
  }

  if (mode === "append") {
    const existingColumns = Array.isArray(existingSheet.columns)
      ? existingSheet.columns.map((col, idx) => String(col ?? "").trim() || `Колонка ${idx + 1}`)
      : [];
    const targetColumns = existingColumns.length > 0 ? existingColumns : columns;

    const { data: maxRowEntry } = await supabase
      .from("promo_table_rows")
      .select("row_index")
      .eq("sheet_id", rawSheetId)
      .order("row_index", { ascending: false })
      .limit(1)
      .maybeSingle();

    const startIndex = maxRowEntry ? maxRowEntry.row_index + 1 : 0;

    const alignedRows: {
      cells: string[];
      searchText: string;
      rowColor: PromoTableColor;
    }[] = [];
    for (let i = 0; i < rawRows.length; i += 1) {
      const row = rawRows[i];
      if (!Array.isArray(row)) continue;
      const cells = normalizeCells(row, targetColumns.length);
      const searchText = buildSearchText(cells);
      if (!searchText) continue;
      alignedRows.push({
        cells,
        searchText,
        rowColor: normalizePromoTableColor(rawRowColors[i]),
      });
    }

    if (alignedRows.length === 0) {
      if (uploaded.fileId) {
        await deleteStoredFilesBestEffort(supabase, [uploaded.fileId]);
      }
      return {
        status: "error",
        message: "Немає непорожніх рядків для додавання.",
      };
    }

    for (let start = 0; start < alignedRows.length; start += INSERT_BATCH_SIZE) {
      const batch = alignedRows
        .slice(start, start + INSERT_BATCH_SIZE)
        .map((row, offset) => ({
          sheet_id: rawSheetId,
          row_index: startIndex + start + offset,
          cells: row.cells,
          search_text: row.searchText,
          row_color: row.rowColor,
        }));

      const { error: batchError } = await supabase
        .from("promo_table_rows")
        .insert(batch);

      if (batchError) {
        if (uploaded.fileId) {
          await deleteStoredFilesBestEffort(supabase, [uploaded.fileId]);
        }
        return {
          status: "error",
          message: `Не вдалося додати рядки: ${batchError.message}`,
        };
      }
    }

    const { count: totalCount } = await supabase
      .from("promo_table_rows")
      .select("id", { count: "exact", head: true })
      .eq("sheet_id", rawSheetId);

    await supabase
      .from("promo_table_sheets")
      .update({
        name: nextName,
        columns: targetColumns,
        row_count: totalCount ?? existingSheet.row_count + alignedRows.length,
        source_file_id: nextSourceFileId,
        updated_by: admin.id,
      })
      .eq("id", rawSheetId);

    if (uploaded.fileId && oldSourceFileId && oldSourceFileId !== uploaded.fileId) {
      await deleteStoredFilesBestEffort(supabase, [oldSourceFileId]);
    }

    revalidatePromoTablePaths();
    return {
      status: "success",
      message: `До аркуша «${nextName}» додано ${alignedRows.length} рядків.`,
      sheetId: rawSheetId,
    };
  }

  // Режим replace
  const { error: deleteOldRowsError } = await supabase
    .from("promo_table_rows")
    .delete()
    .eq("sheet_id", rawSheetId);

  if (deleteOldRowsError) {
    if (uploaded.fileId) {
      await deleteStoredFilesBestEffort(supabase, [uploaded.fileId]);
    }
    return {
      status: "error",
      message: `Не вдалося очистити попередні рядки: ${deleteOldRowsError.message}`,
    };
  }

  for (let start = 0; start < normalizedRows.length; start += INSERT_BATCH_SIZE) {
    const batch = normalizedRows
      .slice(start, start + INSERT_BATCH_SIZE)
      .map((row, offset) => ({
        sheet_id: rawSheetId,
        row_index: start + offset,
        cells: row.cells,
        search_text: row.searchText,
        row_color: row.rowColor,
      }));

    const { error: batchError } = await supabase
      .from("promo_table_rows")
      .insert(batch);

    if (batchError) {
      if (uploaded.fileId) {
        await deleteStoredFilesBestEffort(supabase, [uploaded.fileId]);
      }
      return {
        status: "error",
        message: `Не вдалося зберегти оновлені рядки: ${batchError.message}`,
      };
    }
  }

  const { error: updateSheetError } = await supabase
    .from("promo_table_sheets")
    .update({
      name: nextName,
      columns,
      column_styles: columnStyles as unknown as NonNullable<Json>,
      row_count: normalizedRows.length,
      source_file_id: nextSourceFileId,
      updated_by: admin.id,
    })
    .eq("id", rawSheetId);

  if (updateSheetError) {
    return {
      status: "error",
      message: `Не вдалося оновити метадані аркуша: ${updateSheetError.message}`,
    };
  }

  if (uploaded.fileId && oldSourceFileId && oldSourceFileId !== uploaded.fileId) {
    await deleteStoredFilesBestEffort(supabase, [oldSourceFileId]);
  }

  revalidatePromoTablePaths();
  return {
    status: "success",
    message: `Аркуш «${nextName}» оновлено (${normalizedRows.length} рядків).`,
    sheetId: rawSheetId,
  };
}

export async function createEmptyPromoTableSheetAction(
  rawName: string,
  rawColumns: string[]
): Promise<PromoTableActionState> {
  const admin = await requireAdmin();

  const name = String(rawName ?? "")
    .trim()
    .slice(0, MAX_SHEET_NAME_LENGTH);
  if (!name) {
    return { status: "error", message: "Вкажіть назву аркуша." };
  }

  const columns = (Array.isArray(rawColumns) ? rawColumns : [])
    .slice(0, MAX_COLUMNS)
    .map((c) => String(c ?? "").trim().slice(0, MAX_HEADER_LENGTH))
    .filter((c) => c.length > 0);

  const safeColumns =
    columns.length > 0 ? columns : ["Модель", "Артикул", "Ціна", "Умови"];

  const supabase = await createClient();
  const { data: existingSheets } = await supabase
    .from("promo_table_sheets")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);

  const nextSortOrder =
    existingSheets && existingSheets.length > 0
      ? existingSheets[0].sort_order + 1
      : 0;

  const { data: created, error } = await supabase
    .from("promo_table_sheets")
    .insert({
      name,
      columns: safeColumns,
      row_count: 0,
      sort_order: nextSortOrder,
      created_by: admin.id,
      updated_by: admin.id,
    })
    .select("id")
    .single();

  if (error || !created) {
    return {
      status: "error",
      message: `Не вдалося створити аркуш: ${error?.message ?? "помилка БД"}`,
    };
  }

  revalidatePromoTablePaths();
  return {
    status: "success",
    message: `Аркуш «${name}» створено.`,
    sheetId: created.id,
  };
}

export async function renamePromoTableSheetAction(
  sheetId: string,
  rawName: string
): Promise<PromoTableActionState> {
  const admin = await requireAdmin();
  if (!UUID_PATTERN.test(sheetId)) {
    return { status: "error", message: "Некоректний ідентифікатор аркуша." };
  }

  const name = String(rawName ?? "")
    .trim()
    .slice(0, MAX_SHEET_NAME_LENGTH);
  if (!name) {
    return { status: "error", message: "Назва аркуша не може бути порожньою." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("promo_table_sheets")
    .update({ name, updated_by: admin.id })
    .eq("id", sheetId);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося перейменувати аркуш: ${error.message}`,
    };
  }

  revalidatePromoTablePaths();
  return { status: "success", message: `Аркуш перейменовано на «${name}».`, sheetId };
}

export async function updatePromoTableColumnsAction(
  sheetId: string,
  rawColumns: string[],
  rawColumnStyles?: PromoTableColumnStyle[]
): Promise<PromoTableActionState> {
  const admin = await requireAdmin();
  if (!UUID_PATTERN.test(sheetId)) {
    return { status: "error", message: "Некоректний ідентифікатор аркуша." };
  }

  const columns = (Array.isArray(rawColumns) ? rawColumns : [])
    .slice(0, MAX_COLUMNS)
    .map(
      (col, idx) =>
        String(col ?? "").trim().slice(0, MAX_HEADER_LENGTH) ||
        `Колонка ${idx + 1}`
    );

  if (columns.length === 0) {
    return { status: "error", message: "Повинна залишитись хоча б одна колонка." };
  }

  const columnStyles = normalizePromoTableColumnStyles(
    rawColumnStyles,
    columns.length
  );

  const supabase = await createClient();
  const { error: updateSheetError } = await supabase
    .from("promo_table_sheets")
    .update({
      columns,
      column_styles: columnStyles as unknown as NonNullable<Json>,
      updated_by: admin.id,
    })
    .eq("id", sheetId);

  if (updateSheetError) {
    return {
      status: "error",
      message: `Не вдалося оновити колонки: ${updateSheetError.message}`,
    };
  }

  // Вирівнюємо довжину cells у наявних рядках
  const { data: rows } = await supabase
    .from("promo_table_rows")
    .select("id, cells")
    .eq("sheet_id", sheetId);

  if (rows && rows.length > 0) {
    for (const row of rows) {
      const current = Array.isArray(row.cells) ? row.cells : [];
      if (current.length === columns.length) continue;
      const nextCells = normalizeCells(current, columns.length);
      await supabase
        .from("promo_table_rows")
        .update({
          cells: nextCells,
          search_text: buildSearchText(nextCells),
        })
        .eq("id", row.id);
    }
  }

  revalidatePromoTablePaths();
  return { status: "success", message: "Колонки аркуша оновлено.", sheetId };
}

export async function deletePromoTableSheetAction(
  sheetId: string
): Promise<PromoTableActionState> {
  await requireAdmin();
  if (!UUID_PATTERN.test(sheetId)) {
    return { status: "error", message: "Некоректний ідентифікатор аркуша." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("promo_table_sheets")
    .select("id, name, source_file_id")
    .eq("id", sheetId)
    .maybeSingle();

  if (!existing) {
    return { status: "error", message: "Аркуш не знайдено." };
  }

  const { error } = await supabase
    .from("promo_table_sheets")
    .delete()
    .eq("id", sheetId);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити аркуш: ${error.message}`,
    };
  }

  if (existing.source_file_id) {
    await deleteStoredFilesBestEffort(supabase, [existing.source_file_id]);
  }

  revalidatePromoTablePaths();
  return { status: "success", message: `Аркуш «${existing.name}» видалено.` };
}

export async function clearAllPromoTableSheetsAction(): Promise<PromoTableActionState> {
  await requireAdmin();
  const supabase = await createClient();

  const { data: sheets } = await supabase
    .from("promo_table_sheets")
    .select("id, source_file_id");

  const sheetIds = (sheets ?? []).map((s) => s.id);
  const fileIds = (sheets ?? [])
    .map((s) => s.source_file_id)
    .filter((id): id is string => Boolean(id));

  if (sheetIds.length === 0) {
    return { status: "success", message: "Таблиця акцій вже порожня." };
  }

  const { error } = await supabase
    .from("promo_table_sheets")
    .delete()
    .in("id", sheetIds);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося очистити таблицю акцій: ${error.message}`,
    };
  }

  await deleteStoredFilesBestEffort(supabase, fileIds);
  revalidatePromoTablePaths();
  return { status: "success", message: "Усі аркуші таблиці акцій видалено." };
}

export async function upsertPromoTableRowAction(input: {
  sheetId: string;
  rowId?: string;
  cells: string[];
  rowColor?: PromoTableColor;
}): Promise<PromoTableActionState> {
  const admin = await requireAdmin();
  if (!UUID_PATTERN.test(input.sheetId)) {
    return { status: "error", message: "Некоректний ідентифікатор аркуша." };
  }

  const supabase = await createClient();
  const { data: sheet, error: sheetError } = await supabase
    .from("promo_table_sheets")
    .select("id, columns, row_count")
    .eq("id", input.sheetId)
    .maybeSingle();

  if (sheetError || !sheet) {
    return { status: "error", message: "Аркуш не знайдено." };
  }

  const colCount = Array.isArray(sheet.columns) ? sheet.columns.length : 0;
  if (colCount === 0) {
    return { status: "error", message: "В аркуші не задано жодної колонки." };
  }

  const cells = normalizeCells(
    Array.isArray(input.cells) ? input.cells : [],
    colCount
  );
  const searchText = buildSearchText(cells);
  if (!searchText) {
    return {
      status: "error",
      message: "Заповніть хоча б одну комірку рядка.",
    };
  }
  const rowColor = normalizePromoTableColor(input.rowColor);

  if (input.rowId && UUID_PATTERN.test(input.rowId)) {
    const { error: updateError } = await supabase
      .from("promo_table_rows")
      .update({ cells, search_text: searchText, row_color: rowColor })
      .eq("id", input.rowId)
      .eq("sheet_id", input.sheetId);

    if (updateError) {
      return {
        status: "error",
        message: `Не вдалося оновити рядок: ${updateError.message}`,
      };
    }

    await supabase
      .from("promo_table_sheets")
      .update({ updated_by: admin.id })
      .eq("id", input.sheetId);

    revalidatePromoTablePaths();
    return { status: "success", message: "Рядок оновлено.", sheetId: input.sheetId };
  }

  const { data: maxRowEntry } = await supabase
    .from("promo_table_rows")
    .select("row_index")
    .eq("sheet_id", input.sheetId)
    .order("row_index", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextRowIndex = maxRowEntry ? maxRowEntry.row_index + 1 : 0;

  const { error: insertError } = await supabase
    .from("promo_table_rows")
    .insert({
      sheet_id: input.sheetId,
      row_index: nextRowIndex,
      cells,
      search_text: searchText,
      row_color: rowColor,
    });

  if (insertError) {
    return {
      status: "error",
      message: `Не вдалося додати рядок: ${insertError.message}`,
    };
  }

  const { count } = await supabase
    .from("promo_table_rows")
    .select("id", { count: "exact", head: true })
    .eq("sheet_id", input.sheetId);

  await supabase
    .from("promo_table_sheets")
    .update({
      row_count: count ?? sheet.row_count + 1,
      updated_by: admin.id,
    })
    .eq("id", input.sheetId);

  revalidatePromoTablePaths();
  return { status: "success", message: "Рядок додано.", sheetId: input.sheetId };
}

export async function deletePromoTableRowAction(
  sheetId: string,
  rowId: string
): Promise<PromoTableActionState> {
  const admin = await requireAdmin();
  if (!UUID_PATTERN.test(sheetId) || !UUID_PATTERN.test(rowId)) {
    return { status: "error", message: "Некоректний ідентифікатор." };
  }

  const supabase = await createClient();
  const { error: deleteError } = await supabase
    .from("promo_table_rows")
    .delete()
    .eq("id", rowId)
    .eq("sheet_id", sheetId);

  if (deleteError) {
    return {
      status: "error",
      message: `Не вдалося видалити рядок: ${deleteError.message}`,
    };
  }

  const { count } = await supabase
    .from("promo_table_rows")
    .select("id", { count: "exact", head: true })
    .eq("sheet_id", sheetId);

  await supabase
    .from("promo_table_sheets")
    .update({
      row_count: count ?? 0,
      updated_by: admin.id,
    })
    .eq("id", sheetId);

  revalidatePromoTablePaths();
  return { status: "success", message: "Рядок видалено.", sheetId };
}
