import * as React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  normalizePromoTableColor,
  normalizePromoTableColumnStyles,
  type PromoTableRow,
  type PromoTableSheet,
  type StorageProviderType,
  type StoredFileMeta,
  type Tables,
} from "@ses-helper/shared";
import { PageSkeleton } from "@/components/ui/page-loader";
import { getResolvedNavTitle, isNavEntryHidden } from "@/config/navigation";
import { requireKnowledgeItemAccess } from "@/lib/navigation/server";
import { requireActiveUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { PromoTableView } from "./promo-table-view";

export const metadata: Metadata = {
  title: "Таблиця акцій — SES-helper",
};

type SheetRowWithFile = Tables<"promo_table_sheets"> & {
  source_file: Tables<"stored_files"> | Tables<"stored_files">[] | null;
};

function mapStoredFileRow(
  row: Tables<"stored_files"> | Tables<"stored_files">[] | null
): StoredFileMeta | null {
  const file = Array.isArray(row) ? row[0] : row;
  if (!file) {
    return null;
  }

  const provider: StorageProviderType =
    file.storage_provider === "r2" ? "r2" : "supabase";

  return {
    id: file.id,
    storageProvider: provider,
    storageBucket: file.storage_bucket,
    storageKey: file.storage_key,
    originalName: file.original_name,
    mimeType: file.mime_type,
    sizeBytes: Number(file.size_bytes),
    createdAt: file.created_at,
  };
}

async function PromoTableContent() {
  const user = await requireActiveUser();
  const navigationCustomization = await requireKnowledgeItemAccess(
    user,
    "info-promos"
  );
  const promosPageTitle = getResolvedNavTitle(
    "info-promos",
    navigationCustomization,
    "Акції та промо"
  );
  const isSectionHidden = isNavEntryHidden(
    "info-promos",
    navigationCustomization
  );

  const supabase = await createClient();

  const [{ data: sheetRows }, { data: rowEntries }] = await Promise.all([
    supabase
      .from("promo_table_sheets")
      .select("*, source_file:stored_files(*)")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("promo_table_rows")
      .select("id, sheet_id, row_index, cells, row_color")
      .order("row_index", { ascending: true }),
  ]);

  const sheets: PromoTableSheet[] = (
    (sheetRows ?? []) as unknown as SheetRowWithFile[]
  ).map((row) => {
    const columns = Array.isArray(row.columns)
      ? row.columns.map(
          (col, idx) => String(col ?? "").trim() || `Колонка ${idx + 1}`
        )
      : [];
    return {
      id: row.id,
      name: row.name,
      columns,
      columnStyles: normalizePromoTableColumnStyles(
        row.column_styles,
        columns.length
      ),
      rowCount: row.row_count,
      sourceFile: mapStoredFileRow(row.source_file),
      sortOrder: row.sort_order,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });

  const rowsBySheetId: Record<string, PromoTableRow[]> = {};
  for (const sheet of sheets) {
    rowsBySheetId[sheet.id] = [];
  }

  for (const entry of rowEntries ?? []) {
    const list = rowsBySheetId[entry.sheet_id];
    if (!list) continue;
    list.push({
      id: entry.id,
      sheetId: entry.sheet_id,
      rowIndex: entry.row_index,
      cells: Array.isArray(entry.cells)
        ? entry.cells.map((cell) => String(cell ?? ""))
        : [],
      rowColor: normalizePromoTableColor(entry.row_color),
    });
  }

  const isAdmin = user.role === "admin";
  const visibleSheets = isAdmin
    ? sheets
    : sheets.filter((sheet) => (rowsBySheetId[sheet.id]?.length ?? 0) > 0);

  if (!isAdmin && visibleSheets.length === 0) {
    redirect("/info/promos");
  }

  return (
    <PromoTableView
      sheets={visibleSheets}
      rowsBySheetId={rowsBySheetId}
      isAdmin={isAdmin}
      promosPageTitle={promosPageTitle}
      isSectionHidden={isSectionHidden}
    />
  );
}

export default function PromoTablePage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <PromoTableContent />
    </React.Suspense>
  );
}
