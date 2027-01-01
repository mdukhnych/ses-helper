import {
  USER_ROLE_LABELS,
  computeAutoMonthDays,
  computeMotivationPrizeHint,
  computeNetBonusEstimate,
  computeNpsMetrics,
  computeOverallStoreRating,
  computePerUnitParticipantSummary,
  computeSalesPlanSummary,
  computeSalesTargetParticipantSummary,
  computeStoreSalesDashboard,
  computeUpcomingBirthdays,
  formatDateUk,
  formatEmployeeFullName,
  formatKyivLongDateUk,
  formatMotivationDateRange,
  formatPeriodMonthUk,
  formatPromoPeriod,
  getActivePlanRootCategories,
  getKyivGreeting,
  getKyivTodayIsoDate,
  getNextSuggestedOpenMonth,
  getPlanCompletionTone,
  getPromoDaysRemaining,
  getPromoDaysUntilStart,
  getPromoStatus,
  inferSalaryTierFromPosition,
  isAnnouncementVisibleOnDate,
  isTrackedActualShareCategory,
  parseMotivationBoardColumns,
  parseMotivationEntryCells,
  parseMotivationProgramConfig,
  parseStorePlanCategoryShares,
  parseStoreRatingsSettings,
  pickCanonicalMotivationSliceDate,
  pickCanonicalNetworkSliceDate,
  pickDefaultSnapshotForMonth,
  resolveStoreCategoryShares,
  resolveStorePlanActualsByCategory,
  sortDashboardAnnouncements,
  type AutoMonthDaysProgress,
  type DashboardAnnouncement,
  type DashboardAnnouncementPriority,
  type DashboardAnnouncementScope,
  type MotivationAudience,
  type MotivationMechanicType,
  type MotivationPerUnitConfig,
  type MotivationProgramScope,
  type MotivationSalesTargetConfig,
  type MotivationTaxMode,
  type NetworkNpsRowKind,
  type PlanCompletionTone,
  type RatingEmployeePlanAllocation,
  type RatingEmployeeRef,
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
  type SalaryTier,
  type StorePlanMonthWeightAggregate,
  type StoreSnapshotActualsAggregate,
  type UpcomingBirthdayItem,
  type UserProfile,
  type UserRole,
} from "@ses-helper/shared";
import { getResolvedNavTitle, isNavEntryHidden } from "@/config/navigation";
import { getNavigationCustomization } from "@/lib/navigation/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface DashboardNpsSummary {
  npsPercent: number | null;
  npsPass: boolean | null;
  loyaltySharePercent: number | null;
  loyaltyPass: boolean | null;
  responseSharePercent: number | null;
  responsePass: boolean | null;
  totalChecks: number;
  totalResponses: number;
  promotersCount: number;
  passivesCount: number;
  detractorsCount: number;
}

export interface DashboardPlanCategorySummary {
  id: string;
  name: string;
  targetSharePercent: number;
  planAmount: number | null;
  actualAmount: number;
  factCompletionPercent: number | null;
  factTone: PlanCompletionTone;
  isTrackedShare: boolean;
  actualSharePercent: number | null;
  actualShareTone: PlanCompletionTone;
}

export interface DashboardMotivationProgramCard {
  id: string;
  title: string;
  scope: MotivationProgramScope;
  mechanicType: MotivationMechanicType;
  taxMode: MotivationTaxMode;
  dateRangeLabel: string;
  allowEmployeeSelfEntry: boolean;
  /** Для працівника: його поточна премія (після податку якщо gross). */
  myBonusNet: number | null;
  myBonusRaw: number | null;
  myProgressText: string | null;
  /** Для магазину / адміна: скільки учасників уже мають записи або загальна кількість одиниць. */
  participantsActiveCount: number;
  totalUnitsOrValue: number;
}

export interface DashboardMotivationBoardCard {
  id: string;
  programName: string;
  title: string;
  audience: MotivationAudience;
  rankLabel: string | null;
  rankPosition: number | null;
  totalParticipants: number;
  primaryValue: string | null;
  prizeHintText: string | null;
  prizeHintStatus: "winner" | "chasing" | "unranked" | "neutral";
  /** Якщо картка показує місце магазину для працівника або директора. */
  subjectLabel: string | null;
}

export interface DashboardEmployeeSnapshot {
  hasPlan: boolean;
  employmentRate: number;
  isPartTime: boolean;
  workingDays: number;
  totalPlanAmount: number | null;
  totalActualAmount: number;
  totalUtAmount: number;
  totalBopisAmount: number;
  factCompletionPercent: number | null;
  factTone: PlanCompletionTone;
  forecastCompletionPercent: number | null;
  forecastTone: PlanCompletionTone;
  dailyTo100: number | null;
  dailyTo110: number | null;
  categories: DashboardPlanCategorySummary[];
  factNetSalary: number | null;
  forecastNetSalary: number | null;
  personalNps: DashboardNpsSummary | null;
  storeNps: DashboardNpsSummary | null;
  storeNetworkRank: { rank: number; total: number } | null;
  activePrograms: DashboardMotivationProgramCard[];
  activeBoards: DashboardMotivationBoardCard[];
  localMotivations: Array<{
    id: string;
    title: string;
    progressText: string;
    rewardText: string;
    status: RatingMotivationStatus;
  }>;
}

export interface DashboardStoreTeamRow {
  employeeId: string;
  displayName: string;
  positionName: string | null;
  isPartTime: boolean;
  employmentRate: number;
  workingDays: number;
  planAmount: number | null;
  actualAmount: number;
  factCompletionPercent: number | null;
  factTone: PlanCompletionTone;
  forecastCompletionPercent: number | null;
  forecastTone: PlanCompletionTone;
  dailyTo100: number | null;
  npsPercent: number | null;
  npsPass: boolean | null;
}

export interface DashboardStoreSnapshot {
  storeId: string;
  storeName: string;
  hasPlan: boolean;
  totalPlanAmount: number | null;
  totalActualAmount: number;
  totalUtAmount: number;
  totalBopisAmount: number;
  factCompletionPercent: number | null;
  factTone: PlanCompletionTone;
  forecastCompletionPercent: number | null;
  forecastTone: PlanCompletionTone;
  dailyTo100: number | null;
  dailyTo110: number | null;
  categories: DashboardPlanCategorySummary[];
  dmFactNetSalary: number | null;
  dmForecastNetSalary: number | null;
  storeNps: DashboardNpsSummary | null;
  storeNetworkRank: { rank: number; total: number } | null;
  overallRating: {
    score: number | null;
    tone: PlanCompletionTone;
    tooltipText: string;
  } | null;
  teamCount: number;
  teamWithoutDaysCount: number;
  teamWithoutSalesCount: number;
  teamRows: DashboardStoreTeamRow[];
  activePrograms: DashboardMotivationProgramCard[];
  activeBoards: DashboardMotivationBoardCard[];
}

export interface DashboardNetworkStoreWatchItem {
  id: string;
  storeName: string;
  regionName: string | null;
  storeId: string | null;
  overallScore: number | null;
  overallTone: PlanCompletionTone;
  planCompletionPercent: number | null;
  planTone: PlanCompletionTone;
  npsPercent: number | null;
  npsPass: boolean | null;
  loyaltyPercent: number | null;
  loyaltyPass: boolean | null;
  responsePercent: number | null;
  responsePass: boolean | null;
  issues: string[];
}

export interface DashboardNetworkSnapshot {
  connectedStoresCount: number;
  activeUsersCount: number;
  activeEmployeesCount: number;
  storesWithPlanCount: number;
  totalNetworkPlanAmount: number;
  totalNetworkActualAmount: number;
  networkPlanCompletionPercent: number | null;
  networkPlanTone: PlanCompletionTone;
  networkNps: DashboardNpsSummary | null;
  regionsSummary: Array<{
    name: string;
    npsPercent: number | null;
    npsPass: boolean | null;
    loyaltyPercent: number | null;
    loyaltyPass: boolean | null;
    responsePercent: number | null;
    responsePass: boolean | null;
  }>;
  latestNetworkNpsDate: string | null;
  activeMotivationBoardsCount: number;
  activeMotivationProgramsCount: number;
  topStores: DashboardNetworkStoreWatchItem[];
  attentionStores: DashboardNetworkStoreWatchItem[];
  totalTrackedStoresInNetworkNps: number;
}

export interface DashboardPromoCardItem {
  id: string;
  title: string;
  categoryName: string | null;
  periodLabel: string;
  daysRemaining: number | null;
  filesCount: number;
}

export interface DashboardUpcomingPromoItem {
  id: string;
  title: string;
  categoryName: string | null;
  startsAtLabel: string;
  daysUntilStart: number | null;
}

export interface DashboardPromosSummary {
  activeCount: number;
  endingSoonCount: number;
  upcomingCount: number;
  hasPromoTable: boolean;
  activeItems: DashboardPromoCardItem[];
  upcomingItems: DashboardUpcomingPromoItem[];
}

