import * as React from "react";
import { AppShell } from "@/components/layout/app-shell";
import { requireActiveUser } from "@/lib/supabase/auth";

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const user = await requireActiveUser();
  return <AppShell user={user}>{children}</AppShell>;
}

export default function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
          Завантаження SES-helper...
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </React.Suspense>
  );
}
