"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export interface PriceListActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_COLUMNS = 30;
const MAX_ROWS = 10000;
const MAX_HEADER_LENGTH = 120;
const MAX_CELL_LENGTH = 500;
const INSERT_BATCH_SIZE = 500;
const WARRANTY_LIST_PATH = "/services/warranty";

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

function revalidatePriceListPaths(warrantyId: string) {
  revalidatePath(WARRANTY_LIST_PATH);
  revalidatePath(`${WARRANTY_LIST_PATH}/${warrantyId}/price-list`);
}

export interface ImportPriceListInput {
  warrantyId: string;
  sourceFileName: string;
  sheetName: string;
  columns: string[];
  rows: string[][];
}

export async function importWarrantyPriceListAction(
  input: ImportPriceListInput
): Promise<PriceListActionState> {
  const admin = await requireAdmin();

  const warrantyId = String(input.warrantyId ?? "").trim();
  if (!UUID_PATTERN.test(warrantyId)) {
    return { status: "error", message: "Некоректний ідентифікатор послуги." };
  }

  const rawColumns = Array.isArray(input.columns) ? input.columns : [];
  if (rawColumns.length === 0) {
    return {
      status: "error",
      message: "У першому рядку таблиці не знайдено жодної колонки.",
    };
  }
  if (rawColumns.length > MAX_COLUMNS) {
    return {
      status: "error",
      message: `Таблиця містить забагато колонок (максимум ${MAX_COLUMNS}).`,
    };
  }

  const columns = rawColumns.map((col, idx) => {
    const trimmed = String(col ?? "").trim().slice(0, MAX_HEADER_LENGTH);
    return trimmed || `Колонка ${idx + 1}`;
  });

  const rawRows = Array.isArray(input.rows) ? input.rows : [];
  if (rawRows.length > MAX_ROWS) {
    return {
      status: "error",
      message: `Таблиця перевищує обмеження у ${MAX_ROWS} рядків.`,
    };
  }

  const normalizedRows: { cells: string[]; searchText: string }[] = [];
  for (const row of rawRows) {
    if (!Array.isArray(row)) continue;
    const cells = normalizeCells(row, columns.length);
    const searchText = buildSearchText(cells);
    if (!searchText) {
      continue;
    }
    normalizedRows.push({ cells, searchText });
  }

  if (normalizedRows.length === 0) {
    return {
      status: "error",
      message:
        "Після першого рядка заголовків у таблиці не знайдено жодного непорожнього рядка.",
    };
  }

  const sourceFileName = String(input.sourceFileName ?? "")
    .trim()
    .slice(0, 255);
  const sheetName = String(input.sheetName ?? "")
    .trim()
    .slice(0, 120);

  const supabase = await createClient();

  const { data: warranty, error: warrantyError } = await supabase
    .from("warranty_protections")
    .select("id, pricing_type")
    .eq("id", warrantyId)
    .maybeSingle();

  if (warrantyError || !warranty) {
    return { status: "error", message: "Послугу не знайдено." };
  }
  if (warranty.pricing_type !== "price_list") {
    return {
      status: "error",
      message: "Прайс-лист можна завантажувати лише для послуг типу «Прайс-лист по моделях».",
    };
  }

  const { error: upsertMetaError } = await supabase
    .from("warranty_price_lists")
    .upsert(
      {
        warranty_id: warrantyId,
        source_file_name: sourceFileName,
        sheet_name: sheetName,
        columns,
        row_count: normalizedRows.length,
        updated_by: admin.id,
      },
      { onConflict: "warranty_id" }
    );

  if (upsertMetaError) {
    return {
      status: "error",
      message: `Не вдалося зберегти структуру прайс-листа: ${upsertMetaError.message}`,
    };
  }

  const { error: deleteOldError } = await supabase
    .from("warranty_price_list_rows")
    .delete()
    .eq("warranty_id", warrantyId);

  if (deleteOldError) {
    return {
      status: "error",
      message: `Не вдалося очистити попередні позиції: ${deleteOldError.message}`,
    };
  }

  for (let start = 0; start < normalizedRows.length; start += INSERT_BATCH_SIZE) {
    const batch = normalizedRows
      .slice(start, start + INSERT_BATCH_SIZE)
      .map((entry, offset) => ({
        warranty_id: warrantyId,
        row_index: start + offset,
        cells: entry.cells,
        search_text: entry.searchText,
      }));

    const { error: insertError } = await supabase
      .from("warranty_price_list_rows")
      .insert(batch);

    if (insertError) {
      return {
        status: "error",
        message: `Помилка імпорту рядків (${start + 1}–${start + batch.length}): ${insertError.message}`,
      };
    }
  }

  revalidatePriceListPaths(warrantyId);
  return {
    status: "success",
    message: `Прайс-лист імпортовано: ${columns.length} кол., ${normalizedRows.length} поз.`,
  };
}

