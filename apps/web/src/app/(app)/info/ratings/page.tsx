import * as React from "react";
import type { Metadata } from "next";
import {
  formatEmployeeFullName,
  getKyivTodayIsoDate,
  parseMotivationBoardColumns,
  parseMotivationEntryCells,
  parseMotivationProgramConfig,
  parseStorePlanCategoryShares,
  parseStoreRatingsSettings,
  type MotivationAudience,
  type MotivationMechanicType,
  type MotivationProgramScope,
  type MotivationTaxMode,
  type NetworkNpsRowKind,
  type RatingEmployeePlanAllocation,
  type RatingEmployeeRef,
  type RatingMetric,
  type RatingMetricScope,
  type RatingMonthlyPlanShares,
  type RatingMotivation,
  type RatingMotivationBoard,
  type RatingMotivationEntry,
  type RatingMotivationProgram,
  type RatingMotivationProgramLog,
  type RatingMotivationStatus,
  type RatingNetworkNpsEntry,
  type RatingNpsEntry,
  type RatingPlanActual,
  type RatingPlanCategory,
  type RatingSnapshot,
  type RatingStorePlan,
  type RatingStoreRef,
  type RatingValue,
  type SalaryTier,
  type StorePlanMonthWeightAggregate,
  type StoreSnapshotActualsAggregate,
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
  employment_rate?: number | string | null;
  is_part_time?: boolean | null;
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
  const rawRate = Number(row.employment_rate ?? 1);

  return {
    id: row.profile_id,
    storeId: row.store_id,
    displayName,
    positionName: posObj?.name ?? null,
    isActive: profObj?.is_active ?? true,
    employmentRate:
      Number.isFinite(rawRate) && rawRate > 0 && rawRate <= 2 ? rawRate : 1,
    isPartTime: Boolean(row.is_part_time),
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
    { data: motivationBoardRows },
    { data: motivationEntryRows },
    { data: motivationProgramRows },
    { data: motivationProgramLogRows },
    { data: npsRows },
    { data: networkNpsRows },
    { data: planCategoryRows },
    { data: monthlyPlanShareRows },
    { data: storePlanRows },
    { data: empPlanAllocRows },
    { data: planActualRows },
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
    supabase
      .from("rating_motivation_boards")
      .select("*")
      .order("period_month", { ascending: false })
      .order("snapshot_date", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("rating_motivation_entries")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase
      .from("rating_motivation_programs")
      .select("*")
      .order("period_month", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("rating_motivation_program_logs").select("*"),
    supabase.from("rating_nps_entries").select("*"),
    supabase
      .from("rating_network_nps_entries")
      .select("*")
      .order("period_month", { ascending: false })
      .order("snapshot_date", { ascending: false })
      .order("sort_order", { ascending: true }),
    supabase
      .from("rating_plan_categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("rating_monthly_plan_shares")
      .select("*")
      .order("period_month", { ascending: false }),
    supabase.from("rating_store_plans").select("*"),
    supabase.from("rating_employee_plan_allocations").select("*"),
    supabase.from("rating_plan_actuals").select("*"),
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
    workedDays: row.worked_days ?? null,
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

  const motivationBoards: RatingMotivationBoard[] = (
    motivationBoardRows ?? []
  ).map((row) => ({
    id: row.id,
    periodMonth: row.period_month,
    snapshotDate: row.snapshot_date,
    label: row.label,
    isMonthlySummary: row.is_monthly_summary,
    programName: row.program_name,
    title: row.title,
    audience: (
      row.audience === "store" || row.audience === "dm" ? row.audience : "employee"
    ) as MotivationAudience,
    visibleToEmployees: row.visible_to_employees ?? true,
    columns: parseMotivationBoardColumns(row.columns),
    prizePlacesCount: row.prize_places_count ?? null,
    prizeCutoffValue: row.prize_cutoff_value ?? "",
    prizeCutoffNumeric:
      row.prize_cutoff_numeric !== null ? Number(row.prize_cutoff_numeric) : null,
    prizeRewardSummary: row.prize_reward_summary ?? "",
    totalParticipants: row.total_participants ?? 0,
    sourceFileName: row.source_file_name ?? "",
    notes: row.notes ?? "",
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const motivationEntries: RatingMotivationEntry[] = (
    motivationEntryRows ?? []
  ).map((row) => ({
    id: row.id,
    boardId: row.board_id,
    rankPosition: row.rank_position ?? null,
    rankLabel: row.rank_label ?? "",
    storeName: row.store_name ?? "",
    canonicalStoreKey: row.canonical_store_key ?? "",
    storeId: row.store_id ?? null,
    employeeName: row.employee_name ?? "",
    employeeId: row.employee_id ?? null,
    primaryValue: row.primary_value ?? "",
    primaryNumeric:
      row.primary_numeric !== null ? Number(row.primary_numeric) : null,
    cells: parseMotivationEntryCells(row.cells),
    rewardText: row.reward_text ?? "",
    isWinner: row.is_winner,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const motivationPrograms: RatingMotivationProgram[] = (
    motivationProgramRows ?? []
  ).map((row) => {
    const mechanicType = (
      row.mechanic_type === "metric_race" || row.mechanic_type === "sales_target"
        ? row.mechanic_type
        : "per_unit"
    ) as MotivationMechanicType;
    return {
      id: row.id,
      scope: (row.scope === "store" ? "store" : "network") as MotivationProgramScope,
      storeId: row.store_id ?? null,
      periodMonth: row.period_month,
      startsAt: row.starts_at ?? null,
      endsAt: row.ends_at ?? null,
      title: row.title,
      description: row.description ?? "",
      mechanicType,
      participantTiers: (Array.isArray(row.participant_tiers)
        ? row.participant_tiers
        : ["senior", "seller"]) as SalaryTier[],
      taxMode: (row.tax_mode === "gross" ? "gross" : "net") as MotivationTaxMode,
      allowEmployeeSelfEntry: row.allow_employee_self_entry ?? true,
      config: parseMotivationProgramConfig(mechanicType, row.config),
      isActive: row.is_active,
      sortOrder: row.sort_order,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });

  const motivationProgramLogs: RatingMotivationProgramLog[] = (
    motivationProgramLogRows ?? []
  ).map((row) => ({
    id: row.id,
    programId: row.program_id,
    storeId: row.store_id,
    employeeId: row.employee_id ?? null,
    itemKey: row.item_key,
    quantity: Number(row.quantity) || 0,
    note: row.note ?? "",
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

  const planCategories: RatingPlanCategory[] = (planCategoryRows ?? []).map(
    (row) => ({
      id: row.id,
      name: row.name,
      defaultSharePercent: Number(row.default_share_percent),
      parentCategoryId: row.parent_category_id ?? null,
      sortOrder: row.sort_order,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })
  );

  const monthlyPlanShares: RatingMonthlyPlanShares[] = (
    monthlyPlanShareRows ?? []
  ).map((row) => ({
    periodMonth: row.period_month,
    categoryShares: parseStorePlanCategoryShares(row.category_shares),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const storePlans: RatingStorePlan[] = (storePlanRows ?? []).map((row) => ({
    id: row.id,
    storeId: row.store_id,
    periodMonth: row.period_month,
    totalPlanAmount: Number(row.total_plan_amount),
    categoryShares: parseStorePlanCategoryShares(row.category_shares),
    daysInMonth: row.days_in_month ?? null,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const employeePlanAllocations: RatingEmployeePlanAllocation[] = (
    empPlanAllocRows ?? []
  ).map((row) => ({
    id: row.id,
    storeId: row.store_id,
    periodMonth: row.period_month,
    employeeId: row.employee_id,
    employmentRate: Number(row.employment_rate),
    workingDays: Number(row.working_days),
    manualPlanAmount:
      row.manual_plan_amount !== null ? Number(row.manual_plan_amount) : null,
    salaryTier: (row.salary_tier as SalaryTier | null) ?? null,
    isPartTime:
      row.is_part_time === null || row.is_part_time === undefined
        ? null
        : Boolean(row.is_part_time),
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const planActuals: RatingPlanActual[] = (planActualRows ?? []).map((row) => ({
    id: row.id,
    snapshotId: row.snapshot_id,
    employeeId: row.employee_id,
    categoryId: row.category_id,
    actualAmount: Number(row.actual_amount),
    bopisAmount: Number(row.bopis_amount ?? 0),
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
          "profile_id, store_id, last_name, first_name, employment_rate, is_part_time, position:positions(name), profile:profiles(is_active, role)"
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
      const profObj = Array.isArray(rawEmp.profile)
        ? rawEmp.profile[0]
        : rawEmp.profile;
      if (profObj?.role === "store") continue;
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
          "profile_id, store_id, last_name, first_name, employment_rate, is_part_time, position:positions(name), profile:profiles(is_active, role)"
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
        employmentRate: user.employee?.employmentRate ?? 1,
        isPartTime: Boolean(user.employee?.isPartTime),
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
            ...planActuals
              .map((entry) => entry.employeeId)
              .filter((id): id is string => Boolean(id)),
            ...employeePlanAllocations.map((a) => a.employeeId),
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

  // Знеособлені підсумки по ownStoreId для працівника в режимі видимості `none`
  // (щоб його особистий план і сума факту магазину рахувались на 100% точно без витоку даних колег)
  const storeWeightAggregates: StorePlanMonthWeightAggregate[] = [];
  const storeActualsAggregates: StoreSnapshotActualsAggregate[] = [];

  if (
    user.role === "employee" &&
    ownStoreId !== null &&
    settings.colleagueVisibility === "none"
  ) {
    try {
      const adminClient = createAdminClient();
      const ownSnapshotIds = snapshots
        .filter((s) => s.storeId === ownStoreId)
        .map((s) => s.id);

      const [{ data: allStoreAllocs }, { data: allStoreEmpActuals }] =
        await Promise.all([
          adminClient
            .from("rating_employee_plan_allocations")
            .select(
              "period_month, employment_rate, working_days, manual_plan_amount"
            )
            .eq("store_id", ownStoreId),
          ownSnapshotIds.length > 0
            ? adminClient
                .from("rating_plan_actuals")
                .select("snapshot_id, category_id, actual_amount, bopis_amount")
                .in("snapshot_id", ownSnapshotIds)
                .not("employee_id", "is", null)
            : Promise.resolve({ data: [] as Array<{
                snapshot_id: string;
                category_id: string;
                actual_amount: number;
                bopis_amount: number;
              }> }),
        ]);

      const weightByMonth = new Map<
        string,
        { totalAutoWeight: number; totalManualPlanAmount: number }
      >();
      for (const row of allStoreAllocs ?? []) {
        const entry = weightByMonth.get(row.period_month) ?? {
          totalAutoWeight: 0,
          totalManualPlanAmount: 0,
        };
        const manual =
          row.manual_plan_amount !== null ? Number(row.manual_plan_amount) : null;
        if (manual !== null && Number.isFinite(manual) && manual >= 0) {
          entry.totalManualPlanAmount += Math.round(manual);
        } else {
          const rate = Math.max(0, Math.min(2, Number(row.employment_rate) || 0));
          const days = Math.max(0, Math.min(31, Number(row.working_days) || 0));
          entry.totalAutoWeight += Math.round(days * rate * 100) / 100;
        }
        weightByMonth.set(row.period_month, entry);
      }

      for (const [periodMonth, agg] of weightByMonth.entries()) {
        storeWeightAggregates.push({
          storeId: ownStoreId,
          periodMonth,
          totalAutoWeight: Math.round(agg.totalAutoWeight * 100) / 100,
          totalManualPlanAmount: Math.round(agg.totalManualPlanAmount),
        });
      }

      const actualsBySnapCat = new Map<
        string,
        { snapshotId: string; categoryId: string; ut: number; bopis: number }
      >();
      for (const row of allStoreEmpActuals ?? []) {
        const key = `${row.snapshot_id}::${row.category_id}`;
        const prev = actualsBySnapCat.get(key) ?? {
          snapshotId: row.snapshot_id,
          categoryId: row.category_id,
          ut: 0,
          bopis: 0,
        };
        prev.ut += Math.max(0, Number(row.actual_amount) || 0);
        prev.bopis += Math.max(0, Number(row.bopis_amount) || 0);
        actualsBySnapCat.set(key, prev);
      }

      for (const agg of actualsBySnapCat.values()) {
        storeActualsAggregates.push({
          snapshotId: agg.snapshotId,
          categoryId: agg.categoryId,
          utAmount: Math.round(agg.ut * 100) / 100,
          bopisAmount: Math.round(agg.bopis * 100) / 100,
        });
      }
    } catch {
      // Якщо SUPABASE_SECRET_KEY не налаштовано — працюємо з даними, дозволеними RLS
    }
  }

  const todayIsoDate = getKyivTodayIsoDate();

  return (
    <RatingsView
      currentUserId={user.id}
      currentUserRole={user.role}
      ownStoreId={ownStoreId}
      todayIsoDate={todayIsoDate}
      pageTitle={pageTitle}
      isSectionHidden={isSectionHidden}
      settings={settings}
      stores={stores}
      employees={employees}
      metrics={metrics}
      snapshots={snapshots}
      values={values}
      motivations={motivations}
      motivationBoards={motivationBoards}
      motivationEntries={motivationEntries}
      motivationPrograms={motivationPrograms}
      motivationProgramLogs={motivationProgramLogs}
      npsEntries={npsEntries}
      networkNpsEntries={networkNpsEntries}
      planCategories={planCategories}
      monthlyPlanShares={monthlyPlanShares}
      storePlans={storePlans}
      employeePlanAllocations={employeePlanAllocations}
      planActuals={planActuals}
      storeWeightAggregates={storeWeightAggregates}
      storeActualsAggregates={storeActualsAggregates}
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
