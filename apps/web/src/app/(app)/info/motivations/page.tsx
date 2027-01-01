import * as React from "react";
import type { Metadata } from "next";
import type {
  MotivationItem,
  StorageProviderType,
  StoredFileMeta,
  Tables,
} from "@ses-helper/shared";
import { PageSkeleton } from "@/components/ui/page-loader";
import { getResolvedNavTitle, isNavEntryHidden } from "@/config/navigation";
import { requireKnowledgeItemAccess } from "@/lib/navigation/server";
import { requireActiveUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { MotivationsView } from "./motivations-view";

export const metadata: Metadata = {
  title: "Мотивації — SES-helper",
};

type MotivationRowWithFile = Tables<"motivations"> & {
  file: Tables<"stored_files"> | Tables<"stored_files">[] | null;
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

async function MotivationsContent() {
  const user = await requireActiveUser();
  const navigationCustomization = await requireKnowledgeItemAccess(
    user,
    "info-motivations"
  );
  const pageTitle = getResolvedNavTitle(
    "info-motivations",
    navigationCustomization,
    "Мотивації"
  );
  const isSectionHidden = isNavEntryHidden(
    "info-motivations",
    navigationCustomization
  );

  const supabase = await createClient();

  const { data: motivationRows } = await supabase
    .from("motivations")
    .select("*, file:stored_files(*)")
    .order("title", { ascending: true });

  const motivations: MotivationItem[] = [];
  for (const rawRow of (motivationRows ??
    []) as unknown as MotivationRowWithFile[]) {
    const mappedFile = mapStoredFileRow(rawRow.file);
    if (!mappedFile) continue;

    motivations.push({
      id: rawRow.id,
      title: rawRow.title,
      categoryId: null,
      categoryName: null,
      notes: rawRow.notes,
      file: mappedFile,
      isActive: rawRow.is_active,
      createdAt: rawRow.created_at,
      updatedAt: rawRow.updated_at,
    });
  }

  return (
    <MotivationsView
      motivations={motivations}
      isAdmin={user.role === "admin"}
      pageTitle={pageTitle}
      isSectionHidden={isSectionHidden}
    />
  );
}

export default function MotivationsPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <MotivationsContent />
    </React.Suspense>
  );
}
