import { NextResponse } from "next/server";

// Env istek anında okunur (build'e gömülmesin).
export const dynamic = "force-dynamic";

/**
 * Eski admin paneli kaldırıldı. /admin, otel paneli rezervasyon listesine
 * kalıcı olarak yönlendirilir; `PANEL_PUBLIC_URL` yoksa ana sayfaya.
 */
export function GET(request: Request) {
  const panel = process.env.PANEL_PUBLIC_URL?.trim().replace(/\/+$/, "");
  let target: URL;
  try {
    target = panel
      ? new URL(`${panel}/h/karadut/rezervasyonlar`)
      : new URL("/", request.url);
  } catch {
    target = new URL("/", request.url);
  }
  return NextResponse.redirect(target, 308);
}
