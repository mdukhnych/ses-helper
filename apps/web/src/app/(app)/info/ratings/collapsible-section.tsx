"use client";

import * as React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "ses-helper:ratings-sections:v1";

const listeners = new Set<() => void>();

function subscribeStorage(listener: () => void) {
  listeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getStorageSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function getServerSnapshot(): string | null {
  return null;
}

function writeStorageState(next: Record<string, boolean>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ігноруємо обмеження приватного режиму / переповнення сховища
  }
  for (const listener of listeners) {
    listener();
  }
}

/**
 * SSR-безпечний хук збереження стану розгорнутості секцій у `localStorage`
 * (через `useSyncExternalStore`, без hydration mismatch і без ефектів).
 */
export function useCollapsibleSectionsState(
  defaults: Record<string, boolean>
) {
  const raw = React.useSyncExternalStore(
    subscribeStorage,
    getStorageSnapshot,
    getServerSnapshot
  );

  const stored = React.useMemo<Record<string, boolean>>(() => {
    if (!raw) return {};
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return {};
      }
      const out: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "boolean") out[k] = v;
      }
      return out;
    } catch {
      return {};
    }
  }, [raw]);

  const isOpen = React.useCallback(
    (key: string): boolean => {
      if (Object.prototype.hasOwnProperty.call(stored, key)) {
        return stored[key];
      }
      return defaults[key] ?? false;
    },
    [stored, defaults]
  );

  const toggle = React.useCallback(
    (key: string) => {
      const current = Object.prototype.hasOwnProperty.call(stored, key)
        ? stored[key]
        : (defaults[key] ?? false);
      writeStorageState({ ...stored, [key]: !current });
    },
    [stored, defaults]
  );

  const setMany = React.useCallback(
    (keys: readonly string[], openValue: boolean) => {
      const next = { ...stored };
      for (const key of keys) {
        next[key] = openValue;
      }
      writeStorageState(next);
    },
    [stored]
  );

  return { isOpen, toggle, setMany };
}

interface CollapsibleRatingSectionProps {
  icon: React.ReactNode;
  title: string;
  badge?: React.ReactNode;
  /** Компактний підсумок у шапці (завжди помітний, особливо зручний коли блок згорнуто). */
  summary?: React.ReactNode;
  /** Кнопки дій праворуч (не вкладені в кнопку перемикання). */
  actions?: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  className?: string;
}

export function CollapsibleRatingSection({
  icon,
  title,
  badge,
  summary,
  actions,
  isOpen,
  onToggle,
  children,
  className,
}: CollapsibleRatingSectionProps) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card shadow-xs transition-colors dark:shadow-black/25",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="group flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md py-0.5"
        >
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border/80 bg-muted/40 text-muted-foreground transition-colors group-hover:border-primary/40 group-hover:bg-primary/10 group-hover:text-primary">
            {isOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </span>

          <span className="inline-flex items-center gap-2 min-w-0">
            <span className="shrink-0 text-muted-foreground">{icon}</span>
            <h2 className="truncate text-sm font-semibold text-foreground sm:text-base">
              {title}
            </h2>
          </span>

          {badge ? (
            <span className="inline-flex shrink-0 items-center gap-1.5">
              {badge}
            </span>
          ) : null}

          {!isOpen && summary ? (
            <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {summary}
            </span>
          ) : null}
        </button>

        {actions ? (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {actions}
          </div>
        ) : null}
      </div>

      {isOpen ? (
        <div className="border-t border-border/75 bg-background/35 p-3 sm:p-4">
          {children}
        </div>
      ) : null}
    </section>
  );
}
