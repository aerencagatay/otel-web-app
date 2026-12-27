import { NextRequest, NextResponse } from "next/server";
import { availabilitySchema } from "@/lib/utils/validation";
import { panelSearch } from "@/lib/panel/client";
import { isPastDate } from "@/lib/utils/dates";
import { isStayInSeason } from "@/lib/config/season";
import {
  getClientIp,
  availabilityLimiter,
} from "@/lib/security/rate-limit";

/** Panelin 400 kodları → sitenin istemciye döndüğü kodlar. */
const PANEL_400_MAP: Record<string, string> = {
  invalidParams: "invalidParams",
  pastDate: "pastDate",
  checkoutAfterCheckin: "checkoutAfterCheckin",
  tooLong: "invalidParams",
};

export async function GET(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rateLimitResult = await availabilityLimiter.limit(ip);
    if (!rateLimitResult.success) {
      return NextResponse.json({ error: "rateLimit" }, { status: 429 });
    }

    const params = Object.fromEntries(request.nextUrl.searchParams);
    const parsed = availabilitySchema.safeParse(params);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalidParams", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { checkIn, checkOut, adults, children, roomType } = parsed.data;

    if (isPastDate(checkIn)) {
      return NextResponse.json({ error: "pastDate" }, { status: 400 });
    }

    if (checkIn >= checkOut) {
      return NextResponse.json(
        { error: "checkoutAfterCheckin" },
        { status: 400 }
      );
    }

    // Sezon dışı (1 Ekim – 30 Nisan) geceler rezerve edilemez.
    if (!isStayInSeason(checkIn, checkOut)) {
      return NextResponse.json({ error: "seasonClosed" }, { status: 400 });
    }

    // Müsaitlik, fiyat (totalPrice) ve kapora panelden gelir; alternatif
    // tarih önerileri de (oda yoksa) panel yanıtında bulunur.
    const result = await panelSearch({ checkIn, checkOut, adults, children, roomType });

    if (!result.ok) {
      if (result.status === 400) {
        return NextResponse.json(
          { error: PANEL_400_MAP[result.error] ?? "invalidParams" },
          { status: 400 }
        );
      }
      if (result.status === 429) {
        return NextResponse.json({ error: "rateLimit" }, { status: 429 });
      }
      if (result.status === 503) {
        return NextResponse.json({ error: "serviceUnavailable" }, { status: 503 });
      }
      console.error(`Availability check error: panel ${result.status} ${result.error}`);
      return NextResponse.json({ error: "availabilityError" }, { status: 500 });
    }

    // İstemci yalnızca müsait odaları gösterir (dolu durum = boş liste).
    const rooms = result.data.rooms.filter((room) => room.available > 0);

    if (rooms.length === 0) {
      // Panel sezonu bilmez: sezon dışına taşan öneriler elenir.
      const alternatives = (result.data.alternatives ?? []).filter((a) =>
        isStayInSeason(a.checkIn, a.checkOut)
      );
      return NextResponse.json({ rooms, alternatives });
    }

    return NextResponse.json({ rooms });
  } catch (err) {
    console.error("Availability check error:", err);
    return NextResponse.json({ error: "availabilityError" }, { status: 500 });
  }
}
