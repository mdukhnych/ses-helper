import * as React from "react";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { PageSkeleton } from "@/components/ui/page-loader";
import { loadDashboardData } from "@/lib/dashboard/load-dashboard";
import { requireActiveUser } from "@/lib/supabase/auth";

async function HomeContent() {
  const user = await requireActiveUser();
  const dashboardData = await loadDashboardData(user);

  return <DashboardView data={dashboardData} />;
}

export default function HomePage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <HomeContent />
    </React.Suspense>
  );
}
