import {
  PROMO_STATUS_LABELS,
  RATING_MOTIVATION_STATUS_LABELS,
  USER_ROLE_LABELS,
  extractPhoneDigits,
  formatPercent,
  formatPeriodMonthUk,
  formatPromoPeriod,
  formatUahGrn,
  getInstructionFileFormatLabel,
  getKyivTodayIsoDate,
  getPromoStatus,
  type GlobalSearchResultItem,
  type NavigationCustomization,
  type RatingMotivationStatus,
  type UserProfile,
} from "@ses-helper/shared";
import { getResolvedNavTitle, isNavEntryHidden } from "@/config/navigation";
import { getNavigationCustomization } from "@/lib/navigation/server";
import {
  PROFILE_WITH_DETAILS_SELECT,
  mapProfileRow,
  type ProfileWithDetailsRow,
} from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

interface SearchContext {
  supabase: Awaited<ReturnType<typeof createClient>>;
  user: UserProfile;
  customization: NavigationCustomization;
  rawQuery: string;
  tokens: string[];
  queryDigits: string;
  isAdmin: boolean;
}

interface ScoredSearchItem {
  score: number;
  item: GlobalSearchResultItem;
}

type SearchProviderFn = (ctx: SearchContext) => Promise<GlobalSearchResultItem[]>;

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

