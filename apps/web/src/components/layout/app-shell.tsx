import * as React from "react";
import type { UserProfile } from "@ses-helper/shared";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { Header } from "./header";

interface AppShellProps {
  user: UserProfile;
  defaultSidebarOpen?: boolean;
  children: React.ReactNode;
}

export function AppShell({
  user,
  defaultSidebarOpen = true,
  children,
}: AppShellProps) {
  return (
    <SidebarProvider defaultOpen={defaultSidebarOpen}>
      <AppSidebar user={user} />
      <SidebarInset>
        <Header user={user} />
        <main className="w-full flex-1 p-4 sm:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
