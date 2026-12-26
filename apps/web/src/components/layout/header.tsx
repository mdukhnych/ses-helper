"use client";

import * as React from "react";
import { Menu } from "lucide-react";
import { USER_ROLE_LABELS, type UserProfile } from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";
import { Sidebar } from "./sidebar";

interface HeaderProps {
  user: UserProfile;
}

export function Header({ user }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:px-6">
      <div className="flex items-center gap-2">
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Відкрити навігацію"
            >
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0">
            <SheetTitle className="sr-only">Навігація SES-helper</SheetTitle>
            <SheetDescription className="sr-only">
              Меню розділів інформаційної бази
            </SheetDescription>
            <Sidebar user={user} onNavigate={() => setMobileMenuOpen(false)} />
          </SheetContent>
        </Sheet>

        <span className="text-sm font-semibold tracking-tight md:hidden">
          SES-helper
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Badge variant="outline" className="hidden sm:inline-flex">
          {USER_ROLE_LABELS[user.role]}
        </Badge>
        <ThemeToggle />
      </div>
    </header>
  );
}
