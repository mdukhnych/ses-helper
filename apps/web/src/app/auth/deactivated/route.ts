import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Очищає сесію деактивованого користувача на сервері й перенаправляє на `/login`.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const loginUrl = new URL("/login?reason=deactivated", request.nextUrl.origin);
  return NextResponse.redirect(loginUrl);
}
