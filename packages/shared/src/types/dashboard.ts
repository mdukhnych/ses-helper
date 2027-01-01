export type DashboardAnnouncementScope = 'network' | 'store';

export const DASHBOARD_ANNOUNCEMENT_SCOPES: readonly DashboardAnnouncementScope[] = [
  'network',
  'store',
] as const;

export const DASHBOARD_ANNOUNCEMENT_SCOPE_LABELS: Record<
  DashboardAnnouncementScope,
  string
> = {
  network: 'Уся мережа',
  store: 'Мій магазин',
};

export type DashboardAnnouncementPriority = 'normal' | 'important';

export const DASHBOARD_ANNOUNCEMENT_PRIORITIES: readonly DashboardAnnouncementPriority[] =
  ['normal', 'important'] as const;

export const DASHBOARD_ANNOUNCEMENT_PRIORITY_LABELS: Record<
  DashboardAnnouncementPriority,
  string
> = {
  normal: 'Звичайне',
  important: 'Важливо',
};

export interface DashboardAnnouncement {
  id: string;
  scope: DashboardAnnouncementScope;
  storeId: string | null;
  storeName: string | null;
  title: string;
  body: string;
  priority: DashboardAnnouncementPriority;
  /** Дата початку відображення YYYY-MM-DD або null (діє одразу). */
  startsAt: string | null;
  /** Дата завершення відображення YYYY-MM-DD або null (безстроково). */
  endsAt: string | null;
  isPinned: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DashboardAnnouncementStatus = 'active' | 'upcoming' | 'ended' | 'inactive';

export function getAnnouncementStatus(
  announcement: Pick<DashboardAnnouncement, 'isActive' | 'startsAt' | 'endsAt'>,
  todayIso: string
): DashboardAnnouncementStatus {
  if (!announcement.isActive) {
    return 'inactive';
  }
  if (announcement.endsAt && announcement.endsAt < todayIso) {
    return 'ended';
  }
  if (announcement.startsAt && announcement.startsAt > todayIso) {
    return 'upcoming';
  }
  return 'active';
}

export function isAnnouncementVisibleOnDate(
  announcement: Pick<DashboardAnnouncement, 'isActive' | 'startsAt' | 'endsAt'>,
  todayIso: string
): boolean {
  return getAnnouncementStatus(announcement, todayIso) === 'active';
}

export function sortDashboardAnnouncements(
  items: DashboardAnnouncement[]
): DashboardAnnouncement[] {
  return [...items].sort((a, b) => {
    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    if (a.priority !== b.priority) {
      return a.priority === 'important' ? -1 : 1;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/**
 * Безпечний запис найближчого дня народження колеги — навмисно БЕЗ року народження та контактів.
 */
export interface UpcomingBirthdayItem {
  id: string;
  displayName: string;
  positionName: string | null;
  storeName: string | null;
  /** Формат `DD.MM` без року народження. */
  dayMonth: string;
  /** `0` — сьогодні, `1` — завтра, `2..N` — за скільки днів. */
  daysUntil: number;
  isToday: boolean;
  isCurrentUser: boolean;
}

export interface BirthdayCandidateInput {
  id: string;
  displayName: string;
  positionName: string | null;
  storeName?: string | null;
  birthDate: string | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getBirthdayUtcForYear(year: number, month: number, day: number): number {
  const effectiveDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return Date.UTC(year, month - 1, effectiveDay);
}

/**
 * Обчислює список найближчих днів народження у вікні `windowDays` (за замовчуванням 14 днів).
 * Повертає лише `DD.MM` без року народження; коректно обробляє перехід року (`31.12 -> 01.01`) і 29 лютого.
 */
export function computeUpcomingBirthdays(input: {
  entries: BirthdayCandidateInput[];
  todayIso: string;
  currentUserId?: string | null;
  windowDays?: number;
}): UpcomingBirthdayItem[] {
  const todayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.todayIso.trim());
  if (!todayMatch) {
    return [];
  }

  const todayYear = Number(todayMatch[1]);
  const todayMonth = Number(todayMatch[2]);
  const todayDay = Number(todayMatch[3]);
  const todayUtc = Date.UTC(todayYear, todayMonth - 1, todayDay);
  const windowDays = Math.max(0, Math.min(365, Math.trunc(input.windowDays ?? 14)));

  const results: UpcomingBirthdayItem[] = [];

  for (const entry of input.entries) {
    if (!entry.birthDate) {
      continue;
    }
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(entry.birthDate.trim());
    if (!match) {
      continue;
    }

    const birthMonth = Number(match[2]);
    const birthDay = Number(match[3]);
    if (
      !Number.isInteger(birthMonth) ||
      !Number.isInteger(birthDay) ||
      birthMonth < 1 ||
      birthMonth > 12 ||
      birthDay < 1 ||
      birthDay > 31
    ) {
      continue;
    }

    let nextUtc = getBirthdayUtcForYear(todayYear, birthMonth, birthDay);
    if (nextUtc < todayUtc) {
      nextUtc = getBirthdayUtcForYear(todayYear + 1, birthMonth, birthDay);
    }

    const daysUntil = Math.round((nextUtc - todayUtc) / MS_PER_DAY);
    if (daysUntil < 0 || daysUntil > windowDays) {
      continue;
    }

    const dayMonth = `${String(birthDay).padStart(2, '0')}.${String(birthMonth).padStart(2, '0')}`;
    results.push({
      id: entry.id,
      displayName: entry.displayName.trim() || 'Працівник',
      positionName: entry.positionName ?? null,
      storeName: entry.storeName ?? null,
      dayMonth,
      daysUntil,
      isToday: daysUntil === 0,
      isCurrentUser: Boolean(input.currentUserId && entry.id === input.currentUserId),
    });
  }

  return results.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) {
      return a.daysUntil - b.daysUntil;
    }
    return a.displayName.localeCompare(b.displayName, 'uk');
  });
}

const UK_WEEKDAYS = [
  'Неділя',
  'Понеділок',
  'Вівторок',
  'Середа',
  'Четвер',
  'Пʼятниця',
  'Субота',
] as const;

const UK_MONTHS_GENITIVE = [
  'січня',
  'лютого',
  'березня',
  'квітня',
  'травня',
  'червня',
  'липня',
  'серпня',
  'вересня',
  'жовтня',
  'листопада',
  'грудня',
] as const;

/**
 * Детерміновано форматує дату `YYYY-MM-DD` у рядок виду `Пʼятниця, 1 січня 2027`
 * (безпечно для SSR без залежності від локалі браузера).
 */
export function formatKyivLongDateUk(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return isoDate;
  }

  const weekdayIndex = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const weekday = UK_WEEKDAYS[weekdayIndex] ?? '';
  const monthName = UK_MONTHS_GENITIVE[month - 1] ?? '';

  return `${weekday}, ${day} ${monthName} ${year}`;
}

/**
 * Повертає привітання відповідно до поточної години в часовому поясі `Europe/Kyiv`.
 */
export function getKyivGreeting(now: Date = new Date()): string {
  let hour = now.getHours();
  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Kyiv',
      hour: '2-digit',
      hour12: false,
    }).format(now);
    const parsed = Number(formatted);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 24) {
      hour = parsed % 24;
    }
  } catch {
    // Фолбек на локальний час
  }

  if (hour >= 5 && hour < 12) {
    return 'Доброго ранку';
  }
  if (hour >= 12 && hour < 18) {
    return 'Доброго дня';
  }
  if (hour >= 18 && hour < 23) {
    return 'Доброго вечора';
  }
  return 'Доброї ночі';
}
