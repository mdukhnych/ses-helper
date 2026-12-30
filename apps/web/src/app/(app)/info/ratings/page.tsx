import * as React from "react";
import type { Metadata } from "next";
import {
  formatEmployeeFullName,
  parseStoreRatingsSettings,
  type NetworkNpsRowKind,
  type RatingEmployeeRef,
  type RatingMetric,
  type RatingMetricScope,
  type RatingMotivation,
  type RatingMotivationStatus,
  type RatingNetworkNpsEntry,
  type RatingNpsEntry,
  type RatingSnapshot,
  type RatingStoreRef,
  type RatingValue,
} from "@ses-helper/shared";
import { PageSkeleton } from "@/components/ui/page-loader";
import { getResolvedNavTitle, isNavEntryHidden } from "@/config/navigation";
import { requireKnowledgeItemAccess } from "@/lib/navigation/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireActiveUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { RatingsView } from "./ratings-view";

export const metadata: Metadata = {
  title: "Рейтинги магазину — SES-helper",
};

interface RawEmployeeDirectoryRow {
  profile_id: string;
  store_id: string | null;
  last_name: string;
  first_name: string;
  position: { name: string } | { name: string }[] | null;
  profile:
    | { is_active: boolean; role: string }
    | { is_active: boolean; role: string }[]
    | null;
}

function mapEmployeeDirectoryRow(
  row: RawEmployeeDirectoryRow
): RatingEmployeeRef {
  const posObj = Array.isArray(row.position) ? row.position[0] : row.position;
  const profObj = Array.isArray(row.profile) ? row.profile[0] : row.profile;
  const displayName =
    formatEmployeeFullName(row.last_name, row.first_name) || "Працівник";

  return {
    id: row.profile_id,
    storeId: row.store_id,
    displayName,
    positionName: posObj?.name ?? null,
    isActive: profObj?.is_active ?? true,
  };
}

