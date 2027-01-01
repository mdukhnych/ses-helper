"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  CornerDownLeft,
  FileText,
  Loader2,
  Megaphone,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Table2,
  Trophy,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  DEFAULT_NAVIGATION_CUSTOMIZATION,
  type GlobalSearchCategory,
  type GlobalSearchResponse,
  type GlobalSearchResultItem,
  type NavigationCustomization,
  type UserRole,
} from "@ses-helper/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { getVisibleNavGroups } from "@/config/navigation";
import { cn } from "@/lib/utils";

interface SearchEntry {
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  group: string;
  href: string;
  icon: LucideIcon;
  searchText?: string;
  isHidden?: boolean;
}

interface SearchCommandProps {
  role: UserRole;
  navigationCustomization?: NavigationCustomization;
}

const CATEGORY_ICON: Record<GlobalSearchCategory, LucideIcon> = {
  navigation: Search,
  warranty: ShieldCheck,
  warranty_price_list: Table2,
  setup: Smartphone,
  ekta: Wrench,
  promos: Megaphone,
  promo_table: Table2,
  instructions: BookOpen,
  documents: FileText,
  motivations: Award,
  ratings: Trophy,
  users: Users,
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function HighlightedMatch({
  text,
  tokens,
}: {
  text: string;
  tokens: string[];
}) {
  if (tokens.length === 0) {
    return <>{text}</>;
  }
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join("|")})`, "gi");
  const parts = text.split(pattern);

  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = tokens.some(
          (token) => part.toLowerCase() === token.toLowerCase()
        );
        return isMatch ? (
          <mark
            key={idx}
            className="rounded-xs bg-amber-300/60 px-0.5 text-inherit dark:bg-amber-400/30"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        );
      })}
    </>
  );
}

function buildNavigationEntries(
  role: UserRole,
  navigationCustomization: NavigationCustomization
): SearchEntry[] {
  const groups = getVisibleNavGroups(role, navigationCustomization);
  const entries: SearchEntry[] = [];

  for (const group of groups) {
    const groupName = group.label ?? "Основне";
    for (const item of group.items) {
      if (item.items && item.items.length > 0) {
        for (const subItem of item.items) {
          entries.push({
            id: `nav-${item.id}-${subItem.id}`,
            title: subItem.title,
            group: item.title,
            href: subItem.href,
            icon: item.icon,
            searchText: `${groupName} ${item.title} ${subItem.title}`.toLowerCase(),
            isHidden: subItem.isHidden,
          });
        }
      } else {
        entries.push({
          id: `nav-${item.id}`,
          title: item.title,
          group: groupName,
          href: item.href ?? "/",
          icon: item.icon,
          searchText: `${groupName} ${item.title}`.toLowerCase(),
          isHidden: item.isHidden,
        });
      }
    }
  }

  entries.push({
    id: "nav-settings",
    title: "Налаштування",
    group: "Профіль",
    href: "/settings",
    icon: Settings,
    searchText: "налаштування профіль тема пароль вихід світла темна",
  });

  return entries;
}

export function SearchCommand({
  role,
  navigationCustomization = DEFAULT_NAVIGATION_CUSTOMIZATION,
}: SearchCommandProps) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [remoteState, setRemoteState] = React.useState<{
    query: string;
    items: GlobalSearchResultItem[];
    hasError: boolean;
  }>({
    query: "",
    items: [],
    hasError: false,
  });

  const navEntries = React.useMemo(
    () => buildNavigationEntries(role, navigationCustomization),
    [role, navigationCustomization]
  );

  const trimmedQuery = query.trim();
  const tokens = React.useMemo(
    () =>
      trimmedQuery
        .toLowerCase()
        .split(/\s+/)
        .filter((token) => token.length > 0),
    [trimmedQuery]
  );

  const shouldFetchRemote = open && trimmedQuery.length >= 2;
  const isFetchingRemote =
    shouldFetchRemote && remoteState.query !== trimmedQuery;

  React.useEffect(() => {
    if (!shouldFetchRemote) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(trimmedQuery)}`,
          {
            method: "GET",
            credentials: "same-origin",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          setRemoteState({
            query: trimmedQuery,
            items: [],
            hasError: true,
          });
          return;
        }

        const data = (await response.json()) as GlobalSearchResponse;
        setRemoteState({
          query: trimmedQuery,
          items: Array.isArray(data.items) ? data.items : [],
          hasError: false,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setRemoteState({
          query: trimmedQuery,
          items: [],
          hasError: true,
        });
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [shouldFetchRemote, trimmedQuery]);

  const filteredNavEntries = React.useMemo(() => {
    if (tokens.length === 0) {
      return navEntries;
    }
    return navEntries.filter((entry) =>
      tokens.every((token) => (entry.searchText ?? "").includes(token))
    );
  }, [navEntries, tokens]);

  const remoteEntries = React.useMemo<SearchEntry[]>(() => {
    if (!shouldFetchRemote || remoteState.query !== trimmedQuery) {
      return [];
    }
    return remoteState.items.map((item) => ({
      id: item.id,
      title: item.title,
      subtitle: item.subtitle,
      meta: item.meta,
      group: item.groupLabel,
      href: item.href,
      icon: CATEGORY_ICON[item.category] ?? Search,
      isHidden: item.isHidden,
    }));
  }, [shouldFetchRemote, remoteState, trimmedQuery]);

  const combinedEntries = React.useMemo<SearchEntry[]>(() => {
    if (trimmedQuery.length === 0) {
      return filteredNavEntries;
    }
    // Коли користувач шукає конкретний контент — результати з БД показуємо першими, а збіги меню — поруч
    return [...remoteEntries, ...filteredNavEntries];
  }, [trimmedQuery.length, remoteEntries, filteredNavEntries]);

  const groupedEntries = React.useMemo(() => {
    const map = new Map<string, Array<SearchEntry & { flatIndex: number }>>();
    combinedEntries.forEach((entry, flatIndex) => {
      const list = map.get(entry.group) ?? [];
      list.push({ ...entry, flatIndex });
      map.set(entry.group, list);
    });
    return Array.from(map.entries());
  }, [combinedEntries]);

  const safeActiveIndex =
    combinedEntries.length > 0
      ? Math.min(activeIndex, combinedEntries.length - 1)
      : 0;

  const handleOpenChange = React.useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setQuery("");
      setActiveIndex(0);
    }
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = typeof event.key === "string" ? event.key.toLowerCase() : "";
      const isKShortcut =
        event.code === "KeyK" || key === "k" || key === "л";
      if (isKShortcut && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (next) {
            setQuery("");
            setActiveIndex(0);
          }
          return next;
        });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleSelect = React.useCallback(
    (entry: SearchEntry) => {
      setOpen(false);
      setQuery("");
      router.push(entry.href);
    },
    [router]
  );

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (combinedEntries.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % combinedEntries.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(
        (prev) => (prev - 1 + combinedEntries.length) % combinedEntries.length
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = combinedEntries[safeActiveIndex];
      if (target) {
        handleSelect(target);
      }
    }
  };

  return (
    <>
      {/* Десктопна кнопка-поле пошуку з підказкою хоткею */}
      <button
        type="button"
        onClick={() => handleOpenChange(true)}
        className="hidden h-8 w-48 items-center gap-2 rounded-md border border-input bg-muted/40 px-2.5 text-xs text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex lg:w-64"
        aria-label="Глобальний пошук (Ctrl+K)"
      >
        <Search className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Пошук по базі...</span>
        <kbd className="pointer-events-none ml-auto hidden h-5 select-none items-center gap-0.5 rounded border bg-background px-1.5 font-mono text-[10px] font-medium text-muted-foreground md:inline-flex">
          Ctrl K
        </kbd>
      </button>

      {/* Компактна іконка лупи на мобільних екранах */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => handleOpenChange(true)}
        className="h-8 w-8 sm:hidden"
        aria-label="Глобальний пошук"
      >
        <Search className="h-4 w-4" />
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="top-3 translate-y-0 gap-0 overflow-hidden p-0 sm:top-1/2 sm:-translate-y-1/2 sm:max-w-xl">
          <DialogTitle className="sr-only">Глобальний пошук</DialogTitle>
          <DialogDescription className="sr-only">
            Пошук по всіх розділах, сервісах, прайс-листах, інструкціях і
            користувачах SES-helper
          </DialogDescription>

          <div className="flex items-center border-b px-3 pr-11">
            {isFetchingRemote ? (
              <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
            ) : (
              <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <input
              type="text"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="Пошук по сервісах, кодах, прайсах, роботах..."
              autoFocus
              className="flex h-12 w-full bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setActiveIndex(0);
                }}
                aria-label="Очистити запит"
                className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div
            role="listbox"
            aria-label="Результати пошуку"
            className="max-h-[55dvh] overflow-y-auto p-2 sm:max-h-96"
          >
            {groupedEntries.length === 0 ? (
              <div className="space-y-1 px-4 py-8 text-center">
                {isFetchingRemote ? (
                  <p className="text-sm text-muted-foreground">
                    Пошук по базі знань...
                  </p>
                ) : remoteState.hasError &&
                  remoteState.query === trimmedQuery ? (
                  <p className="text-sm text-destructive">
                    Не вдалося виконати пошук. Спробуйте ще раз.
                  </p>
                ) : (
                  <>
                    <p className="text-sm font-medium">
                      За запитом «{trimmedQuery}» нічого не знайдено
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {trimmedQuery.length < 2
                        ? "Введіть щонайменше 2 символи для пошуку по послугах, кодах і прайс-листах."
                        : "Спробуйте інше слово, код товару або частину назви."}
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {groupedEntries.map(([groupName, items]) => (
                  <div key={groupName}>
                    <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                      {groupName}
                    </p>
                    <div className="space-y-0.5">
                      {items.map((item) => {
                        const Icon = item.icon;
                        const isSelected = item.flatIndex === safeActiveIndex;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onMouseEnter={() => setActiveIndex(item.flatIndex)}
                            onClick={() => handleSelect(item)}
                            className={cn(
                              "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors duration-100",
                              isSelected
                                ? "bg-accent text-accent-foreground"
                                : "text-foreground/90 hover:bg-accent/60"
                            )}
                          >
                            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    "min-w-0 truncate font-medium",
                                    item.isHidden && "text-muted-foreground"
                                  )}
                                >
                                  <HighlightedMatch
                                    text={item.title}
                                    tokens={tokens}
                                  />
                                </span>
                                {item.isHidden ? (
                                  <span className="shrink-0 rounded border border-border px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
                                    Приховано
                                  </span>
                                ) : null}
                              </div>
                              {item.subtitle ? (
                                <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                                  <HighlightedMatch
                                    text={item.subtitle}
                                    tokens={tokens}
                                  />
                                </p>
                              ) : null}
                            </div>

                            {item.meta ? (
                              <span className="mt-0.5 shrink-0 text-xs font-semibold tabular-nums text-foreground/85">
                                {item.meta}
                              </span>
                            ) : null}

                            {isSelected ? (
                              <CornerDownLeft className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="hidden items-center justify-between border-t bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground sm:flex">
            <span>↑↓ навігація · Enter відкрити · Esc закрити</span>
            <span>
              {trimmedQuery.length >= 2
                ? `Знайдено: ${combinedEntries.length}`
                : "Пошук по всій базі знань"}
            </span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
