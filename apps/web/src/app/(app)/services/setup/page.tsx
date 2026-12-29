import * as React from "react";
import type { Metadata } from "next";
import {
  canGeneratePdf,
  parseSmartphoneSetupSettings,
  type SetupPackage,
  type SetupTask,
} from "@ses-helper/shared";
import { PageSkeleton } from "@/components/ui/page-loader";
import { getResolvedNavTitle, isNavEntryHidden } from "@/config/navigation";
import { requireKnowledgeItemAccess } from "@/lib/navigation/server";
import { requireActiveUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { SetupView } from "./setup-view";

export const metadata: Metadata = {
  title: "Налаштування смартфонів — SES-helper",
};

async function SmartphoneSetupContent() {
  const user = await requireActiveUser();
  const navigationCustomization = await requireKnowledgeItemAccess(
    user,
    "smartphone-setup"
  );
  const pageTitle = getResolvedNavTitle(
    "smartphone-setup",
    navigationCustomization,
    "Налаштування смартфонів"
  );
  const isSectionHidden = isNavEntryHidden(
    "smartphone-setup",
    navigationCustomization
  );

  const supabase = await createClient();

  const [
    { data: packageRows },
    { data: taskRows },
    { data: linkRows },
    { data: settingsRow },
  ] = await Promise.all([
    supabase
      .from("setup_packages")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("setup_tasks")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("setup_package_tasks").select("package_id, task_id"),
    supabase
      .from("app_page_settings")
      .select("settings")
      .eq("page_key", "smartphone_setup")
      .maybeSingle(),
  ]);

  const packages: SetupPackage[] = (packageRows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    priceLabel: row.price_label,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const packageIdsByTask = new Map<string, string[]>();
  for (const link of linkRows ?? []) {
    const list = packageIdsByTask.get(link.task_id) ?? [];
    list.push(link.package_id);
    packageIdsByTask.set(link.task_id, list);
  }

  const tasks: SetupTask[] = (taskRows ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    instructions: row.instructions,
    packageIds: packageIdsByTask.get(row.id) ?? [],
    sortOrder: row.sort_order,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const settings = parseSmartphoneSetupSettings(settingsRow?.settings);

  return (
    <SetupView
      packages={packages}
      tasks={tasks}
      settings={settings}
      isAdmin={user.role === "admin"}
      allowPdfExport={canGeneratePdf(user.role)}
      pageTitle={pageTitle}
      isSectionHidden={isSectionHidden}
    />
  );
}

export default function SmartphoneSetupPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <SmartphoneSetupContent />
    </React.Suspense>
  );
}
