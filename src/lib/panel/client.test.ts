import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  panelConfigured,
  panelSearch,
  panelRates,
  panelCreateBooking,
  panelLookup,
  panelStartingPrices,
} from "./client";

const KEY = "opk_test-secret-key-do-not-leak";
const BASE = "http://panel.test";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const fetchMock = vi.fn<typeof fetch>();

const BOOKING_BODY = {
  roomType: "deluxe_sea_view",
  checkIn: "2027-07-01",
  checkOut: "2027-07-03",
  adults: 2,
  children: 0,
  firstName: "Ayse",
  lastName: "Yilmaz",
  email: "ayse@example.com",
  phone: "+905551112233",
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("PANEL_API_URL", `${BASE}/`);
  vi.stubEnv("PANEL_API_KEY", KEY);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("panelConfigured", () => {
  it("is true only when both URL and key are set", () => {
    expect(panelConfigured()).toBe(true);
    vi.stubEnv("PANEL_API_KEY", "");
    expect(panelConfigured()).toBe(false);
    vi.stubEnv("PANEL_API_KEY", KEY);
    vi.stubEnv("PANEL_API_URL", "");
    expect(panelConfigured()).toBe(false);
  });
});

describe("panelSearch request shape", () => {
  it("calls /api/v1/availability with bearer auth and query params", async () => {
    const data = {
      rooms: [
        {
          roomType: "deluxe_sea_view",
          label: "Deluxe",
          available: 2,
          maxGuests: 2,
          depositAmount: 9000,
          totalPrice: 18000,
        },
      ],
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, data));

    const result = await panelSearch({
      checkIn: "2027-07-01",
      checkOut: "2027-07-03",
      adults: 2,
      children: 1,
      roomType: "deluxe_sea_view",
    });

    expect(result).toEqual({ ok: true, data });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [input, init] = fetchMock.mock.calls[0];
    const url = new URL(String(input));
    expect(url.origin + url.pathname).toBe(`${BASE}/api/v1/availability`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      checkIn: "2027-07-01",
      checkOut: "2027-07-03",
      adults: "2",
      children: "1",
      roomType: "deluxe_sea_view",
    });
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe(`Bearer ${KEY}`);
    expect(init?.cache).toBe("no-store");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("omits roomType when not given", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { rooms: [] }));
    await panelSearch({
      checkIn: "2027-07-01",
      checkOut: "2027-07-03",
      adults: 1,
      children: 0,
    });
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.has("roomType")).toBe(false);
  });
});

