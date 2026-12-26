import * as React from "react";
import type { Metadata } from "next";
import { LoginFormSkeleton } from "@/components/ui/page-loader";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Вхід — SES-helper",
};

export default function LoginPage() {
  return (
    <React.Suspense fallback={<LoginFormSkeleton />}>
      <LoginForm />
    </React.Suspense>
  );
}
