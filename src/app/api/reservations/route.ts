import { NextRequest, NextResponse } from "next/server";
import { reservationSchema } from "@/lib/utils/validation";
import { ROOM_TYPE_MAP } from "@/lib/config/room-types";
import { nightCount, isPastDate } from "@/lib/utils/dates";
import { isStayInSeason } from "@/lib/config/season";
import { getMailService } from "@/lib/mail";
import { reportServerError } from "@/lib/monitoring";
import { pendingReservationEmail } from "@/lib/mail/templates";
import { panelCreateBooking } from "@/lib/panel/client";
import {
  getClientIp,
  reservationLimiter,
} from "@/lib/security/rate-limit";
import { verifyTurnstileToken } from "@/lib/security/turnstile";

/**
 * Panelin 400 kodları → sitenin mevcut hata kodları. Sitede karşılığı
 * olmayanlar (tooLong, tooManyGuests, bilinmeyenler) `invalidData` olur.
 */
const PANEL_400_MAP: Record<string, string> = {
  pastDate: "pastDate",
  checkoutAfterCheckin: "checkoutAfterCheckin",
  invalidRoomType: "invalidRoomType",
  invalidData: "invalidData",
};

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);

    const rateLimitResult = await reservationLimiter.limit(ip);
    if (!rateLimitResult.success) {
      return NextResponse.json({ error: "rateLimit" }, { status: 429 });
    }

    const body = await request.json();
    const parsed = reservationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalidData", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    // Misafir e-postası dili (payload'dan; varsayılan tr). Yalnızca 'tr'/'en'.
    const guestLocale: "tr" | "en" = body?.locale === "en" ? "en" : "tr";

    const turnstileResult = await verifyTurnstileToken(
      data.turnstileToken,
      ip
    );
    if (!turnstileResult.success) {
      // "no-secret-configured" in production means the server itself is
      // misconfigured (helper fails closed) — surface as 503, not user error.
      if (turnstileResult.reason === "no-secret-configured") {
        return NextResponse.json(
          { error: "serviceUnavailable" },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "securityFailed" }, { status: 403 });
    }

    if (isPastDate(data.checkIn)) {
      return NextResponse.json({ error: "pastDate" }, { status: 400 });
    }

    if (data.checkIn >= data.checkOut) {
      return NextResponse.json(
        { error: "checkoutAfterCheckin" },
        { status: 400 }
      );
    }

    // Sezon dışı (1 Ekim – 30 Nisan) geceler rezerve edilemez.
    if (!isStayInSeason(data.checkIn, data.checkOut)) {
      return NextResponse.json({ error: "seasonClosed" }, { status: 400 });
    }

    if (!ROOM_TYPE_MAP[data.roomType]) {
      return NextResponse.json({ error: "invalidRoomType" }, { status: 400 });
    }

    // Rezervasyon panelde oluşturulur: oda ataması, fiyat/kapora hesabı ve
    // otele bildirim e-postası panelin işidir. Misafire "rezervasyon alındı"
    // e-postası sitede kalır.
    const result = await panelCreateBooking({
      roomType: data.roomType,
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      adults: data.adults,
      children: data.children,
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      phone: data.phone,
      ...(data.notes ? { notes: data.notes } : {}),
      locale: guestLocale,
    });

    if (!result.ok) {
      if (result.status === 409) {
        return NextResponse.json({ error: "noAvailability" }, { status: 409 });
      }
      if (result.status === 400) {
        return NextResponse.json(
          { error: PANEL_400_MAP[result.error] ?? "invalidData" },
          { status: 400 }
        );
      }
      if (result.status === 429) {
        return NextResponse.json({ error: "rateLimit" }, { status: 429 });
      }
      if (result.status === 503) {
        // Zaman aşımı / ağ hatası: panel rezervasyonu kaydetmiş olabilir —
        // misafir tekrar denemeden önce aramalı (çift kayıt riski).
        const error =
          result.error === "bookingUncertain" ? "bookingUncertain" : "serviceUnavailable";
        return NextResponse.json({ error }, { status: 503 });
      }
      console.error(`Reservation create error: panel ${result.status} ${result.error}`);
      return NextResponse.json(
        { error: "reservationCreateError" },
        { status: 500 }
      );
    }

    const { reservationId, roomLabel, depositAmount } = result.data;
    const nights = nightCount(data.checkIn, data.checkOut);

    // Guest pending email
    try {
      const template = pendingReservationEmail({
        reservationId,
        firstName: data.firstName,
        lastName: data.lastName,
        checkIn: data.checkIn,
        checkOut: data.checkOut,
        nights,
        roomLabel,
        depositAmount,
        locale: guestLocale,
      });
      await getMailService().send({ to: data.email, ...template });
    } catch (mailErr) {
      console.error("Failed to send guest email:", mailErr);
      await reportServerError(mailErr, { stage: "guest_email", reservationId });
      // Don't fail the reservation if email fails
    }

    return NextResponse.json({
      reservationId,
      roomLabel,
      message: "Rezervasyonunuz başarıyla oluşturuldu.",
    });
  } catch (err) {
    console.error("Reservation create error:", err);
    await reportServerError(err, { stage: "reservation_create" });
    return NextResponse.json(
      { error: "reservationCreateError" },
      { status: 500 }
    );
  }
}
