import {
  Cpu,
  FileText,
  HelpCircle,
  Home,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { UserRole } from "@ses-helper/shared";

export interface NavSubItem {
  id: string;
  title: string;
  href: string;
  /** Значення query-параметра `?section=...` для тимчасових демо-пунктів */
  section?: string;
}

export interface NavItem {
  id: string;
  title: string;
  icon: LucideIcon;
  /** Пряме посилання для пунктів без підпунктів */
  href?: string;
  /** Значення query-параметра `?section=...` для тимчасових демо-пунктів */
  section?: string;
  /** Якщо задано непорожній масив — відображається як випадаючий список */
  items?: NavSubItem[];
  /** Обмеження видимості за ролями (якщо не задано — доступно всім) */
  roles?: UserRole[];
}

export interface NavGroup {
  id: string;
  label?: string;
  roles?: UserRole[];
  items: NavItem[];
}

export interface BreadcrumbEntry {
  label: string;
  href?: string;
}

/**
 * Централізована конфігурація навігації сайдбару.
 * Розділ «База знань» містить тимчасову демонстраційну структуру для перевірки
 * випадаючих підпунктів і прямих переходів; на наступному етапі його буде
 * замінено динамічним деревом категорій із Supabase.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: "main",
    items: [
      {
        id: "home",
        title: "Головна",
        href: "/",
        icon: Home,
      },
    ],
  },
  {
    id: "knowledge-base",
    label: "База знань",
    items: [
      {
        id: "equipment",
        title: "Обладнання",
        icon: Cpu,
        items: [
          {
            id: "panels",
            title: "Сонячні панелі",
            href: "/?section=panels",
            section: "panels",
          },
          {
            id: "inverters",
            title: "Інвертори",
            href: "/?section=inverters",
            section: "inverters",
          },
          {
            id: "batteries",
            title: "Акумулятори",
            href: "/?section=batteries",
            section: "batteries",
          },
        ],
      },
      {
        id: "guides",
        title: "Інструкції та регламенти",
        icon: FileText,
        items: [
          {
            id: "installation",
            title: "Монтаж і підключення",
            href: "/?section=installation",
            section: "installation",
          },
          {
            id: "warranty",
            title: "Гарантійний сервіс",
            href: "/?section=warranty",
            section: "warranty",
          },
        ],
      },
      {
        id: "faq",
        title: "Часті питання",
        href: "/?section=faq",
        section: "faq",
        icon: HelpCircle,
      },
    ],
  },
  {
    id: "store",
    label: "Мій магазин",
    roles: ["store"],
    items: [
      {
        id: "store-employees",
        title: "Мої працівники",
        href: "/store/employees",
        icon: Users,
      },
    ],
  },
  {
    id: "admin",
    label: "Адміністрування",
    roles: ["admin"],
    items: [
      {
        id: "admin-users",
        title: "Користувачі",
        href: "/admin/users",
        icon: Users,
      },
    ],
  },
];

export function getVisibleNavGroups(role: UserRole): NavGroup[] {
  return NAV_GROUPS.filter(
    (group) => !group.roles || group.roles.includes(role)
  )
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !item.roles || item.roles.includes(role)
      ),
    }))
    .filter((group) => group.items.length > 0);
}

export function isNavSubItemActive(
  subItem: NavSubItem,
  pathname: string,
  currentSection: string | null
): boolean {
  if (subItem.section) {
    return pathname === "/" && currentSection === subItem.section;
  }
  return pathname === subItem.href || pathname.startsWith(`${subItem.href}/`);
}

export function isNavItemActive(
  item: NavItem,
  pathname: string,
  currentSection: string | null
): boolean {
  if (item.items && item.items.length > 0) {
    return item.items.some((subItem) =>
      isNavSubItemActive(subItem, pathname, currentSection)
    );
  }
  if (item.section) {
    return pathname === "/" && currentSection === item.section;
  }
  if (item.href === "/") {
    return pathname === "/" && !currentSection;
  }
  if (item.href) {
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }
  return false;
}

export function getBreadcrumbs(
  pathname: string,
  currentSection: string | null
): BreadcrumbEntry[] {
  if (pathname.startsWith("/settings")) {
    return [{ label: "Налаштування" }];
  }

  if (pathname.startsWith("/admin/users")) {
    return [{ label: "Адміністрування" }, { label: "Користувачі" }];
  }

  if (pathname.startsWith("/store/employees")) {
    return [{ label: "Мій магазин" }, { label: "Мої працівники" }];
  }

  if (pathname === "/" && currentSection) {
    for (const group of NAV_GROUPS) {
      for (const item of group.items) {
        if (item.section === currentSection) {
          return group.label
            ? [{ label: group.label, href: "/" }, { label: item.title }]
            : [{ label: item.title }];
        }
        const matchedSub = item.items?.find(
          (sub) => sub.section === currentSection
        );
        if (matchedSub) {
          return group.label
            ? [
                { label: group.label, href: "/" },
                { label: item.title },
                { label: matchedSub.title },
              ]
            : [{ label: item.title }, { label: matchedSub.title }];
        }
      }
    }
  }

  return [{ label: "Головна" }];
}

export function getUserInitials(fullName: string | null, email: string): string {
  const cleanedName = fullName?.trim();
  if (cleanedName) {
    const words = cleanedName.match(/[\p{L}\p{N}]+/gu);
    if (words && words.length >= 2) {
      return `${words[0][0]}${words[1][0]}`.toUpperCase();
    }
    if (words && words.length === 1) {
      return words[0].slice(0, 2).toUpperCase();
    }
  }

  const localPart = email.split("@")[0] ?? email;
  return localPart.slice(0, 2).toUpperCase() || "U";
}
