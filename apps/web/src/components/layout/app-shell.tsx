import * as React from "react";
import {
  DEFAULT_NAVIGATION_CUSTOMIZATION,
  type NavigationCustomization,
  type UserProfile,
} from "@ses-helper/shared";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { Header } from "./header";

interface AppShellProps {
  user: UserProfile;
  defaultSidebarOpen?: boolean;
  navigationCustomization?: NavigationCustomization;
  children: React.ReactNode;
}

export function AppShell({
  user,
  defaultSidebarOpen = true,
  navigationCustomization = DEFAULT_NAVIGATION_CUSTOMIZATION,
  children,
}: AppShellProps) {
  return (
    <SidebarProvider defaultOpen={defaultSidebarOpen}>
      <AppSidebar
        user={user}
        navigationCustomization={navigationCustomization}
      />
      <SidebarInset>
        <Header
          user={user}
          navigationCustomization={navigationCustomization}
        />
        <main className="w-full flex-1 p-4 sm:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
