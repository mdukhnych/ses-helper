import * as React from "react";
import type { Metadata } from "next";
import {
  canGeneratePdf,
  type EktaService,
  type EktaServiceGroup,
  type StorageProviderType,
  type StoredFileMeta,
  type Tables,
} from "@ses-helper/shared";
import { PageSkeleton } from "@/components/ui/page-loader";
import { getResolvedNavTitle, isNavEntryHidden } from "@/config/navigation";
import { requireKnowledgeItemAccess } from "@/lib/navigation/server";
import { requireActiveUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { EktaView } from "./ekta-view";

export const metadata: Metadata = {
  title: "ЕКТА сервіс — SES-helper",
};

type EktaServiceRowWithFile = Tables<"ekta_services"> & {
  regulation_file: Tables<"stored_files"> | Tables<"stored_files">[] | null;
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

async function EktaServicesContent() {
  const user = await requireActiveUser();
  const navigationCustomization = await requireKnowledgeItemAccess(
    user,
    "ekta-service"
  );
  const pageTitle = getResolvedNavTitle(
    "ekta-service",
    navigationCustomization,
    "ЕКТА сервіс"
  );
  const isSectionHidden = isNavEntryHidden(
    "ekta-service",
    navigationCustomization
  );

  const supabase = await createClient();

  const [{ data: groupRows }, { data: serviceRows }] = await Promise.all([
    supabase
      .from("ekta_service_groups")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("ekta_services")
      .select("*, regulation_file:stored_files(*)")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const servicesByGroup = new Map<string, EktaService[]>();
  for (const rawRow of (serviceRows ?? []) as unknown as EktaServiceRowWithFile[]) {
    const mapped: EktaService = {
      id: rawRow.id,
      groupId: rawRow.group_id,
      productCode: rawRow.product_code,
      name: rawRow.name,
      price: Number(rawRow.price),
      regulationFile: mapStoredFileRow(rawRow.regulation_file),
      sortOrder: rawRow.sort_order,
      isActive: rawRow.is_active,
      createdAt: rawRow.created_at,
      updatedAt: rawRow.updated_at,
    };

    const list = servicesByGroup.get(mapped.groupId) ?? [];
    list.push(mapped);
    servicesByGroup.set(mapped.groupId, list);
  }

  const groups: EktaServiceGroup[] = (groupRows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    services: servicesByGroup.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  return (
    <EktaView
      groups={groups}
      isAdmin={user.role === "admin"}
      allowPdfExport={canGeneratePdf(user.role)}
      pageTitle={pageTitle}
      isSectionHidden={isSectionHidden}
    />
  );
}

export default function EktaServicesPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <EktaServicesContent />
    </React.Suspense>
  );
}
