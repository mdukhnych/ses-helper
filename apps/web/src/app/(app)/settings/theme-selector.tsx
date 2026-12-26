"use client";

import * as React from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const THEME_OPTIONS = [
  {
    value: "light",
    label: "Світла",
    description: "Чистий світлий інтерфейс",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Темна",
    description: "Комфортна робота у темряві",
    icon: Moon,
  },
  {
    value: "system",
    label: "Системна",
    description: "Як у налаштуваннях пристрою",
    icon: Monitor,
  },
] as const;

const emptySubscribe = () => () => {};

export function ThemeSelector() {
  const { theme, setTheme } = useTheme();
  const isMounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const currentTheme = isMounted ? (theme ?? "system") : null;

  return (
    <div
      role="radiogroup"
      aria-label="Вибір теми оформлення"
      className="grid gap-3 sm:grid-cols-3"
    >
      {THEME_OPTIONS.map((option) => {
        const Icon = option.icon;
        const isActive = currentTheme === option.value;

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => setTheme(option.value)}
            className={cn(
              "group relative flex cursor-pointer flex-col items-start gap-2 rounded-lg border p-3.5 text-left transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive
                ? "border-primary bg-accent/60 shadow-xs"
                : "border-border bg-background hover:border-foreground/30 hover:bg-accent/30"
            )}
          >
            <div className="flex w-full items-center justify-between">
              <div
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-md border transition-colors duration-150",
                  isActive
                    ? "border-primary/20 bg-primary text-primary-foreground"
                    : "border-border bg-muted text-muted-foreground group-hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
              </div>

              {isActive ? (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground animate-in zoom-in-75 fade-in-0 duration-150">
                  <Check className="h-3 w-3" />
                </span>
              ) : null}
            </div>

            <div className="space-y-0.5">
              <p className="text-sm font-medium leading-none">{option.label}</p>
              <p className="text-xs text-muted-foreground">
                {option.description}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
