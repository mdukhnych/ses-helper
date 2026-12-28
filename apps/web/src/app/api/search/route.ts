import { NextResponse, type NextRequest } from "next/server";
import type { GlobalSearchResponse } from "@ses-helper/shared";
import { runGlobalSearch } from "@/lib/search/global-search";
import { getCurrentUserProfile } from "@/lib/supabase/auth";

const MAX_QUERY_LENGTH = 120;

export async function GET(request: NextRequest) {
  const user = await getCurrentUserProfile();
  if (!user || !user.isActive) {
    return NextResponse.json(
      { error: "Необхідна авторизація." },
      {
        status: 401,
        headers: { "Cache-Control": "private, no-store" },
      }
    );
  }

  const rawQuery = (request.nextUrl.searchParams.get("q") ?? "")
    .trim()
    .slice(0, MAX_QUERY_LENGTH);

  if (rawQuery.length < 2) {
    const emptyBody: GlobalSearchResponse = { query: rawQuery, items: [] };
    return NextResponse.json(emptyBody, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const items = await runGlobalSearch(user, rawQuery);
  const body: GlobalSearchResponse = { query: rawQuery, items };

  return NextResponse.json(body, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