function stripMarkdown(raw: string): string {
  return raw
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^#{1,3}\s+/gm, "")
    .replace(/^[-•*]\s+/gm, "• ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesAllTokens(haystack: string, tokens: string[]): boolean {
  const lowered = haystack.toLowerCase();
  return tokens.every((token) => lowered.includes(token));
}

function scoreMatch(
  primary: string,
  secondary: string,
  tokens: string[],
  exactCode?: string
): number {
  const normalizedPrimary = primary.toLowerCase();
  const normalizedSecondary = secondary.toLowerCase();
  const fullQuery = tokens.join(" ");

  let score = 0;

  if (exactCode) {
    const codeLower = exactCode.toLowerCase();
    if (codeLower === fullQuery) score += 200;
    else if (codeLower.startsWith(fullQuery)) score += 140;
    else if (tokens.some((t) => codeLower.includes(t))) score += 90;
  }

  if (normalizedPrimary === fullQuery) {
    score += 160;
  } else if (normalizedPrimary.startsWith(fullQuery)) {
    score += 120;
  } else if (normalizedPrimary.includes(fullQuery)) {
    score += 95;
  }

  for (const token of tokens) {
    if (normalizedPrimary.includes(token)) {
      score += 30;
    } else if (normalizedSecondary.includes(token)) {
      score += 10;
    }
  }

  return score;
}

function extractSnippet(
  rawText: string,
  tokens: string[],
  maxLength = 115
): string | undefined {
  const clean = stripMarkdown(rawText);
  if (!clean) {
    return undefined;
  }

  const lower = clean.toLowerCase();
  let matchIndex = -1;
  for (const token of tokens) {
    const idx = lower.indexOf(token);
    if (idx !== -1 && (matchIndex === -1 || idx < matchIndex)) {
      matchIndex = idx;
    }
  }

  if (clean.length <= maxLength) {
    return clean;
  }

  if (matchIndex === -1 || matchIndex < 36) {
    return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
  }

  const start = Math.max(0, matchIndex - 32);
  const end = Math.min(clean.length, start + maxLength);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < clean.length ? "…" : "";
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

function sortAndLimit(
  scored: ScoredSearchItem[],
  limit: number
): GlobalSearchResultItem[] {
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

/* ============================================================================
 * Провайдер 1: Гарантійний захист SES
 * ============================================================================ */
async function searchWarrantyProtections(
  ctx: SearchContext
): Promise<GlobalSearchResultItem[]> {
  if (
    !ctx.isAdmin &&
    isNavEntryHidden("warranty-protection", ctx.customization)
  ) {
    return [];
  }

  const { data: rows } = await ctx.supabase
    .from("warranty_protections")
    .select("id, name, pricing_type, percent, description, term, claims_limit, is_active")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (!rows || rows.length === 0) {
    return [];
  }

  const groupLabel = getResolvedNavTitle(
    "warranty-protection",
    ctx.customization,
    "Гарантійний захист SES"
  );
  const sectionHidden = isNavEntryHidden(
    "warranty-protection",
    ctx.customization
  );

  const scored: ScoredSearchItem[] = [];

  for (const row of rows) {
    const isPriceList = row.pricing_type === "price_list";
    const metaLabel = isPriceList
      ? "За прайсом"
      : row.percent !== null
        ? formatPercent(Number(row.percent))
        : undefined;

    const secondaryParts = [
      row.description,
      row.term ?? "",
      row.claims_limit ?? "",
      metaLabel ?? "",
      isPriceList ? "прайс-лист прайс по моделях" : "",
    ].join(" ");

    const haystack = `${groupLabel} ${row.name} ${secondaryParts}`;
    if (!matchesAllTokens(haystack, ctx.tokens)) {
      continue;
    }

    const subtitle =
      extractSnippet(row.description, ctx.tokens) ??
      [row.term, row.claims_limit].filter(Boolean).join(" · ") ??
      undefined;

    scored.push({
      score: scoreMatch(row.name, secondaryParts, ctx.tokens),
      item: {
        id: `warranty-${row.id}`,
        category: "warranty",
        groupLabel,
        title: row.name,
        subtitle,
        meta: metaLabel,
        href: `/services/warranty?item=${encodeURIComponent(row.id)}`,
        isHidden: sectionHidden || !row.is_active,
      },
    });
  }

  return sortAndLimit(scored, 6);
}

/* ============================================================================
 * Провайдер 2: Прайс-листи по моделях (Excel-таблиці всередині гарантій)
 * ============================================================================ */
async function searchWarrantyPriceLists(
  ctx: SearchContext
): Promise<GlobalSearchResultItem[]> {
  if (
    !ctx.isAdmin &&
    isNavEntryHidden("warranty-protection", ctx.customization)
  ) {
    return [];
  }

  let query = ctx.supabase
    .from("warranty_price_list_rows")
    .select(
      "id, warranty_id, cells, search_text, warranty:warranty_protections(id, name, is_active)"
    );

  for (const token of ctx.tokens.slice(0, 5)) {
    query = query.ilike("search_text", `%${escapeIlikePattern(token)}%`);
  }

  const { data: rows } = await query
    .order("row_index", { ascending: true })
    .limit(8);

  if (!rows || rows.length === 0) {
    return [];
  }

  const sectionHidden = isNavEntryHidden(
    "warranty-protection",
    ctx.customization
  );

  const warrantyLabel = getResolvedNavTitle(
    "warranty-protection",
    ctx.customization,
    "Гарантійний захист SES"
  );

  type PriceListSearchRow = {
    id: string;
    warranty_id: string;
    cells: unknown;
    search_text: string;
    warranty:
      | { id: string; name: string; is_active: boolean }
      | Array<{ id: string; name: string; is_active: boolean }>
      | null;
  };

  const results: GlobalSearchResultItem[] = [];

  for (const rawRow of rows as unknown as PriceListSearchRow[]) {
    const warranty = Array.isArray(rawRow.warranty)
      ? rawRow.warranty[0]
      : rawRow.warranty;
    if (!warranty) continue;

    const cells = Array.isArray(rawRow.cells)
      ? rawRow.cells.map((cell) => String(cell ?? "").trim()).filter(Boolean)
      : [];

    const title = cells[0] || rawRow.search_text.slice(0, 80);
    const meta = cells.length > 1 ? cells[cells.length - 1] : undefined;
    const middleCells =
      cells.length > 2 ? cells.slice(1, -1).join(" · ") : undefined;
    const subtitle = middleCells
      ? `${warranty.name} · ${middleCells}`
      : warranty.name;

    results.push({
      id: `warranty-pl-${rawRow.id}`,
      category: "warranty_price_list",
      groupLabel: `${warrantyLabel} · Прайс-лист`,
      title,
      subtitle,
      meta,
      href: `/services/warranty/${encodeURIComponent(rawRow.warranty_id)}/price-list?q=${encodeURIComponent(ctx.rawQuery)}`,
      isHidden: sectionHidden || !warranty.is_active,
    });
  }

  return results;
}

/* ============================================================================
 * Провайдер 3: Налаштування смартфонів (пакети та роботи + інструкції)
 * ============================================================================ */
async function searchSmartphoneSetup(
  ctx: SearchContext
): Promise<GlobalSearchResultItem[]> {
  if (
    !ctx.isAdmin &&
    isNavEntryHidden("smartphone-setup", ctx.customization)
  ) {
    return [];
  }

  const [{ data: packages }, { data: tasks }] = await Promise.all([
    ctx.supabase
      .from("setup_packages")
      .select("id, name, price_label, is_active")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    ctx.supabase
      .from("setup_tasks")
      .select("id, title, instructions, is_active")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const groupLabel = getResolvedNavTitle(
    "smartphone-setup",
    ctx.customization,
    "Налаштування смартфонів"
  );
  const sectionHidden = isNavEntryHidden("smartphone-setup", ctx.customization);

  const scored: ScoredSearchItem[] = [];

  for (const pkg of packages ?? []) {
    const haystack = `${groupLabel} пакет ${pkg.name} ${pkg.price_label}`;
    if (!matchesAllTokens(haystack, ctx.tokens)) {
      continue;
    }

    scored.push({
      score: scoreMatch(pkg.name, pkg.price_label, ctx.tokens) + 15,
      item: {
        id: `setup-pkg-${pkg.id}`,
        category: "setup",
        groupLabel,
        title: `Пакет «${pkg.name}»`,
        subtitle: "Переглянути роботи в цьому пакеті",
        meta: pkg.price_label || undefined,
        href: `/services/setup?package=${encodeURIComponent(pkg.id)}`,
        isHidden: sectionHidden || !pkg.is_active,
      },
    });
  }

  for (const task of tasks ?? []) {
    const haystack = `${groupLabel} ${task.title} ${task.instructions}`;
    if (!matchesAllTokens(haystack, ctx.tokens)) {
      continue;
    }

    const subtitle = extractSnippet(task.instructions, ctx.tokens);
    scored.push({
      score: scoreMatch(task.title, task.instructions, ctx.tokens),
      item: {
        id: `setup-task-${task.id}`,
        category: "setup",
        groupLabel,
        title: task.title,
        subtitle,
        href: `/services/setup?q=${encodeURIComponent(task.title)}`,
        isHidden: sectionHidden || !task.is_active,
      },
    });
  }

  return sortAndLimit(scored, 8);
}

/* ============================================================================
 * Провайдер 4: ЕКТА сервіс (групи та позиції з кодом і ціною)
 * ============================================================================ */
async function searchEktaServices(
  ctx: SearchContext
): Promise<GlobalSearchResultItem[]> {
  if (!ctx.isAdmin && isNavEntryHidden("ekta-service", ctx.customization)) {
    return [];
  }

  const [{ data: groups }, { data: services }] = await Promise.all([
    ctx.supabase
      .from("ekta_service_groups")
      .select("id, name, is_active")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    ctx.supabase
      .from("ekta_services")
      .select("id, group_id, product_code, name, price, is_active")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const groupLabel = getResolvedNavTitle(
    "ekta-service",
    ctx.customization,
    "ЕКТА сервіс"
  );
  const sectionHidden = isNavEntryHidden("ekta-service", ctx.customization);

  const groupById = new Map(
    (groups ?? []).map((group) => [group.id, group])
  );

  const scored: ScoredSearchItem[] = [];

  for (const group of groups ?? []) {
    const haystack = `${groupLabel} ${group.name}`;
    if (!matchesAllTokens(haystack, ctx.tokens)) {
      continue;
    }

    const groupServicesCount = (services ?? []).filter(
      (s) => s.group_id === group.id
    ).length;

    scored.push({
      score: scoreMatch(group.name, groupLabel, ctx.tokens) + 10,
      item: {
        id: `ekta-group-${group.id}`,
        category: "ekta",
        groupLabel,
        title: group.name,
        subtitle: `Група сервісів · позицій: ${groupServicesCount}`,
        href: `/services/ekta?q=${encodeURIComponent(group.name)}`,
        isHidden: sectionHidden || !group.is_active,
      },
    });
  }

  for (const service of services ?? []) {
    const parentGroup = groupById.get(service.group_id);
    const parentGroupName = parentGroup?.name ?? "";
    const haystack = `${groupLabel} ${parentGroupName} ${service.product_code} ${service.name}`;

    if (!matchesAllTokens(haystack, ctx.tokens)) {
      continue;
    }

    scored.push({
      score: scoreMatch(
        service.name,
        `${parentGroupName} ${service.product_code}`,
        ctx.tokens,
        service.product_code
      ),
      item: {
        id: `ekta-svc-${service.id}`,
        category: "ekta",
        groupLabel,
        title: service.name,
        subtitle: parentGroupName
          ? `Код ${service.product_code} · ${parentGroupName}`
          : `Код ${service.product_code}`,
        meta: formatUahGrn(Number(service.price)),
        href: `/services/ekta?q=${encodeURIComponent(service.product_code)}`,
        isHidden:
          sectionHidden ||
          !service.is_active ||
          Boolean(parentGroup && !parentGroup.is_active),
      },
    });
  }

  return sortAndLimit(scored, 10);
}

/* ============================================================================
 * Провайдер 5: Користувачі / Працівники (для admin та store згідно з RLS)
 * ============================================================================ */
async function searchUsers(
  ctx: SearchContext
): Promise<GlobalSearchResultItem[]> {
  if (ctx.user.role === "employee") {
    return [];
  }

  let query = ctx.supabase
    .from("profiles")
    .select(PROFILE_WITH_DETAILS_SELECT)
    .order("created_at", { ascending: false });

  if (ctx.user.role === "store") {
    query = query.neq("id", ctx.user.id);
  }

  const { data: rows } = await query;
  if (!rows || rows.length === 0) {
    return [];
  }

  const groupLabel =
    ctx.user.role === "admin" ? "Користувачі" : "Мої працівники";
  const scored: ScoredSearchItem[] = [];

  for (const rawRow of rows as unknown as ProfileWithDetailsRow[]) {
    const profile = mapProfileRow(rawRow);

    const displayName =
      profile.store?.storeName ||
      (profile.employee
        ? `${profile.employee.lastName} ${profile.employee.firstName}`.trim()
        : "") ||
      profile.fullName ||
      profile.email;

    const phoneDigits = [
      profile.store?.workPhone,
      profile.store?.corporatePhone,
      profile.employee?.phone,
    ]
      .map((value) => extractPhoneDigits(value))
      .filter(Boolean)
      .join(" ");

    const secondaryParts = [
      profile.email,
      profile.store?.address ?? "",
      profile.store?.workPhone ?? "",
      profile.store?.corporatePhone ?? "",
      profile.employee?.positionName ?? "",
      profile.employee?.phone ?? "",
      profile.employee?.residentialAddress ?? "",
      profile.assignedStore?.storeName ?? "",
      USER_ROLE_LABELS[profile.role],
      phoneDigits,
    ].join(" ");

    const haystack = `${displayName} ${secondaryParts}`;
    const textMatches = matchesAllTokens(haystack, ctx.tokens);
    const digitsMatch =
      ctx.queryDigits.length >= 3 && phoneDigits.includes(ctx.queryDigits);

    if (!textMatches && !digitsMatch) {
      continue;
    }

    const subtitleParts: string[] = [];
    if (profile.employee?.positionName) {
      subtitleParts.push(profile.employee.positionName);
    }
    if (profile.assignedStore?.storeName) {
      subtitleParts.push(profile.assignedStore.storeName);
    }
    if (profile.store?.address) {
      subtitleParts.push(profile.store.address);
    }
    if (subtitleParts.length === 0) {
      subtitleParts.push(profile.email);
    }

    scored.push({
      score:
        scoreMatch(displayName, secondaryParts, ctx.tokens) +
        (digitsMatch ? 80 : 0),
      item: {
        id: `user-${profile.id}`,
        category: "users",
        groupLabel,
        title: displayName,
        subtitle: subtitleParts.join(" · "),
        meta: USER_ROLE_LABELS[profile.role],
        href:
          ctx.user.role === "admin"
            ? `/admin/users?q=${encodeURIComponent(profile.email)}`
            : "/store/employees",
        isHidden: !profile.isActive,
      },
    });
  }

  return sortAndLimit(scored, 6);
}

async function searchPromos(
  ctx: SearchContext
): Promise<GlobalSearchResultItem[]> {
  if (!ctx.isAdmin && isNavEntryHidden("info-promos", ctx.customization)) {
    return [];
  }

  const [{ data: promos }, { data: categories }, { data: promoFiles }] =
    await Promise.all([
      ctx.supabase
        .from("promos")
        .select("id, title, category_id, starts_at, ends_at, description, is_active")
        .order("created_at", { ascending: false }),
      ctx.supabase.from("promo_categories").select("id, name"),
      ctx.supabase
        .from("promo_files")
        .select("promo_id, stored_file:stored_files(original_name)"),
    ]);

  if (!promos || promos.length === 0) {
    return [];
  }

  const categoryNameById = new Map<string, string>(
    (categories ?? []).map((cat) => [cat.id, cat.name])
  );

  const fileNamesByPromoId = new Map<string, string[]>();
  for (const row of promoFiles ?? []) {
    const rawFile = row.stored_file as
      | { original_name: string }
      | { original_name: string }[]
      | null;
    const fileObj = Array.isArray(rawFile) ? rawFile[0] : rawFile;
    if (!fileObj?.original_name) continue;
    const list = fileNamesByPromoId.get(row.promo_id) ?? [];
    list.push(fileObj.original_name);
    fileNamesByPromoId.set(row.promo_id, list);
  }

  const groupLabel = getResolvedNavTitle(
    "info-promos",
    ctx.customization,
    "Акції та промо"
  );
  const todayIso = getKyivTodayIsoDate();
  const scored: ScoredSearchItem[] = [];

  for (const promo of promos) {
    const categoryName = promo.category_id
      ? (categoryNameById.get(promo.category_id) ?? "")
      : "";
    const fileNames = (fileNamesByPromoId.get(promo.id) ?? []).join(" ");
    const secondary = `${categoryName} ${promo.description} ${fileNames}`;
    if (!matchesAllTokens(`${promo.title} ${secondary}`, ctx.tokens)) {
      continue;
    }

    const status = getPromoStatus(
      { startsAt: promo.starts_at, endsAt: promo.ends_at },
      todayIso
    );
    const period = formatPromoPeriod(promo.starts_at, promo.ends_at);
    const snippet = extractSnippet(promo.description, ctx.tokens);
    const subtitleParts = [
      categoryName || null,
      period,
      snippet || null,
    ].filter(Boolean);

    const statusBonus = status === "active" ? 25 : status === "upcoming" ? 10 : 0;

    scored.push({
      score:
        scoreMatch(promo.title, secondary, ctx.tokens) +
        statusBonus +
        (promo.is_active ? 5 : 0),
      item: {
        id: `promo-${promo.id}`,
        category: "promos",
        groupLabel,
        title: promo.title,
        subtitle: subtitleParts.join(" · "),
        meta: PROMO_STATUS_LABELS[status],
        href: `/info/promos?item=${encodeURIComponent(promo.id)}`,
        isHidden: !promo.is_active,
      },
    });
  }

  return sortAndLimit(scored, 8);
}

/* ============================================================================
 * Провайдер 6: Таблиця акцій (рядки всіх аркушів)
 * ============================================================================ */
async function searchPromoTable(
  ctx: SearchContext
): Promise<GlobalSearchResultItem[]> {
  if (!ctx.isAdmin && isNavEntryHidden("info-promos", ctx.customization)) {
    return [];
  }

  let query = ctx.supabase
    .from("promo_table_rows")
    .select("id, sheet_id, cells, search_text, sheet:promo_table_sheets(id, name)");

  for (const token of ctx.tokens.slice(0, 4)) {
    const safeToken = escapeIlikePattern(token);
    query = query.ilike("search_text", `%${safeToken}%`);
  }

  const { data: rows } = await query
    .order("row_index", { ascending: true })
    .limit(8);

  if (!rows || rows.length === 0) {
    return [];
  }

  const promosLabel = getResolvedNavTitle(
    "info-promos",
    ctx.customization,
    "Акції та промо"
  );
  const sectionHidden = isNavEntryHidden("info-promos", ctx.customization);

  type PromoTableSearchRow = {
    id: string;
    sheet_id: string;
    cells: unknown;
    search_text: string;
    sheet:
      | { id: string; name: string }
      | Array<{ id: string; name: string }>
      | null;
  };

  const results: GlobalSearchResultItem[] = [];

  for (const rawRow of rows as unknown as PromoTableSearchRow[]) {
    const sheet = Array.isArray(rawRow.sheet) ? rawRow.sheet[0] : rawRow.sheet;
    if (!sheet) continue;

    const cells = Array.isArray(rawRow.cells)
      ? rawRow.cells.map((cell) => String(cell ?? "").trim()).filter(Boolean)
      : [];

    const title = cells[0] || rawRow.search_text.slice(0, 80);
    const meta = cells.length > 1 ? cells[cells.length - 1] : undefined;
    const middleCells =
      cells.length > 2 ? cells.slice(1, -1).join(" · ") : undefined;
    const subtitle = middleCells
      ? `${sheet.name} · ${middleCells}`
      : sheet.name;

    results.push({
      id: `promo-table-${rawRow.id}`,
      category: "promo_table",
      groupLabel: `${promosLabel} · Таблиця акцій`,
      title,
      subtitle,
      meta,
      href: `/info/promos/table?sheet=${encodeURIComponent(rawRow.sheet_id)}&q=${encodeURIComponent(ctx.rawQuery)}`,
      isHidden: sectionHidden,
    });
  }

  return results;
}

/* ============================================================================
 * Провайдер 7: Інструкції (назва, категорія, нотатка, назва файлу)
 * ============================================================================ */
async function searchInstructions(
  ctx: SearchContext
): Promise<GlobalSearchResultItem[]> {
  if (
    !ctx.isAdmin &&
    isNavEntryHidden("info-instructions", ctx.customization)
  ) {
    return [];
  }

  const [{ data: instructions }, { data: categories }] = await Promise.all([
    ctx.supabase
      .from("instructions")
      .select(
        "id, title, category_id, notes, is_active, file:stored_files(original_name, mime_type)"
      )
      .order("title", { ascending: true }),
    ctx.supabase.from("instruction_categories").select("id, name"),
  ]);

  if (!instructions || instructions.length === 0) {
    return [];
  }

  const categoryNameById = new Map<string, string>(
    (categories ?? []).map((cat) => [cat.id, cat.name])
  );

  const groupLabel = getResolvedNavTitle(
    "info-instructions",
    ctx.customization,
    "Інструкції"
  );
  const sectionHidden = isNavEntryHidden(
    "info-instructions",
    ctx.customization
  );

  type InstructionSearchRow = {
    id: string;
    title: string;
    category_id: string | null;
    notes: string;
    is_active: boolean;
    file:
      | { original_name: string; mime_type: string }
      | Array<{ original_name: string; mime_type: string }>
      | null;
  };

  const scored: ScoredSearchItem[] = [];

  for (const row of instructions as unknown as InstructionSearchRow[]) {
    const file = Array.isArray(row.file) ? row.file[0] : row.file;
    const categoryName = row.category_id
      ? (categoryNameById.get(row.category_id) ?? "")
      : "";
    const fileName = file?.original_name ?? "";
    const formatLabel = file
      ? getInstructionFileFormatLabel(file.mime_type, file.original_name)
      : undefined;

    const secondary = [
      groupLabel,
      categoryName,
      row.notes,
      fileName,
      formatLabel ?? "",
    ].join(" ");

    if (!matchesAllTokens(`${row.title} ${secondary}`, ctx.tokens)) {
      continue;
    }

    const snippet = extractSnippet(row.notes, ctx.tokens);
    const subtitleParts = [
      categoryName || null,
      snippet || fileName || null,
    ].filter(Boolean);

    scored.push({
      score:
        scoreMatch(row.title, secondary, ctx.tokens) +
        (row.is_active ? 5 : 0),
      item: {
        id: `instruction-${row.id}`,
        category: "instructions",
        groupLabel,
        title: row.title,
        subtitle: subtitleParts.join(" · ") || undefined,
        meta: formatLabel,
        href: `/info/instructions?item=${encodeURIComponent(row.id)}`,
        isHidden: sectionHidden || !row.is_active,
      },
    });
  }

  return sortAndLimit(scored, 8);
}

/* ============================================================================
 * Провайдер 8: Документи та бланки (назва, категорія, нотатка, назва файлу)
 * ============================================================================ */
async function searchDocuments(
  ctx: SearchContext
): Promise<GlobalSearchResultItem[]> {
  if (!ctx.isAdmin && isNavEntryHidden("info-documents", ctx.customization)) {
    return [];
  }

  const [{ data: documents }, { data: categories }] = await Promise.all([
    ctx.supabase
      .from("documents")
      .select(
        "id, title, category_id, notes, is_active, file:stored_files(original_name, mime_type)"
      )
      .order("title", { ascending: true }),
    ctx.supabase.from("document_categories").select("id, name"),
  ]);

  if (!documents || documents.length === 0) {
    return [];
  }

  const categoryNameById = new Map<string, string>(
    (categories ?? []).map((cat) => [cat.id, cat.name])
  );

  const groupLabel = getResolvedNavTitle(
    "info-documents",
    ctx.customization,
    "Документи та бланки"
  );
  const sectionHidden = isNavEntryHidden("info-documents", ctx.customization);

  type DocumentSearchRow = {
    id: string;
    title: string;
    category_id: string | null;
    notes: string;
    is_active: boolean;
    file:
      | { original_name: string; mime_type: string }
      | Array<{ original_name: string; mime_type: string }>
      | null;
  };

  const scored: ScoredSearchItem[] = [];

  for (const row of documents as unknown as DocumentSearchRow[]) {
    const file = Array.isArray(row.file) ? row.file[0] : row.file;
    const categoryName = row.category_id
      ? (categoryNameById.get(row.category_id) ?? "")
      : "";
    const fileName = file?.original_name ?? "";
    const formatLabel = file
      ? getInstructionFileFormatLabel(file.mime_type, file.original_name)
      : undefined;

    const secondary = [
      groupLabel,
      categoryName,
      row.notes,
      fileName,
      formatLabel ?? "",
    ].join(" ");

    if (!matchesAllTokens(`${row.title} ${secondary}`, ctx.tokens)) {
      continue;
    }

    const snippet = extractSnippet(row.notes, ctx.tokens);
    const subtitleParts = [
      categoryName || null,
      snippet || fileName || null,
    ].filter(Boolean);

    scored.push({
      score:
        scoreMatch(row.title, secondary, ctx.tokens) +
        (row.is_active ? 5 : 0),
      item: {
        id: `document-${row.id}`,
        category: "documents",
        groupLabel,
        title: row.title,
        subtitle: subtitleParts.join(" · ") || undefined,
        meta: formatLabel,
        href: `/info/documents?item=${encodeURIComponent(row.id)}`,
        isHidden: sectionHidden || !row.is_active,
      },
    });
  }

  return sortAndLimit(scored, 8);
}

/* ============================================================================
 * Провайдер 8b: Мотивації (файли з описом діючих мотивацій)
 * ============================================================================ */
async function searchMotivations(
  ctx: SearchContext
): Promise<GlobalSearchResultItem[]> {
  if (!ctx.isAdmin && isNavEntryHidden("info-motivations", ctx.customization)) {
    return [];
  }

  const { data: motivations } = await ctx.supabase
    .from("motivations")
    .select(
      "id, title, notes, is_active, file:stored_files(original_name, mime_type)"
    )
    .order("title", { ascending: true });

  if (!motivations || motivations.length === 0) {
    return [];
  }

  const groupLabel = getResolvedNavTitle(
    "info-motivations",
    ctx.customization,
    "Мотивації"
  );
  const sectionHidden = isNavEntryHidden(
    "info-motivations",
    ctx.customization
  );

  type MotivationSearchRow = {
    id: string;
    title: string;
    notes: string;
    is_active: boolean;
    file:
      | { original_name: string; mime_type: string }
      | Array<{ original_name: string; mime_type: string }>
      | null;
  };

  const scored: ScoredSearchItem[] = [];

  for (const row of motivations as unknown as MotivationSearchRow[]) {
    const file = Array.isArray(row.file) ? row.file[0] : row.file;
    const fileName = file?.original_name ?? "";
    const formatLabel = file
      ? getInstructionFileFormatLabel(file.mime_type, file.original_name)
      : undefined;

    const secondary = [
      groupLabel,
      "мотивація діюча умови опис премія",
      row.notes,
      fileName,
      formatLabel ?? "",
    ].join(" ");

    if (!matchesAllTokens(`${row.title} ${secondary}`, ctx.tokens)) {
      continue;
    }

    const snippet = extractSnippet(row.notes, ctx.tokens);
    const subtitle = snippet || fileName || undefined;

    scored.push({
      score:
        scoreMatch(row.title, secondary, ctx.tokens) +
        (row.is_active ? 5 : 0),
      item: {
        id: `motivation-${row.id}`,
        category: "motivations",
        groupLabel,
        title: row.title,
        subtitle,
        meta: formatLabel,
        href: `/info/motivations?item=${encodeURIComponent(row.id)}`,
        isHidden: sectionHidden || !row.is_active,
      },
    });
  }

  return sortAndLimit(scored, 8);
}

/* ============================================================================
 * Провайдер 9: Рейтинги магазину (показники, зрізи та мотивації згідно з RLS)
 * ============================================================================ */
async function searchStoreRatings(
  ctx: SearchContext
): Promise<GlobalSearchResultItem[]> {
  if (!ctx.isAdmin && isNavEntryHidden("info-ratings", ctx.customization)) {
    return [];
  }

  const [{ data: metrics }, { data: snapshots }, { data: motivations }] =
    await Promise.all([
      ctx.supabase
        .from("rating_metrics")
        .select("id, name, unit, is_active")
        .order("sort_order", { ascending: true }),
      ctx.supabase
        .from("rating_snapshots")
        .select("id, store_id, period_month, label, is_monthly_summary")
        .order("period_month", { ascending: false })
        .order("snapshot_date", { ascending: false })
        .limit(40),
      ctx.supabase
        .from("rating_motivations")
        .select("id, snapshot_id, title, progress_text, reward_text, status")
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

  const groupLabel = getResolvedNavTitle(
    "info-ratings",
    ctx.customization,
    "Рейтинги магазину"
  );
  const sectionHidden = isNavEntryHidden("info-ratings", ctx.customization);

  const snapshotById = new Map(
    (snapshots ?? []).map((snap) => [snap.id, snap])
  );

  const scored: ScoredSearchItem[] = [];

  for (const metric of metrics ?? []) {
    const haystack = `${groupLabel} kpi рейтинг показник ${metric.name} ${metric.unit}`;
    if (!matchesAllTokens(haystack, ctx.tokens)) {
      continue;
    }

    scored.push({
      score: scoreMatch(metric.name, `${groupLabel} ${metric.unit}`, ctx.tokens),
      item: {
        id: `rating-metric-${metric.id}`,
        category: "ratings",
        groupLabel,
        title: metric.name,
        subtitle: "Показник KPI магазину та працівників",
        meta: metric.unit || undefined,
        href: "/info/ratings",
        isHidden: sectionHidden || !metric.is_active,
      },
    });
  }

  for (const mot of motivations ?? []) {
    const snap = snapshotById.get(mot.snapshot_id);
    const monthLabel = snap ? formatPeriodMonthUk(snap.period_month) : "";
    const statusLabel =
      RATING_MOTIVATION_STATUS_LABELS[mot.status as RatingMotivationStatus] ??
      mot.status;
    const secondary = [
      groupLabel,
      "мотивація бонус результат",
      mot.progress_text,
      mot.reward_text,
      statusLabel,
      monthLabel,
      snap?.label ?? "",
    ].join(" ");

    if (!matchesAllTokens(`${mot.title} ${secondary}`, ctx.tokens)) {
      continue;
    }

    const subtitleParts = [
      mot.progress_text || null,
      mot.reward_text || null,
      monthLabel || null,
    ].filter(Boolean);

    const hrefParams = new URLSearchParams();
    if (snap) {
      hrefParams.set("store", snap.store_id);
      hrefParams.set("month", snap.period_month);
      hrefParams.set("snapshot", snap.id);
    }

    scored.push({
      score: scoreMatch(mot.title, secondary, ctx.tokens) + 12,
      item: {
        id: `rating-mot-${mot.id}`,
        category: "ratings",
        groupLabel,
        title: mot.title,
        subtitle: subtitleParts.join(" · ") || undefined,
        meta: statusLabel,
        href:
          hrefParams.toString().length > 0
            ? `/info/ratings?${hrefParams.toString()}`
            : "/info/ratings",
        isHidden: sectionHidden,
      },
    });
  }

  return sortAndLimit(scored, 6);
}

/**
 * Реєстр активних провайдерів глобального пошуку.
 * Для нових розділів бази знань достатньо додати ще один провайдер у цей масив.
 */
const SEARCH_PROVIDERS: readonly SearchProviderFn[] = [
  searchEktaServices,
  searchWarrantyProtections,
  searchWarrantyPriceLists,
  searchSmartphoneSetup,
  searchPromos,
  searchPromoTable,
  searchInstructions,
  searchDocuments,
  searchMotivations,
  searchStoreRatings,
  searchUsers,
];

export async function runGlobalSearch(
  user: UserProfile,
  rawQuery: string
): Promise<GlobalSearchResultItem[]> {
  const trimmed = rawQuery.trim();
  const tokens = trimmed
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);

  if (trimmed.length < 2 || tokens.length === 0) {
    return [];
  }

  const [supabase, customization] = await Promise.all([
    createClient(),
    getNavigationCustomization(),
  ]);

  const ctx: SearchContext = {
    supabase,
    user,
    customization,
    rawQuery: trimmed,
    tokens,
    queryDigits: extractPhoneDigits(trimmed),
    isAdmin: user.role === "admin",
  };

  const resultsByProvider = await Promise.all(
    SEARCH_PROVIDERS.map(async (provider) => {
      try {
        return await provider(ctx);
      } catch {
        return [];
      }
    })
  );

  return resultsByProvider.flat();
}
