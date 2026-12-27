import * as React from "react";
import { cookies } from "next/headers";
import { AppShell } from "@/components/layout/app-shell";
import { AppShellSpinner } from "@/components/ui/page-loader";
import { requireActiveUser } from "@/lib/supabase/auth";

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const user = await requireActiveUser();
  const cookieStore = await cookies();
  const defaultSidebarOpen =
    cookieStore.get("sidebar_state")?.value !== "false";

  return (
    <AppShell user={user} defaultSidebarOpen={defaultSidebarOpen}>
      {children}
    </AppShell>
  );
}

export default function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <React.Suspense fallback={<AppShellSpinner />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </React.Suspense>
  );
}