async function RatingsContent() {
  const user = await requireActiveUser();
  const navigationCustomization = await requireKnowledgeItemAccess(
    user,
    "info-ratings"
  );
  const pageTitle = getResolvedNavTitle(
    "info-ratings",
    navigationCustomization,
    "Рейтинги магазину"
  );
  const isSectionHidden = isNavEntryHidden(
    "info-ratings",
    navigationCustomization
  );

  const supabase = await createClient();

  // Усі рейтингові дані читаються виключно через RLS поточного користувача
  const [
    { data: settingsRow },
    { data: metricRows },
    { data: snapshotRows },
    { data: valueRows },
    { data: motivationRows },
    { data: npsRows },
    { data: networkNpsRows },
  ] = await Promise.all([
    supabase
      .from("app_page_settings")
      .select("settings")
      .eq("page_key", "store_ratings")
      .maybeSingle(),
    supabase
      .from("rating_metrics")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("rating_snapshots")
      .select("*")
      .order("period_month", { ascending: false })
      .order("snapshot_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("rating_values").select("*"),
    supabase
      .from("rating_motivations")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("rating_nps_entries").select("*"),
    supabase
      .from("rating_network_nps_entries")
      .select("*")
      .order("period_month", { ascending: false })
      .order("snapshot_date", { ascending: false })
      .order("sort_order", { ascending: true }),
  ]);

  const settings = parseStoreRatingsSettings(settingsRow?.settings);

  const metrics: RatingMetric[] = (metricRows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    unit: row.unit,
    scope: row.scope as RatingMetricScope,
    hasTarget: row.has_target,
    higherIsBetter: row.higher_is_better,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const snapshots: RatingSnapshot[] = (snapshotRows ?? []).map((row) => ({
    id: row.id,
    storeId: row.store_id,
    periodMonth: row.period_month,
    snapshotDate: row.snapshot_date,
    label: row.label,
    isMonthlySummary: row.is_monthly_summary,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const values: RatingValue[] = (valueRows ?? []).map((row) => ({
    id: row.id,
    snapshotId: row.snapshot_id,
    metricId: row.metric_id,
    employeeId: row.employee_id,
    actualValue: Number(row.actual_value),
    targetValue: row.target_value !== null ? Number(row.target_value) : null,
    comment: row.comment,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const motivations: RatingMotivation[] = (motivationRows ?? []).map((row) => ({
    id: row.id,
    snapshotId: row.snapshot_id,
    employeeId: row.employee_id,
    title: row.title,
    progressText: row.progress_text,
    rewardText: row.reward_text,
    status: row.status as RatingMotivationStatus,
    comment: row.comment,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const npsEntries: RatingNpsEntry[] = (npsRows ?? []).map((row) => ({
    id: row.id,
    snapshotId: row.snapshot_id,
    employeeId: row.employee_id,
    totalChecks: row.total_checks,
    loyaltyChecks: row.loyalty_checks,
    promotersCount: row.promoters_count,
    passivesCount: row.passives_count,
    detractorsCount: row.detractors_count,
    npsPercent: row.nps_percent !== null ? Number(row.nps_percent) : null,
    loyaltySharePercent:
      row.loyalty_share_percent !== null
        ? Number(row.loyalty_share_percent)
        : null,
    responseSharePercent:
      row.response_share_percent !== null
        ? Number(row.response_share_percent)
        : null,
    comment: row.comment,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const networkNpsEntries: RatingNetworkNpsEntry[] = (
    networkNpsRows ?? []
  ).map((row) => ({
    id: row.id,
    periodMonth: row.period_month,
    snapshotDate: row.snapshot_date,
    label: row.label,
    isMonthlySummary: row.is_monthly_summary,
    rowKind: row.row_kind as NetworkNpsRowKind,
    canonicalKey: row.canonical_key,
    storeName: row.store_name,
    regionName: row.region_name,
    storeId: row.store_id,
    totalChecks: row.total_checks,
    loyaltyChecks: row.loyalty_checks,
    promotersCount: row.promoters_count,
    passivesCount: row.passives_count,
    detractorsCount: row.detractors_count,
    npsPercent: row.nps_percent !== null ? Number(row.nps_percent) : null,
    loyaltySharePercent:
      row.loyalty_share_percent !== null
        ? Number(row.loyalty_share_percent)
        : null,
    responseSharePercent:
      row.response_share_percent !== null
        ? Number(row.response_share_percent)
        : null,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  // Безпечний довідник назв магазинів і ПІБ/посад працівників (без PII: без телефонів, пошти чи адрес)
  const storesMap = new Map<string, RatingStoreRef>();
  const employeesMap = new Map<string, RatingEmployeeRef>();

  const ownStoreId =
    user.role === "store"
      ? user.id
      : (user.employee?.storeId ?? null);

  if (user.role === "admin") {
    const [{ data: storeRows }, { data: empRows }] = await Promise.all([
      supabase
        .from("store_profiles")
        .select("profile_id, store_name")
        .order("store_name", { ascending: true }),
      supabase
        .from("employee_profiles")
        .select(
          "profile_id, store_id, last_name, first_name, position:positions(name), profile:profiles(is_active, role)"
        )
        .order("last_name", { ascending: true })
        .order("first_name", { ascending: true }),
    ]);

    for (const st of storeRows ?? []) {
      storesMap.set(st.profile_id, {
        id: st.profile_id,
        storeName: st.store_name,
      });
    }

    for (const rawEmp of (empRows ??
      []) as unknown as RawEmployeeDirectoryRow[]) {
      employeesMap.set(rawEmp.profile_id, mapEmployeeDirectoryRow(rawEmp));
    }
  } else {
    if (user.role === "store") {
      storesMap.set(user.id, {
        id: user.id,
        storeName: user.store?.storeName || user.fullName || "Мій магазин",
      });

      const { data: ownEmpRows } = await supabase
        .from("employee_profiles")
        .select(
          "profile_id, store_id, last_name, first_name, position:positions(name), profile:profiles(is_active, role)"
        )
        .eq("store_id", user.id)
        .order("last_name", { ascending: true })
        .order("first_name", { ascending: true });

      for (const rawEmp of (ownEmpRows ??
        []) as unknown as RawEmployeeDirectoryRow[]) {
        employeesMap.set(rawEmp.profile_id, mapEmployeeDirectoryRow(rawEmp));
      }
    } else {
      // employee
      if (user.assignedStore) {
        storesMap.set(user.assignedStore.id, {
          id: user.assignedStore.id,
          storeName: user.assignedStore.storeName,
        });
      }
      employeesMap.set(user.id, {
        id: user.id,
        storeId: user.employee?.storeId ?? null,
        displayName:
          formatEmployeeFullName(
            user.employee?.lastName,
            user.employee?.firstName
          ) ||
          user.fullName ||
          "Я",
        positionName: user.employee?.positionName ?? null,
        isActive: user.isActive,
      });
    }

    // Якщо адмін увімкнув видимість колег або мережі — підвантажуємо лише не-PII імена для ID, уже дозволених RLS
    const needsStoreColleagues =
      user.role === "employee" &&
      ownStoreId !== null &&
      (settings.colleagueVisibility === "store" ||
        settings.colleagueVisibility === "network");
    const needsNetworkDirectory = settings.colleagueVisibility === "network";

    if (needsStoreColleagues || needsNetworkDirectory) {
      try {
        const adminClient = createAdminClient();

        const visibleStoreIds = Array.from(
          new Set(snapshots.map((snap) => snap.storeId))
        ).filter((id) => !storesMap.has(id));

        const visibleEmployeeIds = Array.from(
          new Set([
            ...values
              .map((val) => val.employeeId)
              .filter((id): id is string => Boolean(id)),
            ...npsEntries
              .map((entry) => entry.employeeId)
              .filter((id): id is string => Boolean(id)),
          ])
        ).filter((id) => !employeesMap.has(id));

        const queries: Promise<void>[] = [];

        if (needsNetworkDirectory && visibleStoreIds.length > 0) {
          queries.push(
            (async () => {
              const { data } = await adminClient
                .from("store_profiles")
                .select("profile_id, store_name")
                .in("profile_id", visibleStoreIds);
              for (const st of data ?? []) {
                storesMap.set(st.profile_id, {
                  id: st.profile_id,
                  storeName: st.store_name,
                });
              }
            })()
          );
        }

        if (needsStoreColleagues && ownStoreId) {
          queries.push(
            (async () => {
              const { data } = await adminClient
                .from("employee_profiles")
                .select(
                  "profile_id, store_id, last_name, first_name, position:positions(name), profile:profiles(is_active, role)"
                )
                .eq("store_id", ownStoreId)
                .order("last_name", { ascending: true })
                .order("first_name", { ascending: true });
              for (const rawEmp of (data ??
                []) as unknown as RawEmployeeDirectoryRow[]) {
                employeesMap.set(
                  rawEmp.profile_id,
                  mapEmployeeDirectoryRow(rawEmp)
                );
              }
            })()
          );
        }

        if (needsNetworkDirectory && visibleEmployeeIds.length > 0) {
          queries.push(
            (async () => {
              const { data } = await adminClient
                .from("employee_profiles")
                .select(
                  "profile_id, store_id, last_name, first_name, position:positions(name), profile:profiles(is_active, role)"
                )
                .in("profile_id", visibleEmployeeIds);
              for (const rawEmp of (data ??
                []) as unknown as RawEmployeeDirectoryRow[]) {
                employeesMap.set(
                  rawEmp.profile_id,
                  mapEmployeeDirectoryRow(rawEmp)
                );
              }
            })()
          );
        }

        await Promise.all(queries);
      } catch {
        // Якщо SUPABASE_SECRET_KEY не налаштовано — коректно працюємо з уже завантаженими іменами
      }
    }
  }

  const stores = Array.from(storesMap.values()).sort((a, b) =>
    a.storeName.localeCompare(b.storeName, "uk")
  );
  const employees = Array.from(employeesMap.values()).sort((a, b) =>
    a.displayName.localeCompare(b.displayName, "uk")
  );

  return (
    <RatingsView
      currentUserId={user.id}
      currentUserRole={user.role}
      ownStoreId={ownStoreId}
      pageTitle={pageTitle}
      isSectionHidden={isSectionHidden}
      settings={settings}
      stores={stores}
      employees={employees}
      metrics={metrics}
      snapshots={snapshots}
      values={values}
      motivations={motivations}
      npsEntries={npsEntries}
      networkNpsEntries={networkNpsEntries}
    />
  );
}

export default function RatingsPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <RatingsContent />
    </React.Suspense>
  );
}
