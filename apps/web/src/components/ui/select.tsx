"use client";

import * as React from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface AppSelectOption {
  value: string;
  label: string;
  /** Додаткова коротка підказка праворуч (напр. кількість елементів). */
  hint?: string;
  disabled?: boolean;
}

export interface AppSelectProps {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  options: AppSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
  size?: "xs" | "sm" | "default";
  ariaLabel?: string;
  className?: string;
  contentClassName?: string;
  align?: "start" | "center" | "end";
}

const SIZE_CLASSES: Record<NonNullable<AppSelectProps["size"]>, string> = {
  xs: "h-7 px-2 text-xs",
  sm: "h-8 px-2.5 text-xs",
  default: "h-9 px-3 text-sm",
};

/**
 * Уніфікований стилізований випадаючий список на базі DropdownMenu (shadcn/ui),
 * сумісний зі світлою/темною темою, мобільними екранами та Server Actions (`name`).
 */
export function AppSelect({
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  options,
  placeholder = "Оберіть значення",
  disabled = false,
  icon,
  size = "default",
  ariaLabel,
  className,
  contentClassName,
  align = "start",
}: AppSelectProps) {
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = React.useState(defaultValue ?? "");
  const currentValue = isControlled ? value : internalValue;

  const selectedOption = React.useMemo(
    () => options.find((opt) => opt.value === currentValue) ?? null,
    [options, currentValue]
  );

  const handleSelect = (nextValue: string) => {
    if (!isControlled) {
      setInternalValue(nextValue);
    }
    onValueChange?.(nextValue);
  };

  return (
    <>
      {name ? <input type="hidden" name={name} value={currentValue} /> : null}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild disabled={disabled}>
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-label={ariaLabel}
            className={cn(
              "group inline-flex w-full items-center justify-between gap-2 rounded-md border border-input bg-background font-normal text-foreground shadow-xs transition-[border-color,box-shadow,background-color] duration-150 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
              SIZE_CLASSES[size],
              className
            )}
          >
            <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
              {icon ? (
                <span className="flex shrink-0 items-center text-muted-foreground">
                  {icon}
                </span>
              ) : null}
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  !selectedOption && "text-muted-foreground"
                )}
              >
                {selectedOption ? selectedOption.label : placeholder}
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-180" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align={align}
          className={cn(
            "max-h-72 min-w-[var(--radix-dropdown-menu-trigger-width)] max-w-[min(22rem,calc(100vw-2rem))] overflow-y-auto",
            contentClassName
          )}
        >
          {options.map((option) => {
            const isSelected = option.value === currentValue;
            return (
              <DropdownMenuItem
                key={option.value}
                disabled={option.disabled}
                onSelect={() => handleSelect(option.value)}
                className={cn(
                  "flex items-center justify-between gap-2 py-2 text-xs sm:py-1.5 sm:text-sm",
                  isSelected && "bg-accent/70 font-medium text-accent-foreground"
                )}
              >
                <span className="min-w-0 truncate">{option.label}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {option.hint ? (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                      {option.hint}
                    </span>
                  ) : null}
                  <Check
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      isSelected ? "opacity-100 text-foreground" : "opacity-0"
                    )}
                  />
                </span>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
