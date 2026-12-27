import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const panelSearch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/panel/client", () => ({ panelSearch }));
vi.mock("@/lib/security/rate-limit", () => ({
  getClientIp: () => "127.0.0.1",
  availabilityLimiter: { limit: async () => ({ success: true }) },
}));

import { GET } from "./route";

const get = (checkIn: string, checkOut: string) =>
  GET(
    new NextRequest(
      `http://site.test/api/availability?checkIn=${checkIn}&checkOut=${checkOut}&adults=2&children=0`
    )
  );

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-03-01T09:00:00Z"), toFake: ["Date"] });
  panelSearch.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("GET /api/availability season rule", () => {
  it("rejects nights outside the season without asking the panel", async () => {
    const res = await get("2027-09-30", "2027-10-02");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "seasonClosed" });
    expect(panelSearch).not.toHaveBeenCalled();
  });

  it("accepts the last season night (checkout on 1 October)", async () => {
    const room = { roomType: "deluxe_sea_view", label: "Deluxe", available: 1, maxGuests: 2, depositAmount: 1, totalPrice: 1 };
    panelSearch.mockResolvedValueOnce({ ok: true, data: { rooms: [room] } });
    const res = await get("2027-09-30", "2027-10-01");
    expect(await res.json()).toEqual({ rooms: [room] });
  });

  it("never suggests panel alternatives outside the season", async () => {
    const inSeason = { checkIn: "2027-05-02", checkOut: "2027-05-04" };
    panelSearch.mockResolvedValueOnce({
      ok: true,
      data: { rooms: [], alternatives: [{ checkIn: "2027-04-29", checkOut: "2027-05-01" }, inSeason] },
    });
    const res = await get("2027-05-01", "2027-05-03");
    expect(await res.json()).toEqual({ rooms: [], alternatives: [inSeason] });
  });
});
