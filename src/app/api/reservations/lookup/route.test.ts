import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";

const panelLookup = vi.hoisted(() => vi.fn());
vi.mock("@/lib/panel/client", () => ({ panelLookup }));
vi.mock("@/lib/security/rate-limit", () => ({
  getClientIp: () => "127.0.0.1",
  lookupLimiter: { limit: async () => ({ success: true }) },
}));

import { POST } from "./route";

describe("POST /api/reservations/lookup", () => {
  it("passes a null depositAmount (no stored amount) through", async () => {
    panelLookup.mockResolvedValueOnce({
      ok: true,
      data: {
        reservationId: "WEB-20270701-OLD1",
        status: "confirmed",
        checkIn: "2027-07-01",
        checkOut: "2027-07-03",
        nights: 2,
        roomLabel: "101",
        roomTypeName: "Deluxe",
        depositAmount: null,
        adults: 2,
        children: 0,
      },
    });
    const res = await POST(
      new NextRequest("http://site.test/api/reservations/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: "WEB-20270701-OLD1", email: "ayse@example.com" }),
      })
    );
    expect(res.status).toBe(200);
    expect((await res.json()).depositAmount).toBeNull();
  });
});
