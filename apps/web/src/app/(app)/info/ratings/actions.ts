"use server";

import { revalidatePath } from "next/cache";
import {
  MOTIVATION_AUDIENCES,
  MOTIVATION_COLUMN_FORMATS,
  MOTIVATION_MECHANIC_TYPES,
  MOTIVATION_PROGRAM_SCOPES,
  MOTIVATION_TAX_MODES,
  NPS_RESPONSE_SHARE_BASE_OPTIONS,
  RATING_METRIC_SCOPES,
  RATING_MOTIVATION_STATUSES,
  SALARY_TIERS,
  STORE_RATINGS_VISIBILITY_LABELS,
  STORE_RATINGS_VISIBILITY_OPTIONS,
  computeMotivationBoardPrizeStats,
  formatPeriodMonthUk,
  getCalendarDaysInMonth,
  getKyivTodayIsoDate,
  normalizeNetworkNpsRowIdentity,
  parseMotivationProgramConfig,
  parseStoreRatingsSettings,
  type Json,
  type MotivationAudience,
  type MotivationBoardColumn,
  type MotivationColumnFormat,
  type MotivationMechanicType,
  type MotivationPerUnitConfig,
  type MotivationProgramConfig,
  type MotivationProgramScope,
  type MotivationSalesTargetConfig,
  type MotivationTaxMode,
  type NetworkNpsRowKind,
  type NpsThresholds,
  type OverallRatingConfig,
  type RatingMetricScope,
  type RatingMotivationStatus,
  type SalaryConfig,
  type SalaryTier,
  type StoreRatingsSettings,
  type StoreRatingsVisibility,
} from "@ses-helper/shared";
import { requireActiveUser, requireAdmin } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

function serializeStoreRatingsSettings(
  s: StoreRatingsSettings
): NonNullable<Json> {
  return {
    colleagueVisibility: s.colleagueVisibility,
    npsThresholds: {
      minNpsPercent: s.npsThresholds.minNpsPercent,
      minLoyaltySharePercent: s.npsThresholds.minLoyaltySharePercent,
      minResponseSharePercent: s.npsThresholds.minResponseSharePercent,
      responseShareBase: s.npsThresholds.responseShareBase,
    },
    storeReportAliases: s.storeReportAliases,
    salaryConfig: {
      baseSalaries: {
        dm: s.salaryConfig.baseSalaries.dm,
        senior: s.salaryConfig.baseSalaries.senior,
        seller: s.salaryConfig.baseSalaries.seller,
      },
      dmCategoryRates: s.salaryConfig.dmCategoryRates,
      sellerCategoryRates: s.salaryConfig.sellerCategoryRates,
      sellerBopisMultiplierPercent: s.salaryConfig.sellerBopisMultiplierPercent,
      dmBopisMultiplierPercent: s.salaryConfig.dmBopisMultiplierPercent,
      taxPercent: s.salaryConfig.taxPercent,
      kpiMultiplier: {
        maxCapPercent: s.salaryConfig.kpiMultiplier.maxCapPercent,
        midFloorPercent: s.salaryConfig.kpiMultiplier.midFloorPercent,
        lowFloorPercent: s.salaryConfig.kpiMultiplier.lowFloorPercent,
        midTierMultiplier: s.salaryConfig.kpiMultiplier.midTierMultiplier,
        lowTierMultiplier: s.salaryConfig.kpiMultiplier.lowTierMultiplier,
      },
    },
    overallRatingConfig: {
      totalPlanWeight: s.overallRatingConfig.totalPlanWeight,
      categoryWeights: s.overallRatingConfig.categoryWeights,
      npsWeight: s.overallRatingConfig.npsWeight,
      loyaltyWeight: s.overallRatingConfig.loyaltyWeight,
      responseWeight: s.overallRatingConfig.responseWeight,
      maxComponentScore: s.overallRatingConfig.maxComponentScore,
    },
    closedMonths: s.closedMonths,
  };
}

async function assertPeriodMonthOpen(
  supabase: Awaited<ReturnType<typeof createClient>>,
  periodMonth: string
): Promise<RatingsActionState | null> {
  const { data: settingsRow } = await supabase
    .from("app_page_settings")
    .select("settings")
    .eq("page_key", "store_ratings")
    .maybeSingle();

  const currentSettings = parseStoreRatingsSettings(settingsRow?.settings);
  if (currentSettings.closedMonths.includes(periodMonth)) {
    return {
      status: "error",
      message: `Місяць «${formatPeriodMonthUk(periodMonth)}» вже закрито в архів («Історія»). Редагування закритого місяця заборонено.`,
    };
  }
  return null;
}

export interface RatingsActionState {
  status: "idle" | "success" | "error";
  message: string | null;
  createdId?: string;
}

const RATINGS_PATH = "/info/ratings";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PERIOD_MONTH_PATTERN = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
const ISO_DATE_PATTERN = /^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;

function revalidateRatingsPath() {
  revalidatePath(RATINGS_PATH);
}

/**
 * Дозволяє редагувати дані зрізу або `admin` (будь-який зріз),
 * або активному `store` (лише власний зріз і лише власні працівники).
 */
async function requireRatingsEditorForSnapshot(snapshotId: string): Promise<
  | {
      ok: true;
      user: Awaited<ReturnType<typeof requireActiveUser>>;
      supabase: Awaited<ReturnType<typeof createClient>>;
      storeId: string;
      allowedEmployeeIds: Set<string> | null;
    }
  | { ok: false; error: RatingsActionState }
> {
  const user = await requireActiveUser();
  if (user.role !== "admin" && user.role !== "store") {
    return {
      ok: false,
      error: {
        status: "error",
        message: "Недостатньо прав для редагування рейтингів.",
      },
    };
  }
  if (!UUID_PATTERN.test(snapshotId)) {
    return {
      ok: false,
      error: { status: "error", message: "Некоректний ідентифікатор зрізу." },
    };
  }

  const supabase = await createClient();
  const { data: snap, error: snapError } = await supabase
    .from("rating_snapshots")
    .select("id, store_id, period_month")
    .eq("id", snapshotId)
    .maybeSingle();

  if (snapError || !snap) {
    return {
      ok: false,
      error: { status: "error", message: "Зріз не знайдено." },
    };
  }

  const closedErr = await assertPeriodMonthOpen(supabase, snap.period_month);
  if (closedErr) {
    return { ok: false, error: closedErr };
  }

  if (user.role === "store" && snap.store_id !== user.id) {
    return {
      ok: false,
      error: {
        status: "error",
        message: "Магазин може редагувати дані лише свого магазину.",
      },
    };
  }

  let allowedEmployeeIds: Set<string> | null = null;
  if (user.role === "store") {
    const { data: empRows } = await supabase
      .from("employee_profiles")
      .select("profile_id")
      .eq("store_id", user.id);
    allowedEmployeeIds = new Set((empRows ?? []).map((e) => e.profile_id));
  }

  return {
    ok: true,
    user,
    supabase,
    storeId: snap.store_id,
    allowedEmployeeIds,
  };
}

/* ============================================================================
 * 1. Налаштування видимості колег / мережі (тільки admin)
 * ============================================================================ */

export async function updateRatingsVisibilityAction(
  visibility: StoreRatingsVisibility
): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  if (!STORE_RATINGS_VISIBILITY_OPTIONS.includes(visibility)) {
    return { status: "error", message: "Некоректний режим видимості." };
  }

  const supabase = await createClient();
  const { data: existingRow } = await supabase
    .from("app_page_settings")
    .select("settings")
    .eq("page_key", "store_ratings")
    .maybeSingle();

  const currentSettings = parseStoreRatingsSettings(existingRow?.settings);

  const { error } = await supabase.from("app_page_settings").upsert(
    {
      page_key: "store_ratings",
      settings: serializeStoreRatingsSettings({
        ...currentSettings,
        colleagueVisibility: visibility,
      }),
      updated_by: admin.id,
    },
    { onConflict: "page_key" }
  );

  if (error) {
    return {
      status: "error",
      message: `Не вдалося зберегти налаштування: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Режим видимості змінено: ${STORE_RATINGS_VISIBILITY_LABELS[visibility]}.`,
  };
}

export async function updateNpsThresholdsAction(
  payload: NpsThresholds
): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  const minNpsPercent = Number(payload.minNpsPercent);
  const minLoyaltySharePercent = Number(payload.minLoyaltySharePercent);
  const minResponseSharePercent = Number(payload.minResponseSharePercent);

  if (
    !Number.isFinite(minNpsPercent) ||
    minNpsPercent < -100 ||
    minNpsPercent > 100
  ) {
    return {
      status: "error",
      message: "Мінімальний поріг NPS має бути в межах від -100 до 100%.",
    };
  }
  if (
    !Number.isFinite(minLoyaltySharePercent) ||
    minLoyaltySharePercent < 0 ||
    minLoyaltySharePercent > 100
  ) {
    return {
      status: "error",
      message: "Мінімальний поріг долі ПЛ має бути в межах 0–100%.",
    };
  }
  if (
    !Number.isFinite(minResponseSharePercent) ||
    minResponseSharePercent < 0 ||
    minResponseSharePercent > 100
  ) {
    return {
      status: "error",
      message: "Мінімальний поріг долі відгуків має бути в межах 0–100%.",
    };
  }

  const responseShareBase = NPS_RESPONSE_SHARE_BASE_OPTIONS.includes(
    payload.responseShareBase
  )
    ? payload.responseShareBase
    : "loyalty_checks";

  const supabase = await createClient();
  const { data: existingRow } = await supabase
    .from("app_page_settings")
    .select("settings")
    .eq("page_key", "store_ratings")
    .maybeSingle();

  const currentSettings = parseStoreRatingsSettings(existingRow?.settings);

  const { error } = await supabase.from("app_page_settings").upsert(
    {
      page_key: "store_ratings",
      settings: serializeStoreRatingsSettings({
        ...currentSettings,
        npsThresholds: {
          minNpsPercent: Math.round(minNpsPercent * 100) / 100,
          minLoyaltySharePercent:
            Math.round(minLoyaltySharePercent * 100) / 100,
          minResponseSharePercent:
            Math.round(minResponseSharePercent * 100) / 100,
          responseShareBase,
        },
      }),
      updated_by: admin.id,
    },
    { onConflict: "page_key" }
  );

  if (error) {
    return {
      status: "error",
      message: `Не вдалося зберегти пороги NPS: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Пороги NPS оновлено (NPS ≥ ${minNpsPercent}%, ПЛ ≥ ${minLoyaltySharePercent}%, Відгуки ≥ ${minResponseSharePercent}%).`,
  };
}

export async function updateSalaryConfigAction(
  payload: SalaryConfig
): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  const validateRate = (val: unknown, label: string, max = 100): number | null => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0 || n > max) return null;
    void label;
    return Math.round(n * 1000) / 1000;
  };

  const dmBase = Number(payload?.baseSalaries?.dm);
  const seniorBase = Number(payload?.baseSalaries?.senior);
  const sellerBase = Number(payload?.baseSalaries?.seller);
  if (
    !Number.isFinite(dmBase) || dmBase < 0 || dmBase > 500000 ||
    !Number.isFinite(seniorBase) || seniorBase < 0 || seniorBase > 500000 ||
    !Number.isFinite(sellerBase) || sellerBase < 0 || sellerBase > 500000
  ) {
    return {
      status: "error",
      message: "Ставки ЗП мають бути невід'ємними числами (до 500 000 грн).",
    };
  }

  const sellerBopis = validateRate(payload?.sellerBopisMultiplierPercent, "Бопіс продавців", 200);
  const dmBopis = validateRate(payload?.dmBopisMultiplierPercent, "Бопіс ДМ", 200);
  const taxPercent = validateRate(payload?.taxPercent, "Податок", 60);
  if (sellerBopis === null || dmBopis === null || taxPercent === null) {
    return {
      status: "error",
      message: "Некоректні відсотки Бопіс (0–200%) або податку (0–60%).",
    };
  }

  const maxCap = Number(payload?.kpiMultiplier?.maxCapPercent);
  const midFloor = Number(payload?.kpiMultiplier?.midFloorPercent);
  const lowFloor = Number(payload?.kpiMultiplier?.lowFloorPercent);
  const midMult = Number(payload?.kpiMultiplier?.midTierMultiplier);
  const lowMult = Number(payload?.kpiMultiplier?.lowTierMultiplier);
  if (
    !Number.isFinite(maxCap) || maxCap < 100 || maxCap > 300 ||
    !Number.isFinite(midFloor) || midFloor < 0 || midFloor > maxCap ||
    !Number.isFinite(lowFloor) || lowFloor < 0 || lowFloor > midFloor ||
    !Number.isFinite(midMult) || midMult < 0 || midMult > 3 ||
    !Number.isFinite(lowMult) || lowMult < 0 || lowMult > 3
  ) {
    return {
      status: "error",
      message: "Перевірте межі шкали коефіцієнта виконання плану K.",
    };
  }

  const cleanRateMap = (raw: Record<string, number> | undefined) => {
    const out: Record<string, number> = {};
    if (!raw || typeof raw !== "object") return out;
    for (const [catId, val] of Object.entries(raw)) {
      if (!UUID_PATTERN.test(catId)) continue;
      const n = Number(val);
      if (Number.isFinite(n) && n >= 0 && n <= 100) {
        out[catId] = Math.round(n * 1000) / 1000;
      }
    }
    return out;
  };

  const nextSalaryConfig: SalaryConfig = {
    baseSalaries: {
      dm: Math.round(dmBase),
      senior: Math.round(seniorBase),
      seller: Math.round(sellerBase),
    },
    dmCategoryRates: cleanRateMap(payload.dmCategoryRates),
    sellerCategoryRates: cleanRateMap(payload.sellerCategoryRates),
    sellerBopisMultiplierPercent: Math.round(sellerBopis * 100) / 100,
    dmBopisMultiplierPercent: Math.round(dmBopis * 100) / 100,
    taxPercent: Math.round(taxPercent * 100) / 100,
    kpiMultiplier: {
      maxCapPercent: Math.round(maxCap * 100) / 100,
      midFloorPercent: Math.round(midFloor * 100) / 100,
      lowFloorPercent: Math.round(lowFloor * 100) / 100,
      midTierMultiplier: Math.round(midMult * 100) / 100,
      lowTierMultiplier: Math.round(lowMult * 100) / 100,
    },
  };

  const supabase = await createClient();
  const { data: existingRow } = await supabase
    .from("app_page_settings")
    .select("settings")
    .eq("page_key", "store_ratings")
    .maybeSingle();

  const currentSettings = parseStoreRatingsSettings(existingRow?.settings);

  const { error } = await supabase.from("app_page_settings").upsert(
    {
      page_key: "store_ratings",
      settings: serializeStoreRatingsSettings({
        ...currentSettings,
        salaryConfig: nextSalaryConfig,
      }),
      updated_by: admin.id,
    },
    { onConflict: "page_key" }
  );

  if (error) {
    return {
      status: "error",
      message: `Не вдалося зберегти налаштування ЗП: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message:
      "Налаштування ставок, бонусів та Бопіс для розрахунку ЗП збережено.",
  };
}

export async function updateOverallRatingConfigAction(
  payload: OverallRatingConfig
): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  const validateWeight = (val: unknown): number | null => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0 || n > 100) return null;
    return Math.round(n * 100) / 100;
  };

  const totalPlanWeight = validateWeight(payload?.totalPlanWeight);
  const npsWeight = validateWeight(payload?.npsWeight);
  const loyaltyWeight = validateWeight(payload?.loyaltyWeight);
  const responseWeight = validateWeight(payload?.responseWeight);
  const maxComponentScore = Number(payload?.maxComponentScore);

  if (
    totalPlanWeight === null ||
    npsWeight === null ||
    loyaltyWeight === null ||
    responseWeight === null
  ) {
    return {
      status: "error",
      message: "Вага кожного показника має бути числом від 0 до 100%.",
    };
  }
  if (
    !Number.isFinite(maxComponentScore) ||
    maxComponentScore < 100 ||
    maxComponentScore > 200
  ) {
    return {
      status: "error",
      message: "Максимальна стеля балу має бути в межах 100–200.",
    };
  }

  const cleanCatWeights: Record<string, number> = {};
  if (payload?.categoryWeights && typeof payload.categoryWeights === "object") {
    for (const [catId, rawVal] of Object.entries(payload.categoryWeights)) {
      if (!UUID_PATTERN.test(catId)) continue;
      const w = validateWeight(rawVal);
      if (w === null) {
        return {
          status: "error",
          message: "Вага кожної категорії має бути від 0 до 100%.",
        };
      }
      cleanCatWeights[catId] = w;
    }
  }

  const totalSum =
    totalPlanWeight +
    npsWeight +
    loyaltyWeight +
    responseWeight +
    Object.values(cleanCatWeights).reduce((acc, v) => acc + v, 0);

  if (totalSum <= 0) {
    return {
      status: "error",
      message: "Задайте хоча б одну вагу більше 0%.",
    };
  }

  const nextOverallConfig: OverallRatingConfig = {
    totalPlanWeight,
    categoryWeights: cleanCatWeights,
    npsWeight,
    loyaltyWeight,
    responseWeight,
    maxComponentScore: Math.round(maxComponentScore),
  };

  const supabase = await createClient();
  const { data: existingRow } = await supabase
    .from("app_page_settings")
    .select("settings")
    .eq("page_key", "store_ratings")
    .maybeSingle();

  const currentSettings = parseStoreRatingsSettings(existingRow?.settings);

  const { error } = await supabase.from("app_page_settings").upsert(
    {
      page_key: "store_ratings",
      settings: serializeStoreRatingsSettings({
        ...currentSettings,
        overallRatingConfig: nextOverallConfig,
      }),
      updated_by: admin.id,
    },
    { onConflict: "page_key" }
  );

  if (error) {
    return {
      status: "error",
      message: `Не вдалося зберегти ваги рейтингу: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Ваги «Загального рейтингу» оновлено (стеля ${nextOverallConfig.maxComponentScore} б.).`,
  };
}

/* ============================================================================
 * 2. Довідник KPI-показників (тільки admin)
 * ============================================================================ */

export interface MetricPayload {
  id?: string;
  name: string;
  unit: string;
  scope: RatingMetricScope;
  hasTarget: boolean;
  higherIsBetter: boolean;
  isActive?: boolean;
}

export async function createRatingMetricAction(
  payload: MetricPayload
): Promise<RatingsActionState> {
  await requireAdmin();

  const name = String(payload.name ?? "").trim().slice(0, 100);
  if (!name) {
    return { status: "error", message: "Вкажіть назву показника." };
  }

  const unit = String(payload.unit ?? "").trim().slice(0, 20);
  const scope: RatingMetricScope = RATING_METRIC_SCOPES.includes(payload.scope)
    ? payload.scope
    : "both";

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("rating_metrics")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);

  const nextSortOrder =
    existing && existing.length > 0 ? existing[0].sort_order + 1 : 0;

  const { data, error } = await supabase
    .from("rating_metrics")
    .insert({
      name,
      unit,
      scope,
      has_target: Boolean(payload.hasTarget),
      higher_is_better: payload.higherIsBetter !== false,
      sort_order: nextSortOrder,
      is_active: payload.isActive !== false,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { status: "error", message: `Показник «${name}» уже існує.` };
    }
    return {
      status: "error",
      message: `Не вдалося створити показник: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Показник «${name}» додано.`,
    createdId: data?.id,
  };
}

export async function updateRatingMetricAction(
  payload: MetricPayload
): Promise<RatingsActionState> {
  await requireAdmin();

  if (!payload.id || !UUID_PATTERN.test(payload.id)) {
    return { status: "error", message: "Некоректний ідентифікатор показника." };
  }

  const name = String(payload.name ?? "").trim().slice(0, 100);
  if (!name) {
    return { status: "error", message: "Вкажіть назву показника." };
  }

  const unit = String(payload.unit ?? "").trim().slice(0, 20);
  const scope: RatingMetricScope = RATING_METRIC_SCOPES.includes(payload.scope)
    ? payload.scope
    : "both";

  const supabase = await createClient();
  const { error } = await supabase
    .from("rating_metrics")
    .update({
      name,
      unit,
      scope,
      has_target: Boolean(payload.hasTarget),
      higher_is_better: payload.higherIsBetter !== false,
      is_active: payload.isActive !== false,
    })
    .eq("id", payload.id);

  if (error) {
    if (error.code === "23505") {
      return { status: "error", message: `Показник «${name}» уже існує.` };
    }
    return {
      status: "error",
      message: `Не вдалося оновити показник: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return { status: "success", message: `Показник «${name}» оновлено.` };
}

export async function moveRatingMetricAction(
  metricId: string,
  direction: "up" | "down"
): Promise<RatingsActionState> {
  await requireAdmin();
  if (!UUID_PATTERN.test(metricId)) {
    return { status: "error", message: "Некоректний ідентифікатор показника." };
  }

  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("rating_metrics")
    .select("id, sort_order")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error || !rows) {
    return { status: "error", message: "Не вдалося завантажити показники." };
  }

  const idx = rows.findIndex((r) => r.id === metricId);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= rows.length) {
    return { status: "success", message: null };
  }

  const reordered = [...rows];
  const [moved] = reordered.splice(idx, 1);
  reordered.splice(swapIdx, 0, moved);

  await Promise.all(
    reordered.map((row, index) =>
      supabase
        .from("rating_metrics")
        .update({ sort_order: index })
        .eq("id", row.id)
    )
  );

  revalidateRatingsPath();
  return { status: "success", message: "Порядок показників оновлено." };
}

