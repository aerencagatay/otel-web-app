import { NextRequest, NextResponse } from "next/server";
import createIntlMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";

// next-intl locale yönlendirme middleware'i. Yalnızca herkese açık sayfalarda
// çalışır; /admin (panele yönlendirme) ve /api yollarına ASLA dokunmaz.
const intlMiddleware = createIntlMiddleware(routing);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // /admin ve /api yolları intl middleware'ine GİRMEZ — olduğu gibi geçer.
  if (pathname.startsWith("/admin") || pathname.startsWith("/api")) {
    return NextResponse.next();
  }

  // Herkese açık sayfalar: locale çözümü + yönlendirme next-intl'e devredilir.
  return intlMiddleware(request);
}

export const config = {
  // _next, _vercel ve nokta içeren statik dosyalar (og.jpg, sitemap.xml,
  // robots.txt, favicon vb.) hariç TÜM yollar. /admin ve /api yukarıda erken
  // return ile ele alınır; kalan her şey herkese açık sayfa olarak intl'e gider.
  matcher: ["/((?!_next|_vercel|.*\\..*).*)"],
};
