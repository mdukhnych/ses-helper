import * as React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type {
  WarrantyPriceListMeta,
  WarrantyPriceListRow,
} from "@ses-helper/shared";
import { PageSkeleton } from "@/components/ui/page-loader";
import { requireKnowledgeItemAccess } from "@/lib/navigation/server";
import { requireActiveUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { PriceListView } from "./price-list-view";

export const metadata: Metadata = {
  title: "Прайс-лист — Гарантійний захист SES — SES-helper",
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FETCH_CHUNK_SIZE = 1000;

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((item) => (item === null || item === undefined ? "" : String(item)));
}

async function WarrantyPriceListContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    notFound();
  }

  const user = await requireActiveUser();
  await requireKnowledgeItemAccess(user, "warranty-protection");
  const supabase = await createClient();

  const [{ data: warranty }, { data: metaRow }] = await Promise.all([
    supabase
      .from("warranty_protections")
      .select("id, name, pricing_type, is_active")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("warranty_price_lists")
      .select("*")
      .eq("warranty_id", id)
      .maybeSingle(),
  ]);

  if (!warranty || warranty.pricing_type !== "price_list") {
    notFound();
  }

  const priceList: WarrantyPriceListMeta | null = metaRow
    ? {
        warrantyId: metaRow.warranty_id,
        sourceFileName: metaRow.source_file_name,
        sheetName: metaRow.sheet_name,
        columns: parseStringArray(metaRow.columns),
        rowCount: metaRow.row_count,
        updatedAt: metaRow.updated_at,
      }
    : null;

  // Завантажуємо всі рядки прайс-листа чанками по 1000, щоб уникнути ліміту PostgREST
  const rows: WarrantyPriceListRow[] = [];
  if (priceList && priceList.rowCount > 0) {
    let from = 0;
    while (true) {
      const { data: batch } = await supabase
        .from("warranty_price_list_rows")
        .select("id, warranty_id, row_index, cells, search_text")
        .eq("warranty_id", id)
        .order("row_index", { ascending: true })
        .range(from, from + FETCH_CHUNK_SIZE - 1);

      const entries = batch ?? [];
      for (const entry of entries) {
        rows.push({
          id: entry.id,
          warrantyId: entry.warranty_id,
          rowIndex: entry.row_index,
          cells: parseStringArray(entry.cells),
          searchText: entry.search_text,
        });
      }

      if (entries.length < FETCH_CHUNK_SIZE) {
        break;
      }
      from += FETCH_CHUNK_SIZE;
    }
  }

  return (
    <PriceListView
      warranty={{
        id: warranty.id,
        name: warranty.name,
        isActive: warranty.is_active,
      }}
      priceList={priceList}
      rows={rows}
      isAdmin={user.role === "admin"}
    />
  );
}

export default function WarrantyPriceListPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <WarrantyPriceListContent params={params} />
    </React.Suspense>
  );
}
