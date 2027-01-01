import {
  Home,
  Info,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  DEFAULT_NAVIGATION_CUSTOMIZATION,
  type NavigationCustomization,
  type UserRole,
} from "@ses-helper/shared";

export const KNOWLEDGE_BASE_GROUP_ID = "knowledge-base";

export interface NavSubItem {
  id: string;
  title: string;
  href: string;
  section?: string;
  isHidden?: boolean;
}

export interface NavItem {
  id: string;
  title: string;
  icon: LucideIcon;
  /** Пряме посилання для пунктів без підпунктів */
  href?: string;
  section?: string;
  /** Якщо задано непорожній масив — відображається як випадаючий список */
  items?: NavSubItem[];
  /** Обмеження видимості за ролями (якщо не задано — доступно всім) */
  roles?: UserRole[];
  isHidden?: boolean;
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

export interface EditableNavSubEntry {
  id: string;
  defaultTitle: string;
  href: string;
}

export interface EditableNavEntry {
  id: string;
  defaultTitle: string;
  href?: string;
  subItems: EditableNavSubEntry[];
}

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
    id: KNOWLEDGE_BASE_GROUP_ID,
    label: "База знань",
    items: [
      {
        id: "ses-services",
        title: "Сервіси SES",
        icon: ShieldCheck,
        items: [
          {
            id: "warranty-protection",
            title: "Гарантійний захист SES",
            href: "/services/warranty",
          },
          {
            id: "smartphone-setup",
            title: "Налаштування смартфонів",
            href: "/services/setup",
          },
          {
            id: "ekta-service",
            title: "ЕКТА сервіс",
            href: "/services/ekta",
          },
        ],
      },
      {
        id: "info",
        title: "Інформація",
        icon: Info,
        items: [
          {
            id: "info-promos",
            title: "Акції та промо",
            href: "/info/promos",
          },
          {
            id: "info-instructions",
            title: "Інструкції",
            href: "/info/instructions",
          },
          {
            id: "info-documents",
            title: "Документи та бланки",
            href: "/info/documents",
          },
          {
            id: "info-motivations",
            title: "Мотивації",
            href: "/info/motivations",
          },
          {
            id: "info-ratings",
            title: "Рейтинги магазину",
            href: "/info/ratings",
          },
        ],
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

/**
 * Повертає дерево розділів і підпунктів групи «База знань» зі стандартними назвами
 * (використовується у діалозі налаштувань та для серверної валідації ID).
 */
export function getEditableKnowledgeBaseEntries(): EditableNavEntry[] {
  const kbGroup = NAV_GROUPS.find(
    (group) => group.id === KNOWLEDGE_BASE_GROUP_ID
  );
  if (!kbGroup) {
    return [];
  }

  return kbGroup.items.map((item) => ({
    id: item.id,
    defaultTitle: item.title,
    href: item.href,
    subItems: (item.items ?? []).map((sub) => ({
      id: sub.id,
      defaultTitle: sub.title,
      href: sub.href,
    })),
  }));
}

function findDefaultNavTitle(id: string): string | null {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (item.id === id) {
        return item.title;
      }
      const matchedSub = item.items?.find((sub) => sub.id === id);
      if (matchedSub) {
        return matchedSub.title;
      }
    }
  }
  return null;
}

export function getResolvedNavTitle(
  id: string,
  customization: NavigationCustomization = DEFAULT_NAVIGATION_CUSTOMIZATION,
  fallback?: string
): string {
  const override = customization.items[id]?.title?.trim();
  if (override) {
    return override;
  }
  return findDefaultNavTitle(id) ?? fallback ?? "";
}

/**
 * Перевіряє, чи приховано пункт або підпункт від звичайних користувачів
 * (підпункт також вважається прихованим, якщо приховано його батьківський розділ).
 */
export function isNavEntryHidden(
  id: string,
  customization: NavigationCustomization = DEFAULT_NAVIGATION_CUSTOMIZATION
): boolean {
  if (customization.items[id]?.hidden === true) {
    return true;
  }

  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (item.items?.some((sub) => sub.id === id)) {
        return customization.items[item.id]?.hidden === true;
      }
    }
  }

  return false;
}

