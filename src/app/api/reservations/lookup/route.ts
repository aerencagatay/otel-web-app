import { NextRequest, NextResponse } from "next/server";
import { lookupSchema } from "@/lib/utils/validation";
import { panelLookup } from "@/lib/panel/client";
import { getClientIp, lookupLimiter } from "@/lib/security/rate-limit";

/**
 * POST /api/reservations/lookup — self-service reservation status check.
 *
 * Requires BOTH the reservation number and the email used to book it to
 * match (checked by the panel); if either doesn't, the same generic
 * "not found" response is returned as a real miss (enumeration protection).
 * No cancellation action here by design (scope decision) — the client shows
 * a phone/WhatsApp CTA instead.
 */
export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rateLimitResult = await lookupLimiter.limit(ip);
    if (!rateLimitResult.success) {
      return NextResponse.json({ error: "rateLimit" }, { status: 429 });
    }

    const body = await request.json();
    const parsed = lookupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalidData" }, { status: 400 });
    }

    const { reservationId, email } = parsed.data;
    const result = await panelLookup({ reservationId, email });

    if (!result.ok) {
      if (result.status === 404) {
        return NextResponse.json({ error: "reservationNotFound" }, { status: 404 });
      }
      if (result.status === 400) {
        return NextResponse.json({ error: "invalidData" }, { status: 400 });
      }
      if (result.status === 429) {
        return NextResponse.json({ error: "rateLimit" }, { status: 429 });
      }
      if (result.status === 503) {
        return NextResponse.json({ error: "serviceUnavailable" }, { status: 503 });
      }
      console.error(`Reservation lookup error: panel ${result.status} ${result.error}`);
      return NextResponse.json({ error: "lookupError" }, { status: 500 });
    }

    const match = result.data;
    return NextResponse.json({
      reservationId: match.reservationId,
      status: match.status,
      checkIn: match.checkIn,
      checkOut: match.checkOut,
      nights: match.nights,
      roomLabel: match.roomLabel,
      roomTypeName: match.roomTypeName,
      depositAmount: match.depositAmount,
      adults: match.adults,
      children: match.children,
    });
  } catch (err) {
    console.error("Reservation lookup error:", err);
    return NextResponse.json({ error: "lookupError" }, { status: 500 });
  }
}
