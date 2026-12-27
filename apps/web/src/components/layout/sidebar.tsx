"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Home, Settings, Users } from "lucide-react";
import { USER_ROLE_LABELS, type UserProfile } from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

interface SidebarProps {
  user: UserProfile;
  onNavigate?: () => void;
}

const mainNavItems = [
  {
    href: "/",
    label: "Головна",
    icon: Home,
  },
];

export function Sidebar({ user, onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const isSettingsActive = pathname.startsWith("/settings");

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-md border bg-background">
          <BookOpen className="h-4 w-4" />
        </div>
        <div className="flex flex-col">
          <span className="text-sm font-semibold leading-none tracking-tight">
            SES-helper
          </span>
          <span className="mt-0.5 text-[11px] text-muted-foreground">
            Інформаційна база
          </span>
        </div>
      </div>

      <Separator />

      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Основна навігація">
        <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Навігація
        </p>
        {mainNavItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-all duration-150 active:scale-[0.99]",
                isActive
                  ? "bg-accent font-medium text-accent-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="pt-4">
          <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Розділи бази
          </p>
          <p className="rounded-md border border-dashed px-3 py-3 text-xs text-muted-foreground">
            Категорії та документи з&apos;являться на наступних етапах розробки.
          </p>
        </div>

        {user.role === "admin" ? (
          <div className="pt-4">
            <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Адміністрування
            </p>
            <Link
              href="/admin/users"
              onClick={onNavigate}
              className={cn(
                "group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-all duration-150 active:scale-[0.99]",
                pathname.startsWith("/admin/users")
                  ? "bg-accent font-medium text-accent-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              )}
            >
              <Users className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105" />
              <span>Користувачі</span>
            </Link>
          </div>
        ) : null}
      </nav>

      <Separator />

      <div className="p-3">
        <Link
          href="/settings"
          onClick={onNavigate}
          title="Налаштування"
          aria-current={isSettingsActive ? "page" : undefined}
          className={cn(
            "group flex items-center justify-between gap-2 rounded-md p-2 transition-all duration-150 active:scale-[0.99]",
            isSettingsActive
              ? "bg-accent text-accent-foreground"
              : "hover:bg-accent/60"
          )}
        >
          <div className="min-w-0 space-y-1">
            <p className="truncate text-sm font-medium leading-tight">
              {user.fullName || user.email}
            </p>
            {user.fullName ? (
              <p className="truncate text-xs text-muted-foreground">
                {user.email}
              </p>
            ) : null}
            <div className="pt-0.5">
              <Badge variant="secondary">{USER_ROLE_LABELS[user.role]}</Badge>
            </div>
          </div>
          <Settings
            className={cn(
              "h-4 w-4 shrink-0 transition-transform duration-200 group-hover:rotate-45",
              isSettingsActive
                ? "text-foreground"
                : "text-muted-foreground group-hover:text-foreground"
            )}
          />
        </Link>
      </div>
    </div>
  );
}
