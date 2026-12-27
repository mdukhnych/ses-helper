"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BookOpen, ChevronRight, Settings } from "lucide-react";
import { USER_ROLE_LABELS, type UserProfile } from "@ses-helper/shared";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getUserInitials,
  getVisibleNavGroups,
  isNavItemActive,
  isNavSubItemActive,
  type NavItem,
} from "@/config/navigation";
import { cn } from "@/lib/utils";

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  user: UserProfile;
}

interface NavTreeItemProps {
  item: NavItem;
  pathname: string;
  currentSection: string | null;
  onMobileNavigate: () => void;
}

function NavTreeItem({
  item,
  pathname,
  currentSection,
  onMobileNavigate,
}: NavTreeItemProps) {
  const { state, isMobile } = useSidebar();
  const Icon = item.icon;
  const subItems = item.items;
  const hasChildren = Boolean(subItems && subItems.length > 0);
  const isActive = isNavItemActive(item, pathname, currentSection);

  // Пункт без підпунктів — прямий перехід на сторінку
  if (!hasChildren || !subItems) {
    return (
      <SidebarMenuItem>
        <SidebarMenuButton asChild isActive={isActive} tooltip={item.title}>
          <Link href={item.href ?? "/"} onClick={onMobileNavigate}>
            <Icon />
            <span className="min-w-0 flex-1 break-words group-data-[collapsible=icon]:hidden">
              {item.title}
            </span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }

  // Згорнутий десктопний режим іконок — спливаюче підменю праворуч із Tooltip
  if (state === "collapsed" && !isMobile) {
    return (
      <SidebarMenuItem>
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton isActive={isActive}>
                  <Icon />
                  <span className="sr-only">{item.title}</span>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right" align="center">
              {item.title}
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            side="right"
            align="start"
            sideOffset={8}
            className="min-w-48"
          >
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {item.title}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {subItems.map((subItem) => {
              const subActive = isNavSubItemActive(
                subItem,
                pathname,
                currentSection
              );
              return (
                <DropdownMenuItem
                  key={subItem.id}
                  asChild
                  className={cn(
                    subActive && "bg-accent font-medium text-accent-foreground"
                  )}
                >
                  <Link href={subItem.href} onClick={onMobileNavigate}>
                    {subItem.title}
                  </Link>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    );
  }

  // Розгорнутий сайдбар або мобільний Sheet — випадаючий список (акордеон)
  return (
    <Collapsible
      asChild
      defaultOpen={isActive}
      className="group/collapsible"
    >
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton tooltip={item.title}>
            <Icon />
            <span className="min-w-0 flex-1 break-words group-data-[collapsible=icon]:hidden">
              {item.title}
            </span>
            <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90 group-data-[collapsible=icon]:hidden" />
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarMenuSub>
            {subItems.map((subItem) => {
              const subActive = isNavSubItemActive(
                subItem,
                pathname,
                currentSection
              );
              return (
                <SidebarMenuSubItem key={subItem.id}>
                  <SidebarMenuSubButton asChild isActive={subActive}>
                    <Link href={subItem.href} onClick={onMobileNavigate}>
                      <span className="min-w-0 flex-1 break-words">
                        {subItem.title}
                      </span>
                    </Link>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              );
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  );
}

export function AppSidebar({ user, ...props }: AppSidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isMobile, setOpenMobile } = useSidebar();

  const currentSection = searchParams.get("section");
  const navGroups = React.useMemo(
    () => getVisibleNavGroups(user.role),
    [user.role]
  );

  const isSettingsActive = pathname.startsWith("/settings");
  const displayName = user.fullName || user.email;
  const secondaryText = user.fullName
    ? user.email
    : USER_ROLE_LABELS[user.role];
  const initials = getUserInitials(user.fullName, user.email);

  const handleMobileNavigate = React.useCallback(() => {
    if (isMobile) {
      setOpenMobile(false);
    }
  }, [isMobile, setOpenMobile]);

  return (
    <Sidebar variant="inset" collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="SES-helper">
              <Link href="/" onClick={handleMobileNavigate}>
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <BookOpen className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                  <span className="truncate font-semibold tracking-tight">
                    SES-helper
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    Інформаційна база
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {navGroups.map((group) => (
          <SidebarGroup key={group.id}>
            {group.label ? (
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            ) : null}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <NavTreeItem
                    key={item.id}
                    item={item}
                    pathname={pathname}
                    currentSection={currentSection}
                    onMobileNavigate={handleMobileNavigate}
                  />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              asChild
              isActive={isSettingsActive}
              tooltip={`${displayName} — Налаштування`}
              className="group/profile"
            >
              <Link
                href="/settings"
                onClick={handleMobileNavigate}
                aria-current={isSettingsActive ? "page" : undefined}
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background text-xs font-semibold text-foreground">
                  {initials}
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                  <span className="truncate font-medium">{displayName}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {secondaryText}
                  </span>
                </div>
                <Settings
                  className={cn(
                    "ml-auto size-4 shrink-0 transition-transform duration-200 group-hover/profile:rotate-45 group-data-[collapsible=icon]:hidden",
                    isSettingsActive
                      ? "text-foreground"
                      : "text-muted-foreground group-hover/profile:text-foreground"
                  )}
                />
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
