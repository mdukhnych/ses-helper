import * as React from "react";
import type { UserProfile } from "@ses-helper/shared";
import { Header } from "./header";
import { Sidebar } from "./sidebar";

interface AppShellProps {
  user: UserProfile;
  children: React.ReactNode;
}

export function AppShell({ user, children }: AppShellProps) {
  return (
    <div className="flex min-h-dvh w-full bg-background text-foreground">
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-sidebar-border">
        <div className="sticky top-0 h-dvh">
          <Sidebar user={user} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <Header user={user} />
        <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