export async function addPriceListRowAction(
  warrantyId: string,
  rawCells: string[]
): Promise<PriceListActionState> {
  const admin = await requireAdmin();

  if (!UUID_PATTERN.test(warrantyId)) {
    return { status: "error", message: "Некоректний ідентифікатор послуги." };
  }

  const supabase = await createClient();
  const { data: meta, error: metaError } = await supabase
    .from("warranty_price_lists")
    .select("columns, row_count")
    .eq("warranty_id", warrantyId)
    .maybeSingle();

  if (metaError || !meta || !Array.isArray(meta.columns) || meta.columns.length === 0) {
    return {
      status: "error",
      message: "Спочатку завантажте Excel-таблицю, щоб визначити колонки прайсу.",
    };
  }

  const cells = normalizeCells(rawCells, meta.columns.length);
  const searchText = buildSearchText(cells);
  if (!searchText) {
    return { status: "error", message: "Заповніть хоча б одне поле рядка." };
  }

  const { data: lastRow } = await supabase
    .from("warranty_price_list_rows")
    .select("row_index")
    .eq("warranty_id", warrantyId)
    .order("row_index", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextRowIndex = (lastRow?.row_index ?? -1) + 1;

  const { error: insertError } = await supabase
    .from("warranty_price_list_rows")
    .insert({
      warranty_id: warrantyId,
      row_index: nextRowIndex,
      cells,
      search_text: searchText,
    });

  if (insertError) {
    return {
      status: "error",
      message: `Не вдалося додати рядок: ${insertError.message}`,
    };
  }

  await supabase
    .from("warranty_price_lists")
    .update({
      row_count: meta.row_count + 1,
      updated_by: admin.id,
    })
    .eq("warranty_id", warrantyId);

  revalidatePriceListPaths(warrantyId);
  return { status: "success", message: "Позицію додано до прайс-листа." };
}

export async function updatePriceListRowAction(
  warrantyId: string,
  rowId: string,
  rawCells: string[]
): Promise<PriceListActionState> {
  const admin = await requireAdmin();

  if (!UUID_PATTERN.test(warrantyId) || !UUID_PATTERN.test(rowId)) {
    return { status: "error", message: "Некоректні параметри запису." };
  }

  const supabase = await createClient();
  const { data: meta, error: metaError } = await supabase
    .from("warranty_price_lists")
    .select("columns")
    .eq("warranty_id", warrantyId)
    .maybeSingle();

  if (metaError || !meta || !Array.isArray(meta.columns) || meta.columns.length === 0) {
    return { status: "error", message: "Структуру прайс-листа не знайдено." };
  }

  const cells = normalizeCells(rawCells, meta.columns.length);
  const searchText = buildSearchText(cells);
  if (!searchText) {
    return { status: "error", message: "Рядок не може бути повністю порожнім." };
  }

  const { error: updateError } = await supabase
    .from("warranty_price_list_rows")
    .update({
      cells,
      search_text: searchText,
    })
    .eq("id", rowId)
    .eq("warranty_id", warrantyId);

  if (updateError) {
    return {
      status: "error",
      message: `Не вдалося оновити рядок: ${updateError.message}`,
    };
  }

  await supabase
    .from("warranty_price_lists")
    .update({ updated_by: admin.id })
    .eq("warranty_id", warrantyId);

  revalidatePriceListPaths(warrantyId);
  return { status: "success", message: "Позицію оновлено." };
}

export async function deletePriceListRowAction(
  warrantyId: string,
  rowId: string
): Promise<PriceListActionState> {
  const admin = await requireAdmin();

  if (!UUID_PATTERN.test(warrantyId) || !UUID_PATTERN.test(rowId)) {
    return { status: "error", message: "Некоректні параметри запису." };
  }

  const supabase = await createClient();
  const { error: deleteError } = await supabase
    .from("warranty_price_list_rows")
    .delete()
    .eq("id", rowId)
    .eq("warranty_id", warrantyId);

  if (deleteError) {
    return {
      status: "error",
      message: `Не вдалося видалити рядок: ${deleteError.message}`,
    };
  }

  const { count } = await supabase
    .from("warranty_price_list_rows")
    .select("*", { count: "exact", head: true })
    .eq("warranty_id", warrantyId);

  await supabase
    .from("warranty_price_lists")
    .update({
      row_count: count ?? 0,
      updated_by: admin.id,
    })
    .eq("warranty_id", warrantyId);

  revalidatePriceListPaths(warrantyId);
  return { status: "success", message: "Позицію видалено." };
}

export async function clearPriceListAction(
  warrantyId: string
): Promise<PriceListActionState> {
  await requireAdmin();

  if (!UUID_PATTERN.test(warrantyId)) {
    return { status: "error", message: "Некоректний ідентифікатор послуги." };
  }

  const supabase = await createClient();
  const { error: deleteRowsError } = await supabase
    .from("warranty_price_list_rows")
    .delete()
    .eq("warranty_id", warrantyId);

  if (deleteRowsError) {
    return {
      status: "error",
      message: `Не вдалося очистити рядки прайс-листа: ${deleteRowsError.message}`,
    };
  }

  const { error: deleteMetaError } = await supabase
    .from("warranty_price_lists")
    .delete()
    .eq("warranty_id", warrantyId);

  if (deleteMetaError) {
    return {
      status: "error",
      message: `Не вдалося очистити метадані прайс-листа: ${deleteMetaError.message}`,
    };
  }

  revalidatePriceListPaths(warrantyId);
  return { status: "success", message: "Прайс-лист очищено." };
}
