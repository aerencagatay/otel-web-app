import { NextRequest, NextResponse } from "next/server";
import { ROOM_TYPE_MAP } from "@/lib/config/room-types";
import { panelRates } from "@/lib/panel/client";

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_MONTHS = 6;

/**
 * GET /api/pricing?roomType=&months=YYYY-MM,YYYY-MM
 *
 * Returns a day -> nightly price map for the date-range-picker calendar.
 * Prices come from the panel API (`/api/v1/rates`). Without a valid
 * `roomType` the panel picks the cheapest room type and marks `from: true`.
 * 5-minute browser + CDN cache (s-maxage): the hotel can change prices in the
 * panel at any time, and CDN caching protects the panel's per-key rate limit.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const monthsParam = params.get("months") ?? "";
  const roomTypeParam = params.get("roomType") ?? undefined;

  const months = monthsParam
    .split(",")
    .map((m) => m.trim())
    .filter((m) => MONTH_REGEX.test(m))
    .slice(0, MAX_MONTHS);

  if (months.length === 0) {
    return NextResponse.json(
      { error: "invalidParams" },
      { status: 400 }
    );
  }

  const roomType =
    roomTypeParam && ROOM_TYPE_MAP[roomTypeParam] ? roomTypeParam : undefined;

  let result;
  try {
    result = await panelRates(roomType, months);
  } catch {
    return NextResponse.json(
      { error: "serviceUnavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!result.ok) {
    const status = result.status === 400 ? 400 : result.status === 429 ? 429 : 503;
    const error =
      status === 400 ? "invalidParams" : status === 429 ? "rateLimit" : "serviceUnavailable";
    return NextResponse.json(
      { error },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { roomType: pricedRoomType, from, prices } = result.data;

  return NextResponse.json(
    { roomType: pricedRoomType ?? null, from: Boolean(from), prices: prices ?? {} },
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } }
  );
}