describe("other endpoints", () => {
  it("panelCreateBooking POSTs JSON to /api/v1/bookings", async () => {
    const data = {
      reservationId: "WEB-20270701-ABCD",
      roomLabel: "D1",
      depositAmount: 9000,
      totalPrice: 18000,
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(201, data));
    const result = await panelCreateBooking(BOOKING_BODY);
    expect(result).toEqual({ ok: true, data });
    const [input, init] = fetchMock.mock.calls[0];
    expect(String(input)).toBe(`${BASE}/api/v1/bookings`);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(BOOKING_BODY);
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
  });

  it("panelLookup POSTs to /api/v1/bookings/lookup and passes 404 through", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { error: "reservationNotFound" }));
    const result = await panelLookup({
      reservationId: "WEB-20270701-ABCD",
      email: "ayse@example.com",
    });
    expect(result).toEqual({ ok: false, status: 404, error: "reservationNotFound" });
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${BASE}/api/v1/bookings/lookup`);
  });

  it("panelRates sends roomType and months", async () => {
    const data = { roomType: "traditional_room", from: false, prices: {}, startingPrices: {} };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, data));
    const result = await panelRates("traditional_room", ["2027-07", "2027-08"]);
    expect(result).toEqual({ ok: true, data });
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.pathname).toBe("/api/v1/rates");
    expect(url.searchParams.get("roomType")).toBe("traditional_room");
    expect(url.searchParams.get("months")).toBe("2027-07,2027-08");
  });

  it("panelStartingPrices is cached for an hour and returns startingPrices", async () => {
    const startingPrices = { deluxe_sea_view: 9000, traditional_room: null };
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { roomType: null, from: true, prices: {}, startingPrices })
    );
    const result = await panelStartingPrices();
    expect(result).toEqual(startingPrices);
    const init = fetchMock.mock.calls[0][1] as RequestInit & {
      next?: { revalidate?: number };
    };
    expect(init.next?.revalidate).toBe(3600);
    expect(init.cache).toBeUndefined();
  });

  it("panelStartingPrices returns {} when the panel is unavailable", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await panelStartingPrices()).toEqual({});
  });
});

describe("error mapping", () => {
  it("maps a 500 response to 503 serviceUnavailable", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { error: "serverError" }));
    const result = await panelSearch({
      checkIn: "2027-07-01",
      checkOut: "2027-07-03",
      adults: 2,
      children: 0,
    });
    expect(result).toEqual({ ok: false, status: 503, error: "serviceUnavailable" });
  });

  it("maps a fetch rejection (network/timeout) on reads to 503 serviceUnavailable", async () => {
    fetchMock.mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"));
    const result = await panelLookup({ reservationId: "WEB-1", email: "a@b.co" });
    expect(result).toEqual({ ok: false, status: 503, error: "serviceUnavailable" });
  });

  it("booking POST timeout -> 503 bookingUncertain (the panel may have committed)", async () => {
    fetchMock.mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"));
    const result = await panelCreateBooking(BOOKING_BODY);
    expect(result).toEqual({ ok: false, status: 503, error: "bookingUncertain" });
  });

  it("booking POST network error -> 503 bookingUncertain", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const result = await panelCreateBooking(BOOKING_BODY);
    expect(result).toEqual({ ok: false, status: 503, error: "bookingUncertain" });
  });

  it("booking POST panel 5xx stays serviceUnavailable", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { error: "serverError" }));
    const result = await panelCreateBooking(BOOKING_BODY);
    expect(result).toEqual({ ok: false, status: 503, error: "serviceUnavailable" });
  });

  it("passes 409 noAvailability through", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(409, { error: "noAvailability" }));
    const result = await panelCreateBooking(BOOKING_BODY);
    expect(result).toEqual({ ok: false, status: 409, error: "noAvailability" });
  });

  it("passes 400 error code and details through", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(400, { error: "invalidData", details: { email: ["bad"] } })
    );
    const result = await panelCreateBooking(BOOKING_BODY);
    expect(result).toEqual({
      ok: false,
      status: 400,
      error: "invalidData",
      details: { email: ["bad"] },
    });
  });

  it("maps 401 (bad key) to 503 serviceUnavailable", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { error: "unauthorized" }));
    const result = await panelLookup({ reservationId: "WEB-20270701-ABCD", email: "a@b.co" });
    expect(result).toEqual({ ok: false, status: 503, error: "serviceUnavailable" });
  });
});

describe("missing configuration", () => {
  it("every function returns serviceUnavailable without calling fetch", async () => {
    vi.stubEnv("PANEL_API_KEY", "");
    const unavailable = { ok: false, status: 503, error: "serviceUnavailable" };
    expect(
      await panelSearch({ checkIn: "2027-07-01", checkOut: "2027-07-03", adults: 1, children: 0 })
    ).toEqual(unavailable);
    expect(await panelRates(undefined, ["2027-07"])).toEqual(unavailable);
    expect(await panelCreateBooking(BOOKING_BODY)).toEqual(unavailable);
    expect(await panelLookup({ reservationId: "WEB-20270701-ABCD", email: "a@b.co" })).toEqual(
      unavailable
    );
    expect(await panelStartingPrices()).toEqual({});
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("key never leaks", () => {
  it("does not include the key in error results or logs", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(500, { error: "serverError" }))
      .mockRejectedValueOnce(new Error(`connect ECONNREFUSED`))
      .mockResolvedValueOnce(jsonResponse(401, { error: "unauthorized" }))
      .mockResolvedValueOnce(new Response("not json", { status: 502 }));

    const results = [
      await panelSearch({ checkIn: "2027-07-01", checkOut: "2027-07-03", adults: 1, children: 0 }),
      await panelCreateBooking(BOOKING_BODY),
      await panelLookup({ reservationId: "WEB-20270701-ABCD", email: "a@b.co" }),
      await panelRates("deluxe_sea_view", ["2027-07"]),
    ];

    const logged = [
      ...vi.mocked(console.error).mock.calls,
      ...vi.mocked(console.warn).mock.calls,
    ]
      .flat()
      .map((v) => (v instanceof Error ? `${v.message} ${v.stack}` : JSON.stringify(v) ?? String(v)))
      .join("\n");

    expect(JSON.stringify(results)).not.toContain(KEY);
    expect(logged).not.toContain(KEY);
    // Guest data in the request body is not logged either.
    expect(logged).not.toContain("ayse@example.com");
  });
});
