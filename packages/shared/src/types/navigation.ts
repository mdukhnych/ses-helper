/**
 * Типи налаштувань меню «База знань» (перейменування та видимість розділів).
 * Зберігаються в `public.app_page_settings` під ключем `navigation_customization`.
 */
export const NAVIGATION_SETTINGS_KEY = "navigation_customization";
export const MAX_NAV_LABEL_LENGTH = 80;

export interface NavigationItemOverride {
  /** Власна назва розділу/підпункту; якщо не задана — береться стандартна. */
  title?: string;
  /** Чи приховано розділ/підпункт від не-адміністраторів (`employee`, `store`). */
  hidden?: boolean;
}

export interface NavigationCustomization {
  items: Record<string, NavigationItemOverride>;
}

export const DEFAULT_NAVIGATION_CUSTOMIZATION: NavigationCustomization = {
  items: {},
};

export function parseNavigationCustomization(
  raw: unknown
): NavigationCustomization {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return DEFAULT_NAVIGATION_CUSTOMIZATION;
  }

  const record = raw as Record<string, unknown>;
  const rawItems = record.items;
  if (!rawItems || typeof rawItems !== "object" || Array.isArray(rawItems)) {
    return DEFAULT_NAVIGATION_CUSTOMIZATION;
  }

  const items: Record<string, NavigationItemOverride> = {};

  for (const [key, value] of Object.entries(
    rawItems as Record<string, unknown>
  )) {
    if (!key || !value || typeof value !== "object" || Array.isArray(value)) {
      continue;
    }

    const entry = value as Record<string, unknown>;
    const override: NavigationItemOverride = {};

    if (typeof entry.title === "string") {
      const trimmed = entry.title.trim().slice(0, MAX_NAV_LABEL_LENGTH);
      if (trimmed.length > 0) {
        override.title = trimmed;
      }
    }

    if (entry.hidden === true) {
      override.hidden = true;
    }

    if (override.title !== undefined || override.hidden === true) {
      items[key] = override;
    }
  }

  return { items };
}