export interface DashboardQuickLinkItem {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  iconKey:
    | "shield"
    | "smartphone"
    | "wrench"
    | "percent"
    | "book"
    | "file"
    | "award"
    | "trophy"
    | "users";
  badgeText: string | null;
}

export interface DashboardPageData {
  userId: string;
  userRole: UserRole;
  displayName: string;
  roleLabel: string;
  ownStoreId: string | null;
  ownStoreName: string | null;
  positionName: string | null;
  greeting: string;
  todayIso: string;
  todayFormatted: string;
  activePeriodMonth: string;
  activePeriodMonthLabel: string;
  monthProgress: AutoMonthDaysProgress;
  latestSnapshotDateLabel: string | null;
  latestSnapshotLabel: string | null;
  canShowRatings: boolean;
  canShowPromos: boolean;
  canManageAnnouncements: boolean;
  storesForAnnouncements: Array<{ id: string; storeName: string }>;
  announcements: DashboardAnnouncement[];
  employeeSnapshot: DashboardEmployeeSnapshot | null;
  storeSnapshot: DashboardStoreSnapshot | null;
  networkSnapshot: DashboardNetworkSnapshot | null;
  promosSummary: DashboardPromosSummary | null;
  storeBirthdays: UpcomingBirthdayItem[];
  networkBirthdays: UpcomingBirthdayItem[];
  quickLinks: DashboardQuickLinkItem[];
  knowledgeCounts: {
    instructions: number;
    documents: number;
    motivations: number;
  };
}

