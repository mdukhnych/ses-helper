import * as React from "react";
import type { Metadata } from "next";
import type {
  InstructionCategory,
  InstructionItem,
  StorageProviderType,
  StoredFileMeta,
  Tables,
} from "@ses-helper/shared";
import { PageSkeleton } from "@/components/ui/page-loader";
import { getResolvedNavTitle, isNavEntryHidden } from "@/config/navigation";
import { requireKnowledgeItemAccess } from "@/lib/navigation/server";
import { requireActiveUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { InstructionsView } from "./instructions-view";

export const metadata: Metadata = {
  title: "Інструкції — SES-helper",
};

type InstructionRowWithFile = Tables<"instructions"> & {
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

async function InstructionsContent() {
  const user = await requireActiveUser();
  const navigationCustomization = await requireKnowledgeItemAccess(
    user,
    "info-instructions"
  );
  const pageTitle = getResolvedNavTitle(
    "info-instructions",
    navigationCustomization,
    "Інструкції"
  );
  const isSectionHidden = isNavEntryHidden(
    "info-instructions",
    navigationCustomization
  );

  const supabase = await createClient();

  const [{ data: categoryRows }, { data: instructionRows }] = await Promise.all(
    [
      supabase
        .from("instruction_categories")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("instructions")
        .select("*, file:stored_files(*)")
        .order("title", { ascending: true }),
    ]
  );

  const categories: InstructionCategory[] = (categoryRows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const categoryNameById = new Map<string, string>(
    categories.map((cat) => [cat.id, cat.name])
  );

  const instructions: InstructionItem[] = [];
  for (const rawRow of (instructionRows ??
    []) as unknown as InstructionRowWithFile[]) {
    const mappedFile = mapStoredFileRow(rawRow.file);
    if (!mappedFile) continue;

    instructions.push({
      id: rawRow.id,
      title: rawRow.title,
      categoryId: rawRow.category_id,
      categoryName: rawRow.category_id
        ? (categoryNameById.get(rawRow.category_id) ?? null)
        : null,
      notes: rawRow.notes,
      file: mappedFile,
      isActive: rawRow.is_active,
      createdAt: rawRow.created_at,
      updatedAt: rawRow.updated_at,
    });
  }

  return (
    <InstructionsView
      instructions={instructions}
      categories={categories}
      isAdmin={user.role === "admin"}
      pageTitle={pageTitle}
      isSectionHidden={isSectionHidden}
    />
  );
}

export default function InstructionsPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <InstructionsContent />
    </React.Suspense>
  );
}
