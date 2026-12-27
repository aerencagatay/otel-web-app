import { describe, it, expect } from "vitest";
import { buildPanelExport } from "./export";
import type { ParsedMonth, SheetCell } from "../sheets/parser";
import type { ReservationLog } from "../sheets/log";

function month(
  m: string,
  rooms: { label: string; type: string | null; cells: Record<string, SheetCell> }[]
): ParsedMonth {
  return {
    month: m,
    dateColumns: [],
    rooms: rooms.map((r, i) => ({
      rowIndex: i + 2,
      roomLabel: r.label,
      roomType: r.type,
      cells: new Map(Object.entries(r.cells)),
    })),
  };
}

const red = { value: "", backgroundColor: { red: 1, green: 0, blue: 0 } };

const log: ReservationLog = {
  reservationId: "R1",
  status: "confirmed",
  checkIn: "2026-07-01",
  checkOut: "2026-07-03",
  nights: 2,
  roomType: "deluxe_sea_view",
  roomLabel: "D1",
  firstName: "Ada",
  lastName: "Yilmaz",
  email: "a@b.co",
  phone: "+905550000000",
  adults: 2,
  children: 1,
  depositAmount: 9500,
  notes: "",
  createdAt: "2026-06-01T10:00:00Z",
  confirmedAt: "",
  cancelledAt: "",
  locale: "",
};

describe("buildPanelExport", () => {
  const months = [
    month("2026-07", [
      {
        label: "D1",
        type: "deluxe_sea_view",
        cells: {
          "2026-07-01": { value: " Ali " },
          "2026-07-02": { value: "" },
          "2026-07-03": red,
        },
      },
      { label: "X?", type: null, cells: { "2026-07-01": { value: "x" } } },
    ]),
    month("2026-08", [
      {
        label: "D1",
        type: "deluxe_sea_view",
        cells: { "2026-08-01": { value: "Veli" } },
      },
      { label: "T1", type: "traditional_room", cells: {} },
    ]),
  ];
  const pricing = { deluxe_sea_view: { "2026-07": 9500 } };

  it("produces the expected shape", () => {
    const out = buildPanelExport({
      months,
      logs: [log],
      pricing,
      exportedAt: "2026-12-14T00:00:00.000Z",
    });
    expect(out.version).toBe(1);
    expect(out.exportedAt).toBe("2026-12-14T00:00:00.000Z");
    expect(out.prices).toEqual(pricing);
    expect(out.logs).toHaveLength(1);
    expect(out.logs[0]).toEqual({
      reservationId: "R1",
      status: "confirmed",
      checkIn: "2026-07-01",
      checkOut: "2026-07-03",
      roomType: "deluxe_sea_view",
      roomLabel: "D1",
      firstName: "Ada",
      lastName: "Yilmaz",
      email: "a@b.co",
      phone: "+905550000000",
      adults: 2,
      children: 1,
      notes: "",
      locale: "tr",
      createdAt: "2026-06-01T10:00:00Z",
      depositAmount: 9500,
      nights: 2,
    });
  });

  it("normalizes a broken deposit to 0 and derives nights from dates", () => {
    const broken = { ...log, depositAmount: Number.NaN, nights: 0 };
    const out = buildPanelExport({ months: [], logs: [broken], pricing: {}, exportedAt: "x" });
    expect(out.logs[0]).toMatchObject({ depositAmount: 0, nights: 2 });
  });

  it("dedupes rooms by label and skips unmapped ones", () => {
    const out = buildPanelExport({ months, logs: [], pricing, exportedAt: "x" });
    expect(out.rooms).toEqual([
      { label: "D1", roomType: "deluxe_sea_view" },
      { label: "T1", roomType: "traditional_room" },
    ]);
  });

  it("includes only occupied cells; colored-only has empty text", () => {
    const out = buildPanelExport({ months, logs: [], pricing, exportedAt: "x" });
    expect(out.occupied).toEqual([
      { date: "2026-07-01", roomLabel: "D1", text: "Ali" },
      { date: "2026-07-03", roomLabel: "D1", text: "" },
      { date: "2026-08-01", roomLabel: "D1", text: "Veli" },
    ]);
  });
});