export async function deleteRatingMetricAction(
  metricId: string
): Promise<RatingsActionState> {
  await requireAdmin();
  if (!UUID_PATTERN.test(metricId)) {
    return { status: "error", message: "Некоректний ідентифікатор показника." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("rating_metrics")
    .delete()
    .eq("id", metricId);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити показник: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return { status: "success", message: "Показник видалено." };
}

/* ============================================================================
 * 3. Спільні мережеві зрізи (створення/оновлення/видалення одразу для всіх магазинів)
 * ============================================================================ */

export interface NetworkSlicePayload {
  originalPeriodMonth?: string;
  originalSnapshotDate?: string;
  periodMonth: string;
  snapshotDate: string;
  label: string;
  isMonthlySummary: boolean;
  notes: string;
  copyFromPrevious?: boolean;
}

export async function createNetworkSliceAction(
  payload: NetworkSlicePayload
): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  const periodMonth = String(payload.periodMonth ?? "").trim();
  if (!PERIOD_MONTH_PATTERN.test(periodMonth)) {
    return { status: "error", message: "Некоректний формат місяця (YYYY-MM)." };
  }
  const snapshotDate = String(payload.snapshotDate ?? "").trim();
  if (!ISO_DATE_PATTERN.test(snapshotDate)) {
    return { status: "error", message: "Вкажіть коректну дату зрізу." };
  }
  const label = String(payload.label ?? "").trim().slice(0, 120);
  if (!label) {
    return { status: "error", message: "Вкажіть назву зрізу." };
  }
  const notes = String(payload.notes ?? "").trim().slice(0, 1000);

  const supabase = await createClient();
  const closedErr = await assertPeriodMonthOpen(supabase, periodMonth);
  if (closedErr) return closedErr;

  const [{ data: storeRows, error: storeErr }, { data: existingOnDate }] =
    await Promise.all([
      supabase.from("store_profiles").select("profile_id"),
      supabase
        .from("rating_snapshots")
        .select("id")
        .eq("period_month", periodMonth)
        .eq("snapshot_date", snapshotDate)
        .limit(1),
    ]);

  if (storeErr) {
    return {
      status: "error",
      message: `Не вдалося завантажити список магазинів: ${storeErr.message}`,
    };
  }

  const storeIds = (storeRows ?? []).map((s) => s.profile_id);
  if (storeIds.length === 0) {
    return {
      status: "error",
      message:
        "У системі ще немає жодного магазину. Додайте магазин у розділі «Користувачі».",
    };
  }

  if (existingOnDate && existingOnDate.length > 0) {
    return {
      status: "error",
      message:
        "Зріз за цю дату в обраному місяці вже існує. Оберіть іншу дату або відредагуйте наявний зріз.",
    };
  }

  if (payload.isMonthlySummary) {
    await Promise.all([
      supabase
        .from("rating_snapshots")
        .update({ is_monthly_summary: false, updated_by: admin.id })
        .eq("period_month", periodMonth)
        .eq("is_monthly_summary", true),
      supabase
        .from("rating_network_nps_entries")
        .update({ is_monthly_summary: false, updated_by: admin.id })
        .eq("period_month", periodMonth)
        .eq("is_monthly_summary", true),
    ]);
  }

  // Запам'ятовуємо попередні зрізи по магазинах ДО створення нових (для копіювання)
  const prevSnapshotByStore = new Map<string, string>();
  if (payload.copyFromPrevious) {
    const { data: prevSnaps } = await supabase
      .from("rating_snapshots")
      .select("id, store_id")
      .in("store_id", storeIds)
      .order("period_month", { ascending: false })
      .order("snapshot_date", { ascending: false })
      .order("created_at", { ascending: false });

    for (const row of prevSnaps ?? []) {
      if (!prevSnapshotByStore.has(row.store_id)) {
        prevSnapshotByStore.set(row.store_id, row.id);
      }
    }
  }

  const { data: createdSnaps, error: insertErr } = await supabase
    .from("rating_snapshots")
    .insert(
      storeIds.map((storeId) => ({
        store_id: storeId,
        period_month: periodMonth,
        snapshot_date: snapshotDate,
        label,
        is_monthly_summary: Boolean(payload.isMonthlySummary),
        notes,
        created_by: admin.id,
        updated_by: admin.id,
      }))
    )
    .select("id, store_id");

  if (insertErr || !createdSnaps) {
    return {
      status: "error",
      message: `Не вдалося створити зріз: ${insertErr?.message ?? "помилка БД"}`,
    };
  }

  if (payload.copyFromPrevious && prevSnapshotByStore.size > 0) {
    const prevIds = Array.from(prevSnapshotByStore.values());
    const newSnapIdByPrevId = new Map<string, string>();
    for (const created of createdSnaps) {
      const prevId = prevSnapshotByStore.get(created.store_id);
      if (prevId) newSnapIdByPrevId.set(prevId, created.id);
    }

    const [{ data: prevValues }, { data: prevMotivations }, { data: prevNps }] =
      await Promise.all([
        supabase
          .from("rating_values")
          .select(
            "snapshot_id, metric_id, employee_id, actual_value, target_value, comment"
          )
          .in("snapshot_id", prevIds),
        supabase
          .from("rating_motivations")
          .select(
            "snapshot_id, employee_id, title, progress_text, reward_text, status, comment, sort_order"
          )
          .in("snapshot_id", prevIds),
        supabase
          .from("rating_nps_entries")
          .select(
            "snapshot_id, employee_id, total_checks, loyalty_checks, promoters_count, passives_count, detractors_count, nps_percent, loyalty_share_percent, response_share_percent, comment"
          )
          .in("snapshot_id", prevIds),
      ]);

    const copyTasks: Promise<unknown>[] = [];

    if (prevValues && prevValues.length > 0) {
      const rows = prevValues
        .map((row) => {
          const targetId = newSnapIdByPrevId.get(row.snapshot_id);
          if (!targetId) return null;
          return {
            snapshot_id: targetId,
            metric_id: row.metric_id,
            employee_id: row.employee_id,
            actual_value: row.actual_value,
            target_value: row.target_value,
            comment: row.comment,
            created_by: admin.id,
            updated_by: admin.id,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);
      if (rows.length > 0) {
        copyTasks.push(
          Promise.resolve(supabase.from("rating_values").insert(rows))
        );
      }
    }

    if (prevMotivations && prevMotivations.length > 0) {
      const rows = prevMotivations
        .map((row) => {
          const targetId = newSnapIdByPrevId.get(row.snapshot_id);
          if (!targetId) return null;
          return {
            snapshot_id: targetId,
            employee_id: row.employee_id,
            title: row.title,
            progress_text: row.progress_text,
            reward_text: row.reward_text,
            status: row.status,
            comment: row.comment,
            sort_order: row.sort_order,
            created_by: admin.id,
            updated_by: admin.id,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);
      if (rows.length > 0) {
        copyTasks.push(
          Promise.resolve(supabase.from("rating_motivations").insert(rows))
        );
      }
    }

    if (prevNps && prevNps.length > 0) {
      const rows = prevNps
        .map((row) => {
          const targetId = newSnapIdByPrevId.get(row.snapshot_id);
          if (!targetId) return null;
          return {
            snapshot_id: targetId,
            employee_id: row.employee_id,
            total_checks: row.total_checks,
            loyalty_checks: row.loyalty_checks,
            promoters_count: row.promoters_count,
            passives_count: row.passives_count,
            detractors_count: row.detractors_count,
            nps_percent: row.nps_percent,
            loyalty_share_percent: row.loyalty_share_percent,
            response_share_percent: row.response_share_percent,
            comment: row.comment,
            created_by: admin.id,
            updated_by: admin.id,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);
      if (rows.length > 0) {
        copyTasks.push(
          Promise.resolve(supabase.from("rating_nps_entries").insert(rows))
        );
      }
    }

    if (copyTasks.length > 0) {
      await Promise.all(copyTasks);
    }
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Зріз «${label}» створено для всієї мережі (підключених магазинів: ${createdSnaps.length}).`,
    createdId: `${periodMonth}::${snapshotDate}`,
  };
}

export async function updateNetworkSliceAction(
  payload: NetworkSlicePayload
): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  const origMonth = String(payload.originalPeriodMonth ?? "").trim();
  const origDate = String(payload.originalSnapshotDate ?? "").trim();
  if (
    !PERIOD_MONTH_PATTERN.test(origMonth) ||
    !ISO_DATE_PATTERN.test(origDate)
  ) {
    return { status: "error", message: "Некоректний вихідний зріз." };
  }

  const periodMonth = String(payload.periodMonth ?? "").trim();
  if (!PERIOD_MONTH_PATTERN.test(periodMonth)) {
    return { status: "error", message: "Некоректний формат місяця (YYYY-MM)." };
  }
  const snapshotDate = String(payload.snapshotDate ?? "").trim();
  if (!ISO_DATE_PATTERN.test(snapshotDate)) {
    return { status: "error", message: "Вкажіть коректну дату зрізу." };
  }
  const label = String(payload.label ?? "").trim().slice(0, 120);
  if (!label) {
    return { status: "error", message: "Вкажіть назву зрізу." };
  }
  const notes = String(payload.notes ?? "").trim().slice(0, 1000);

  const supabase = await createClient();
  const closedOrigErr = await assertPeriodMonthOpen(supabase, origMonth);
  if (closedOrigErr) return closedOrigErr;
  if (periodMonth !== origMonth) {
    const closedTargetErr = await assertPeriodMonthOpen(supabase, periodMonth);
    if (closedTargetErr) return closedTargetErr;
  }
  const dateChanged = origMonth !== periodMonth || origDate !== snapshotDate;

  if (dateChanged) {
    const [{ data: conflictSnap }, { data: conflictNet }, { data: conflictMot }] =
      await Promise.all([
        supabase
          .from("rating_snapshots")
          .select("id")
          .eq("period_month", periodMonth)
          .eq("snapshot_date", snapshotDate)
          .limit(1),
        supabase
          .from("rating_network_nps_entries")
          .select("id")
          .eq("period_month", periodMonth)
          .eq("snapshot_date", snapshotDate)
          .limit(1),
        supabase
          .from("rating_motivation_boards")
          .select("id")
          .eq("period_month", periodMonth)
          .eq("snapshot_date", snapshotDate)
          .limit(1),
      ]);

    if (
      (conflictSnap && conflictSnap.length > 0) ||
      (conflictNet && conflictNet.length > 0) ||
      (conflictMot && conflictMot.length > 0)
    ) {
      return {
        status: "error",
        message: "На цю дату в обраному місяці вже є інший зріз.",
      };
    }
  }

  if (payload.isMonthlySummary) {
    await Promise.all([
      supabase
        .from("rating_snapshots")
        .update({ is_monthly_summary: false, updated_by: admin.id })
        .eq("period_month", periodMonth)
        .eq("is_monthly_summary", true),
      supabase
        .from("rating_network_nps_entries")
        .update({ is_monthly_summary: false, updated_by: admin.id })
        .eq("period_month", periodMonth)
        .eq("is_monthly_summary", true),
      supabase
        .from("rating_motivation_boards")
        .update({ is_monthly_summary: false, updated_by: admin.id })
        .eq("period_month", periodMonth)
        .eq("is_monthly_summary", true),
    ]);
  }

  const [{ error: snapErr }, { error: netErr }, { error: motErr }] =
    await Promise.all([
      supabase
        .from("rating_snapshots")
        .update({
          period_month: periodMonth,
          snapshot_date: snapshotDate,
          label,
          is_monthly_summary: Boolean(payload.isMonthlySummary),
          notes,
          updated_by: admin.id,
        })
        .eq("period_month", origMonth)
        .eq("snapshot_date", origDate),
      supabase
        .from("rating_network_nps_entries")
        .update({
          period_month: periodMonth,
          snapshot_date: snapshotDate,
          label,
          is_monthly_summary: Boolean(payload.isMonthlySummary),
          updated_by: admin.id,
        })
        .eq("period_month", origMonth)
        .eq("snapshot_date", origDate),
      supabase
        .from("rating_motivation_boards")
        .update({
          period_month: periodMonth,
          snapshot_date: snapshotDate,
          label,
          is_monthly_summary: Boolean(payload.isMonthlySummary),
          updated_by: admin.id,
        })
        .eq("period_month", origMonth)
        .eq("snapshot_date", origDate),
    ]);

  if (snapErr || netErr || motErr) {
    return {
      status: "error",
      message: `Не вдалося оновити зріз: ${snapErr?.message ?? netErr?.message ?? motErr?.message}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Зріз «${label}» оновлено по всій мережі.`,
    createdId: `${periodMonth}::${snapshotDate}`,
  };
}

export async function deleteNetworkSliceAction(
  periodMonth: string,
  snapshotDate: string
): Promise<RatingsActionState> {
  await requireAdmin();

  if (
    !PERIOD_MONTH_PATTERN.test(periodMonth) ||
    !ISO_DATE_PATTERN.test(snapshotDate)
  ) {
    return { status: "error", message: "Некоректний період або дата зрізу." };
  }

  const supabase = await createClient();
  const closedErr = await assertPeriodMonthOpen(supabase, periodMonth);
  if (closedErr) return closedErr;

  const [{ error: snapErr }, { error: netErr }, { error: motErr }] =
    await Promise.all([
      supabase
        .from("rating_snapshots")
        .delete()
        .eq("period_month", periodMonth)
        .eq("snapshot_date", snapshotDate),
      supabase
        .from("rating_network_nps_entries")
        .delete()
        .eq("period_month", periodMonth)
        .eq("snapshot_date", snapshotDate),
      supabase
        .from("rating_motivation_boards")
        .delete()
        .eq("period_month", periodMonth)
        .eq("snapshot_date", snapshotDate),
    ]);

  if (snapErr || netErr || motErr) {
    return {
      status: "error",
      message: `Не вдалося видалити зріз: ${snapErr?.message ?? netErr?.message ?? motErr?.message}`,
    };
  }

  revalidateRatingsPath();
  return { status: "success", message: "Зріз видалено по всій мережі." };
}

/**
 * Закриває місяць: фіксує обраний зріз як «Підсумок місяця» в обох таблицях
 * і видаляє всі інші проміжні (тижневі) зрізи цього місяця.
 */
export async function closeRatingMonthAction(
  periodMonth: string,
  summarySnapshotDate: string
): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  if (
    !PERIOD_MONTH_PATTERN.test(periodMonth) ||
    !ISO_DATE_PATTERN.test(summarySnapshotDate)
  ) {
    return {
      status: "error",
      message: "Некоректний місяць або дата підсумкового зрізу.",
    };
  }

  const supabase = await createClient();
  const { data: settingsRow } = await supabase
    .from("app_page_settings")
    .select("settings")
    .eq("page_key", "store_ratings")
    .maybeSingle();

  const currentSettings = parseStoreRatingsSettings(settingsRow?.settings);
  if (currentSettings.closedMonths.includes(periodMonth)) {
    return {
      status: "error",
      message: `Місяць «${formatPeriodMonthUk(periodMonth)}» вже закрито та заархівовано в «Історію».`,
    };
  }

  // Рахуємо скільки проміжних дат буде очищено (для зрозумілого повідомлення)
  const [{ data: monthSnaps }, { data: monthNet }, { data: monthMotBoards }] =
    await Promise.all([
      supabase
        .from("rating_snapshots")
        .select("snapshot_date, label")
        .eq("period_month", periodMonth),
      supabase
        .from("rating_network_nps_entries")
        .select("snapshot_date, label")
        .eq("period_month", periodMonth),
      supabase
        .from("rating_motivation_boards")
        .select("snapshot_date, label")
        .eq("period_month", periodMonth),
    ]);

  const allDates = new Set<string>();
  let summaryLabel = "";
  for (const row of monthSnaps ?? []) {
    allDates.add(row.snapshot_date);
    if (row.snapshot_date === summarySnapshotDate && !summaryLabel) {
      summaryLabel = row.label;
    }
  }
  for (const row of monthNet ?? []) {
    allDates.add(row.snapshot_date);
    if (row.snapshot_date === summarySnapshotDate && !summaryLabel) {
      summaryLabel = row.label;
    }
  }
  const motDates = new Set<string>();
  for (const row of monthMotBoards ?? []) {
    allDates.add(row.snapshot_date);
    motDates.add(row.snapshot_date);
    if (row.snapshot_date === summarySnapshotDate && !summaryLabel) {
      summaryLabel = row.label;
    }
  }

  if (!allDates.has(summarySnapshotDate)) {
    return {
      status: "error",
      message: "Обраний зріз для закриття місяця не знайдено.",
    };
  }

  // Для мотивацій: якщо на підсумковій даті дощок немає, зберігаємо найсвіжішу дату мотивацій цього місяця
  const motDateToKeep = motDates.has(summarySnapshotDate)
    ? summarySnapshotDate
    : Array.from(motDates).sort((a, b) => b.localeCompare(a))[0] ?? null;

  const removedDatesCount = Math.max(0, allDates.size - 1);
  const fullDaysInMonth = getCalendarDaysInMonth(periodMonth);

  // 1. Видаляємо всі проміжні зрізи цього місяця, крім підсумкової дати
  const [{ error: delSnapErr }, { error: delNetErr }, { error: delMotErr }] =
    await Promise.all([
      supabase
        .from("rating_snapshots")
        .delete()
        .eq("period_month", periodMonth)
        .neq("snapshot_date", summarySnapshotDate),
      supabase
        .from("rating_network_nps_entries")
        .delete()
        .eq("period_month", periodMonth)
        .neq("snapshot_date", summarySnapshotDate),
      motDateToKeep
        ? supabase
            .from("rating_motivation_boards")
            .delete()
            .eq("period_month", periodMonth)
            .neq("snapshot_date", motDateToKeep)
        : Promise.resolve({ error: null }),
    ]);

  if (delSnapErr || delNetErr || delMotErr) {
    return {
      status: "error",
      message: `Не вдалося очистити проміжні зрізи: ${delSnapErr?.message ?? delNetErr?.message ?? delMotErr?.message}`,
    };
  }

  // 2. Позначаємо залишений зріз як «Підсумок місяця» і фіксуємо повну кількість днів місяця
  const [{ error: updSnapErr }, { error: updNetErr }, { error: updMotErr }] =
    await Promise.all([
      supabase
        .from("rating_snapshots")
        .update({
          is_monthly_summary: true,
          worked_days: fullDaysInMonth,
          updated_by: admin.id,
        })
        .eq("period_month", periodMonth)
        .eq("snapshot_date", summarySnapshotDate),
      supabase
        .from("rating_network_nps_entries")
        .update({ is_monthly_summary: true, updated_by: admin.id })
        .eq("period_month", periodMonth)
        .eq("snapshot_date", summarySnapshotDate),
      motDateToKeep
        ? supabase
            .from("rating_motivation_boards")
            .update({
              snapshot_date: summarySnapshotDate,
              is_monthly_summary: true,
              updated_by: admin.id,
            })
            .eq("period_month", periodMonth)
            .eq("snapshot_date", motDateToKeep)
        : Promise.resolve({ error: null }),
    ]);

  if (updSnapErr || updNetErr || updMotErr) {
    return {
      status: "error",
      message: `Не вдалося зафіксувати підсумок місяця: ${updSnapErr?.message ?? updNetErr?.message ?? updMotErr?.message}`,
    };
  }

  // 3. Архівуємо місяць у `closedMonths` (після цього його редагування заблоковано, дані живуть в «Історії»)
  const nextClosedMonths = Array.from(
    new Set([...currentSettings.closedMonths, periodMonth])
  ).sort((a, b) => b.localeCompare(a));

  const { error: settingsErr } = await supabase
    .from("app_page_settings")
    .upsert(
      {
        page_key: "store_ratings",
        settings: serializeStoreRatingsSettings({
          ...currentSettings,
          closedMonths: nextClosedMonths,
        }),
        updated_by: admin.id,
      },
      { onConflict: "page_key" }
    );

  if (settingsErr) {
    return {
      status: "error",
      message: `Не вдалося заархівувати місяць: ${settingsErr.message}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message:
      removedDatesCount > 0
        ? `Місяць «${formatPeriodMonthUk(periodMonth)}» закрито та заархівовано в «Історію» (очищено проміжних зрізів: ${removedDatesCount}). Тепер можна внести план на новий місяць.`
        : `Місяць «${formatPeriodMonthUk(periodMonth)}» закрито та заархівовано в «Історію» без можливості редагування. Тепер можна внести план на новий місяць.`,
  };
}

/* ============================================================================
 * 4. Пакетне збереження значень показників у зрізі (тільки admin)
 * ============================================================================ */

export interface RatingValueEntryInput {
  metricId: string;
  employeeId: string | null;
  actualValue: number | null;
  targetValue: number | null;
  comment?: string;
}

export async function saveSnapshotValuesAction(input: {
  snapshotId: string;
  entries: RatingValueEntryInput[];
}): Promise<RatingsActionState> {
  const access = await requireRatingsEditorForSnapshot(input.snapshotId);
  if (!access.ok) return access.error;
  const { user, supabase, allowedEmployeeIds } = access;

  const { data: existingRows, error: fetchError } = await supabase
    .from("rating_values")
    .select("id, metric_id, employee_id")
    .eq("snapshot_id", input.snapshotId);

  if (fetchError) {
    return {
      status: "error",
      message: `Не вдалося зчитати поточні значення: ${fetchError.message}`,
    };
  }

  const existingByKey = new Map<string, string>();
  for (const row of existingRows ?? []) {
    existingByKey.set(`${row.metric_id}::${row.employee_id ?? "store"}`, row.id);
  }

  const toDeleteIds: string[] = [];
  const toInsert: Array<{
    snapshot_id: string;
    metric_id: string;
    employee_id: string | null;
    actual_value: number;
    target_value: number | null;
    comment: string;
    created_by: string;
    updated_by: string;
  }> = [];
  const toUpdate: Array<{
    id: string;
    actual_value: number;
    target_value: number | null;
    comment: string;
    updated_by: string;
  }> = [];

  for (const entry of input.entries) {
    if (!UUID_PATTERN.test(entry.metricId)) continue;
    if (entry.employeeId !== null && !UUID_PATTERN.test(entry.employeeId)) {
      continue;
    }
    if (
      allowedEmployeeIds !== null &&
      entry.employeeId !== null &&
      !allowedEmployeeIds.has(entry.employeeId)
    ) {
      continue;
    }

    const key = `${entry.metricId}::${entry.employeeId ?? "store"}`;
    const existingId = existingByKey.get(key);

    if (entry.actualValue === null || !Number.isFinite(entry.actualValue)) {
      if (existingId) {
        toDeleteIds.push(existingId);
      }
      continue;
    }

    const cleanActual = Math.round(entry.actualValue * 100) / 100;
    const cleanTarget =
      entry.targetValue !== null && Number.isFinite(entry.targetValue)
        ? Math.round(entry.targetValue * 100) / 100
        : null;
    const cleanComment = String(entry.comment ?? "").trim().slice(0, 300);

    if (existingId) {
      toUpdate.push({
        id: existingId,
        actual_value: cleanActual,
        target_value: cleanTarget,
        comment: cleanComment,
        updated_by: user.id,
      });
    } else {
      toInsert.push({
        snapshot_id: input.snapshotId,
        metric_id: entry.metricId,
        employee_id: entry.employeeId,
        actual_value: cleanActual,
        target_value: cleanTarget,
        comment: cleanComment,
        created_by: user.id,
        updated_by: user.id,
      });
    }
  }

  if (toDeleteIds.length > 0) {
    const { error } = await supabase
      .from("rating_values")
      .delete()
      .in("id", toDeleteIds);
    if (error) {
      return {
        status: "error",
        message: `Помилка очищення значень: ${error.message}`,
      };
    }
  }

  if (toInsert.length > 0) {
    const { error } = await supabase.from("rating_values").insert(toInsert);
    if (error) {
      return {
        status: "error",
        message: `Помилка збереження нових значень: ${error.message}`,
      };
    }
  }

  if (toUpdate.length > 0) {
    const results = await Promise.all(
      toUpdate.map((row) =>
        supabase
          .from("rating_values")
          .update({
            actual_value: row.actual_value,
            target_value: row.target_value,
            comment: row.comment,
            updated_by: row.updated_by,
          })
          .eq("id", row.id)
      )
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      return {
        status: "error",
        message: `Помилка оновлення значень: ${failed.error.message}`,
      };
    }
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: "Показники успішно збережено.",
  };
}

/* ============================================================================
 * 5. Результати мотивацій (admin або store для свого магазину)
 * ============================================================================ */

export interface MotivationPayload {
  id?: string;
  snapshotId: string;
  employeeId: string | null;
  title: string;
  progressText: string;
  rewardText: string;
  status: RatingMotivationStatus;
  comment: string;
}

export async function createRatingMotivationAction(
  payload: MotivationPayload
): Promise<RatingsActionState> {
  const access = await requireRatingsEditorForSnapshot(payload.snapshotId);
  if (!access.ok) return access.error;
  const { user, supabase, allowedEmployeeIds } = access;

  if (payload.employeeId !== null && !UUID_PATTERN.test(payload.employeeId)) {
    return { status: "error", message: "Некоректний працівник." };
  }
  if (
    allowedEmployeeIds !== null &&
    payload.employeeId !== null &&
    !allowedEmployeeIds.has(payload.employeeId)
  ) {
    return {
      status: "error",
      message: "Обраний працівник не належить до вашого магазину.",
    };
  }
  const title = String(payload.title ?? "").trim().slice(0, 160);
  if (!title) {
    return { status: "error", message: "Вкажіть назву мотивації." };
  }
  const status: RatingMotivationStatus = RATING_MOTIVATION_STATUSES.includes(
    payload.status
  )
    ? payload.status
    : "in_progress";

  const { data: last } = await supabase
    .from("rating_motivations")
    .select("sort_order")
    .eq("snapshot_id", payload.snapshotId)
    .order("sort_order", { ascending: false })
    .limit(1);

  const nextSortOrder = last && last.length > 0 ? last[0].sort_order + 1 : 0;

  const { error } = await supabase.from("rating_motivations").insert({
    snapshot_id: payload.snapshotId,
    employee_id: payload.employeeId,
    title,
    progress_text: String(payload.progressText ?? "").trim().slice(0, 200),
    reward_text: String(payload.rewardText ?? "").trim().slice(0, 240),
    status,
    comment: String(payload.comment ?? "").trim().slice(0, 500),
    sort_order: nextSortOrder,
    created_by: user.id,
    updated_by: user.id,
  });

  if (error) {
    return {
      status: "error",
      message: `Не вдалося додати мотивацію: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return { status: "success", message: `Мотивацію «${title}» додано.` };
}

export async function updateRatingMotivationAction(
  payload: MotivationPayload
): Promise<RatingsActionState> {
  if (!payload.id || !UUID_PATTERN.test(payload.id)) {
    return { status: "error", message: "Некоректний ідентифікатор мотивації." };
  }
  if (payload.employeeId !== null && !UUID_PATTERN.test(payload.employeeId)) {
    return { status: "error", message: "Некоректний працівник." };
  }

  const supabaseProbe = await createClient();
  const { data: existingMot } = await supabaseProbe
    .from("rating_motivations")
    .select("id, snapshot_id")
    .eq("id", payload.id)
    .maybeSingle();

  if (!existingMot) {
    return { status: "error", message: "Мотивацію не знайдено." };
  }

  const access = await requireRatingsEditorForSnapshot(existingMot.snapshot_id);
  if (!access.ok) return access.error;
  const { user, supabase, allowedEmployeeIds } = access;

  if (
    allowedEmployeeIds !== null &&
    payload.employeeId !== null &&
    !allowedEmployeeIds.has(payload.employeeId)
  ) {
    return {
      status: "error",
      message: "Обраний працівник не належить до вашого магазину.",
    };
  }

  const title = String(payload.title ?? "").trim().slice(0, 160);
  if (!title) {
    return { status: "error", message: "Вкажіть назву мотивації." };
  }
  const status: RatingMotivationStatus = RATING_MOTIVATION_STATUSES.includes(
    payload.status
  )
    ? payload.status
    : "in_progress";

  const { error } = await supabase
    .from("rating_motivations")
    .update({
      employee_id: payload.employeeId,
      title,
      progress_text: String(payload.progressText ?? "").trim().slice(0, 200),
      reward_text: String(payload.rewardText ?? "").trim().slice(0, 240),
      status,
      comment: String(payload.comment ?? "").trim().slice(0, 500),
      updated_by: user.id,
    })
    .eq("id", payload.id);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося оновити мотивацію: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return { status: "success", message: `Мотивацію «${title}» оновлено.` };
}

export async function deleteRatingMotivationAction(
  motivationId: string
): Promise<RatingsActionState> {
  if (!UUID_PATTERN.test(motivationId)) {
    return { status: "error", message: "Некоректний ідентифікатор мотивації." };
  }

  const supabaseProbe = await createClient();
  const { data: existingMot } = await supabaseProbe
    .from("rating_motivations")
    .select("id, snapshot_id")
    .eq("id", motivationId)
    .maybeSingle();

  if (!existingMot) {
    return { status: "error", message: "Мотивацію не знайдено." };
  }

  const access = await requireRatingsEditorForSnapshot(existingMot.snapshot_id);
  if (!access.ok) return access.error;

  const { error } = await access.supabase
    .from("rating_motivations")
    .delete()
    .eq("id", motivationId);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити мотивацію: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return { status: "success", message: "Мотивацію видалено." };
}

/* ============================================================================
 * 6. Імпорт показників і мотивацій із таблиці (Excel / CSV, admin або store)
 * ============================================================================ */

export interface ImportMotivationInput {
  employeeId: string | null;
  title: string;
  progressText: string;
  rewardText: string;
  status: RatingMotivationStatus;
  comment?: string;
}

export async function importRatingsFromTableAction(input: {
  snapshotId: string;
  replaceExistingValues?: boolean;
  values: Array<{
    metricId: string;
    employeeId: string | null;
    actualValue: number;
    targetValue: number | null;
    comment?: string;
  }>;
  replaceExistingMotivations?: boolean;
  motivations: ImportMotivationInput[];
}): Promise<RatingsActionState> {
  const access = await requireRatingsEditorForSnapshot(input.snapshotId);
  if (!access.ok) return access.error;
  const { user, supabase, allowedEmployeeIds } = access;

  let importedValuesCount = 0;
  let importedMotivationsCount = 0;

  if (input.values.length > 0) {
    if (input.replaceExistingValues) {
      await supabase
        .from("rating_values")
        .delete()
        .eq("snapshot_id", input.snapshotId);
    }

    const deduped = new Map<string, RatingValueEntryInput>();
    for (const v of input.values) {
      if (!UUID_PATTERN.test(v.metricId)) continue;
      if (v.employeeId !== null && !UUID_PATTERN.test(v.employeeId)) continue;
      if (
        allowedEmployeeIds !== null &&
        v.employeeId !== null &&
        !allowedEmployeeIds.has(v.employeeId)
      ) {
        continue;
      }
      if (!Number.isFinite(v.actualValue)) continue;
      deduped.set(`${v.metricId}::${v.employeeId ?? "store"}`, v);
    }

    const validEntries = Array.from(deduped.values());
    if (validEntries.length > 0) {
      const saveRes = await saveSnapshotValuesAction({
        snapshotId: input.snapshotId,
        entries: validEntries,
      });
      if (saveRes.status === "error") {
        return saveRes;
      }
      importedValuesCount = validEntries.length;
    }
  }

  if (input.motivations.length > 0) {
    if (input.replaceExistingMotivations) {
      await supabase
        .from("rating_motivations")
        .delete()
        .eq("snapshot_id", input.snapshotId);
    }

    const rowsToInsert = input.motivations
      .filter(
        (m) =>
          m.title.trim().length > 0 &&
          (m.employeeId === null ||
            (UUID_PATTERN.test(m.employeeId) &&
              (allowedEmployeeIds === null ||
                allowedEmployeeIds.has(m.employeeId))))
      )
      .map((m, idx) => ({
        snapshot_id: input.snapshotId,
        employee_id: m.employeeId,
        title: m.title.trim().slice(0, 160),
        progress_text: String(m.progressText ?? "").trim().slice(0, 200),
        reward_text: String(m.rewardText ?? "").trim().slice(0, 240),
        status: RATING_MOTIVATION_STATUSES.includes(m.status)
          ? m.status
          : "in_progress",
        comment: String(m.comment ?? "").trim().slice(0, 500),
        sort_order: idx,
        created_by: user.id,
        updated_by: user.id,
      }));

    if (rowsToInsert.length > 0) {
      const { error } = await supabase
        .from("rating_motivations")
        .insert(rowsToInsert);
      if (error) {
        return {
          status: "error",
          message: `Не вдалося імпортувати мотивації: ${error.message}`,
        };
      }
      importedMotivationsCount = rowsToInsert.length;
    }
  }

  if (importedValuesCount === 0 && importedMotivationsCount === 0) {
    return {
      status: "error",
      message: "Не знайдено жодного коректного рядка для імпорту.",
    };
  }

  revalidateRatingsPath();
  const parts: string[] = [];
  if (importedValuesCount > 0) {
    parts.push(`показників: ${importedValuesCount}`);
  }
  if (importedMotivationsCount > 0) {
    parts.push(`мотивацій: ${importedMotivationsCount}`);
  }

  return {
    status: "success",
    message: `Імпорт завершено (${parts.join(", ")}).`,
  };
}

/* ============================================================================
 * 7. Деталізований NPS та програма лояльності (admin: все; store: лише працівники)
 * ============================================================================ */

export interface NpsEntryInput {
  employeeId: string | null;
  totalChecks: number | null;
  loyaltyChecks: number | null;
  promotersCount: number | null;
  passivesCount: number | null;
  detractorsCount: number | null;
  npsPercent: number | null;
  loyaltySharePercent: number | null;
  responseSharePercent: number | null;
  comment?: string;
}

function sanitizeNonNegativeInt(val: number | null): number | null {
  if (val === null || !Number.isFinite(val)) return null;
  const rounded = Math.round(val);
  return rounded >= 0 ? rounded : null;
}

function sanitizePercent(
  val: number | null,
  allowNegative = false
): number | null {
  if (val === null || !Number.isFinite(val)) return null;
  const rounded = Math.round(val * 100) / 100;
  if (!allowNegative && rounded < 0) return null;
  return Math.min(1000, Math.max(allowNegative ? -100 : 0, rounded));
}

export async function saveSnapshotNpsAction(input: {
  snapshotId: string;
  entries: NpsEntryInput[];
  replaceExisting?: boolean;
}): Promise<RatingsActionState> {
  const access = await requireRatingsEditorForSnapshot(input.snapshotId);
  if (!access.ok) return access.error;
  const { user, supabase, allowedEmployeeIds } = access;
  const isStoreEditor = user.role === "store";

  if (input.replaceExisting) {
    const clearQuery = supabase
      .from("rating_nps_entries")
      .delete()
      .eq("snapshot_id", input.snapshotId);
    // Варіант 1: профіль магазину не може очищати офіційний NPS самого магазину (employee_id IS NULL)
    const { error: clearErr } = isStoreEditor
      ? await clearQuery.not("employee_id", "is", null)
      : await clearQuery;
    if (clearErr) {
      return {
        status: "error",
        message: `Не вдалося очистити попередні дані NPS: ${clearErr.message}`,
      };
    }
  }

  const { data: existingRows, error: fetchError } = await supabase
    .from("rating_nps_entries")
    .select("id, employee_id")
    .eq("snapshot_id", input.snapshotId);

  if (fetchError) {
    return {
      status: "error",
      message: `Не вдалося зчитати дані NPS: ${fetchError.message}`,
    };
  }

  const existingByKey = new Map<string, string>();
  for (const row of existingRows ?? []) {
    existingByKey.set(row.employee_id ?? "store", row.id);
  }

  const deduped = new Map<string, NpsEntryInput>();
  for (const entry of input.entries) {
    if (entry.employeeId !== null && !UUID_PATTERN.test(entry.employeeId)) {
      continue;
    }
    if (isStoreEditor) {
      // Профіль магазину редагує лише особистий NPS своїх працівників
      if (
        entry.employeeId === null ||
        !allowedEmployeeIds?.has(entry.employeeId)
      ) {
        continue;
      }
    }
    deduped.set(entry.employeeId ?? "store", entry);
  }

  if (isStoreEditor && deduped.size === 0) {
    return {
      status: "error",
      message:
        "Профіль магазину може редагувати NPS лише по своїх працівниках.",
    };
  }

  const toDeleteIds: string[] = [];
  const toInsert: Array<{
    snapshot_id: string;
    employee_id: string | null;
    total_checks: number | null;
    loyalty_checks: number | null;
    promoters_count: number | null;
    passives_count: number | null;
    detractors_count: number | null;
    nps_percent: number | null;
    loyalty_share_percent: number | null;
    response_share_percent: number | null;
    comment: string;
    created_by: string;
    updated_by: string;
  }> = [];
  const toUpdate: Array<{
    id: string;
    total_checks: number | null;
    loyalty_checks: number | null;
    promoters_count: number | null;
    passives_count: number | null;
    detractors_count: number | null;
    nps_percent: number | null;
    loyalty_share_percent: number | null;
    response_share_percent: number | null;
    comment: string;
    updated_by: string;
  }> = [];

  for (const [key, entry] of deduped.entries()) {
    const totalChecks = sanitizeNonNegativeInt(entry.totalChecks);
    const loyaltyChecks = sanitizeNonNegativeInt(entry.loyaltyChecks);
    const promotersCount = sanitizeNonNegativeInt(entry.promotersCount);
    const passivesCount = sanitizeNonNegativeInt(entry.passivesCount);
    const detractorsCount = sanitizeNonNegativeInt(entry.detractorsCount);
    const npsPercent = sanitizePercent(entry.npsPercent, true);
    const loyaltySharePercent = sanitizePercent(entry.loyaltySharePercent, false);
    const responseSharePercent = sanitizePercent(
      entry.responseSharePercent,
      false
    );
    const comment = String(entry.comment ?? "").trim().slice(0, 300);

    const hasAnyValue =
      totalChecks !== null ||
      loyaltyChecks !== null ||
      promotersCount !== null ||
      passivesCount !== null ||
      detractorsCount !== null ||
      npsPercent !== null ||
      loyaltySharePercent !== null ||
      responseSharePercent !== null;

    const existingId = existingByKey.get(key);

    if (!hasAnyValue) {
      if (existingId) toDeleteIds.push(existingId);
      continue;
    }

    if (existingId) {
      toUpdate.push({
        id: existingId,
        total_checks: totalChecks,
        loyalty_checks: loyaltyChecks,
        promoters_count: promotersCount,
        passives_count: passivesCount,
        detractors_count: detractorsCount,
        nps_percent: npsPercent,
        loyalty_share_percent: loyaltySharePercent,
        response_share_percent: responseSharePercent,
        comment,
        updated_by: user.id,
      });
    } else {
      toInsert.push({
        snapshot_id: input.snapshotId,
        employee_id: entry.employeeId,
        total_checks: totalChecks,
        loyalty_checks: loyaltyChecks,
        promoters_count: promotersCount,
        passives_count: passivesCount,
        detractors_count: detractorsCount,
        nps_percent: npsPercent,
        loyalty_share_percent: loyaltySharePercent,
        response_share_percent: responseSharePercent,
        comment,
        created_by: user.id,
        updated_by: user.id,
      });
    }
  }

  if (toDeleteIds.length > 0) {
    const { error } = await supabase
      .from("rating_nps_entries")
      .delete()
      .in("id", toDeleteIds);
    if (error) {
      return {
        status: "error",
        message: `Помилка очищення NPS: ${error.message}`,
      };
    }
  }

  if (toInsert.length > 0) {
    const { error } = await supabase
      .from("rating_nps_entries")
      .insert(toInsert);
    if (error) {
      return {
        status: "error",
        message: `Помилка збереження NPS: ${error.message}`,
      };
    }
  }

  if (toUpdate.length > 0) {
    const results = await Promise.all(
      toUpdate.map((row) =>
        supabase
          .from("rating_nps_entries")
          .update({
            total_checks: row.total_checks,
            loyalty_checks: row.loyalty_checks,
            promoters_count: row.promoters_count,
            passives_count: row.passives_count,
            detractors_count: row.detractors_count,
            nps_percent: row.nps_percent,
            loyalty_share_percent: row.loyalty_share_percent,
            response_share_percent: row.response_share_percent,
            comment: row.comment,
            updated_by: row.updated_by,
          })
          .eq("id", row.id)
      )
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      return {
        status: "error",
        message: `Помилка оновлення NPS: ${failed.error.message}`,
      };
    }
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Дані NPS успішно збережено (записів: ${toInsert.length + toUpdate.length}).`,
  };
}

/* ============================================================================
 * 8. Автоімпорт NPS + ПЛ по всій мережі (29 магазинів + регіони + Protoria)
 * ============================================================================ */

export interface NetworkNpsImportRowInput {
  rowKind: NetworkNpsRowKind;
  canonicalKey: string;
  storeName: string;
  regionName: string;
  storeId: string | null;
  totalChecks: number | null;
  loyaltyChecks: number | null;
  promotersCount: number | null;
  passivesCount: number | null;
  detractorsCount: number | null;
  npsPercent: number | null;
  loyaltySharePercent: number | null;
  responseSharePercent: number | null;
  sortOrder: number;
}

export interface BatchImportNetworkNpsInput {
  periodMonth: string;
  snapshotDate: string;
  label: string;
  isMonthlySummary: boolean;
  hasNpsData: boolean;
  hasLoyaltyData: boolean;
  rows: NetworkNpsImportRowInput[];
  aliasUpdates?: Record<string, string | null>;
}

const NETWORK_ROW_KINDS: readonly NetworkNpsRowKind[] = [
  "store",
  "region",
  "network",
] as const;

export async function batchImportNetworkNpsAction(
  input: BatchImportNetworkNpsInput
): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  const periodMonth = String(input.periodMonth ?? "").trim();
  if (!PERIOD_MONTH_PATTERN.test(periodMonth)) {
    return { status: "error", message: "Некоректний формат місяця (YYYY-MM)." };
  }
  const snapshotDate = String(input.snapshotDate ?? "").trim();
  if (!ISO_DATE_PATTERN.test(snapshotDate)) {
    return { status: "error", message: "Вкажіть коректну дату зрізу." };
  }
  const fallbackLabel = String(input.label ?? "").trim().slice(0, 120);
  if (!fallbackLabel) {
    return { status: "error", message: "Спершу створіть або оберіть зріз." };
  }
  if (!input.hasNpsData && !input.hasLoyaltyData) {
    return {
      status: "error",
      message: "Завантажте хоча б один файл (НПС або КЛ / ПЛ).",
    };
  }
  if (!Array.isArray(input.rows) || input.rows.length === 0) {
    return {
      status: "error",
      message: "У файлі не знайдено жодного рядка для імпорту.",
    };
  }

  // Дедуплікація та санітизація рядків
  const dedupedRows = new Map<string, NetworkNpsImportRowInput>();
  const usedStoreIds = new Set<string>();

  for (let idx = 0; idx < input.rows.length; idx++) {
    const raw = input.rows[idx];
    const canonicalKey = String(raw.canonicalKey ?? "").trim().slice(0, 160);
    const storeName = String(raw.storeName ?? "").trim().slice(0, 200);
    if (!canonicalKey || !storeName) continue;

    const rowKind: NetworkNpsRowKind = NETWORK_ROW_KINDS.includes(raw.rowKind)
      ? raw.rowKind
      : "store";

    const cleanStoreId =
      rowKind === "store" && raw.storeId && UUID_PATTERN.test(raw.storeId)
        ? raw.storeId
        : null;

    if (cleanStoreId) {
      if (usedStoreIds.has(cleanStoreId)) {
        return {
          status: "error",
          message:
            "Один і той самий магазин у системі прив'язано до кількох рядків файлу. Перевірте прив'язки.",
        };
      }
      usedStoreIds.add(cleanStoreId);
    }

    dedupedRows.set(canonicalKey, {
      rowKind,
      canonicalKey,
      storeName,
      regionName: String(raw.regionName ?? "").trim().slice(0, 120),
      storeId: cleanStoreId,
      totalChecks: sanitizeNonNegativeInt(raw.totalChecks),
      loyaltyChecks: sanitizeNonNegativeInt(raw.loyaltyChecks),
      promotersCount: sanitizeNonNegativeInt(raw.promotersCount),
      passivesCount: sanitizeNonNegativeInt(raw.passivesCount),
      detractorsCount: sanitizeNonNegativeInt(raw.detractorsCount),
      npsPercent: sanitizePercent(raw.npsPercent, true),
      loyaltySharePercent: sanitizePercent(raw.loyaltySharePercent, false),
      responseSharePercent: sanitizePercent(raw.responseSharePercent, false),
      sortOrder: Number.isFinite(raw.sortOrder) ? Math.round(raw.sortOrder) : idx,
    });
  }

  const sanitizedRows = Array.from(dedupedRows.values());
  if (sanitizedRows.length === 0) {
    return {
      status: "error",
      message: "Не знайдено коректних рядків для імпорту.",
    };
  }

  const supabase = await createClient();
  const closedErr = await assertPeriodMonthOpen(supabase, periodMonth);
  if (closedErr) return closedErr;

  // Беремо актуальні назву та статус «Підсумок місяця» з наявного зрізу в БД (якщо вже створений)
  const { data: sliceSample } = await supabase
    .from("rating_snapshots")
    .select("label, is_monthly_summary")
    .eq("period_month", periodMonth)
    .eq("snapshot_date", snapshotDate)
    .limit(1)
    .maybeSingle();

  const label = sliceSample?.label || fallbackLabel;
  const isMonthlySummary = sliceSample
    ? Boolean(sliceSample.is_monthly_summary)
    : Boolean(input.isMonthlySummary);

  // 1. Зберігаємо ручні прив'язки магазинів (storeReportAliases), якщо вони змінилися
  if (input.aliasUpdates && Object.keys(input.aliasUpdates).length > 0) {
    const { data: settingsRow } = await supabase
      .from("app_page_settings")
      .select("settings")
      .eq("page_key", "store_ratings")
      .maybeSingle();

    const currentSettings = parseStoreRatingsSettings(settingsRow?.settings);
    const nextAliases: Record<string, string> = {
      ...currentSettings.storeReportAliases,
    };

    for (const [key, val] of Object.entries(input.aliasUpdates)) {
      const cleanKey = key.trim();
      if (!cleanKey) continue;
      if (val && UUID_PATTERN.test(val)) {
        nextAliases[cleanKey] = val;
      } else {
        delete nextAliases[cleanKey];
      }
    }

    await supabase.from("app_page_settings").upsert(
      {
        page_key: "store_ratings",
        settings: serializeStoreRatingsSettings({
          ...currentSettings,
          storeReportAliases: nextAliases,
        }),
        updated_by: admin.id,
      },
      { onConflict: "page_key" }
    );
  }

  // 2. Оновлюємо зведену таблицю мережі `rating_network_nps_entries` (з м'яким merge для 1 файлу)
  if (isMonthlySummary) {
    await supabase
      .from("rating_network_nps_entries")
      .update({ is_monthly_summary: false, updated_by: admin.id })
      .eq("period_month", periodMonth)
      .neq("snapshot_date", snapshotDate)
      .eq("is_monthly_summary", true);
  }

  const { data: existingNetworkRows, error: fetchNetError } = await supabase
    .from("rating_network_nps_entries")
    .select("*")
    .eq("period_month", periodMonth)
    .eq("snapshot_date", snapshotDate);

  if (fetchNetError) {
    return {
      status: "error",
      message: `Не вдалося зчитати поточні дані мережі: ${fetchNetError.message}`,
    };
  }

  const existingNetByKey = new Map(
    (existingNetworkRows ?? []).map((row) => [row.canonical_key, row])
  );

  const networkUpsertPayload = sanitizedRows.map((row) => {
    const prev = existingNetByKey.get(row.canonicalKey);
    const hasExplicitUnbind =
      input.aliasUpdates !== undefined &&
      Object.prototype.hasOwnProperty.call(
        input.aliasUpdates,
        row.canonicalKey
      ) &&
      input.aliasUpdates[row.canonicalKey] === null;

    const mergedStoreId = hasExplicitUnbind
      ? null
      : (row.storeId ?? prev?.store_id ?? null);

    const mergedTotalChecks = input.hasLoyaltyData
      ? (row.totalChecks ?? prev?.total_checks ?? null)
      : (row.totalChecks ?? prev?.total_checks ?? null);

    const mergedLoyaltyChecks =
      row.loyaltyChecks !== null
        ? row.loyaltyChecks
        : (prev?.loyalty_checks ?? null);

    const mergedPromoters = input.hasNpsData
      ? row.promotersCount
      : (prev?.promoters_count ?? null);
    const mergedPassives = input.hasNpsData
      ? row.passivesCount
      : (prev?.passives_count ?? null);
    const mergedDetractors = input.hasNpsData
      ? row.detractorsCount
      : (prev?.detractors_count ?? null);

    const mergedNpsPercent = input.hasNpsData
      ? row.npsPercent
      : (prev?.nps_percent !== undefined && prev?.nps_percent !== null
          ? Number(prev.nps_percent)
          : null);
    const mergedLoyaltySharePercent = input.hasLoyaltyData
      ? row.loyaltySharePercent
      : (prev?.loyalty_share_percent !== undefined &&
          prev?.loyalty_share_percent !== null
          ? Number(prev.loyalty_share_percent)
          : null);
    const mergedResponseSharePercent = input.hasNpsData
      ? row.responseSharePercent
      : (prev?.response_share_percent !== undefined &&
          prev?.response_share_percent !== null
          ? Number(prev.response_share_percent)
          : null);

    return {
      period_month: periodMonth,
      snapshot_date: snapshotDate,
      label,
      is_monthly_summary: isMonthlySummary,
      row_kind: row.rowKind,
      canonical_key: row.canonicalKey,
      store_name: row.storeName,
      region_name: row.regionName || prev?.region_name || "",
      store_id: mergedStoreId,
      total_checks: mergedTotalChecks,
      loyalty_checks: mergedLoyaltyChecks,
      promoters_count: mergedPromoters,
      passives_count: mergedPassives,
      detractors_count: mergedDetractors,
      nps_percent: mergedNpsPercent,
      loyalty_share_percent: mergedLoyaltySharePercent,
      response_share_percent: mergedResponseSharePercent,
      sort_order: row.sortOrder,
      created_by: prev?.created_by ?? admin.id,
      updated_by: admin.id,
    };
  });

  const { error: upsertNetError } = await supabase
    .from("rating_network_nps_entries")
    .upsert(networkUpsertPayload, {
      onConflict: "period_month,snapshot_date,canonical_key",
    });

  if (upsertNetError) {
    return {
      status: "error",
      message: `Помилка збереження мережевого звіту: ${upsertNetError.message}`,
    };
  }

  // 3. Оновлюємо поточний зріз і синхронізуємо зрізи для інших прив'язаних магазинів із `store_profiles`
  const matchedStoreRows = sanitizedRows.filter(
    (row): row is NetworkNpsImportRowInput & { storeId: string } =>
      row.rowKind === "store" && row.storeId !== null
  );

  let syncedStoresCount = 0;
  let createdSnapshotsCount = 0;

  if (matchedStoreRows.length > 0) {
    const matchedStoreIds = matchedStoreRows.map((r) => r.storeId);
    const { data: existingSnapshots } = await supabase
      .from("rating_snapshots")
      .select("id, store_id, snapshot_date, is_monthly_summary")
      .in("store_id", matchedStoreIds)
      .eq("period_month", periodMonth);

    const snapshotByStoreAndDate = new Map<string, string>();
    for (const snap of existingSnapshots ?? []) {
      snapshotByStoreAndDate.set(
        `${snap.store_id}::${snap.snapshot_date}`,
        snap.id
      );
    }

    for (const row of matchedStoreRows) {
      let snapshotId: string;
      const existingId =
        snapshotByStoreAndDate.get(`${row.storeId}::${snapshotDate}`) ?? null;

      if (isMonthlySummary) {
        const clearQuery = supabase
          .from("rating_snapshots")
          .update({ is_monthly_summary: false, updated_by: admin.id })
          .eq("store_id", row.storeId)
          .eq("period_month", periodMonth)
          .eq("is_monthly_summary", true);
        if (existingId) {
          await clearQuery.neq("id", existingId);
        } else {
          await clearQuery;
        }
      }

      if (existingId) {
        await supabase
          .from("rating_snapshots")
          .update({
            label,
            is_monthly_summary: isMonthlySummary,
            updated_by: admin.id,
          })
          .eq("id", existingId);
        snapshotId = existingId;
      } else {
        const { data: createdSnap, error: createSnapError } = await supabase
          .from("rating_snapshots")
          .insert({
            store_id: row.storeId,
            period_month: periodMonth,
            snapshot_date: snapshotDate,
            label,
            is_monthly_summary: isMonthlySummary,
            notes: "",
            created_by: admin.id,
            updated_by: admin.id,
          })
          .select("id")
          .single();

        if (createSnapError || !createdSnap) {
          return {
            status: "error",
            message: `Не вдалося створити зріз для магазину «${row.storeName}»: ${createSnapError?.message ?? "помилка БД"}`,
          };
        }
        snapshotId = createdSnap.id;
        createdSnapshotsCount += 1;
      }

      // М'який merge store-level NPS-запису (employee_id IS NULL)
      const { data: existingNps } = await supabase
        .from("rating_nps_entries")
        .select("*")
        .eq("snapshot_id", snapshotId)
        .is("employee_id", null)
        .maybeSingle();

      const nextTotalChecks = input.hasLoyaltyData
        ? (row.totalChecks ?? existingNps?.total_checks ?? null)
        : (row.totalChecks ?? existingNps?.total_checks ?? null);

      const nextLoyaltyChecks =
        row.loyaltyChecks !== null
          ? row.loyaltyChecks
          : (existingNps?.loyalty_checks ?? null);

      const nextPromoters = input.hasNpsData
        ? row.promotersCount
        : (existingNps?.promoters_count ?? null);
      const nextPassives = input.hasNpsData
        ? row.passivesCount
        : (existingNps?.passives_count ?? null);
      const nextDetractors = input.hasNpsData
        ? row.detractorsCount
        : (existingNps?.detractors_count ?? null);

      const nextNpsPercent = input.hasNpsData
        ? row.npsPercent
        : (existingNps?.nps_percent !== undefined &&
            existingNps?.nps_percent !== null
            ? Number(existingNps.nps_percent)
            : null);
      const nextLoyaltySharePercent = input.hasLoyaltyData
        ? row.loyaltySharePercent
        : (existingNps?.loyalty_share_percent !== undefined &&
            existingNps?.loyalty_share_percent !== null
            ? Number(existingNps.loyalty_share_percent)
            : null);
      const nextResponseSharePercent = input.hasNpsData
        ? row.responseSharePercent
        : (existingNps?.response_share_percent !== undefined &&
            existingNps?.response_share_percent !== null
            ? Number(existingNps.response_share_percent)
            : null);

      if (existingNps) {
        const { error: updateErr } = await supabase
          .from("rating_nps_entries")
          .update({
            total_checks: nextTotalChecks,
            loyalty_checks: nextLoyaltyChecks,
            promoters_count: nextPromoters,
            passives_count: nextPassives,
            detractors_count: nextDetractors,
            nps_percent: nextNpsPercent,
            loyalty_share_percent: nextLoyaltySharePercent,
            response_share_percent: nextResponseSharePercent,
            updated_by: admin.id,
          })
          .eq("id", existingNps.id);

        if (updateErr) {
          return {
            status: "error",
            message: `Не вдалося оновити NPS для «${row.storeName}»: ${updateErr.message}`,
          };
        }
      } else {
        const { error: insertErr } = await supabase
          .from("rating_nps_entries")
          .insert({
            snapshot_id: snapshotId,
            employee_id: null,
            total_checks: nextTotalChecks,
            loyalty_checks: nextLoyaltyChecks,
            promoters_count: nextPromoters,
            passives_count: nextPassives,
            detractors_count: nextDetractors,
            nps_percent: nextNpsPercent,
            loyalty_share_percent: nextLoyaltySharePercent,
            response_share_percent: nextResponseSharePercent,
            comment: "",
            created_by: admin.id,
            updated_by: admin.id,
          });

        if (insertErr) {
          return {
            status: "error",
            message: `Не вдалося зберегти NPS для «${row.storeName}»: ${insertErr.message}`,
          };
        }
      }

      syncedStoresCount += 1;
    }
  }

  const storesInReport = sanitizedRows.filter(
    (r) => r.rowKind === "store"
  ).length;
  const regionsInReport = sanitizedRows.filter(
    (r) => r.rowKind === "region"
  ).length;

  revalidateRatingsPath();
  const details: string[] = [`магазинів у рейтингу мережі: ${storesInReport}`];
  if (regionsInReport > 0) {
    details.push(`регіонів: ${regionsInReport}`);
  }
  if (syncedStoresCount > 0) {
    details.push(
      `оновлено підключених магазинів: ${syncedStoresCount}${
        createdSnapshotsCount > 0
          ? ` (створено нових зрізів: ${createdSnapshotsCount})`
          : ""
      }`
    );
  }

  return {
    status: "success",
    message: `Автоімпорт «${label}» завершено (${details.join(", ")}).`,
  };
}

/* ============================================================================
 * 9. Модуль «Виконання плану»: категорії, плани магазинів, розподіл по днях і факт
 * ============================================================================ */

export interface PlanCategoryPayload {
  id?: string;
  name: string;
  defaultSharePercent: number;
  parentCategoryId?: string | null;
  isActive?: boolean;
}

export async function createPlanCategoryAction(
  payload: PlanCategoryPayload
): Promise<RatingsActionState> {
  await requireAdmin();

  const name = String(payload.name ?? "").trim().slice(0, 80);
  if (!name) {
    return { status: "error", message: "Вкажіть назву категорії плану." };
  }
  const share = Number(payload.defaultSharePercent);
  if (!Number.isFinite(share) || share < 0 || share > 100) {
    return {
      status: "error",
      message: "Частка категорії має бути в межах від 0 до 100%.",
    };
  }

  const rawParentId =
    typeof payload.parentCategoryId === "string"
      ? payload.parentCategoryId.trim()
      : "";
  const parentCategoryId = rawParentId.length > 0 ? rawParentId : null;
  if (parentCategoryId && !UUID_PATTERN.test(parentCategoryId)) {
    return {
      status: "error",
      message: "Некоректний ідентифікатор батьківської категорії.",
    };
  }

  const supabase = await createClient();
  if (parentCategoryId) {
    const { data: parentRow } = await supabase
      .from("rating_plan_categories")
      .select("id, parent_category_id")
      .eq("id", parentCategoryId)
      .maybeSingle();
    if (!parentRow) {
      return {
        status: "error",
        message: "Обрану батьківську категорію плану не знайдено.",
      };
    }
    if (parentRow.parent_category_id) {
      return {
        status: "error",
        message:
          "Не можна прив'язати до іншої підкатегорії. Оберіть основну категорію плану.",
      };
    }
  }

  const { data: last } = await supabase
    .from("rating_plan_categories")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);

  const nextSortOrder = last && last.length > 0 ? last[0].sort_order + 1 : 0;

  const { data, error } = await supabase
    .from("rating_plan_categories")
    .insert({
      name,
      default_share_percent: parentCategoryId ? 0 : Math.round(share * 100) / 100,
      parent_category_id: parentCategoryId,
      sort_order: nextSortOrder,
      is_active: payload.isActive !== false,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { status: "error", message: `Категорія «${name}» уже існує.` };
    }
    return {
      status: "error",
      message: `Не вдалося створити категорію: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: parentCategoryId
      ? `Підкатегорію оплати «${name}» додано.`
      : `Категорію плану «${name}» додано.`,
    createdId: data?.id,
  };
}

export async function updatePlanCategoryAction(
  payload: PlanCategoryPayload
): Promise<RatingsActionState> {
  await requireAdmin();

  if (!payload.id || !UUID_PATTERN.test(payload.id)) {
    return { status: "error", message: "Некоректний ідентифікатор категорії." };
  }
  const name = String(payload.name ?? "").trim().slice(0, 80);
  if (!name) {
    return { status: "error", message: "Вкажіть назву категорії плану." };
  }
  const share = Number(payload.defaultSharePercent);
  if (!Number.isFinite(share) || share < 0 || share > 100) {
    return {
      status: "error",
      message: "Частка категорії має бути в межах від 0 до 100%.",
    };
  }

  const hasParentField = payload.parentCategoryId !== undefined;
  const rawParentId =
    typeof payload.parentCategoryId === "string"
      ? payload.parentCategoryId.trim()
      : "";
  const parentCategoryId = rawParentId.length > 0 ? rawParentId : null;

  if (hasParentField && parentCategoryId) {
    if (!UUID_PATTERN.test(parentCategoryId)) {
      return {
        status: "error",
        message: "Некоректний ідентифікатор батьківської категорії.",
      };
    }
    if (parentCategoryId === payload.id) {
      return {
        status: "error",
        message: "Категорія не може входити сама в себе.",
      };
    }
  }

  const supabase = await createClient();
  if (hasParentField && parentCategoryId) {
    const [{ data: parentRow }, { data: childrenRows }] = await Promise.all([
      supabase
        .from("rating_plan_categories")
        .select("id, parent_category_id")
        .eq("id", parentCategoryId)
        .maybeSingle(),
      supabase
        .from("rating_plan_categories")
        .select("id")
        .eq("parent_category_id", payload.id)
        .limit(1),
    ]);

    if (!parentRow) {
      return {
        status: "error",
        message: "Обрану батьківську категорію плану не знайдено.",
      };
    }
    if (parentRow.parent_category_id) {
      return {
        status: "error",
        message:
          "Не можна прив'язати до іншої підкатегорії. Оберіть основну категорію плану.",
      };
    }
    if (childrenRows && childrenRows.length > 0) {
      return {
        status: "error",
        message:
          "Ця категорія вже має власні підкатегорії — спочатку відв'яжіть їх.",
      };
    }
  }

  const updatePatch: {
    name: string;
    default_share_percent: number;
    is_active: boolean;
    parent_category_id?: string | null;
  } = {
    name,
    default_share_percent:
      hasParentField && parentCategoryId ? 0 : Math.round(share * 100) / 100,
    is_active: payload.isActive !== false,
  };
  if (hasParentField) {
    updatePatch.parent_category_id = parentCategoryId;
  }

  const { error } = await supabase
    .from("rating_plan_categories")
    .update(updatePatch)
    .eq("id", payload.id);

  if (error) {
    if (error.code === "23505") {
      return { status: "error", message: `Категорія «${name}» уже існує.` };
    }
    return {
      status: "error",
      message: `Не вдалося оновити категорію: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return { status: "success", message: `Категорію «${name}» оновлено.` };
}

export async function movePlanCategoryAction(
  categoryId: string,
  direction: "up" | "down"
): Promise<RatingsActionState> {
  await requireAdmin();
  if (!UUID_PATTERN.test(categoryId)) {
    return { status: "error", message: "Некоректний ідентифікатор категорії." };
  }

  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("rating_plan_categories")
    .select("id, sort_order")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error || !rows) {
    return { status: "error", message: "Не вдалося завантажити категорії." };
  }

  const idx = rows.findIndex((r) => r.id === categoryId);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= rows.length) {
    return { status: "success", message: null };
  }

  const reordered = [...rows];
  const [moved] = reordered.splice(idx, 1);
  reordered.splice(swapIdx, 0, moved);

  await Promise.all(
    reordered.map((row, index) =>
      supabase
        .from("rating_plan_categories")
        .update({ sort_order: index })
        .eq("id", row.id)
    )
  );

  revalidateRatingsPath();
  return { status: "success", message: "Порядок категорій оновлено." };
}

export async function deletePlanCategoryAction(
  categoryId: string
): Promise<RatingsActionState> {
  await requireAdmin();
  if (!UUID_PATTERN.test(categoryId)) {
    return { status: "error", message: "Некоректний ідентифікатор категорії." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("rating_plan_categories")
    .delete()
    .eq("id", categoryId);

  if (error) {
    return {
      status: "error",
      message: `Не вдалося видалити категорію: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return { status: "success", message: "Категорію плану видалено." };
}

export interface StorePlanAndActualInput {
  storeId: string;
  /** `null` + `clearPlan: true` видаляє план; `undefined` не змінює існуючий план. */
  totalPlanAmount?: number | null;
  clearPlan?: boolean;
  /** `null` або `{}` скидає до мережевих часток за замовчуванням. */
  categoryShares?: Record<string, number> | null;
  notes?: string;
  /** Опціональний зріз для збереження офіційного факту магазину по категоріях. */
  snapshotId?: string | null;
  actualsByCategory?: Record<string, number | null>;
}

/**
 * Пакетно зберігає місячні плани магазинів (`rating_store_plans`) та/або
 * офіційний факт магазинів у зрізі (`rating_plan_actuals`, `employee_id IS NULL`).
 * Доступно виключно `admin` (підходить і для ручного введення, і для Excel-імпорту).
 */
export async function saveStorePlansAndActualsAction(input: {
  periodMonth: string;
  snapshotDate?: string;
  entries: StorePlanAndActualInput[];
  monthlyCategoryShares?: Record<string, number> | null;
  aliasUpdates?: Record<string, string | null>;
}): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  const periodMonth = String(input.periodMonth ?? "").trim();
  if (!PERIOD_MONTH_PATTERN.test(periodMonth)) {
    return { status: "error", message: "Некоректний формат місяця (YYYY-MM)." };
  }

  const cleanMonthlyShares: Record<string, number> = {};
  if (
    input.monthlyCategoryShares &&
    typeof input.monthlyCategoryShares === "object"
  ) {
    for (const [catId, rawShare] of Object.entries(
      input.monthlyCategoryShares
    )) {
      if (!UUID_PATTERN.test(catId)) continue;
      const num = Number(rawShare);
      if (Number.isFinite(num) && num >= 0 && num <= 100) {
        cleanMonthlyShares[catId] = Math.round(num * 100) / 100;
      }
    }
  }
  const hasMonthlySharesUpdate = Object.keys(cleanMonthlyShares).length > 0;

  if (
    (!Array.isArray(input.entries) || input.entries.length === 0) &&
    !hasMonthlySharesUpdate
  ) {
    return { status: "error", message: "Немає даних для збереження." };
  }

  const supabase = await createClient();
  const closedErr = await assertPeriodMonthOpen(supabase, periodMonth);
  if (closedErr) return closedErr;

  // 0. Оновлюємо помісячні мережеві частки категорій (якщо передано з Excel-імпорту)
  if (hasMonthlySharesUpdate) {
    const { error: sharesErr } = await supabase
      .from("rating_monthly_plan_shares")
      .upsert(
        {
          period_month: periodMonth,
          category_shares: cleanMonthlyShares,
          created_by: admin.id,
          updated_by: admin.id,
        },
        { onConflict: "period_month" }
      );
    if (sharesErr) {
      return {
        status: "error",
        message: `Не вдалося оновити помісячні частки: ${sharesErr.message}`,
      };
    }
  }

  // 1. Зберігаємо нові прив'язки назв магазинів із Excel (якщо є)
  if (input.aliasUpdates && Object.keys(input.aliasUpdates).length > 0) {
    const { data: settingsRow } = await supabase
      .from("app_page_settings")
      .select("settings")
      .eq("page_key", "store_ratings")
      .maybeSingle();

    const currentSettings = parseStoreRatingsSettings(settingsRow?.settings);
    const nextAliases: Record<string, string> = {
      ...currentSettings.storeReportAliases,
    };

    for (const [key, val] of Object.entries(input.aliasUpdates)) {
      const cleanKey = key.trim();
      if (!cleanKey) continue;
      if (val && UUID_PATTERN.test(val)) {
        nextAliases[cleanKey] = val;
      } else {
        delete nextAliases[cleanKey];
      }
    }

    await supabase.from("app_page_settings").upsert(
      {
        page_key: "store_ratings",
        settings: serializeStoreRatingsSettings({
          ...currentSettings,
          storeReportAliases: nextAliases,
        }),
        updated_by: admin.id,
      },
      { onConflict: "page_key" }
    );
  }

  // Підтягуємо існуючі зрізи за обраний місяць або автоматично відкриваємо новий звітний період для всіх магазинів
  const snapshotByStore = new Map<string, string>();
  if (input.snapshotDate && ISO_DATE_PATTERN.test(input.snapshotDate)) {
    const { data: snaps } = await supabase
      .from("rating_snapshots")
      .select("id, store_id")
      .eq("period_month", periodMonth)
      .eq("snapshot_date", input.snapshotDate);
    for (const s of snaps ?? []) {
      snapshotByStore.set(s.store_id, s.id);
    }
  }

  const [{ data: allStores }, { data: existingMonthSnaps }] = await Promise.all([
    supabase.from("store_profiles").select("profile_id"),
    supabase
      .from("rating_snapshots")
      .select("id, store_id, snapshot_date, label")
      .eq("period_month", periodMonth)
      .order("snapshot_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  const storesWithMonthSnap = new Set<string>();
  for (const s of existingMonthSnaps ?? []) {
    storesWithMonthSnap.add(s.store_id);
    if (!snapshotByStore.has(s.store_id)) {
      snapshotByStore.set(s.store_id, s.id);
    }
  }

  const missingStoreIds = (allStores ?? [])
    .map((s) => s.profile_id)
    .filter((id) => !storesWithMonthSnap.has(id));

  let autoOpenedMonth = false;
  if (missingStoreIds.length > 0) {
    const existingDate = existingMonthSnaps?.[0]?.snapshot_date;
    const existingLabel = existingMonthSnaps?.[0]?.label;
    const todayIso = getKyivTodayIsoDate();
    const targetDate =
      existingDate ??
      (input.snapshotDate &&
      ISO_DATE_PATTERN.test(input.snapshotDate) &&
      input.snapshotDate.startsWith(periodMonth)
        ? input.snapshotDate
        : todayIso.startsWith(periodMonth)
          ? todayIso
          : `${periodMonth}-01`);
    const targetLabel = existingLabel || formatPeriodMonthUk(periodMonth);

    const { data: insertedSnaps } = await supabase
      .from("rating_snapshots")
      .insert(
        missingStoreIds.map((storeId) => ({
          store_id: storeId,
          period_month: periodMonth,
          snapshot_date: targetDate,
          label: targetLabel,
          is_monthly_summary: false,
          notes: "",
          created_by: admin.id,
          updated_by: admin.id,
        }))
      )
      .select("id, store_id");

    if (insertedSnaps && insertedSnaps.length > 0) {
      autoOpenedMonth = storesWithMonthSnap.size === 0;
      for (const s of insertedSnaps) {
        if (!snapshotByStore.has(s.store_id)) {
          snapshotByStore.set(s.store_id, s.id);
        }
      }
    }
  }

  let savedPlansCount = 0;
  let savedActualsCount = 0;

  for (const entry of input.entries) {
    if (!UUID_PATTERN.test(entry.storeId)) continue;

    // А. Місячний план магазину
    if (entry.clearPlan) {
      await supabase
        .from("rating_store_plans")
        .delete()
        .eq("store_id", entry.storeId)
        .eq("period_month", periodMonth);
    } else if (
      entry.totalPlanAmount !== undefined &&
      entry.totalPlanAmount !== null &&
      Number.isFinite(entry.totalPlanAmount) &&
      entry.totalPlanAmount >= 0
    ) {
      const cleanAmount = Math.round(entry.totalPlanAmount * 100) / 100;
      const cleanShares: Record<string, number> = {};
      if (entry.categoryShares && typeof entry.categoryShares === "object") {
        for (const [catId, share] of Object.entries(entry.categoryShares)) {
          if (
            UUID_PATTERN.test(catId) &&
            Number.isFinite(share) &&
            share >= 0 &&
            share <= 100
          ) {
            cleanShares[catId] = Math.round(share * 100) / 100;
          }
        }
      }

      const { data: existingPlan } = await supabase
        .from("rating_store_plans")
        .select("id, category_shares, notes, created_by")
        .eq("store_id", entry.storeId)
        .eq("period_month", periodMonth)
        .maybeSingle();

      const { error: planErr } = await supabase
        .from("rating_store_plans")
        .upsert(
          {
            store_id: entry.storeId,
            period_month: periodMonth,
            total_plan_amount: cleanAmount,
            category_shares:
              entry.categoryShares === undefined
                ? (existingPlan?.category_shares ?? {})
                : cleanShares,
            notes:
              entry.notes !== undefined
                ? String(entry.notes).trim().slice(0, 500)
                : (existingPlan?.notes ?? ""),
            created_by: existingPlan?.created_by ?? admin.id,
            updated_by: admin.id,
          },
          { onConflict: "store_id,period_month" }
        );

      if (planErr) {
        return {
          status: "error",
          message: `Помилка збереження плану магазину: ${planErr.message}`,
        };
      }
      savedPlansCount += 1;
    }

    // Б. Офіційний факт магазину по категоріях у зрізі (`employee_id IS NULL`)
    const targetSnapshotId =
      entry.snapshotId && UUID_PATTERN.test(entry.snapshotId)
        ? entry.snapshotId
        : (snapshotByStore.get(entry.storeId) ?? null);

    if (targetSnapshotId && entry.actualsByCategory) {
      const { data: existingActuals } = await supabase
        .from("rating_plan_actuals")
        .select("id, category_id")
        .eq("snapshot_id", targetSnapshotId)
        .is("employee_id", null);

      const existingByCat = new Map(
        (existingActuals ?? []).map((r) => [r.category_id, r.id])
      );

      for (const [catId, rawVal] of Object.entries(entry.actualsByCategory)) {
        if (!UUID_PATTERN.test(catId)) continue;
        const existingId = existingByCat.get(catId);

        if (rawVal === null || !Number.isFinite(rawVal) || rawVal < 0) {
          if (existingId) {
            await supabase
              .from("rating_plan_actuals")
              .delete()
              .eq("id", existingId);
          }
          continue;
        }

        const cleanActual = Math.round(rawVal * 100) / 100;
        if (existingId) {
          const { error: updErr } = await supabase
            .from("rating_plan_actuals")
            .update({ actual_amount: cleanActual, updated_by: admin.id })
            .eq("id", existingId);
          if (updErr) {
            return {
              status: "error",
              message: `Помилка оновлення факту: ${updErr.message}`,
            };
          }
        } else {
          const { error: insErr } = await supabase
            .from("rating_plan_actuals")
            .insert({
              snapshot_id: targetSnapshotId,
              employee_id: null,
              category_id: catId,
              actual_amount: cleanActual,
              created_by: admin.id,
              updated_by: admin.id,
            });
          if (insErr) {
            return {
              status: "error",
              message: `Помилка збереження факту: ${insErr.message}`,
            };
          }
        }
        savedActualsCount += 1;
      }
    }
  }

  revalidateRatingsPath();
  const parts: string[] = [];
  if (hasMonthlySharesUpdate) {
    parts.push(`частки на ${formatPeriodMonthUk(periodMonth)}`);
  }
  if (savedPlansCount > 0) parts.push(`планів магазинів: ${savedPlansCount}`);
  if (savedActualsCount > 0)
    parts.push(`записів факту: ${savedActualsCount}`);

  return {
    status: "success",
    createdId: periodMonth,
    message:
      parts.length > 0
        ? autoOpenedMonth
          ? `Робочий місяць «${formatPeriodMonthUk(periodMonth)}» відкрито та план збережено (${parts.join(", ")}).`
          : `Дані плану за ${formatPeriodMonthUk(periodMonth)} збережено (${parts.join(", ")}).`
        : "Зміни плану збережено.",
  };
}

export interface EmployeePlanAllocationInput {
  employeeId: string;
  employmentRate: number;
  workingDays: number;
  manualPlanAmount: number | null;
  salaryTier?: SalaryTier | null;
  isPartTime?: boolean | null;
  notes?: string;
}

/**
 * Зберігає розподіл місячного плану між працівниками магазину (зайнятість + робочі дні + посада ЗП).
 * Доступно `admin` (для будь-якого магазину) та `store` (лише для свого магазину і своїх працівників).
 */
export async function saveEmployeePlanAllocationsAction(input: {
  storeId: string;
  periodMonth: string;
  allocations: EmployeePlanAllocationInput[];
}): Promise<RatingsActionState> {
  const user = await requireActiveUser();
  if (user.role !== "admin" && user.role !== "store") {
    return {
      status: "error",
      message: "Недостатньо прав для розподілу плану працівників.",
    };
  }
  if (!UUID_PATTERN.test(input.storeId)) {
    return { status: "error", message: "Некоректний магазин." };
  }
  if (user.role === "store" && user.id !== input.storeId) {
    return {
      status: "error",
      message: "Магазин може розподіляти план лише між своїми працівниками.",
    };
  }
  const periodMonth = String(input.periodMonth ?? "").trim();
  if (!PERIOD_MONTH_PATTERN.test(periodMonth)) {
    return { status: "error", message: "Некоректний формат місяця (YYYY-MM)." };
  }

  const supabase = await createClient();
  const closedErr = await assertPeriodMonthOpen(supabase, periodMonth);
  if (closedErr) return closedErr;

  const { data: storeEmpRows } = await supabase
    .from("employee_profiles")
    .select("profile_id")
    .eq("store_id", input.storeId);

  const validEmpIds = new Set((storeEmpRows ?? []).map((e) => e.profile_id));

  const upsertRows: Array<{
    store_id: string;
    period_month: string;
    employee_id: string;
    employment_rate: number;
    working_days: number;
    manual_plan_amount: number | null;
    salary_tier: SalaryTier | null;
    is_part_time: boolean | null;
    notes: string;
    created_by: string;
    updated_by: string;
  }> = [];

  for (const alloc of input.allocations) {
    if (!UUID_PATTERN.test(alloc.employeeId)) continue;
    if (!validEmpIds.has(alloc.employeeId)) continue;

    const rate = Number(alloc.employmentRate);
    const days = Number(alloc.workingDays);
    const cleanRate = Number.isFinite(rate)
      ? Math.min(2, Math.max(0, Math.round(rate * 100) / 100))
      : 1;
    const cleanDays = Number.isFinite(days)
      ? Math.min(31, Math.max(0, Math.round(days * 10) / 10))
      : 0;
    const cleanManual =
      alloc.manualPlanAmount !== null &&
      Number.isFinite(alloc.manualPlanAmount) &&
      alloc.manualPlanAmount >= 0
        ? Math.round(alloc.manualPlanAmount * 100) / 100
        : null;
    const cleanTier: SalaryTier | null =
      alloc.salaryTier && SALARY_TIERS.includes(alloc.salaryTier)
        ? alloc.salaryTier
        : null;

    const cleanIsPartTime: boolean | null =
      alloc.isPartTime === null || alloc.isPartTime === undefined
        ? null
        : Boolean(alloc.isPartTime);

    upsertRows.push({
      store_id: input.storeId,
      period_month: periodMonth,
      employee_id: alloc.employeeId,
      employment_rate: cleanRate,
      working_days: cleanDays,
      manual_plan_amount: cleanManual,
      salary_tier: cleanTier,
      is_part_time: cleanIsPartTime,
      notes: String(alloc.notes ?? "").trim().slice(0, 300),
      created_by: user.id,
      updated_by: user.id,
    });
  }

  if (upsertRows.length === 0) {
    return {
      status: "error",
      message: "Не знайдено жодного працівника цього магазину для збереження.",
    };
  }

  const { error } = await supabase
    .from("rating_employee_plan_allocations")
    .upsert(upsertRows, { onConflict: "store_id,period_month,employee_id" });

  if (error) {
    return {
      status: "error",
      message: `Не вдалося зберегти розподіл плану: ${error.message}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Розподіл плану по працівниках збережено (${upsertRows.length}).`,
  };
}

/**
 * Зберігає особистий факт продажів працівників (УТ + Бопіс) по категоріях у зрізі.
 * Доступно `admin` та `store` (лише для свого зрізу і своїх працівників).
 */
export async function saveEmployeePlanActualsAction(input: {
  snapshotId: string;
  entries: Array<{
    employeeId: string;
    categoryId: string;
    actualAmount: number | null;
    bopisAmount?: number | null;
  }>;
}): Promise<RatingsActionState> {
  const access = await requireRatingsEditorForSnapshot(input.snapshotId);
  if (!access.ok) return access.error;
  const { user, supabase, allowedEmployeeIds } = access;

  const { data: existingRows, error: fetchError } = await supabase
    .from("rating_plan_actuals")
    .select("id, employee_id, category_id")
    .eq("snapshot_id", input.snapshotId)
    .not("employee_id", "is", null);

  if (fetchError) {
    return {
      status: "error",
      message: `Не вдалося зчитати факт працівників: ${fetchError.message}`,
    };
  }

  const existingByKey = new Map<string, string>();
  for (const row of existingRows ?? []) {
    if (row.employee_id) {
      existingByKey.set(`${row.employee_id}::${row.category_id}`, row.id);
    }
  }

  const toDeleteIds: string[] = [];
  const toInsert: Array<{
    snapshot_id: string;
    employee_id: string;
    category_id: string;
    actual_amount: number;
    bopis_amount: number;
    created_by: string;
    updated_by: string;
  }> = [];
  const toUpdate: Array<{
    id: string;
    actual_amount: number;
    bopis_amount: number;
  }> = [];

  for (const entry of input.entries) {
    if (
      !UUID_PATTERN.test(entry.employeeId) ||
      !UUID_PATTERN.test(entry.categoryId)
    ) {
      continue;
    }
    if (
      allowedEmployeeIds !== null &&
      !allowedEmployeeIds.has(entry.employeeId)
    ) {
      continue;
    }

    const key = `${entry.employeeId}::${entry.categoryId}`;
    const existingId = existingByKey.get(key);

    const hasUt =
      entry.actualAmount !== null &&
      Number.isFinite(entry.actualAmount) &&
      entry.actualAmount >= 0;
    const hasBopis =
      entry.bopisAmount !== undefined &&
      entry.bopisAmount !== null &&
      Number.isFinite(entry.bopisAmount) &&
      entry.bopisAmount >= 0;

    if (!hasUt && !hasBopis) {
      if (existingId) toDeleteIds.push(existingId);
      continue;
    }

    const cleanUt = hasUt
      ? Math.round(Number(entry.actualAmount) * 100) / 100
      : 0;
    const cleanBopis = hasBopis
      ? Math.round(Number(entry.bopisAmount) * 100) / 100
      : 0;

    if (existingId) {
      toUpdate.push({
        id: existingId,
        actual_amount: cleanUt,
        bopis_amount: cleanBopis,
      });
    } else {
      toInsert.push({
        snapshot_id: input.snapshotId,
        employee_id: entry.employeeId,
        category_id: entry.categoryId,
        actual_amount: cleanUt,
        bopis_amount: cleanBopis,
        created_by: user.id,
        updated_by: user.id,
      });
    }
  }

  if (toDeleteIds.length > 0) {
    const { error } = await supabase
      .from("rating_plan_actuals")
      .delete()
      .in("id", toDeleteIds);
    if (error) {
      return {
        status: "error",
        message: `Помилка очищення факту працівників: ${error.message}`,
      };
    }
  }

  if (toInsert.length > 0) {
    const { error } = await supabase
      .from("rating_plan_actuals")
      .insert(toInsert);
    if (error) {
      return {
        status: "error",
        message: `Помилка збереження факту працівників: ${error.message}`,
      };
    }
  }

  if (toUpdate.length > 0) {
    const results = await Promise.all(
      toUpdate.map((row) =>
        supabase
          .from("rating_plan_actuals")
          .update({
            actual_amount: row.actual_amount,
            bopis_amount: row.bopis_amount,
            updated_by: user.id,
          })
          .eq("id", row.id)
      )
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      return {
        status: "error",
        message: `Помилка оновлення факту працівників: ${failed.error.message}`,
      };
    }
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: "Факт продажів працівників (УТ та Бопіс) збережено.",
  };
}

/* ============================================================================
 * 10. Мережеві додаткові мотивації (динамічні таблиці: Excel-імпорт та ручне ведення)
 * ============================================================================ */

export interface MotivationBoardEntryInput {
  rankPosition: number | null;
  rankLabel: string;
  storeName: string;
  canonicalStoreKey?: string;
  storeId: string | null;
  employeeName: string;
  employeeId: string | null;
  primaryValue: string;
  primaryNumeric: number | null;
  cells: Record<string, string>;
  rewardText: string;
  isWinner: boolean;
}

export interface MotivationBoardInput {
  boardId?: string;
  programName: string;
  title: string;
  audience: MotivationAudience;
  visibleToEmployees?: boolean;
  columns: MotivationBoardColumn[];
  prizePlacesCount: number | null;
  sourceFileName?: string;
  notes?: string;
  entries: MotivationBoardEntryInput[];
}

function sanitizeMotivationColumns(
  rawColumns: MotivationBoardColumn[]
): MotivationBoardColumn[] {
  const result: MotivationBoardColumn[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < rawColumns.length; i += 1) {
    const col = rawColumns[i];
    const key = String(col.key ?? "").trim() || `col_${i}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const label = String(col.label ?? "").trim().slice(0, 120) || `Показник ${i + 1}`;
    const format: MotivationColumnFormat = MOTIVATION_COLUMN_FORMATS.includes(
      col.format
    )
      ? col.format
      : "text";
    result.push({
      key,
      label,
      format,
      isPrimary: col.isPrimary === true,
    });
  }
  if (result.length > 0 && !result.some((c) => c.isPrimary)) {
    result[result.length - 1] = {
      ...result[result.length - 1],
      isPrimary: true,
    };
  }
  return result;
}

function sanitizeMotivationEntries(
  rawEntries: MotivationBoardEntryInput[],
  audience: MotivationAudience,
  columns: MotivationBoardColumn[],
  prizePlacesCount: number | null
) {
  const allowedKeys = new Set(columns.map((c) => c.key));
  const primaryColKey =
    columns.find((c) => c.isPrimary)?.key ?? columns[columns.length - 1]?.key ?? null;
  const prizeCutoff =
    prizePlacesCount !== null && prizePlacesCount > 0
      ? Math.floor(prizePlacesCount)
      : null;

  return rawEntries
    .map((entry, idx) => {
      const storeName = String(entry.storeName ?? "").trim().slice(0, 180);
      const allowsPerson = audience === "employee" || audience === "dm";
      const employeeName = allowsPerson
        ? String(entry.employeeName ?? "").trim().slice(0, 180)
        : "";
      if (audience === "employee" && !employeeName && !storeName) return null;
      if (audience === "dm" && !storeName && !employeeName) return null;
      if (audience === "store" && !storeName) return null;

      const canonicalStoreKey =
        String(entry.canonicalStoreKey ?? "").trim() ||
        (storeName ? normalizeNetworkNpsRowIdentity(storeName).canonicalKey : "");

      const storeId =
        entry.storeId && UUID_PATTERN.test(entry.storeId) ? entry.storeId : null;
      const employeeId =
        allowsPerson &&
        entry.employeeId &&
        UUID_PATTERN.test(entry.employeeId)
          ? entry.employeeId
          : null;

      const rankPosition =
        typeof entry.rankPosition === "number" &&
        Number.isInteger(entry.rankPosition) &&
        entry.rankPosition >= 1
          ? entry.rankPosition
          : null;
      const rankLabel =
        String(entry.rankLabel ?? "").trim().slice(0, 60) ||
        (rankPosition !== null ? String(rankPosition) : "");

      const cells: Record<string, string> = {};
      for (const [k, v] of Object.entries(entry.cells ?? {})) {
        if (!allowedKeys.has(k)) continue;
        cells[k] = String(v ?? "").trim().slice(0, 120);
      }

      const primaryValue = (
        String(entry.primaryValue ?? "").trim() ||
        (primaryColKey ? cells[primaryColKey] ?? "" : "")
      ).slice(0, 80);

      const primaryNumeric =
        typeof entry.primaryNumeric === "number" &&
        Number.isFinite(entry.primaryNumeric)
          ? Math.round(entry.primaryNumeric * 10000) / 10000
          : null;

      const rewardText = String(entry.rewardText ?? "").trim().slice(0, 160);
      const isWinner =
        Boolean(entry.isWinner) ||
        Boolean(rewardText) ||
        (prizeCutoff !== null &&
          rankPosition !== null &&
          rankPosition <= prizeCutoff);

      return {
        rankPosition,
        rankLabel,
        storeName,
        canonicalStoreKey,
        storeId,
        employeeName,
        employeeId,
        primaryValue,
        primaryNumeric,
        cells,
        rewardText,
        isWinner,
        sortOrder: idx,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

async function replaceBoardEntries(
  supabase: Awaited<ReturnType<typeof createClient>>,
  boardId: string,
  entries: ReturnType<typeof sanitizeMotivationEntries>
): Promise<string | null> {
  const { error: delErr } = await supabase
    .from("rating_motivation_entries")
    .delete()
    .eq("board_id", boardId);
  if (delErr) return delErr.message;

  if (entries.length === 0) return null;

  const CHUNK_SIZE = 200;
  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const chunk = entries.slice(i, i + CHUNK_SIZE).map((e) => ({
      board_id: boardId,
      rank_position: e.rankPosition,
      rank_label: e.rankLabel,
      store_name: e.storeName,
      canonical_store_key: e.canonicalStoreKey,
      store_id: e.storeId,
      employee_name: e.employeeName,
      employee_id: e.employeeId,
      primary_value: e.primaryValue,
      primary_numeric: e.primaryNumeric,
      cells: e.cells as unknown as NonNullable<Json>,
      reward_text: e.rewardText,
      is_winner: e.isWinner,
      sort_order: e.sortOrder,
    }));
    const { error: insErr } = await supabase
      .from("rating_motivation_entries")
      .insert(chunk);
    if (insErr) return insErr.message;
  }
  return null;
}

/**
 * Пакетний імпорт 1 або кількох дощок додаткових мотивацій з Excel у поточний зріз (тільки admin).
 * Працює за принципом м'якого злиття: оновлює лише дошки з таким самим (програма + назва + аудиторія)
 * у цьому зрізі, не затираючи інші мотиваційні програми.
 */
export async function importNetworkMotivationBoardsAction(input: {
  periodMonth: string;
  snapshotDate: string;
  label: string;
  isMonthlySummary: boolean;
  replaceAllInSlice?: boolean;
  boards: MotivationBoardInput[];
  updatedAliases?: Record<string, string | null>;
}): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  const periodMonth = String(input.periodMonth ?? "").trim();
  const snapshotDate = String(input.snapshotDate ?? "").trim();
  if (
    !PERIOD_MONTH_PATTERN.test(periodMonth) ||
    !ISO_DATE_PATTERN.test(snapshotDate)
  ) {
    return { status: "error", message: "Некоректний місяць або дата зрізу." };
  }
  if (!Array.isArray(input.boards) || input.boards.length === 0) {
    return {
      status: "error",
      message: "Немає жодної таблиці мотивації для імпорту.",
    };
  }

  const label = String(input.label ?? "").trim().slice(0, 120) || `Зріз ${snapshotDate}`;
  const supabase = await createClient();
  const closedErr = await assertPeriodMonthOpen(supabase, periodMonth);
  if (closedErr) return closedErr;

  // Опціональне збереження нових аліасів магазинів
  if (input.updatedAliases && Object.keys(input.updatedAliases).length > 0) {
    const { data: settingsRow } = await supabase
      .from("app_page_settings")
      .select("settings")
      .eq("page_key", "store_ratings")
      .maybeSingle();
    const currentSettings = parseStoreRatingsSettings(settingsRow?.settings);
    const nextAliases = { ...currentSettings.storeReportAliases };
    for (const [key, val] of Object.entries(input.updatedAliases)) {
      const cleanKey = key.trim();
      if (!cleanKey) continue;
      if (val && UUID_PATTERN.test(val)) {
        nextAliases[cleanKey] = val;
      } else if (val === null) {
        delete nextAliases[cleanKey];
      }
    }
    await supabase.from("app_page_settings").upsert(
      {
        page_key: "store_ratings",
        settings: serializeStoreRatingsSettings({
          ...currentSettings,
          storeReportAliases: nextAliases,
        }),
        updated_by: admin.id,
      },
      { onConflict: "page_key" }
    );
  }

  if (input.replaceAllInSlice) {
    const { error: clearErr } = await supabase
      .from("rating_motivation_boards")
      .delete()
      .eq("period_month", periodMonth)
      .eq("snapshot_date", snapshotDate);
    if (clearErr) {
      return {
        status: "error",
        message: `Не вдалося очистити попередні мотивації зрізу: ${clearErr.message}`,
      };
    }
  }

  const { data: existingBoards } = await supabase
    .from("rating_motivation_boards")
    .select("id, program_name, title, audience, sort_order")
    .eq("period_month", periodMonth)
    .eq("snapshot_date", snapshotDate);

  const existingByKey = new Map<string, { id: string; sort_order: number }>();
  let maxSortOrder = -1;
  for (const b of existingBoards ?? []) {
    const k = `${b.program_name.trim().toLowerCase()}::${b.title.trim().toLowerCase()}::${b.audience}`;
    existingByKey.set(k, { id: b.id, sort_order: b.sort_order });
    if (b.sort_order > maxSortOrder) maxSortOrder = b.sort_order;
  }

  let savedBoardsCount = 0;
  let savedEntriesCount = 0;

  for (const rawBoard of input.boards) {
    const programName = String(rawBoard.programName ?? "").trim().slice(0, 140);
    const title = String(rawBoard.title ?? "").trim().slice(0, 140);
    const audience: MotivationAudience = MOTIVATION_AUDIENCES.includes(
      rawBoard.audience
    )
      ? rawBoard.audience
      : "employee";

    if (!programName || !title) continue;

    const columns = sanitizeMotivationColumns(rawBoard.columns ?? []);
    const prizePlacesCount =
      typeof rawBoard.prizePlacesCount === "number" &&
      Number.isInteger(rawBoard.prizePlacesCount) &&
      rawBoard.prizePlacesCount > 0
        ? rawBoard.prizePlacesCount
        : null;

    const sanitizedEntries = sanitizeMotivationEntries(
      rawBoard.entries ?? [],
      audience,
      columns,
      prizePlacesCount
    );

    const prizeStats = computeMotivationBoardPrizeStats(
      sanitizedEntries,
      prizePlacesCount
    );

    const visibleToEmployees = rawBoard.visibleToEmployees !== false;

    const lookupKey = `${programName.toLowerCase()}::${title.toLowerCase()}::${audience}`;
    const existing = existingByKey.get(lookupKey);

    let boardId: string;
    if (existing) {
      const { error: updErr } = await supabase
        .from("rating_motivation_boards")
        .update({
          label,
          is_monthly_summary: Boolean(input.isMonthlySummary),
          program_name: programName,
          title,
          audience,
          visible_to_employees: visibleToEmployees,
          columns: columns as unknown as NonNullable<Json>,
          prize_places_count: prizePlacesCount,
          prize_cutoff_value: prizeStats.prizeCutoffValue,
          prize_cutoff_numeric: prizeStats.prizeCutoffNumeric,
          prize_reward_summary: prizeStats.prizeRewardSummary,
          total_participants: prizeStats.totalParticipants,
          source_file_name: String(rawBoard.sourceFileName ?? "").trim().slice(0, 200),
          notes: String(rawBoard.notes ?? "").trim().slice(0, 1000),
          updated_by: admin.id,
        })
        .eq("id", existing.id);

      if (updErr) {
        return {
          status: "error",
          message: `Помилка оновлення таблиці «${title}»: ${updErr.message}`,
        };
      }
      boardId = existing.id;
    } else {
      maxSortOrder += 1;
      const { data: inserted, error: insErr } = await supabase
        .from("rating_motivation_boards")
        .insert({
          period_month: periodMonth,
          snapshot_date: snapshotDate,
          label,
          is_monthly_summary: Boolean(input.isMonthlySummary),
          program_name: programName,
          title,
          audience,
          visible_to_employees: visibleToEmployees,
          columns: columns as unknown as NonNullable<Json>,
          prize_places_count: prizePlacesCount,
          prize_cutoff_value: prizeStats.prizeCutoffValue,
          prize_cutoff_numeric: prizeStats.prizeCutoffNumeric,
          prize_reward_summary: prizeStats.prizeRewardSummary,
          total_participants: prizeStats.totalParticipants,
          source_file_name: String(rawBoard.sourceFileName ?? "").trim().slice(0, 200),
          notes: String(rawBoard.notes ?? "").trim().slice(0, 1000),
          sort_order: maxSortOrder,
          created_by: admin.id,
          updated_by: admin.id,
        })
        .select("id")
        .single();

      if (insErr || !inserted) {
        return {
          status: "error",
          message: `Помилка створення таблиці «${title}»: ${insErr?.message ?? "невідома помилка"}`,
        };
      }
      boardId = inserted.id;
      existingByKey.set(lookupKey, { id: boardId, sort_order: maxSortOrder });
    }

    const entriesErr = await replaceBoardEntries(supabase, boardId, sanitizedEntries);
    if (entriesErr) {
      return {
        status: "error",
        message: `Помилка збереження рядків «${title}»: ${entriesErr}`,
      };
    }

    savedBoardsCount += 1;
    savedEntriesCount += sanitizedEntries.length;
  }

  if (savedBoardsCount === 0) {
    return {
      status: "error",
      message: "Не знайдено коректних таблиць мотивацій для збереження.",
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Імпортовано таблиць мотивацій: ${savedBoardsCount} (усього рядків: ${savedEntriesCount}).`,
  };
}

/**
 * Створює або оновлює дошку мережевої мотивації вручну (тільки admin).
 */
export async function saveManualMotivationBoardAction(input: {
  periodMonth: string;
  snapshotDate: string;
  label: string;
  isMonthlySummary: boolean;
  board: MotivationBoardInput;
}): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  const periodMonth = String(input.periodMonth ?? "").trim();
  const snapshotDate = String(input.snapshotDate ?? "").trim();
  if (
    !PERIOD_MONTH_PATTERN.test(periodMonth) ||
    !ISO_DATE_PATTERN.test(snapshotDate)
  ) {
    return { status: "error", message: "Некоректний місяць або дата зрізу." };
  }

  const supabase = await createClient();
  const closedErr = await assertPeriodMonthOpen(supabase, periodMonth);
  if (closedErr) return closedErr;

  const programName = String(input.board.programName ?? "").trim().slice(0, 140);
  const title = String(input.board.title ?? "").trim().slice(0, 140);
  if (!programName || !title) {
    return {
      status: "error",
      message: "Вкажіть назву програми та назву таблиці мотивації.",
    };
  }

  const audience: MotivationAudience = MOTIVATION_AUDIENCES.includes(
    input.board.audience
  )
    ? input.board.audience
    : "employee";

  const columns = sanitizeMotivationColumns(input.board.columns ?? []);
  if (columns.length === 0) {
    return {
      status: "error",
      message: "Додайте хоча б одну колонку показника.",
    };
  }

  const prizePlacesCount =
    typeof input.board.prizePlacesCount === "number" &&
    Number.isInteger(input.board.prizePlacesCount) &&
    input.board.prizePlacesCount > 0
      ? input.board.prizePlacesCount
      : null;

  const sanitizedEntries = sanitizeMotivationEntries(
    input.board.entries ?? [],
    audience,
    columns,
    prizePlacesCount
  );

  const prizeStats = computeMotivationBoardPrizeStats(
    sanitizedEntries,
    prizePlacesCount
  );

  const visibleToEmployees = input.board.visibleToEmployees !== false;
  const label = String(input.label ?? "").trim().slice(0, 120) || `Зріз ${snapshotDate}`;
  const notes = String(input.board.notes ?? "").trim().slice(0, 1000);

  let boardId: string;
  if (input.board.boardId && UUID_PATTERN.test(input.board.boardId)) {
    const { data: existing, error: fetchErr } = await supabase
      .from("rating_motivation_boards")
      .select("id, period_month")
      .eq("id", input.board.boardId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return { status: "error", message: "Таблицю мотивації не знайдено." };
    }
    const existingClosedErr = await assertPeriodMonthOpen(
      supabase,
      existing.period_month
    );
    if (existingClosedErr) return existingClosedErr;

    const { error: updErr } = await supabase
      .from("rating_motivation_boards")
      .update({
        program_name: programName,
        title,
        audience,
        visible_to_employees: visibleToEmployees,
        columns: columns as unknown as NonNullable<Json>,
        prize_places_count: prizePlacesCount,
        prize_cutoff_value: prizeStats.prizeCutoffValue,
        prize_cutoff_numeric: prizeStats.prizeCutoffNumeric,
        prize_reward_summary: prizeStats.prizeRewardSummary,
        total_participants: prizeStats.totalParticipants,
        notes,
        updated_by: admin.id,
      })
      .eq("id", existing.id);

    if (updErr) {
      if (updErr.code === "23505") {
        return {
          status: "error",
          message:
            "У цьому зрізі вже є таблиця мотивації з такою самою програмою, назвою та аудиторією.",
        };
      }
      return {
        status: "error",
        message: `Не вдалося оновити таблицю мотивації: ${updErr.message}`,
      };
    }
    boardId = existing.id;
  } else {
    const { data: lastBoard } = await supabase
      .from("rating_motivation_boards")
      .select("sort_order")
      .eq("period_month", periodMonth)
      .eq("snapshot_date", snapshotDate)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextSortOrder = (lastBoard?.sort_order ?? -1) + 1;

    const { data: inserted, error: insErr } = await supabase
      .from("rating_motivation_boards")
      .insert({
        period_month: periodMonth,
        snapshot_date: snapshotDate,
        label,
        is_monthly_summary: Boolean(input.isMonthlySummary),
        program_name: programName,
        title,
        audience,
        visible_to_employees: visibleToEmployees,
        columns: columns as unknown as NonNullable<Json>,
        prize_places_count: prizePlacesCount,
        prize_cutoff_value: prizeStats.prizeCutoffValue,
        prize_cutoff_numeric: prizeStats.prizeCutoffNumeric,
        prize_reward_summary: prizeStats.prizeRewardSummary,
        total_participants: prizeStats.totalParticipants,
        source_file_name: "",
        notes,
        sort_order: nextSortOrder,
        created_by: admin.id,
        updated_by: admin.id,
      })
      .select("id")
      .single();

    if (insErr || !inserted) {
      if (insErr?.code === "23505") {
        return {
          status: "error",
          message:
            "У цьому зрізі вже існує таблиця мотивації з такою назвою та аудиторією.",
        };
      }
      return {
        status: "error",
        message: `Не вдалося створити таблицю мотивації: ${insErr?.message ?? "невідома помилка"}`,
      };
    }
    boardId = inserted.id;
  }

  const entriesErr = await replaceBoardEntries(supabase, boardId, sanitizedEntries);
  if (entriesErr) {
    return {
      status: "error",
      message: `Не вдалося зберегти рядки мотивації: ${entriesErr}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: input.board.boardId
      ? `Таблицю «${programName} — ${title}» оновлено (рядків: ${sanitizedEntries.length}).`
      : `Таблицю «${programName} — ${title}» створено (рядків: ${sanitizedEntries.length}).`,
    createdId: boardId,
  };
}

export async function deleteMotivationBoardAction(
  boardId: string
): Promise<RatingsActionState> {
  await requireAdmin();
  if (!UUID_PATTERN.test(boardId)) {
    return { status: "error", message: "Некоректний ідентифікатор таблиці." };
  }

  const supabase = await createClient();
  const { data: board, error: fetchErr } = await supabase
    .from("rating_motivation_boards")
    .select("id, period_month, program_name, title")
    .eq("id", boardId)
    .maybeSingle();

  if (fetchErr || !board) {
    return { status: "error", message: "Таблицю мотивації не знайдено." };
  }

  const closedErr = await assertPeriodMonthOpen(supabase, board.period_month);
  if (closedErr) return closedErr;

  const { error: delErr } = await supabase
    .from("rating_motivation_boards")
    .delete()
    .eq("id", board.id);

  if (delErr) {
    return {
      status: "error",
      message: `Не вдалося видалити таблицю мотивації: ${delErr.message}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Таблицю «${board.program_name} — ${board.title}» видалено.`,
  };
}

/* ============================================================================
 * 11. Конструктор програм мотивацій (мережеві / магазинні + самовнесення продажів)
 * ============================================================================ */

export interface MotivationProgramPayload {
  id?: string;
  scope: MotivationProgramScope;
  storeId?: string | null;
  periodMonth: string;
  startsAt?: string | null;
  endsAt?: string | null;
  title: string;
  description?: string;
  mechanicType: MotivationMechanicType;
  participantTiers: SalaryTier[];
  taxMode: MotivationTaxMode;
  allowEmployeeSelfEntry?: boolean;
  config: MotivationProgramConfig;
  isActive?: boolean;
}

export async function saveMotivationProgramAction(
  payload: MotivationProgramPayload
): Promise<RatingsActionState> {
  const user = await requireActiveUser();
  if (user.role !== "admin" && user.role !== "store") {
    return {
      status: "error",
      message: "Створювати або змінювати мотивації можуть лише адмін і магазин.",
    };
  }

  const periodMonth = String(payload.periodMonth ?? "").trim();
  if (!PERIOD_MONTH_PATTERN.test(periodMonth)) {
    return { status: "error", message: "Некоректний формат звітного місяця." };
  }

  const title = String(payload.title ?? "").trim().slice(0, 180);
  if (!title) {
    return { status: "error", message: "Вкажіть назву мотивації." };
  }

  const description = String(payload.description ?? "").trim().slice(0, 1200);
  const mechanicType: MotivationMechanicType = MOTIVATION_MECHANIC_TYPES.includes(
    payload.mechanicType
  )
    ? payload.mechanicType
    : "per_unit";

  const taxMode: MotivationTaxMode = MOTIVATION_TAX_MODES.includes(
    payload.taxMode
  )
    ? payload.taxMode
    : "net";

  const rawTiers = Array.isArray(payload.participantTiers)
    ? payload.participantTiers
    : [];
  const participantTiers = Array.from(
    new Set(rawTiers.filter((t): t is SalaryTier => SALARY_TIERS.includes(t)))
  );
  if (participantTiers.length === 0) {
    return {
      status: "error",
      message: "Оберіть хоча б одну категорію учасників (ДМ, СПК або ПК).",
    };
  }

  let scope: MotivationProgramScope = MOTIVATION_PROGRAM_SCOPES.includes(
    payload.scope
  )
    ? payload.scope
    : "network";
  let storeId: string | null =
    payload.storeId && UUID_PATTERN.test(payload.storeId)
      ? payload.storeId
      : null;

  if (user.role === "store") {
    // Директор магазину завжди створює внутрішню мотивацію виключно свого магазину
    scope = "store";
    storeId = user.id;
  } else if (scope === "network") {
    storeId = null;
  } else if (!storeId) {
    return {
      status: "error",
      message: "Оберіть конкретний магазин для внутрішньої мотивації.",
    };
  }

  const startsAt =
    payload.startsAt && ISO_DATE_PATTERN.test(payload.startsAt.trim())
      ? payload.startsAt.trim()
      : null;
  const endsAt =
    payload.endsAt && ISO_DATE_PATTERN.test(payload.endsAt.trim())
      ? payload.endsAt.trim()
      : null;
  if (startsAt && endsAt && endsAt < startsAt) {
    return {
      status: "error",
      message: "Дата завершення мотивації не може бути раніше дати початку.",
    };
  }

  const parsedConfig = parseMotivationProgramConfig(mechanicType, payload.config);

  if (mechanicType === "per_unit") {
    const cfg = parsedConfig as MotivationPerUnitConfig;
    if (cfg.items.length === 0) {
      return {
        status: "error",
        message: "Додайте хоча б одну модель/позицію із сумою премії.",
      };
    }
  } else if (mechanicType === "sales_target") {
    const cfg = parsedConfig as MotivationSalesTargetConfig;
    if (!cfg.itemName) {
      return {
        status: "error",
        message: "Вкажіть назву товару, сервісу або категорії для цілі.",
      };
    }
  }

  const supabase = await createClient();
  const closedErr = await assertPeriodMonthOpen(supabase, periodMonth);
  if (closedErr) return closedErr;

  const allowSelfEntry = payload.allowEmployeeSelfEntry !== false;
  const isActive = payload.isActive !== false;

  if (payload.id && UUID_PATTERN.test(payload.id)) {
    const { data: existing, error: fetchErr } = await supabase
      .from("rating_motivation_programs")
      .select("id, scope, store_id, period_month")
      .eq("id", payload.id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return { status: "error", message: "Мотивацію не знайдено." };
    }
    if (
      user.role === "store" &&
      (existing.scope !== "store" || existing.store_id !== user.id)
    ) {
      return {
        status: "error",
        message: "Ви можете редагувати лише внутрішні мотивації свого магазину.",
      };
    }
    const existingClosedErr = await assertPeriodMonthOpen(
      supabase,
      existing.period_month
    );
    if (existingClosedErr) return existingClosedErr;

    const { error: updErr } = await supabase
      .from("rating_motivation_programs")
      .update({
        scope,
        store_id: storeId,
        period_month: periodMonth,
        starts_at: startsAt,
        ends_at: endsAt,
        title,
        description,
        mechanic_type: mechanicType,
        participant_tiers: participantTiers,
        tax_mode: taxMode,
        allow_employee_self_entry: allowSelfEntry,
        config: parsedConfig as unknown as NonNullable<Json>,
        is_active: isActive,
        updated_by: user.id,
      })
      .eq("id", existing.id);

    if (updErr) {
      return {
        status: "error",
        message: `Не вдалося оновити мотивацію: ${updErr.message}`,
      };
    }

    revalidateRatingsPath();
    return {
      status: "success",
      message: `Мотивацію «${title}» оновлено.`,
      createdId: existing.id,
    };
  }

  const { data: lastRow } = await supabase
    .from("rating_motivation_programs")
    .select("sort_order")
    .eq("period_month", periodMonth)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextSortOrder = (lastRow?.sort_order ?? -1) + 1;

  const { data: inserted, error: insErr } = await supabase
    .from("rating_motivation_programs")
    .insert({
      scope,
      store_id: storeId,
      period_month: periodMonth,
      starts_at: startsAt,
      ends_at: endsAt,
      title,
      description,
      mechanic_type: mechanicType,
      participant_tiers: participantTiers,
      tax_mode: taxMode,
      allow_employee_self_entry: allowSelfEntry,
      config: parsedConfig as unknown as NonNullable<Json>,
      is_active: isActive,
      sort_order: nextSortOrder,
      created_by: user.id,
      updated_by: user.id,
    })
    .select("id")
    .single();

  if (insErr || !inserted) {
    return {
      status: "error",
      message: `Не вдалося створити мотивацію: ${insErr?.message ?? "невідома помилка"}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Мотивацію «${title}» створено.`,
    createdId: inserted.id,
  };
}

export async function deleteMotivationProgramAction(
  programId: string
): Promise<RatingsActionState> {
  const user = await requireActiveUser();
  if (user.role !== "admin" && user.role !== "store") {
    return { status: "error", message: "Недостатньо прав для видалення." };
  }
  if (!UUID_PATTERN.test(programId)) {
    return { status: "error", message: "Некоректний ідентифікатор мотивації." };
  }

  const supabase = await createClient();
  const { data: existing, error: fetchErr } = await supabase
    .from("rating_motivation_programs")
    .select("id, title, scope, store_id, period_month")
    .eq("id", programId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { status: "error", message: "Мотивацію не знайдено." };
  }
  if (
    user.role === "store" &&
    (existing.scope !== "store" || existing.store_id !== user.id)
  ) {
    return {
      status: "error",
      message: "Ви можете видаляти лише внутрішні мотивації свого магазину.",
    };
  }

  const closedErr = await assertPeriodMonthOpen(supabase, existing.period_month);
  if (closedErr) return closedErr;

  const { error: delErr } = await supabase
    .from("rating_motivation_programs")
    .delete()
    .eq("id", existing.id);

  if (delErr) {
    return {
      status: "error",
      message: `Не вдалося видалити мотивацію: ${delErr.message}`,
    };
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Мотивацію «${existing.title}» видалено.`,
  };
}

export interface SaveMotivationLogItemInput {
  itemKey: string;
  quantity: number;
  note?: string;
}

/**
 * Зберігає продані штуки / значення по програмі конструктора для одного учасника.
 * Дозволено:
 * - `admin` — для будь-якого магазину/учасника;
 * - `store` — для свого магазину та своїх працівників;
 * - `employee` — виключно для САМОГО СЕБЕ (`employeeId === user.id`), якщо програма активна й дозволяє самовнесення.
 */
export async function saveMotivationProgramLogsAction(input: {
  programId: string;
  storeId: string;
  employeeId: string | null;
  items: SaveMotivationLogItemInput[];
}): Promise<RatingsActionState> {
  const user = await requireActiveUser();

  if (!UUID_PATTERN.test(input.programId) || !UUID_PATTERN.test(input.storeId)) {
    return { status: "error", message: "Некоректні параметри запису." };
  }

  const targetEmployeeId =
    input.employeeId && UUID_PATTERN.test(input.employeeId)
      ? input.employeeId
      : null;

  if (user.role === "store") {
    if (input.storeId !== user.id) {
      return {
        status: "error",
        message: "Можна вносити дані лише по своєму магазину.",
      };
    }
  } else if (user.role === "employee") {
    const ownStoreId = user.employee?.storeId ?? null;
    if (
      !ownStoreId ||
      input.storeId !== ownStoreId ||
      targetEmployeeId !== user.id
    ) {
      return {
        status: "error",
        message: "Працівник може вносити лише власні продажі.",
      };
    }
  }

  const supabase = await createClient();
  const { data: program, error: progErr } = await supabase
    .from("rating_motivation_programs")
    .select(
      "id, title, scope, store_id, period_month, is_active, allow_employee_self_entry"
    )
    .eq("id", input.programId)
    .maybeSingle();

  if (progErr || !program) {
    return { status: "error", message: "Мотивацію не знайдено." };
  }

  const closedErr = await assertPeriodMonthOpen(supabase, program.period_month);
  if (closedErr) return closedErr;

  if (program.scope === "store" && program.store_id !== input.storeId) {
    return {
      status: "error",
      message: "Ця мотивація належить іншому магазину.",
    };
  }

  if (
    user.role === "employee" &&
    (!program.is_active || !program.allow_employee_self_entry)
  ) {
    return {
      status: "error",
      message: "Самовнесення для цієї мотивації вимкнено.",
    };
  }

  // Читаємо існуючі логи цього учасника у програмі
  let existingQuery = supabase
    .from("rating_motivation_program_logs")
    .select("id, item_key")
    .eq("program_id", program.id)
    .eq("store_id", input.storeId);

  if (targetEmployeeId) {
    existingQuery = existingQuery.eq("employee_id", targetEmployeeId);
  } else {
    existingQuery = existingQuery.is("employee_id", null);
  }

  const { data: existingRows, error: exErr } = await existingQuery;
  if (exErr) {
    return {
      status: "error",
      message: `Не вдалося завантажити попередні записи: ${exErr.message}`,
    };
  }

  const existingByItemKey = new Map(
    (existingRows ?? []).map((r) => [r.item_key, r.id])
  );

  const idsToDelete: string[] = [];
  const toInsert: Array<{
    program_id: string;
    store_id: string;
    employee_id: string | null;
    item_key: string;
    quantity: number;
    note: string;
    updated_by: string;
  }> = [];
  const toUpdate: Array<{ id: string; quantity: number; note: string }> = [];

  for (const rawItem of input.items ?? []) {
    const itemKey = String(rawItem.itemKey ?? "").trim().slice(0, 120);
    if (!itemKey) continue;
    const rawQty = Number(rawItem.quantity);
    const quantity =
      Number.isFinite(rawQty) && rawQty > 0
        ? Math.round(rawQty * 100) / 100
        : 0;
    const note = String(rawItem.note ?? "").trim().slice(0, 300);

    const existingId = existingByItemKey.get(itemKey);
    if (quantity <= 0) {
      if (existingId) idsToDelete.push(existingId);
    } else if (existingId) {
      toUpdate.push({ id: existingId, quantity, note });
    } else {
      toInsert.push({
        program_id: program.id,
        store_id: input.storeId,
        employee_id: targetEmployeeId,
        item_key: itemKey,
        quantity,
        note,
        updated_by: user.id,
      });
    }
  }

  if (idsToDelete.length > 0) {
    const { error: delErr } = await supabase
      .from("rating_motivation_program_logs")
      .delete()
      .in("id", idsToDelete);
    if (delErr) {
      return {
        status: "error",
        message: `Помилка очищення нульових рядків: ${delErr.message}`,
      };
    }
  }

  if (toInsert.length > 0) {
    const { error: insErr } = await supabase
      .from("rating_motivation_program_logs")
      .insert(toInsert);
    if (insErr) {
      return {
        status: "error",
        message: `Помилка збереження продажів: ${insErr.message}`,
      };
    }
  }

  if (toUpdate.length > 0) {
    const results = await Promise.all(
      toUpdate.map((r) =>
        supabase
          .from("rating_motivation_program_logs")
          .update({
            quantity: r.quantity,
            note: r.note,
            updated_by: user.id,
          })
          .eq("id", r.id)
      )
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      return {
        status: "error",
        message: `Помилка оновлення продажів: ${failed.error.message}`,
      };
    }
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message: `Дані по мотивації «${program.title}» збережено.`,
  };
}

/**
 * Повністю видаляє обрані місяці з історії рейтингів (тільки `admin`):
 * зрізи KPI/NPS/фактів, мережевий NPS, дошки та програми мотивацій, плани, частки,
 * розподіл по працівниках і згадку про місяць у `closedMonths`.
 */
export async function deleteHistoryMonthsAction(input: {
  months: string[];
}): Promise<RatingsActionState> {
  const admin = await requireAdmin();

  const cleanMonths = Array.from(
    new Set(
      (input.months ?? [])
        .map((m) => String(m ?? "").trim())
        .filter((m) => PERIOD_MONTH_PATTERN.test(m))
    )
  ).sort((a, b) => a.localeCompare(b));

  if (cleanMonths.length === 0) {
    return {
      status: "error",
      message: "Не обрано жодного коректного місяця для видалення.",
    };
  }

  const supabase = await createClient();

  const results = await Promise.all([
    supabase
      .from("rating_snapshots")
      .delete()
      .in("period_month", cleanMonths),
    supabase
      .from("rating_network_nps_entries")
      .delete()
      .in("period_month", cleanMonths),
    supabase
      .from("rating_motivation_boards")
      .delete()
      .in("period_month", cleanMonths),
    supabase
      .from("rating_motivation_programs")
      .delete()
      .in("period_month", cleanMonths),
    supabase
      .from("rating_store_plans")
      .delete()
      .in("period_month", cleanMonths),
    supabase
      .from("rating_employee_plan_allocations")
      .delete()
      .in("period_month", cleanMonths),
    supabase
      .from("rating_monthly_plan_shares")
      .delete()
      .in("period_month", cleanMonths),
  ]);

  const failed = results.find((r) => r.error);
  if (failed?.error) {
    return {
      status: "error",
      message: `Не вдалося очистити дані історії: ${failed.error.message}`,
    };
  }

  // Прибираємо видалені місяці з `closedMonths`
  const { data: settingsRow } = await supabase
    .from("app_page_settings")
    .select("settings")
    .eq("page_key", "store_ratings")
    .maybeSingle();

  const currentSettings = parseStoreRatingsSettings(settingsRow?.settings);
  const removedSet = new Set(cleanMonths);
  const nextClosedMonths = currentSettings.closedMonths.filter(
    (m) => !removedSet.has(m)
  );

  if (nextClosedMonths.length !== currentSettings.closedMonths.length) {
    const { error: settingsErr } = await supabase
      .from("app_page_settings")
      .upsert(
        {
          page_key: "store_ratings",
          settings: serializeStoreRatingsSettings({
            ...currentSettings,
            closedMonths: nextClosedMonths,
          }),
          updated_by: admin.id,
        },
        { onConflict: "page_key" }
      );
    if (settingsErr) {
      return {
        status: "error",
        message: `Дані видалено, але не вдалося оновити список закритих місяців: ${settingsErr.message}`,
      };
    }
  }

  revalidateRatingsPath();
  return {
    status: "success",
    message:
      cleanMonths.length === 1
        ? `Місяць «${formatPeriodMonthUk(cleanMonths[0])}» повністю видалено з історії.`
        : `Очищено місяців в історії: ${cleanMonths.length}.`,
  };
}
