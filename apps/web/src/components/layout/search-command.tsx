"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CornerDownLeft,
  Search,
  Settings,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  DEFAULT_NAVIGATION_CUSTOMIZATION,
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
  group: string;
  href: string;
  icon: LucideIcon;
  searchText: string;
  isHidden?: boolean;
}

interface SearchCommandProps {
  role: UserRole;
  navigationCustomization?: NavigationCustomization;
}

function buildSearchEntries(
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
            id: `${item.id}-${subItem.id}`,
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
          id: item.id,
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
    id: "settings",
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

  const allEntries = React.useMemo(
    () => buildSearchEntries(role, navigationCustomization),
    [role, navigationCustomization]
  );

  const filteredEntries = React.useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return allEntries;
    }
    const tokens = normalized.split(/\s+/).filter(Boolean);
    return allEntries.filter((entry) =>
      tokens.every((token) => entry.searchText.includes(token))
    );
  }, [allEntries, query]);

  const groupedEntries = React.useMemo(() => {
    const map = new Map<string, Array<SearchEntry & { flatIndex: number }>>();
    filteredEntries.forEach((entry, flatIndex) => {
      const list = map.get(entry.group) ?? [];
      list.push({ ...entry, flatIndex });
      map.set(entry.group, list);
    });
    return Array.from(map.entries());
  }, [filteredEntries]);

  const safeActiveIndex =
    filteredEntries.length > 0
      ? Math.min(activeIndex, filteredEntries.length - 1)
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
      if (
        (event.key?.toLowerCase() === "k" || event.code === "KeyK") &&
        (event.metaKey || event.ctrlKey)
      ) {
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
      router.push(entry.href);
    },
    [router]
  );

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (filteredEntries.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredEntries.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(
        (prev) => (prev - 1 + filteredEntries.length) % filteredEntries.length
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const selected = filteredEntries[safeActiveIndex];
      if (selected) {
        handleSelect(selected);
      }
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => handleOpenChange(true)}
        className="hidden h-8 w-48 justify-between gap-2 px-2.5 text-xs font-normal text-muted-foreground hover:text-foreground sm:inline-flex md:w-60"
        aria-label="Пошук по базі"
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Пошук по базі...</span>
        </span>
        <kbd className="pointer-events-none inline-flex h-5 shrink-0 select-none items-center rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
          Ctrl K
        </kbd>
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => handleOpenChange(true)}
        className="h-8 w-8 sm:hidden"
        aria-label="Пошук по базі"
      >
        <Search className="h-4 w-4" />
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogTitle className="sr-only">Пошук по базі знань</DialogTitle>
          <DialogDescription className="sr-only">
            Швидкий перехід по розділах та сторінках SES-helper
          </DialogDescription>

          <div className="flex items-center border-b px-3 pr-11">
            <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="Пошук розділів і сторінок..."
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
            className="max-h-80 overflow-y-auto p-2"
          >
            {groupedEntries.length === 0 ? (
              <div className="space-y-1 px-4 py-8 text-center">
                <p className="text-sm font-medium">
                  За запитом «{query.trim()}» нічого не знайдено
                </p>
                <p className="text-xs text-muted-foreground">
                  Повнотекстовий пошук по статтях і файлах з&apos;явиться після
                  додавання бази знань.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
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
                              "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors duration-100",
                              isSelected
                                ? "bg-accent font-medium text-accent-foreground"
                                : "text-foreground/90 hover:bg-accent/60"
                            )}
                          >
                            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <span
                              className={cn(
                                "min-w-0 flex-1 truncate",
                                item.isHidden && "text-muted-foreground"
                              )}
                            >
                              {item.title}
                            </span>
                            {item.isHidden ? (
                              <span className="shrink-0 rounded border border-border px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
                                Приховано
                              </span>
                            ) : null}
                            {isSelected ? (
                              <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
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
            <span>Розділи та сторінки</span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
