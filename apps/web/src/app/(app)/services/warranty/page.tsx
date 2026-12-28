import * as React from "react";
import type { Metadata } from "next";
import {
  parseWarrantyBookletSettings,
  parseWarrantyViewSettings,
  type StorageProviderType,
  type StoredFileMeta,
  type Tables,
  type WarrantyProtection,
} from "@ses-helper/shared";
import { PageSkeleton } from "@/components/ui/page-loader";
import { requireActiveUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { WarrantyView } from "./warranty-view";

export const metadata: Metadata = {
  title: "Гарантійний захист SES — SES-helper",
};

type WarrantyRowWithMemo = Tables<"warranty_protections"> & {
  memo_file: Tables<"stored_files"> | Tables<"stored_files">[] | null;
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

function mapWarrantyRow(row: WarrantyRowWithMemo): WarrantyProtection {
  return {
    id: row.id,
    name: row.name,
    percent: Number(row.percent),
    description: row.description,
    term: row.term,
    claimsLimit: row.claims_limit,
    memoFile: mapStoredFileRow(row.memo_file),
    sortOrder: row.sort_order,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function WarrantyProtectionContent() {
  const user = await requireActiveUser();
  const supabase = await createClient();

  const [{ data: rows }, { data: settingsRows }] = await Promise.all([
    supabase
      .from("warranty_protections")
      .select("*, memo_file:stored_files(*)")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("app_page_settings")
      .select("page_key, settings")
      .in("page_key", ["warranty_protections", "warranty_booklet"]),
  ]);

  const items = ((rows ?? []) as unknown as WarrantyRowWithMemo[]).map(
    mapWarrantyRow
  );
  const viewSettingsRow = (settingsRows ?? []).find(
    (entry) => entry.page_key === "warranty_protections"
  );
  const bookletSettingsRow = (settingsRows ?? []).find(
    (entry) => entry.page_key === "warranty_booklet"
  );

  const defaultViewSettings = parseWarrantyViewSettings(
    viewSettingsRow?.settings
  );
  const bookletSettings = parseWarrantyBookletSettings(
    bookletSettingsRow?.settings
  );

  return (
    <WarrantyView
      items={items}
      isAdmin={user.role === "admin"}
      defaultViewSettings={defaultViewSettings}
      bookletSettings={bookletSettings}
    />
  );
}

export default function WarrantyProtectionPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <WarrantyProtectionContent />
    </React.Suspense>
  );
}
