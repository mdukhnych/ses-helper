import * as React from "react";
import type { Metadata } from "next";
import {
  canGeneratePdf,
  getKyivTodayIsoDate,
  type PromoCategory,
  type PromoItem,
  type StorageProviderType,
  type StoredFileMeta,
  type Tables,
} from "@ses-helper/shared";
import { PageSkeleton } from "@/components/ui/page-loader";
import { getResolvedNavTitle, isNavEntryHidden } from "@/config/navigation";
import { requireKnowledgeItemAccess } from "@/lib/navigation/server";
import { requireActiveUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { PromosView } from "./promos-view";

export const metadata: Metadata = {
  title: "Акції та промо — SES-helper",
};

type PromoFileJoinRow = Tables<"promo_files"> & {
  stored_file: Tables<"stored_files"> | Tables<"stored_files">[] | null;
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

async function PromosContent() {
  const user = await requireActiveUser();
  const navigationCustomization = await requireKnowledgeItemAccess(
    user,
    "info-promos"
  );
  const pageTitle = getResolvedNavTitle(
    "info-promos",
    navigationCustomization,
    "Акції та промо"
  );
  const isSectionHidden = isNavEntryHidden(
    "info-promos",
    navigationCustomization
  );

  const supabase = await createClient();

  const [
    { data: categoryRows },
    { data: promoRows },
    { data: promoFileRows },
    { count: filledPromoTableSheetsCount },
  ] = await Promise.all([
    supabase
      .from("promo_categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("promos")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("promo_files")
      .select("*, stored_file:stored_files(*)")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("promo_table_sheets")
      .select("id", { count: "exact", head: true })
      .gt("row_count", 0),
  ]);

  const categories: PromoCategory[] = (categoryRows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const categoryNameById = new Map<string, string>(
    categories.map((cat) => [cat.id, cat.name])
  );

  const filesByPromoId = new Map<string, StoredFileMeta[]>();
  for (const rawLink of (promoFileRows ?? []) as unknown as PromoFileJoinRow[]) {
    const mappedFile = mapStoredFileRow(rawLink.stored_file);
    if (!mappedFile) {
      continue;
    }
    const list = filesByPromoId.get(rawLink.promo_id) ?? [];
    list.push(mappedFile);
    filesByPromoId.set(rawLink.promo_id, list);
  }

  const promos: PromoItem[] = (promoRows ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    categoryId: row.category_id,
    categoryName: row.category_id
      ? (categoryNameById.get(row.category_id) ?? null)
      : null,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    description: row.description,
    isActive: row.is_active,
    files: filesByPromoId.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const todayIso = getKyivTodayIsoDate();
  const hasPromoTable = (filledPromoTableSheetsCount ?? 0) > 0;

  return (
    <PromosView
      promos={promos}
      categories={categories}
      todayIso={todayIso}
      isAdmin={user.role === "admin"}
      allowPdfExport={canGeneratePdf(user.role)}
      hasPromoTable={hasPromoTable}
      pageTitle={pageTitle}
      isSectionHidden={isSectionHidden}
    />
  );
}

export default function PromosPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <PromosContent />
    </React.Suspense>
  );
}
