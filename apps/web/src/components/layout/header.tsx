"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  DEFAULT_NAVIGATION_CUSTOMIZATION,
  USER_ROLE_LABELS,
  type NavigationCustomization,
  type UserProfile,
} from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { getBreadcrumbs } from "@/config/navigation";
import { SearchCommand } from "./search-command";

interface HeaderProps {
  user: UserProfile;
  navigationCustomization?: NavigationCustomization;
}

export function Header({
  user,
  navigationCustomization = DEFAULT_NAVIGATION_CUSTOMIZATION,
}: HeaderProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentSection = searchParams.get("section");
  const breadcrumbs = React.useMemo(
    () => getBreadcrumbs(pathname, currentSection, navigationCustomization),
    [pathname, currentSection, navigationCustomization]
  );

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:rounded-t-xl md:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-1 h-4" />
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <React.Fragment key={`${crumb.label}-${index}`}>
                  <BreadcrumbItem
                    className={isLast ? "min-w-0" : "hidden sm:inline-flex"}
                  >
                    {isLast ? (
                      <BreadcrumbPage className="truncate">
                        {crumb.label}
                      </BreadcrumbPage>
                    ) : crumb.href ? (
                      <BreadcrumbLink asChild>
                        <Link href={crumb.href}>{crumb.label}</Link>
                      </BreadcrumbLink>
                    ) : (
                      <span>{crumb.label}</span>
                    )}
                  </BreadcrumbItem>
                  {!isLast ? (
                    <BreadcrumbSeparator className="hidden sm:list-item" />
                  ) : null}
                </React.Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <SearchCommand
          role={user.role}
          navigationCustomization={navigationCustomization}
        />
        <Badge variant="outline" className="hidden sm:inline-flex">
          {USER_ROLE_LABELS[user.role]}
        </Badge>
      </div>
    </header>
  );
}
