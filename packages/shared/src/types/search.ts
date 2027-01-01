/**
 * Спільні типи глобального пошуку (`Ctrl+K` / `/api/search`).
 * Категорії легко розширюються при додаванні нових розділів бази знань.
 */
export type GlobalSearchCategory =
  | "navigation"
  | "warranty"
  | "warranty_price_list"
  | "setup"
  | "ekta"
  | "promos"
  | "promo_table"
  | "instructions"
  | "documents"
  | "motivations"
  | "ratings"
  | "users";

export interface GlobalSearchResultItem {
  id: string;
  category: GlobalSearchCategory;
  /** Назва групи у видачі (враховує перейменування розділів адміном). */
  groupLabel: string;
  title: string;
  subtitle?: string;
  /** Коротка додаткова мітка праворуч (ціна, %, код, роль). */
  meta?: string;
  href: string;
  isHidden?: boolean;
}

export interface GlobalSearchResponse {
  query: string;
  items: GlobalSearchResultItem[];
}
