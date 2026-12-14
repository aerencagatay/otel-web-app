import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";

const panelRates = vi.hoisted(() => vi.fn());
vi.mock("@/lib/panel/client", () => ({ panelRates }));

import { GET } from "./route";

describe("GET /api/pricing", () => {
  it("success is CDN-cacheable for 5 minutes", async () => {
    panelRates.mockResolvedValueOnce({
      ok: true,
      data: { roomType: "deluxe_sea_view", from: false, prices: { "2027-07-01": 9000 }, startingPrices: {} },
    });
    const res = await GET(new NextRequest("http://site.test/api/pricing?months=2027-07"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=300, s-maxage=300");
  });

  it("errors are not cached", async () => {
    panelRates.mockResolvedValueOnce({ ok: false, status: 503, error: "serviceUnavailable" });
    const res = await GET(new NextRequest("http://site.test/api/pricing?months=2027-07"));
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
