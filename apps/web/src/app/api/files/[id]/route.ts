import { NextResponse, type NextRequest } from "next/server";
import type { StorageProviderType } from "@ses-helper/shared";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { createServerStorageProvider } from "@/lib/supabase/storage-server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildContentDisposition(
  dispositionType: "inline" | "attachment",
  originalName: string
): string {
  const safeName = originalName.replace(/[\r\n]/g, " ").trim() || "document";
  const asciiFallback =
    safeName
      .replace(/[^\x20-\x7E]/g, "_")
      .replace(/["\\;]/g, "")
      .trim() || "document";
  const utf8Encoded = encodeURIComponent(safeName).replace(
    /['()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json(
      { error: "Некоректний ідентифікатор файлу." },
      { status: 400 }
    );
  }

  const user = await getCurrentUserProfile();
  if (!user) {
    return NextResponse.json(
      { error: "Потрібна авторизація." },
      { status: 401 }
    );
  }
  if (!user.isActive) {
    return NextResponse.redirect(new URL("/auth/deactivated", request.url));
  }

  const supabase = await createClient();
  const { data: file, error } = await supabase
    .from("stored_files")
    .select(
      "id, storage_provider, storage_bucket, storage_key, original_name, mime_type"
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !file) {
    return NextResponse.json(
      { error: "Файл не знайдено або доступ обмежено." },
      { status: 404 }
    );
  }

  const providerType: StorageProviderType =
    file.storage_provider === "r2" ? "r2" : "supabase";
  const wantDownload = request.nextUrl.searchParams.get("download") === "1";

  try {
    const storage = await createServerStorageProvider(providerType);
    const signedUrl = await storage.getSignedUrl(
      file.storage_bucket,
      file.storage_key,
      { expiresInSeconds: 300 }
    );

    const upstreamHeaders = new Headers();
    const rangeHeader = request.headers.get("range");
    if (rangeHeader) {
      upstreamHeaders.set("range", rangeHeader);
    }

    const upstream = await fetch(signedUrl, {
      headers: upstreamHeaders,
      cache: "no-store",
    });

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: "Не вдалося отримати файл зі сховища." },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    const responseHeaders = new Headers();
    responseHeaders.set(
      "Content-Type",
      file.mime_type ||
        upstream.headers.get("content-type") ||
        "application/octet-stream"
    );
    responseHeaders.set(
      "Content-Disposition",
      buildContentDisposition(
        wantDownload ? "attachment" : "inline",
        file.original_name
      )
    );
    responseHeaders.set("Cache-Control", "private, no-store");
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    responseHeaders.set("X-Frame-Options", "SAMEORIGIN");

    for (const headerName of [
      "content-length",
      "content-range",
      "accept-ranges",
    ]) {
      const value = upstream.headers.get(headerName);
      if (value) {
        responseHeaders.set(headerName, value);
      }
    }

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Не вдалося завантажити файл.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