interface RawEmployeeDirectoryRow {
  profile_id: string;
  store_id: string | null;
  last_name: string;
  first_name: string;
  birth_date?: string | null;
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

function toNpsSummary(
  entry: Pick<
    RatingNpsEntry,
    | "totalChecks"
    | "loyaltyChecks"
    | "promotersCount"
    | "passivesCount"
    | "detractorsCount"
    | "npsPercent"
    | "loyaltySharePercent"
    | "responseSharePercent"
  >,
  thresholds: ReturnType<typeof parseStoreRatingsSettings>["npsThresholds"]
): DashboardNpsSummary {
  const computed = computeNpsMetrics(entry, thresholds);
  return {
    npsPercent: computed.effectiveNpsPercent,
    npsPass: computed.npsPass,
    loyaltySharePercent: computed.effectiveLoyaltySharePercent,
    loyaltyPass: computed.loyaltyPass,
    responseSharePercent: computed.effectiveResponseSharePercent,
    responsePass: computed.responsePass,
    totalChecks: entry.totalChecks ?? 0,
    totalResponses: computed.totalResponses ?? 0,
    promotersCount: entry.promotersCount ?? 0,
    passivesCount: entry.passivesCount ?? 0,
    detractorsCount: entry.detractorsCount ?? 0,
  };
}

function pickActiveOpenPeriodMonth(input: {
  closedMonths: readonly string[];
  todayIso: string;
  candidateMonths: readonly string[];
}): string {
  const closedSet = new Set(input.closedMonths);
  const currentKyivMonth = input.todayIso.slice(0, 7);

  const openMonths = Array.from(
    new Set(
      input.candidateMonths.filter(
        (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && !closedSet.has(m)
      )
    )
  ).sort((a, b) => b.localeCompare(a));

  if (openMonths.includes(currentKyivMonth)) {
    return currentKyivMonth;
  }
  if (openMonths.length > 0) {
    return openMonths[0]!;
  }
  return getNextSuggestedOpenMonth(input.closedMonths, input.todayIso);
}

export async function loadDashboardData(
  user: UserProfile
): Promise<DashboardPageData> {
  const todayIso = getKyivTodayIsoDate();
  const greeting = getKyivGreeting();
  const todayFormatted = formatKyivLongDateUk(todayIso);

  const navigationCustomization = await getNavigationCustomization();
  const isAdmin = user.role === "admin";
  const isStore = user.role === "store";

  const canShowRatings =
    isAdmin || !isNavEntryHidden("info-ratings", navigationCustomization);
  const canShowPromos =
    isAdmin || !isNavEntryHidden("info-promos", navigationCustomization);

  const ownStoreId = isStore ? user.id : (user.employee?.storeId ?? null);
  const ownStoreName = isStore
    ? user.store?.storeName || user.fullName || "Мій магазин"
    : (user.assignedStore?.storeName ?? null);

  const displayName = isStore
    ? ownStoreName || user.email
    : user.employee?.firstName?.trim() ||
      formatEmployeeFullName(
        user.employee?.lastName,
        user.employee?.firstName
      ) ||
      user.fullName?.trim() ||
      user.email;

  const supabase = await createClient();

  // 1. Базовий паралельний пакет: оголошення, налаштування рейтингів, акції, лічильники бази знань, довідник магазинів
  const [
    { data: announcementRows },
    { data: settingsRow },
    { data: promoRows },
    { data: promoCategoryRows },
    { data: promoFileRows },
    { count: filledPromoTableSheetsCount },
    { count: instructionsCount },
    { count: documentsCount },
    { count: motivationsLibraryCount },
    { data: storeDirRows },
  ] = await Promise.all([
    supabase
      .from("dashboard_announcements")
      .select("*")
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false }),
    canShowRatings
      ? supabase
          .from("app_page_settings")
          .select("settings")
          .eq("page_key", "store_ratings")
          .maybeSingle()
      : Promise.resolve({ data: null }),
    canShowPromos
      ? supabase
          .from("promos")
          .select("id, title, category_id, starts_at, ends_at, is_active, created_at")
          .eq("is_active", true)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: null }),
    canShowPromos
      ? supabase.from("promo_categories").select("id, name")
      : Promise.resolve({ data: null }),
    canShowPromos
      ? supabase.from("promo_files").select("promo_id")
      : Promise.resolve({ data: null }),
    canShowPromos
      ? supabase
          .from("promo_table_sheets")
          .select("id", { count: "exact", head: true })
          .gt("row_count", 0)
      : Promise.resolve({ count: 0 }),
    supabase
      .from("instructions")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("documents")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("motivations")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    isAdmin
      ? supabase
          .from("store_profiles")
          .select("profile_id, store_name")
          .order("store_name", { ascending: true })
      : Promise.resolve({ data: null }),
  ]);

  const storesMap = new Map<string, string>();
  if (isAdmin) {
    for (const s of storeDirRows ?? []) {
      storesMap.set(s.profile_id, s.store_name);
    }
  } else if (ownStoreId && ownStoreName) {
    storesMap.set(ownStoreId, ownStoreName);
  }

  const storesForAnnouncements = Array.from(storesMap.entries())
    .map(([id, storeName]) => ({ id, storeName }))
    .sort((a, b) => a.storeName.localeCompare(b.storeName, "uk"));

  // Мапимо оголошення «Фокус дня»
  const allAnnouncements: DashboardAnnouncement[] = (
    announcementRows ?? []
  ).map((row) => ({
    id: row.id,
    scope: (row.scope === "store" ? "store" : "network") as DashboardAnnouncementScope,
    storeId: row.store_id ?? null,
    storeName: row.store_id ? (storesMap.get(row.store_id) ?? ownStoreName) : null,
    title: row.title,
    body: row.body,
    priority: (row.priority === "important"
      ? "important"
      : "normal") as DashboardAnnouncementPriority,
    startsAt: row.starts_at ?? null,
    endsAt: row.ends_at ?? null,
    isPinned: Boolean(row.is_pinned),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const announcements = sortDashboardAnnouncements(
    isAdmin || isStore
      ? allAnnouncements
      : allAnnouncements.filter((a) => isAnnouncementVisibleOnDate(a, todayIso))
  );

  // Акції на сьогодні
  let promosSummary: DashboardPromosSummary | null = null;
  if (canShowPromos) {
    const catNameById = new Map<string, string>(
      (promoCategoryRows ?? []).map((c) => [c.id, c.name])
    );
    const filesCountByPromo = new Map<string, number>();
    for (const pf of promoFileRows ?? []) {
      filesCountByPromo.set(
        pf.promo_id,
        (filesCountByPromo.get(pf.promo_id) ?? 0) + 1
      );
    }

    const activePromos: DashboardPromoCardItem[] = [];
    const upcomingPromos: DashboardUpcomingPromoItem[] = [];
    let endingSoonCount = 0;

    for (const row of promoRows ?? []) {
      const status = getPromoStatus(
        { startsAt: row.starts_at, endsAt: row.ends_at },
        todayIso
      );
      const categoryName = row.category_id
        ? (catNameById.get(row.category_id) ?? null)
        : null;

      if (status === "active") {
        const daysRemaining = getPromoDaysRemaining(row.ends_at, todayIso);
        if (daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 3) {
          endingSoonCount += 1;
        }
        activePromos.push({
          id: row.id,
          title: row.title,
          categoryName,
          periodLabel: formatPromoPeriod(row.starts_at, row.ends_at),
          daysRemaining,
          filesCount: filesCountByPromo.get(row.id) ?? 0,
        });
      } else if (status === "upcoming") {
        const daysUntilStart = getPromoDaysUntilStart(row.starts_at, todayIso);
        upcomingPromos.push({
          id: row.id,
          title: row.title,
          categoryName,
          startsAtLabel: formatDateUk(row.starts_at) ?? row.starts_at ?? "",
          daysUntilStart,
        });
      }
    }

    activePromos.sort((a, b) => {
      const aRem = a.daysRemaining ?? 99999;
      const bRem = b.daysRemaining ?? 99999;
      if (aRem !== bRem) return aRem - bRem;
      return a.title.localeCompare(b.title, "uk");
    });

    upcomingPromos.sort((a, b) => {
      const aStart = a.daysUntilStart ?? 99999;
      const bStart = b.daysUntilStart ?? 99999;
      if (aStart !== bStart) return aStart - bStart;
      return a.title.localeCompare(b.title, "uk");
    });

    promosSummary = {
      activeCount: activePromos.length,
      endingSoonCount,
      upcomingCount: upcomingPromos.length,
      hasPromoTable: (filledPromoTableSheetsCount ?? 0) > 0,
      activeItems: activePromos.slice(0, 6),
      upcomingItems: upcomingPromos.slice(0, 3),
    };
  }

  // 2. Працівники та дні народження (безпечно без року народження у клієнті!)
  let storeBirthdays: UpcomingBirthdayItem[] = [];
  let networkBirthdays: UpcomingBirthdayItem[] = [];
  const employeesMap = new Map<string, RatingEmployeeRef>();
  let activeUsersCount = 0;
  let activeEmployeesCount = 0;

  if (isAdmin) {
    const [{ data: empRows }, { count: usersCount }] = await Promise.all([
      supabase
        .from("employee_profiles")
        .select(
          "profile_id, store_id, last_name, first_name, birth_date, employment_rate, is_part_time, position:positions(name), profile:profiles(is_active, role)"
        )
        .order("last_name", { ascending: true })
        .order("first_name", { ascending: true }),
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
    ]);

    activeUsersCount = usersCount ?? 0;

    const birthdayCandidatesAll: Array<{
      id: string;
      displayName: string;
      positionName: string | null;
      storeName: string | null;
      storeId: string | null;
      birthDate: string | null;
    }> = [];

    for (const rawEmp of (empRows ??
      []) as unknown as RawEmployeeDirectoryRow[]) {
      const profObj = Array.isArray(rawEmp.profile)
        ? rawEmp.profile[0]
        : rawEmp.profile;
      if (profObj?.role === "store") continue;
      const mapped = mapEmployeeDirectoryRow(rawEmp);
      employeesMap.set(mapped.id, mapped);
      if (mapped.isActive) {
        activeEmployeesCount += 1;
        birthdayCandidatesAll.push({
          id: mapped.id,
          displayName: mapped.displayName,
          positionName: mapped.positionName,
          storeName: mapped.storeId ? (storesMap.get(mapped.storeId) ?? null) : null,
          storeId: mapped.storeId,
          birthDate: rawEmp.birth_date ?? null,
        });
      }
    }

    if (ownStoreId) {
      storeBirthdays = computeUpcomingBirthdays({
        entries: birthdayCandidatesAll.filter((c) => c.storeId === ownStoreId),
        todayIso,
        currentUserId: user.id,
        windowDays: 14,
      });
    }

    networkBirthdays = computeUpcomingBirthdays({
      entries: birthdayCandidatesAll,
      todayIso,
      currentUserId: user.id,
      windowDays: 7,
    });
  } else if (isStore) {
    const { data: ownEmpRows } = await supabase
      .from("employee_profiles")
      .select(
        "profile_id, store_id, last_name, first_name, birth_date, employment_rate, is_part_time, position:positions(name), profile:profiles(is_active, role)"
      )
      .eq("store_id", user.id)
      .order("last_name", { ascending: true })
      .order("first_name", { ascending: true });

    const birthdayCandidates: Array<{
      id: string;
      displayName: string;
      positionName: string | null;
      birthDate: string | null;
    }> = [];

    for (const rawEmp of (ownEmpRows ??
      []) as unknown as RawEmployeeDirectoryRow[]) {
      const mapped = mapEmployeeDirectoryRow(rawEmp);
      employeesMap.set(mapped.id, mapped);
      if (mapped.isActive) {
        birthdayCandidates.push({
          id: mapped.id,
          displayName: mapped.displayName,
          positionName: mapped.positionName,
          birthDate: rawEmp.birth_date ?? null,
        });
      }
    }

    storeBirthdays = computeUpcomingBirthdays({
      entries: birthdayCandidates,
      todayIso,
      currentUserId: user.id,
      windowDays: 14,
    });
  } else {
    // employee: додаємо себе, а найближчі дні народження колег свого магазину проєктуємо на сервері без року народження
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

    if (ownStoreId) {
      try {
        const adminClient = createAdminClient();
        const { data: colleagueRows } = await adminClient
          .from("employee_profiles")
          .select(
            "profile_id, last_name, first_name, birth_date, position:positions(name), profile:profiles(is_active, role)"
          )
          .eq("store_id", ownStoreId);

        const birthdayCandidates: Array<{
          id: string;
          displayName: string;
          positionName: string | null;
          birthDate: string | null;
        }> = [];

        for (const rawCol of (colleagueRows ??
          []) as unknown as RawEmployeeDirectoryRow[]) {
          const profObj = Array.isArray(rawCol.profile)
            ? rawCol.profile[0]
            : rawCol.profile;
          if (profObj?.is_active === false || profObj?.role === "store") {
            continue;
          }
          const posObj = Array.isArray(rawCol.position)
            ? rawCol.position[0]
            : rawCol.position;
          birthdayCandidates.push({
            id: rawCol.profile_id,
            displayName:
              formatEmployeeFullName(rawCol.last_name, rawCol.first_name) ||
              "Працівник",
            positionName: posObj?.name ?? null,
            birthDate: rawCol.birth_date ?? null,
          });
        }

        storeBirthdays = computeUpcomingBirthdays({
          entries: birthdayCandidates,
          todayIso,
          currentUserId: user.id,
          windowDays: 14,
        });
      } catch {
        // Якщо SUPABASE_SECRET_KEY недоступний — фолбек на власний день народження
        if (user.employee?.birthDate) {
          storeBirthdays = computeUpcomingBirthdays({
            entries: [
              {
                id: user.id,
                displayName: displayName,
                positionName: user.employee.positionName ?? null,
                birthDate: user.employee.birthDate,
              },
            ],
            todayIso,
            currentUserId: user.id,
            windowDays: 14,
          });
        }
      }
    }
  }

  // 3. Дані модулів рейтингів, планів і мотивацій на відкритий робочий місяць
  const settings = parseStoreRatingsSettings(settingsRow?.settings);
  let activePeriodMonth = getNextSuggestedOpenMonth(
    settings.closedMonths,
    todayIso
  );
  let monthProgress = computeAutoMonthDays({
    periodMonth: activePeriodMonth,
    todayIsoDate: todayIso,
    isClosed: false,
  });
  let latestSnapshotDateLabel: string | null = null;
  let latestSnapshotLabel: string | null = null;

  let employeeSnapshot: DashboardEmployeeSnapshot | null = null;
  let storeSnapshot: DashboardStoreSnapshot | null = null;
  let networkSnapshot: DashboardNetworkSnapshot | null = null;

  if (canShowRatings) {
    const [
      { data: snapshotRows },
      { data: storePlanRows },
      { data: planCategoryRows },
      { data: monthlyPlanShareRows },
      { data: networkNpsRows },
      { data: motivationBoardRows },
      { data: motivationProgramRows },
    ] = await Promise.all([
      supabase
        .from("rating_snapshots")
        .select("*")
        .order("period_month", { ascending: false })
        .order("snapshot_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("rating_store_plans").select("*"),
      supabase
        .from("rating_plan_categories")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("rating_monthly_plan_shares")
        .select("*")
        .order("period_month", { ascending: false }),
      supabase
        .from("rating_network_nps_entries")
        .select("*")
        .order("period_month", { ascending: false })
        .order("snapshot_date", { ascending: false })
        .order("sort_order", { ascending: true }),
      supabase
        .from("rating_motivation_boards")
        .select("*")
        .order("period_month", { ascending: false })
        .order("snapshot_date", { ascending: false })
        .order("sort_order", { ascending: true }),
      supabase
        .from("rating_motivation_programs")
        .select("*")
        .eq("is_active", true)
        .order("period_month", { ascending: false })
        .order("sort_order", { ascending: true }),
    ]);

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
      audience: (row.audience === "store" || row.audience === "dm"
        ? row.audience
        : "employee") as MotivationAudience,
      visibleToEmployees: row.visible_to_employees ?? true,
      columns: parseMotivationBoardColumns(row.columns),
      prizePlacesCount: row.prize_places_count ?? null,
      prizeCutoffValue: row.prize_cutoff_value ?? "",
      prizeCutoffNumeric:
        row.prize_cutoff_numeric !== null
          ? Number(row.prize_cutoff_numeric)
          : null,
      prizeRewardSummary: row.prize_reward_summary ?? "",
      totalParticipants: row.total_participants ?? 0,
      sourceFileName: row.source_file_name ?? "",
      notes: row.notes ?? "",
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

    // Визначаємо активний відкритий робочий місяць
    activePeriodMonth = pickActiveOpenPeriodMonth({
      closedMonths: settings.closedMonths,
      todayIso,
      candidateMonths: [
        ...snapshots.map((s) => s.periodMonth),
        ...storePlans.map((p) => p.periodMonth),
        ...networkNpsEntries.map((n) => n.periodMonth),
        ...motivationBoards.map((b) => b.periodMonth),
        ...motivationPrograms.map((p) => p.periodMonth),
      ],
    });

    const ownStorePlan = ownStoreId
      ? (storePlans.find(
          (p) => p.storeId === ownStoreId && p.periodMonth === activePeriodMonth
        ) ?? null)
      : null;

    monthProgress = computeAutoMonthDays({
      periodMonth: activePeriodMonth,
      todayIsoDate: todayIso,
      isClosed: settings.closedMonths.includes(activePeriodMonth),
      daysInMonthOverride: ownStorePlan?.daysInMonth ?? null,
    });

    // Відбираємо зрізи активного місяця по кожному магазину
    const monthSnapshots = snapshots.filter(
      (s) => s.periodMonth === activePeriodMonth
    );
    const activeSnapshotByStore = new Map<string, RatingSnapshot>();
    const snapshotStores = Array.from(
      new Set(monthSnapshots.map((s) => s.storeId))
    );
    for (const sid of snapshotStores) {
      const storeSnaps = monthSnapshots.filter((s) => s.storeId === sid);
      const picked = pickDefaultSnapshotForMonth(storeSnaps);
      if (picked) {
        activeSnapshotByStore.set(sid, picked);
      }
    }

    const activeSnapshotIds = Array.from(activeSnapshotByStore.values()).map(
      (s) => s.id
    );
    const ownActiveSnapshot = ownStoreId
      ? (activeSnapshotByStore.get(ownStoreId) ?? null)
      : null;

    // Визначаємо актуальну дату останнього зрізу для шапки
    const monthNetworkNps = networkNpsEntries.filter(
      (n) => n.periodMonth === activePeriodMonth
    );
    const latestNetworkNpsSliceDate =
      pickCanonicalNetworkSliceDate(monthNetworkNps);
    const currentNetworkNpsRows = latestNetworkNpsSliceDate
      ? monthNetworkNps.filter(
          (n) => n.snapshotDate === latestNetworkNpsSliceDate
        )
      : [];

    const headerLatestSnap =
      ownActiveSnapshot ??
      Array.from(activeSnapshotByStore.values()).sort((a, b) =>
        b.snapshotDate.localeCompare(a.snapshotDate)
      )[0] ??
      null;

    if (headerLatestSnap) {
      latestSnapshotDateLabel = formatDateUk(headerLatestSnap.snapshotDate);
      latestSnapshotLabel = headerLatestSnap.label;
    } else if (latestNetworkNpsSliceDate) {
      latestSnapshotDateLabel = formatDateUk(latestNetworkNpsSliceDate);
      latestSnapshotLabel = currentNetworkNpsRows[0]?.label ?? null;
    }

    // Фільтруємо активні мотиваційні дошки й програми на активний місяць
    const monthBoards = motivationBoards.filter(
      (b) => b.periodMonth === activePeriodMonth
    );
    const latestBoardSliceDate = pickCanonicalMotivationSliceDate(
      monthBoards,
      activePeriodMonth
    );
    const activeMonthBoards = latestBoardSliceDate
      ? monthBoards.filter((b) => b.snapshotDate === latestBoardSliceDate)
      : [];
    const activeBoardIds = activeMonthBoards.map((b) => b.id);

    const activeMonthPrograms = motivationPrograms.filter((p) => {
      if (p.periodMonth !== activePeriodMonth) return false;
      if (p.endsAt && p.endsAt < todayIso) return false;
      return true;
    });
    const activeProgramIds = activeMonthPrograms.map((p) => p.id);

    // Завантажуємо детальні дані ЛИШЕ для активного місяця та активних зрізів (швидко!)
    const [
      { data: empAllocRows },
      { data: planActualRows },
      { data: npsRows },
      { data: localMotRows },
      { data: boardEntryRows },
      { data: programLogRows },
    ] = await Promise.all([
      supabase
        .from("rating_employee_plan_allocations")
        .select("*")
        .eq("period_month", activePeriodMonth),
      activeSnapshotIds.length > 0
        ? supabase
            .from("rating_plan_actuals")
            .select("*")
            .in("snapshot_id", activeSnapshotIds)
        : Promise.resolve({ data: [] }),
      activeSnapshotIds.length > 0
        ? supabase
            .from("rating_nps_entries")
            .select("*")
            .in("snapshot_id", activeSnapshotIds)
        : Promise.resolve({ data: [] }),
      ownActiveSnapshot
        ? supabase
            .from("rating_motivations")
            .select("*")
            .eq("snapshot_id", ownActiveSnapshot.id)
            .order("sort_order", { ascending: true })
        : Promise.resolve({ data: [] }),
      activeBoardIds.length > 0
        ? supabase
            .from("rating_motivation_entries")
            .select("*")
            .in("board_id", activeBoardIds)
            .order("sort_order", { ascending: true })
        : Promise.resolve({ data: [] }),
      activeProgramIds.length > 0
        ? supabase
            .from("rating_motivation_program_logs")
            .select("*")
            .in("program_id", activeProgramIds)
        : Promise.resolve({ data: [] }),
    ]);

    const allocations: RatingEmployeePlanAllocation[] = (
      empAllocRows ?? []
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

    const planActuals: RatingPlanActual[] = (planActualRows ?? []).map(
      (row) => ({
        id: row.id,
        snapshotId: row.snapshot_id,
        employeeId: row.employee_id,
        categoryId: row.category_id,
        actualAmount: Number(row.actual_amount),
        bopisAmount: Number(row.bopis_amount ?? 0),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })
    );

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

    const localMotivationsAll: RatingMotivation[] = (localMotRows ?? []).map(
      (row) => ({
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
      })
    );

    const boardEntries: RatingMotivationEntry[] = (boardEntryRows ?? []).map(
      (row) => ({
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
      })
    );

    const programLogs: RatingMotivationProgramLog[] = (
      programLogRows ?? []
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

    // Знеособлені агрегати для employee в режимі colleagueVisibility = 'none' (ADR-011)
    let ownStoreWeightAggregate: StorePlanMonthWeightAggregate | null = null;
    let ownStoreActualsAggregates: StoreSnapshotActualsAggregate[] | null = null;

    if (
      user.role === "employee" &&
      ownStoreId !== null &&
      settings.colleagueVisibility === "none"
    ) {
      try {
        const adminClient = createAdminClient();
        const [{ data: allStoreAllocs }, { data: allStoreEmpActuals }] =
          await Promise.all([
            adminClient
              .from("rating_employee_plan_allocations")
              .select("employment_rate, working_days, manual_plan_amount")
              .eq("store_id", ownStoreId)
              .eq("period_month", activePeriodMonth),
            ownActiveSnapshot
              ? adminClient
                  .from("rating_plan_actuals")
                  .select("category_id, actual_amount, bopis_amount")
                  .eq("snapshot_id", ownActiveSnapshot.id)
                  .not("employee_id", "is", null)
              : Promise.resolve({
                  data: [] as Array<{
                    category_id: string;
                    actual_amount: number;
                    bopis_amount: number;
                  }>,
                }),
          ]);

        let totalAutoWeight = 0;
        let totalManualPlanAmount = 0;
        for (const row of allStoreAllocs ?? []) {
          const manual =
            row.manual_plan_amount !== null
              ? Number(row.manual_plan_amount)
              : null;
          if (manual !== null && Number.isFinite(manual) && manual >= 0) {
            totalManualPlanAmount += Math.round(manual);
          } else {
            const rate = Math.max(
              0,
              Math.min(2, Number(row.employment_rate) || 0)
            );
            const days = Math.max(
              0,
              Math.min(31, Number(row.working_days) || 0)
            );
            totalAutoWeight += Math.round(days * rate * 100) / 100;
          }
        }
        if ((allStoreAllocs ?? []).length > 0) {
          ownStoreWeightAggregate = {
            storeId: ownStoreId,
            periodMonth: activePeriodMonth,
            totalAutoWeight: Math.round(totalAutoWeight * 100) / 100,
            totalManualPlanAmount: Math.round(totalManualPlanAmount),
          };
        }

        if (ownActiveSnapshot && (allStoreEmpActuals ?? []).length > 0) {
          const aggByCat = new Map<string, { ut: number; bopis: number }>();
          for (const row of allStoreEmpActuals ?? []) {
            const prev = aggByCat.get(row.category_id) ?? { ut: 0, bopis: 0 };
            prev.ut += Math.max(0, Number(row.actual_amount) || 0);
            prev.bopis += Math.max(0, Number(row.bopis_amount) || 0);
            aggByCat.set(row.category_id, prev);
          }
          ownStoreActualsAggregates = Array.from(aggByCat.entries()).map(
            ([categoryId, sums]) => ({
              snapshotId: ownActiveSnapshot.id,
              categoryId,
              utAmount: Math.round(sums.ut * 100) / 100,
              bopisAmount: Math.round(sums.bopis * 100) / 100,
            })
          );
        }
      } catch {
        // Працюємо з даними RLS
      }
    }

    // Допоміжна карта мережевого рейтингу магазинів за NPS
    const networkStoreNpsRows = currentNetworkNpsRows.filter(
      (r) => r.rowKind === "store"
    );
    const networkNpsSortedForRank = [...networkStoreNpsRows].sort((a, b) => {
      const aNps = computeNpsMetrics(
        a,
        settings.npsThresholds
      ).effectiveNpsPercent;
      const bNps = computeNpsMetrics(
        b,
        settings.npsThresholds
      ).effectiveNpsPercent;
      return (bNps ?? -999) - (aNps ?? -999);
    });

    const getStoreNetworkRank = (
      storeId: string | null
    ): { rank: number; total: number } | null => {
      if (!storeId || networkNpsSortedForRank.length === 0) return null;
      const idx = networkNpsSortedForRank.findIndex(
        (r) => r.storeId === storeId
      );
      if (idx === -1) return null;
      return { rank: idx + 1, total: networkNpsSortedForRank.length };
    };

    const getStoreNpsSummary = (
      storeId: string | null,
      snapshot: RatingSnapshot | null
    ): DashboardNpsSummary | null => {
      if (!storeId) return null;
      const netRow = networkStoreNpsRows.find((r) => r.storeId === storeId);
      if (netRow) {
        return toNpsSummary(netRow, settings.npsThresholds);
      }
      if (snapshot) {
        const snapEntry = npsEntries.find(
          (e) => e.snapshotId === snapshot.id && e.employeeId === null
        );
        if (snapEntry) {
          return toNpsSummary(snapEntry, settings.npsThresholds);
        }
      }
      return null;
    };

    const activeRootCategories = getActivePlanRootCategories(planCategories);

    // Обчислюємо дашборд свого магазину (для store, employee і admin із ownStoreId)
    let ownSalesDashboard: ReturnType<typeof computeStoreSalesDashboard> | null =
      null;

    if (ownStoreId) {
      const storeAllocs = allocations.filter((a) => a.storeId === ownStoreId);
      const storeEmpList = Array.from(employeesMap.values()).filter(
        (e) =>
          e.storeId === ownStoreId &&
          (e.isActive ||
            storeAllocs.some((a) => a.employeeId === e.id) ||
            (ownActiveSnapshot !== null &&
              planActuals.some(
                (act) =>
                  act.snapshotId === ownActiveSnapshot.id &&
                  act.employeeId === e.id
              )))
      );
      const storeSnapActuals = ownActiveSnapshot
        ? planActuals.filter((a) => a.snapshotId === ownActiveSnapshot.id)
        : [];
      const resolvedShares = resolveStoreCategoryShares(
        planCategories,
        ownStorePlan,
        monthlyPlanShares,
        activePeriodMonth
      );

      ownSalesDashboard = computeStoreSalesDashboard({
        periodMonth: activePeriodMonth,
        snapshotDate: ownActiveSnapshot?.snapshotDate ?? todayIso,
        todayIsoDate: todayIso,
        isClosedMonth: settings.closedMonths.includes(activePeriodMonth),
        storePlan: ownStorePlan,
        categories: planCategories,
        categoryShares: resolvedShares.shares,
        employees: storeEmpList,
        allocations: storeAllocs,
        snapshotActuals: storeSnapActuals,
        salaryConfig: settings.salaryConfig,
        storeWeightAggregate: ownStoreWeightAggregate,
        storeAggregatedActuals: ownStoreActualsAggregates,
      });
    }

    // 3А. Побудова employeeSnapshot (для employee та для admin із ownStoreId)
    if ((user.role === "employee" || (isAdmin && ownStoreId)) && ownStoreId) {
      const mySalesRow =
        ownSalesDashboard?.employeeRows.find((r) => r.employeeId === user.id) ??
        null;
      const myRemDays = ownSalesDashboard?.remainingDays ?? monthProgress.remainingDays;

      const myDailyTo100 =
        mySalesRow &&
        mySalesRow.totalPlanAmount !== null &&
        mySalesRow.totalPlanAmount > 0 &&
        myRemDays > 0
          ? Math.max(
              0,
              Math.round(
                (mySalesRow.totalPlanAmount - mySalesRow.totalActualAmount) /
                  myRemDays
              )
            )
          : null;
      const myDailyTo110 =
        mySalesRow &&
        mySalesRow.totalPlanAmount !== null &&
        mySalesRow.totalPlanAmount > 0 &&
        myRemDays > 0
          ? Math.max(
              0,
              Math.round(
                (mySalesRow.totalPlanAmount * 1.1 - mySalesRow.totalActualAmount) /
                  myRemDays
              )
            )
          : null;

      const myPersonalNpsEntry = ownActiveSnapshot
        ? (npsEntries.find(
            (e) => e.snapshotId === ownActiveSnapshot.id && e.employeeId === user.id
          ) ?? null)
        : null;

      const myTier: SalaryTier =
        mySalesRow?.salaryTier ??
        inferSalaryTierFromPosition(user.employee?.positionName);

      // Активні програми конструктора, що стосуються цього працівника
      const myProgramCards: DashboardMotivationProgramCard[] = [];
      for (const prog of activeMonthPrograms) {
        if (prog.scope === "store" && prog.storeId !== ownStoreId) continue;
        if (!prog.participantTiers.includes(myTier)) continue;

        const myLogs = programLogs.filter(
          (l) => l.programId === prog.id && l.employeeId === user.id
        );
        let myBonusRaw: number | null = null;
        let myBonusNet: number | null = null;
        let myProgressText: string | null = null;

        if (prog.mechanicType === "per_unit") {
          const cfg = prog.config as MotivationPerUnitConfig;
          const summary = computePerUnitParticipantSummary(cfg, myLogs);
          myBonusRaw = summary.totalBonus;
          myBonusNet = computeNetBonusEstimate(
            summary.totalBonus,
            prog.taxMode,
            settings.salaryConfig.taxPercent
          );
          myProgressText =
            summary.totalUnits > 0
              ? `Продано: ${summary.totalUnits} шт`
              : "Ще не внесено продажі";
        } else if (prog.mechanicType === "sales_target") {
          const cfg = prog.config as MotivationSalesTargetConfig;
          const summary = computeSalesTargetParticipantSummary(cfg, myLogs);
          myBonusRaw = summary.earnedBonus;
          myBonusNet = computeNetBonusEstimate(
            summary.earnedBonus,
            prog.taxMode,
            settings.salaryConfig.taxPercent
          );
          myProgressText = `${summary.currentValue} / ${summary.targetValue} ${cfg.unitLabel || "шт"} (${summary.progressPercent}%)`;
        } else {
          myProgressText = "Конкурс за показником — див. у рейтингах";
        }

        myProgramCards.push({
          id: prog.id,
          title: prog.title,
          scope: prog.scope,
          mechanicType: prog.mechanicType,
          taxMode: prog.taxMode,
          dateRangeLabel:
            formatMotivationDateRange(prog.startsAt, prog.endsAt) ||
            formatPeriodMonthUk(prog.periodMonth),
          allowEmployeeSelfEntry: prog.allowEmployeeSelfEntry,
          myBonusNet,
          myBonusRaw,
          myProgressText,
          participantsActiveCount: 0,
          totalUnitsOrValue: 0,
        });
      }

      // Активні мережеві дошки мотивацій (особисті або місце свого магазину)
      const myBoardCards: DashboardMotivationBoardCard[] = [];
      for (const board of activeMonthBoards) {
        if (board.audience === "employee") {
          const myEntry = boardEntries.find(
            (e) => e.boardId === board.id && e.employeeId === user.id
          );
          if (!myEntry) continue;
          const hint = computeMotivationPrizeHint(board, myEntry);
          myBoardCards.push({
            id: board.id,
            programName: board.programName,
            title: board.title,
            audience: board.audience,
            rankLabel:
              myEntry.rankPosition !== null
                ? `#${myEntry.rankPosition}`
                : myEntry.rankLabel || null,
            rankPosition: myEntry.rankPosition,
            totalParticipants: board.totalParticipants,
            primaryValue: myEntry.primaryValue || null,
            prizeHintText: hint.text,
            prizeHintStatus: hint.status,
            subjectLabel: "Особисто",
          });
        } else if (board.visibleToEmployees && ownStoreId) {
          const storeEntry = boardEntries.find(
            (e) => e.boardId === board.id && e.storeId === ownStoreId
          );
          if (!storeEntry) continue;
          const hint = computeMotivationPrizeHint(board, storeEntry);
          myBoardCards.push({
            id: board.id,
            programName: board.programName,
            title: board.title,
            audience: board.audience,
            rankLabel:
              storeEntry.rankPosition !== null
                ? `#${storeEntry.rankPosition}`
                : storeEntry.rankLabel || null,
            rankPosition: storeEntry.rankPosition,
            totalParticipants: board.totalParticipants,
            primaryValue: storeEntry.primaryValue || null,
            prizeHintText: hint.text,
            prizeHintStatus: hint.status,
            subjectLabel:
              board.audience === "dm" ? "Магазин (ДМ)" : "Мій магазин",
          });
        }
      }

      const myLocalMotivations = localMotivationsAll
        .filter((m) => m.employeeId === user.id)
        .map((m) => ({
          id: m.id,
          title: m.title,
          progressText: m.progressText,
          rewardText: m.rewardText,
          status: m.status,
        }));

      employeeSnapshot = {
        hasPlan: Boolean(mySalesRow && mySalesRow.totalPlanAmount !== null),
        employmentRate:
          mySalesRow?.employmentRate ?? user.employee?.employmentRate ?? 1,
        isPartTime: mySalesRow?.isPartTime ?? Boolean(user.employee?.isPartTime),
        workingDays: mySalesRow?.workingDays ?? 0,
        totalPlanAmount: mySalesRow?.totalPlanAmount ?? null,
        totalActualAmount: mySalesRow?.totalActualAmount ?? 0,
        totalUtAmount: mySalesRow?.totalUtAmount ?? 0,
        totalBopisAmount: mySalesRow?.totalBopisAmount ?? 0,
        factCompletionPercent: mySalesRow?.totalFactCompletionPercent ?? null,
        factTone: mySalesRow?.totalFactTone ?? "none",
        forecastCompletionPercent:
          mySalesRow?.totalForecastCompletionPercent ?? null,
        forecastTone: mySalesRow?.totalForecastTone ?? "none",
        dailyTo100: myDailyTo100,
        dailyTo110: myDailyTo110,
        categories: (mySalesRow?.categories ?? []).map((c) => ({
          id: c.categoryId,
          name: c.name,
          targetSharePercent: c.sharePercent,
          planAmount: c.planAmount,
          actualAmount: c.totalActualAmount,
          factCompletionPercent: c.factCompletionPercent,
          factTone: c.factTone,
          isTrackedShare: isTrackedActualShareCategory(c.name),
          actualSharePercent: c.actualSharePercent,
          actualShareTone: c.actualShareTone,
        })),
        factNetSalary: mySalesRow?.factNetSalary ?? null,
        forecastNetSalary: mySalesRow?.forecastNetSalary ?? null,
        personalNps: myPersonalNpsEntry
          ? toNpsSummary(myPersonalNpsEntry, settings.npsThresholds)
          : null,
        storeNps: getStoreNpsSummary(ownStoreId, ownActiveSnapshot),
        storeNetworkRank: getStoreNetworkRank(ownStoreId),
        activePrograms: myProgramCards.slice(0, 5),
        activeBoards: myBoardCards.slice(0, 5),
        localMotivations: myLocalMotivations.slice(0, 4),
      };
    }

    // 3Б. Побудова storeSnapshot (для store та вкладки «Мій магазин» у admin)
    if ((isStore || isAdmin) && ownStoreId && ownSalesDashboard) {
      const storeRow = ownSalesDashboard.storeRow;
      const totalDailyTarget =
        ownSalesDashboard.dailyTargets.find((d) => d.key === "total") ?? null;
      const storeNps = getStoreNpsSummary(ownStoreId, ownActiveSnapshot);
      const storeRank = getStoreNetworkRank(ownStoreId);

      // Загальний рейтинг свого магазину
      const ownStoreSharesForOverall = resolveStoreCategoryShares(
        planCategories,
        ownStorePlan,
        monthlyPlanShares,
        activePeriodMonth
      );
      const ownStoreActualsForOverall = resolveStorePlanActualsByCategory(
        ownActiveSnapshot
          ? planActuals.filter((a) => a.snapshotId === ownActiveSnapshot.id)
          : [],
        planCategories
      );
      const storePlanSummaryForOverall = ownStorePlan
        ? computeSalesPlanSummary({
            totalPlanAmount: ownStorePlan.totalPlanAmount,
            categories: planCategories,
            categoryShares: ownStoreSharesForOverall.shares,
            actualsByCategory: ownStoreActualsForOverall.totalByCategory,
          })
        : null;

      const storeNetNpsRaw =
        networkStoreNpsRows.find((r) => r.storeId === ownStoreId) ??
        (ownActiveSnapshot
          ? (npsEntries.find(
              (e) => e.snapshotId === ownActiveSnapshot.id && e.employeeId === null
            ) ?? null)
          : null);

      const storeNpsComputedForOverall = storeNetNpsRaw
        ? computeNpsMetrics(storeNetNpsRaw, settings.npsThresholds)
        : null;

      const overallComputed = computeOverallStoreRating({
        planSummary: storePlanSummaryForOverall,
        planRootCategories: activeRootCategories,
        npsComputed: storeNpsComputedForOverall,
        npsThresholds: settings.npsThresholds,
        config: settings.overallRatingConfig,
      });

      const storeRemDays = ownSalesDashboard.remainingDays;
      const teamRows: DashboardStoreTeamRow[] = ownSalesDashboard.employeeRows
        .map((empRow) => {
          const empNpsEntry = ownActiveSnapshot
            ? (npsEntries.find(
                (e) =>
                  e.snapshotId === ownActiveSnapshot.id &&
                  e.employeeId === empRow.employeeId
              ) ?? null)
            : null;
          const empNps = empNpsEntry
            ? computeNpsMetrics(empNpsEntry, settings.npsThresholds)
            : null;

          const empDailyTo100 =
            empRow.totalPlanAmount !== null &&
            empRow.totalPlanAmount > 0 &&
            storeRemDays > 0
              ? Math.max(
                  0,
                  Math.round(
                    (empRow.totalPlanAmount - empRow.totalActualAmount) /
                      storeRemDays
                  )
                )
              : null;

          return {
            employeeId: empRow.employeeId,
            displayName: empRow.displayName,
            positionName: empRow.positionName,
            isPartTime: empRow.isPartTime,
            employmentRate: empRow.employmentRate,
            workingDays: empRow.workingDays,
            planAmount: empRow.totalPlanAmount,
            actualAmount: empRow.totalActualAmount,
            factCompletionPercent: empRow.totalFactCompletionPercent,
            factTone: empRow.totalFactTone,
            forecastCompletionPercent: empRow.totalForecastCompletionPercent,
            forecastTone: empRow.totalForecastTone,
            dailyTo100: empDailyTo100,
            npsPercent: empNps?.effectiveNpsPercent ?? null,
            npsPass: empNps?.npsPass ?? null,
          };
        })
        .sort((a, b) => {
          const aPct = a.factCompletionPercent ?? -1;
          const bPct = b.factCompletionPercent ?? -1;
          if (aPct !== bPct) return bPct - aPct;
          return a.displayName.localeCompare(b.displayName, "uk");
        });

      const teamWithoutDaysCount = teamRows.filter(
        (r) => r.workingDays <= 0
      ).length;
      const teamWithoutSalesCount = teamRows.filter(
        (r) => r.workingDays > 0 && r.actualAmount <= 0
      ).length;

      // Програми конструктора для цього магазину
      const storeProgramCards: DashboardMotivationProgramCard[] = [];
      for (const prog of activeMonthPrograms) {
        if (prog.scope === "store" && prog.storeId !== ownStoreId) continue;
        const logsInStore = programLogs.filter(
          (l) =>
            l.programId === prog.id &&
            l.storeId === ownStoreId &&
            l.quantity > 0
        );
        const participantSet = new Set(
          logsInStore.map((l) => l.employeeId).filter(Boolean)
        );
        const totalUnits = logsInStore.reduce((acc, l) => acc + l.quantity, 0);

        storeProgramCards.push({
          id: prog.id,
          title: prog.title,
          scope: prog.scope,
          mechanicType: prog.mechanicType,
          taxMode: prog.taxMode,
          dateRangeLabel:
            formatMotivationDateRange(prog.startsAt, prog.endsAt) ||
            formatPeriodMonthUk(prog.periodMonth),
          allowEmployeeSelfEntry: prog.allowEmployeeSelfEntry,
          myBonusNet: null,
          myBonusRaw: null,
          myProgressText: null,
          participantsActiveCount: participantSet.size,
          totalUnitsOrValue: Math.round(totalUnits * 100) / 100,
        });
      }

      // Мережеві дошки мотивацій по магазину
      const storeBoardCards: DashboardMotivationBoardCard[] = [];
      for (const board of activeMonthBoards) {
        if (board.audience === "store" || board.audience === "dm") {
          const entry = boardEntries.find(
            (e) => e.boardId === board.id && e.storeId === ownStoreId
          );
          if (!entry) continue;
          const hint = computeMotivationPrizeHint(board, entry);
          storeBoardCards.push({
            id: board.id,
            programName: board.programName,
            title: board.title,
            audience: board.audience,
            rankLabel:
              entry.rankPosition !== null
                ? `#${entry.rankPosition}`
                : entry.rankLabel || null,
            rankPosition: entry.rankPosition,
            totalParticipants: board.totalParticipants,
            primaryValue: entry.primaryValue || null,
            prizeHintText: hint.text,
            prizeHintStatus: hint.status,
            subjectLabel: board.audience === "dm" ? "ДМ" : "Магазин",
          });
        } else {
          const storeEmpEntries = boardEntries.filter(
            (e) => e.boardId === board.id && e.storeId === ownStoreId
          );
          if (storeEmpEntries.length === 0) continue;
          const best = [...storeEmpEntries].sort(
            (a, b) => (a.rankPosition ?? 9999) - (b.rankPosition ?? 9999)
          )[0]!;
          const hint = computeMotivationPrizeHint(board, best);
          storeBoardCards.push({
            id: board.id,
            programName: board.programName,
            title: board.title,
            audience: board.audience,
            rankLabel:
              best.rankPosition !== null
                ? `#${best.rankPosition}`
                : best.rankLabel || null,
            rankPosition: best.rankPosition,
            totalParticipants: board.totalParticipants,
            primaryValue: best.primaryValue || null,
            prizeHintText: hint.text,
            prizeHintStatus: hint.status,
            subjectLabel: `Найкращий: ${best.employeeName || "продавець"} (${storeEmpEntries.length})`,
          });
        }
      }

      storeSnapshot = {
        storeId: ownStoreId,
        storeName: ownStoreName || "Мій магазин",
        hasPlan: storeRow.totalPlanAmount !== null && storeRow.totalPlanAmount > 0,
        totalPlanAmount: storeRow.totalPlanAmount,
        totalActualAmount: storeRow.totalActualAmount,
        totalUtAmount: storeRow.totalUtAmount,
        totalBopisAmount: storeRow.totalBopisAmount,
        factCompletionPercent: storeRow.totalFactCompletionPercent,
        factTone: storeRow.totalFactTone,
        forecastCompletionPercent: storeRow.totalForecastCompletionPercent,
        forecastTone: storeRow.totalForecastTone,
        dailyTo100: totalDailyTarget?.dailyTo100 ?? null,
        dailyTo110: totalDailyTarget?.dailyTo110 ?? null,
        categories: storeRow.categories.map((c) => ({
          id: c.categoryId,
          name: c.name,
          targetSharePercent: c.sharePercent,
          planAmount: c.planAmount,
          actualAmount: c.totalActualAmount,
          factCompletionPercent: c.factCompletionPercent,
          factTone: c.factTone,
          isTrackedShare: isTrackedActualShareCategory(c.name),
          actualSharePercent: c.actualSharePercent,
          actualShareTone: c.actualShareTone,
        })),
        dmFactNetSalary: storeRow.dmFactNetSalary,
        dmForecastNetSalary: storeRow.dmForecastNetSalary,
        storeNps,
        storeNetworkRank: storeRank,
        overallRating:
          overallComputed.score !== null
            ? {
                score: overallComputed.score,
                tone: overallComputed.tone,
                tooltipText: overallComputed.tooltipText,
              }
            : null,
        teamCount: teamRows.length,
        teamWithoutDaysCount,
        teamWithoutSalesCount,
        teamRows,
        activePrograms: storeProgramCards.slice(0, 6),
        activeBoards: storeBoardCards.slice(0, 6),
      };
    }

    // 3В. Побудова networkSnapshot (тільки для admin)
    if (isAdmin) {
      const monthStorePlans = storePlans.filter(
        (p) => p.periodMonth === activePeriodMonth
      );
      const planByStoreId = new Map(monthStorePlans.map((p) => [p.storeId, p]));

      let totalNetworkPlanAmount = 0;
      let totalNetworkActualAmount = 0;
      let storesWithPlanCount = 0;

      const planSummaryByStoreId = new Map<
        string,
        ReturnType<typeof computeSalesPlanSummary>
      >();

      for (const [sid] of storesMap.entries()) {
        const sp = planByStoreId.get(sid) ?? null;
        const snap = activeSnapshotByStore.get(sid) ?? null;
        const snapActs = snap
          ? planActuals.filter((a) => a.snapshotId === snap.id)
          : [];
        const resolvedActuals = resolveStorePlanActualsByCategory(
          snapActs,
          planCategories
        );
        const storeSharesResolved = resolveStoreCategoryShares(
          planCategories,
          sp,
          monthlyPlanShares,
          activePeriodMonth
        );

        if (sp && sp.totalPlanAmount > 0) {
          storesWithPlanCount += 1;
          totalNetworkPlanAmount += Math.round(sp.totalPlanAmount);
        }

        const summary = computeSalesPlanSummary({
          totalPlanAmount: sp && sp.totalPlanAmount > 0 ? sp.totalPlanAmount : null,
          categories: planCategories,
          categoryShares: storeSharesResolved.shares,
          actualsByCategory: resolvedActuals.totalByCategory,
        });
        planSummaryByStoreId.set(sid, summary);

        if (sp && sp.totalPlanAmount > 0) {
          totalNetworkActualAmount += Math.round(summary.totalActualAmount ?? 0);
        }
      }

      const networkPlanCompletionPercent =
        totalNetworkPlanAmount > 0
          ? Math.round(
              (totalNetworkActualAmount / totalNetworkPlanAmount) * 1000
            ) / 10
          : null;

      const networkRowRaw =
        currentNetworkNpsRows.find((r) => r.rowKind === "network") ?? null;
      const regionRowsRaw = currentNetworkNpsRows.filter(
        (r) => r.rowKind === "region"
      );

      const regionsSummary = regionRowsRaw.map((reg) => {
        const c = computeNpsMetrics(reg, settings.npsThresholds);
        return {
          name: reg.storeName,
          npsPercent: c.effectiveNpsPercent,
          npsPass: c.npsPass,
          loyaltyPercent: c.effectiveLoyaltySharePercent,
          loyaltyPass: c.loyaltyPass,
          responsePercent: c.effectiveResponseSharePercent,
          responsePass: c.responsePass,
        };
      });

      // Формуємо список магазинів для ТОП-5 та «Потребують уваги»
      const watchMap = new Map<string, DashboardNetworkStoreWatchItem>();

      for (const netStore of networkStoreNpsRows) {
        const sid = netStore.storeId;
        const planSummary = sid ? (planSummaryByStoreId.get(sid) ?? null) : null;
        const npsComp = computeNpsMetrics(netStore, settings.npsThresholds);
        const overall = computeOverallStoreRating({
          planSummary,
          planRootCategories: activeRootCategories,
          npsComputed: npsComp,
          npsThresholds: settings.npsThresholds,
          config: settings.overallRatingConfig,
        });

        const planPct = planSummary?.totalCompletionPercent ?? null;
        const planTone = getPlanCompletionTone(planPct);
        const issues: string[] = [];
        if (planPct !== null && planPct < 90) {
          issues.push(`План ${planPct}%`);
        }
        if (npsComp.npsPass === false && npsComp.effectiveNpsPercent !== null) {
          issues.push(`NPS ${npsComp.effectiveNpsPercent}%`);
        }
        if (
          npsComp.loyaltyPass === false &&
          npsComp.effectiveLoyaltySharePercent !== null
        ) {
          issues.push(`ПЛ ${npsComp.effectiveLoyaltySharePercent}%`);
        }
        if (
          npsComp.responsePass === false &&
          npsComp.effectiveResponseSharePercent !== null
        ) {
          issues.push(`Проникн. ${npsComp.effectiveResponseSharePercent}%`);
        }

        const key = sid ? `store:${sid}` : `net:${netStore.canonicalKey}`;
        watchMap.set(key, {
          id: key,
          storeName: (sid ? storesMap.get(sid) : null) ?? netStore.storeName,
          regionName: netStore.regionName,
          storeId: sid,
          overallScore: overall.score,
          overallTone: overall.tone,
          planCompletionPercent: planPct,
          planTone,
          npsPercent: npsComp.effectiveNpsPercent,
          npsPass: npsComp.npsPass,
          loyaltyPercent: npsComp.effectiveLoyaltySharePercent,
          loyaltyPass: npsComp.loyaltyPass,
          responsePercent: npsComp.effectiveResponseSharePercent,
          responsePass: npsComp.responsePass,
          issues,
        });
      }

      // Додаємо підключені магазини, які ще не потрапили в мережевий NPS-файл, але мають план/зріз
      for (const [sid, sName] of storesMap.entries()) {
        const key = `store:${sid}`;
        if (watchMap.has(key)) continue;
        const planSummary = planSummaryByStoreId.get(sid) ?? null;
        const snap = activeSnapshotByStore.get(sid) ?? null;
        const snapNps = snap
          ? (npsEntries.find(
              (e) => e.snapshotId === snap.id && e.employeeId === null
            ) ?? null)
          : null;
        const npsComp = snapNps
          ? computeNpsMetrics(snapNps, settings.npsThresholds)
          : null;
        const overall = computeOverallStoreRating({
          planSummary,
          planRootCategories: activeRootCategories,
          npsComputed: npsComp,
          npsThresholds: settings.npsThresholds,
          config: settings.overallRatingConfig,
        });

        const planPct = planSummary?.totalCompletionPercent ?? null;
        const issues: string[] = [];
        if (planPct !== null && planPct < 90) {
          issues.push(`План ${planPct}%`);
        }
        if (npsComp?.npsPass === false && npsComp.effectiveNpsPercent !== null) {
          issues.push(`NPS ${npsComp.effectiveNpsPercent}%`);
        }

        if (planPct !== null || npsComp !== null) {
          watchMap.set(key, {
            id: key,
            storeName: sName,
            regionName: null,
            storeId: sid,
            overallScore: overall.score,
            overallTone: overall.tone,
            planCompletionPercent: planPct,
            planTone: getPlanCompletionTone(planPct),
            npsPercent: npsComp?.effectiveNpsPercent ?? null,
            npsPass: npsComp?.npsPass ?? null,
            loyaltyPercent: npsComp?.effectiveLoyaltySharePercent ?? null,
            loyaltyPass: npsComp?.loyaltyPass ?? null,
            responsePercent: npsComp?.effectiveResponseSharePercent ?? null,
            responsePass: npsComp?.responsePass ?? null,
            issues,
          });
        }
      }

      const watchItems = Array.from(watchMap.values());

      const topStores = [...watchItems]
        .sort((a, b) => {
          if (a.overallScore !== null && b.overallScore !== null) {
            if (a.overallScore !== b.overallScore) {
              return b.overallScore - a.overallScore;
            }
          } else if (a.overallScore !== null) {
            return -1;
          } else if (b.overallScore !== null) {
            return 1;
          }
          return (b.npsPercent ?? -999) - (a.npsPercent ?? -999);
        })
        .slice(0, 5);

      const attentionStores = watchItems
        .filter((item) => item.issues.length > 0)
        .sort((a, b) => {
          // Підключені магазини з проблемами показуємо вище, далі за кількістю проблем
          if (Boolean(a.storeId) !== Boolean(b.storeId)) {
            return a.storeId ? -1 : 1;
          }
          if (a.issues.length !== b.issues.length) {
            return b.issues.length - a.issues.length;
          }
          return (a.npsPercent ?? 999) - (b.npsPercent ?? 999);
        })
        .slice(0, 8);

      networkSnapshot = {
        connectedStoresCount: storesMap.size,
        activeUsersCount,
        activeEmployeesCount,
        storesWithPlanCount,
        totalNetworkPlanAmount,
        totalNetworkActualAmount,
        networkPlanCompletionPercent,
        networkPlanTone: getPlanCompletionTone(networkPlanCompletionPercent),
        networkNps: networkRowRaw
          ? toNpsSummary(networkRowRaw, settings.npsThresholds)
          : null,
        regionsSummary,
        latestNetworkNpsDate: formatDateUk(latestNetworkNpsSliceDate),
        activeMotivationBoardsCount: activeMonthBoards.length,
        activeMotivationProgramsCount: activeMonthPrograms.length,
        topStores,
        attentionStores,
        totalTrackedStoresInNetworkNps: networkStoreNpsRows.length,
      };
    }
  }

  // 4. Швидкий доступ (враховує приховані й перейменовані пункти «Бази знань»)
  const quickLinks: DashboardQuickLinkItem[] = [];
  const addKbLink = (
    navId: string,
    defaultTitle: string,
    subtitle: string,
    href: string,
    iconKey: DashboardQuickLinkItem["iconKey"],
    badgeText: string | null = null
  ) => {
    if (!isAdmin && isNavEntryHidden(navId, navigationCustomization)) {
      return;
    }
    quickLinks.push({
      id: navId,
      title: getResolvedNavTitle(navId, navigationCustomization, defaultTitle),
      subtitle,
      href,
      iconKey,
      badgeText,
    });
  };

  addKbLink(
    "warranty-protection",
    "Гарантійний захист SES",
    "Калькулятор і прайс-листи по моделях",
    "/services/warranty",
    "shield"
  );
  addKbLink(
    "smartphone-setup",
    "Налаштування смартфонів",
    "Матриця пакетів та інструкції робіт",
    "/services/setup",
    "smartphone"
  );
  addKbLink(
    "ekta-service",
    "ЕКТА сервіс",
    "Коди послуг, ціни та регламенти",
    "/services/ekta",
    "wrench"
  );
  addKbLink(
    "info-promos",
    "Акції та промо",
    "Умови діючих пропозицій і таблиця акцій",
    "/info/promos",
    "percent",
    promosSummary && promosSummary.activeCount > 0
      ? `${promosSummary.activeCount} акт.`
      : null
  );
  addKbLink(
    "info-motivations",
    "Мотивації",
    "Файли з умовами діючих мотивацій",
    "/info/motivations",
    "award",
    (motivationsLibraryCount ?? 0) > 0
      ? String(motivationsLibraryCount)
      : null
  );
  addKbLink(
    "info-instructions",
    "Інструкції",
    "Регламенти та посібники роботи",
    "/info/instructions",
    "book",
    (instructionsCount ?? 0) > 0 ? String(instructionsCount) : null
  );
  addKbLink(
    "info-documents",
    "Документи та бланки",
    "Заяви, трейд-ін, гарантійні бланки",
    "/info/documents",
    "file",
    (documentsCount ?? 0) > 0 ? String(documentsCount) : null
  );
  addKbLink(
    "info-ratings",
    "Рейтинги магазину",
    "План, ЗП, NPS, мотивації та історія",
    "/info/ratings",
    "trophy"
  );

  if (isStore) {
    quickLinks.push({
      id: "store-employees",
      title: "Мої працівники",
      subtitle: "Склад магазину, посади та контакти",
      href: "/store/employees",
      iconKey: "users",
      badgeText:
        storeSnapshot && storeSnapshot.teamCount > 0
          ? String(storeSnapshot.teamCount)
          : null,
    });
  } else if (isAdmin) {
    quickLinks.push({
      id: "admin-users",
      title: "Користувачі",
      subtitle: "Магазини, працівники, ролі та ставки",
      href: "/admin/users",
      iconKey: "users",
      badgeText: activeUsersCount > 0 ? String(activeUsersCount) : null,
    });
  }

  return {
    userId: user.id,
    userRole: user.role,
    displayName,
    roleLabel: USER_ROLE_LABELS[user.role],
    ownStoreId,
    ownStoreName,
    positionName: user.employee?.positionName ?? null,
    greeting,
    todayIso,
    todayFormatted,
    activePeriodMonth,
    activePeriodMonthLabel: formatPeriodMonthUk(activePeriodMonth),
    monthProgress,
    latestSnapshotDateLabel,
    latestSnapshotLabel,
    canShowRatings,
    canShowPromos,
    canManageAnnouncements: isAdmin || isStore,
    storesForAnnouncements,
    announcements,
    employeeSnapshot,
    storeSnapshot,
    networkSnapshot,
    promosSummary,
    storeBirthdays,
    networkBirthdays,
    quickLinks,
    knowledgeCounts: {
      instructions: instructionsCount ?? 0,
      documents: documentsCount ?? 0,
      motivations: motivationsLibraryCount ?? 0,
    },
  };
}