export function getVisibleNavGroups(
  role: UserRole,
  customization: NavigationCustomization = DEFAULT_NAVIGATION_CUSTOMIZATION
): NavGroup[] {
  const isAdmin = role === "admin";

  return NAV_GROUPS.filter(
    (group) => !group.roles || group.roles.includes(role)
  )
    .map((group) => {
      const isKbGroup = group.id === KNOWLEDGE_BASE_GROUP_ID;

      const resolvedItems: NavItem[] = [];
      for (const item of group.items) {
        if (item.roles && !item.roles.includes(role)) {
          continue;
        }

        const itemHidden =
          isKbGroup && customization.items[item.id]?.hidden === true;
        if (!isAdmin && itemHidden) {
          continue;
        }

        const itemTitle = isKbGroup
          ? getResolvedNavTitle(item.id, customization, item.title)
          : item.title;

        if (item.items && item.items.length > 0) {
          const resolvedSubItems: NavSubItem[] = [];
          for (const sub of item.items) {
            const subHidden =
              isKbGroup &&
              (itemHidden || customization.items[sub.id]?.hidden === true);
            if (!isAdmin && subHidden) {
              continue;
            }
            resolvedSubItems.push({
              ...sub,
              title: isKbGroup
                ? getResolvedNavTitle(sub.id, customization, sub.title)
                : sub.title,
              isHidden: subHidden,
            });
          }

          if (!isAdmin && resolvedSubItems.length === 0) {
            continue;
          }

          resolvedItems.push({
            ...item,
            title: itemTitle,
            items: resolvedSubItems,
            isHidden:
              itemHidden ||
              (resolvedSubItems.length > 0 &&
                resolvedSubItems.every((sub) => sub.isHidden)),
          });
        } else {
          resolvedItems.push({
            ...item,
            title: itemTitle,
            isHidden: itemHidden,
          });
        }
      }

      return {
        ...group,
        items: resolvedItems,
      };
    })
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
  currentSection: string | null,
  customization: NavigationCustomization = DEFAULT_NAVIGATION_CUSTOMIZATION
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

  if (
    pathname.startsWith("/services/warranty/") &&
    pathname.endsWith("/price-list")
  ) {
    return [
      {
        label: getResolvedNavTitle("ses-services", customization, "Сервіси SES"),
      },
      {
        label: getResolvedNavTitle(
          "warranty-protection",
          customization,
          "Гарантійний захист SES"
        ),
        href: "/services/warranty",
      },
      { label: "Прайс-лист" },
    ];
  }

  if (pathname === "/info/promos/table" || pathname.startsWith("/info/promos/table/")) {
    return [
      {
        label: getResolvedNavTitle("info", customization, "Інформація"),
      },
      {
        label: getResolvedNavTitle("info-promos", customization, "Акції та промо"),
        href: "/info/promos",
      },
      { label: "Таблиця акцій" },
    ];
  }

  for (const group of NAV_GROUPS) {
    const isKbGroup = group.id === KNOWLEDGE_BASE_GROUP_ID;

    for (const item of group.items) {
      const itemTitle = isKbGroup
        ? getResolvedNavTitle(item.id, customization, item.title)
        : item.title;

      if (item.href && item.href !== "/" && pathname.startsWith(item.href)) {
        return group.label
          ? [{ label: group.label }, { label: itemTitle }]
          : [{ label: itemTitle }];
      }
      const matchedSub = item.items?.find(
        (sub) =>
          !sub.section &&
          (pathname === sub.href || pathname.startsWith(`${sub.href}/`))
      );
      if (matchedSub) {
        const subTitle = isKbGroup
          ? getResolvedNavTitle(matchedSub.id, customization, matchedSub.title)
          : matchedSub.title;
        return [{ label: itemTitle }, { label: subTitle }];
      }
    }
  }

  if (pathname === "/" && currentSection) {
    return [{ label: "Головна", href: "/" }];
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
