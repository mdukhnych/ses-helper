"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BookOpen, ChevronRight, EyeOff, Settings } from "lucide-react";
import {
  DEFAULT_NAVIGATION_CUSTOMIZATION,
  USER_ROLE_LABELS,
  type NavigationCustomization,
  type UserProfile,
} from "@ses-helper/shared";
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
  KNOWLEDGE_BASE_GROUP_ID,
  getUserInitials,
  getVisibleNavGroups,
  isNavItemActive,
  isNavSubItemActive,
  type NavItem,
} from "@/config/navigation";
import { cn } from "@/lib/utils";
import { ManageNavigationDialog } from "./manage-navigation-dialog";

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  user: UserProfile;
  navigationCustomization?: NavigationCustomization;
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
        <SidebarMenuButton
          asChild
          isActive={isActive}
          tooltip={
            item.isHidden ? `${item.title} (приховано)` : item.title
          }
          className={cn(item.isHidden && "opacity-65")}
        >
          <Link href={item.href ?? "/"} onClick={onMobileNavigate}>
            <Icon />
            <span className="min-w-0 flex-1 break-words group-data-[collapsible=icon]:hidden">
              {item.title}
            </span>
            {item.isHidden ? (
              <EyeOff
                className="ml-auto size-3.5 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden"
                aria-label="Приховано від користувачів"
              />
            ) : null}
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
                <SidebarMenuButton
                  isActive={isActive}
                  className={cn(item.isHidden && "opacity-65")}
                >
                  <Icon />
                  <span className="sr-only">{item.title}</span>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right" align="center">
              {item.isHidden ? `${item.title} (приховано)` : item.title}
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            side="right"
            align="start"
            sideOffset={8}
            className="min-w-48"
          >
            <DropdownMenuLabel className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{item.title}</span>
              {item.isHidden ? (
                <EyeOff
                  className="size-3 shrink-0"
                  aria-label="Приховано від користувачів"
                />
              ) : null}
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
                    subActive &&
                      "bg-accent font-medium text-accent-foreground",
                    subItem.isHidden && "opacity-65"
                  )}
                >
                  <Link
                    href={subItem.href}
                    onClick={onMobileNavigate}
                    className="flex items-center justify-between gap-2"
                  >
                    <span>{subItem.title}</span>
                    {subItem.isHidden ? (
                      <EyeOff
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-label="Приховано від користувачів"
                      />
                    ) : null}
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
          <SidebarMenuButton
            tooltip={item.isHidden ? `${item.title} (приховано)` : item.title}
            className={cn(item.isHidden && "opacity-65")}
          >
            <Icon />
            <span className="min-w-0 flex-1 break-words group-data-[collapsible=icon]:hidden">
              {item.title}
            </span>
            {item.isHidden ? (
              <EyeOff
                className="size-3.5 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden"
                aria-label="Приховано від користувачів"
              />
            ) : null}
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
                  <SidebarMenuSubButton
                    asChild
                    isActive={subActive}
                    className={cn(subItem.isHidden && "opacity-65")}
                  >
                    <Link
                      href={subItem.href}
                      onClick={onMobileNavigate}
                      title={
                        subItem.isHidden
                          ? `${subItem.title} — приховано від користувачів`
                          : undefined
                      }
                    >
                      <span className="min-w-0 flex-1 break-words">
                        {subItem.title}
                      </span>
                      {subItem.isHidden ? (
                        <EyeOff
                          className="ml-auto size-3.5 shrink-0 text-muted-foreground"
                          aria-label="Приховано від користувачів"
                        />
                      ) : null}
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

export function AppSidebar({
  user,
  navigationCustomization = DEFAULT_NAVIGATION_CUSTOMIZATION,
  ...props
}: AppSidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isMobile, setOpenMobile } = useSidebar();

  const currentSection = searchParams.get("section");
  const navGroups = React.useMemo(
    () => getVisibleNavGroups(user.role, navigationCustomization),
    [user.role, navigationCustomization]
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
              <div className="flex items-center justify-between pr-1">
                <SidebarGroupLabel className="min-w-0 flex-1">
                  {group.label}
                </SidebarGroupLabel>
                {group.id === KNOWLEDGE_BASE_GROUP_ID &&
                user.role === "admin" ? (
                  <ManageNavigationDialog
                    customization={navigationCustomization}
                  />
                ) : null}
              </div>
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
