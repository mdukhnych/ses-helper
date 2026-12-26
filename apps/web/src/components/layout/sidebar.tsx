"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Home, LogOut, Users } from "lucide-react";
import { USER_ROLE_LABELS, type UserProfile } from "@ses-helper/shared";
import { signOutAction } from "@/app/(auth)/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
          const isActive = pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                isActive
                  ? "bg-accent font-medium text-accent-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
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
                "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                pathname.startsWith("/admin/users")
                  ? "bg-accent font-medium text-accent-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              )}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span>Користувачі</span>
            </Link>
          </div>
        ) : null}
      </nav>

      <Separator />

      <div className="space-y-3 p-3">
        <div className="space-y-1 px-1">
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

        <form action={signOutAction}>
          <Button
            type="submit"
            variant="outline"
            size="sm"
            className="w-full justify-start"
          >
            <LogOut className="h-4 w-4" />
            <span>Вийти</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
