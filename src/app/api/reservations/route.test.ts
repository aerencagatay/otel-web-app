import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import tr from "../../../../messages/tr.json";
import en from "../../../../messages/en.json";

const panelCreateBooking = vi.hoisted(() => vi.fn());
vi.mock("@/lib/panel/client", () => ({ panelCreateBooking }));
vi.mock("@/lib/security/rate-limit", () => ({
  getClientIp: () => "127.0.0.1",
  reservationLimiter: { limit: async () => ({ success: true }) },
}));
vi.mock("@/lib/security/turnstile", () => ({
  verifyTurnstileToken: async () => ({ success: true }),
}));
const send = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/mail", () => ({ getMailService: () => ({ send }) }));
vi.mock("@/lib/monitoring", () => ({ reportServerError: async () => {} }));

import { POST } from "./route";

function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function req(): NextRequest {
  return new NextRequest("http://site.test/api/reservations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomType: "deluxe_sea_view",
      checkIn: isoInDays(10),
      checkOut: isoInDays(12),
      adults: 2,
      children: 0,
      firstName: "Ayse",
      lastName: "Yilmaz",
      email: "ayse@example.com",
      phone: "+905551112233",
      consent: true,
    }),
  });
}

beforeEach(() => {
  panelCreateBooking.mockReset();
  send.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/reservations panel error mapping", () => {
  it("bookingUncertain (timeout/network) -> 503 bookingUncertain, no guest e-mail", async () => {
    panelCreateBooking.mockResolvedValueOnce({ ok: false, status: 503, error: "bookingUncertain" });
    const res = await POST(req());
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "bookingUncertain" });
    expect(send).not.toHaveBeenCalled();
  });

  it("other 503 (panel 5xx, misconfigured) -> serviceUnavailable", async () => {
    panelCreateBooking.mockResolvedValueOnce({ ok: false, status: 503, error: "serviceUnavailable" });
    const res = await POST(req());
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "serviceUnavailable" });
  });

  it("success returns the reservation id", async () => {
    panelCreateBooking.mockResolvedValueOnce({
      ok: true,
      data: { reservationId: "WEB-ABC", roomLabel: "101", depositAmount: 9000, totalPrice: 18000 },
    });
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ reservationId: "WEB-ABC" });
  });
});

describe("bookingUncertain message", () => {
  it("exists in both locales with the hotel phone", () => {
    expect(tr.apiErrors.bookingUncertain).toBe(
      "Rezervasyonunuz alınmış olabilir. Lütfen tekrar denemeden önce bizi arayın: +90 501 091 34 17"
    );
    expect(en.apiErrors.bookingUncertain).toBe(
      "Your reservation may have been received. Please call us before trying again: +90 501 091 34 17"
    );
  });
});
