import { isCellOccupied } from "../sheets/parser";
import type { ParsedMonth } from "../sheets/parser";
import type { ReservationLog } from "../sheets/log";

/** Panelin importer'inin okudugu dokum bicimi (karadutExportSchema). */
export interface PanelExport {
  version: 1;
  exportedAt: string;
  rooms: { label: string; roomType: string }[];
  logs: {
    reservationId: string;
    status: "pending" | "confirmed" | "cancelled";
    checkIn: string;
    checkOut: string;
    roomType: string;
    roomLabel: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    adults: number;
    children: number;
    notes: string;
    locale: string;
    createdAt: string;
    /** Eski sistemin gecelik ucreti (tam TL); bozuksa 0. Panel referans tutari bundan hesaplar. */
    depositAmount: number;
    /** Gece sayisi; log'daki bozuksa tarihlerden. */
    nights: number;
  }[];
  occupied: { date: string; roomLabel: string; text: string }[];
  prices: Record<string, Record<string, number>>;
}

export interface BuildPanelExportInput {
  months: ParsedMonth[];
  logs: ReservationLog[];
  pricing: Record<string, Record<string, number>>;
  exportedAt: string;
}

function nightsOf(checkIn: string, checkOut: string): number {
  const ms = Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`);
  const n = Math.round(ms / 86_400_000);
  return Number.isFinite(n) ? n : 0;
}

/** Saf donusum: Sheets I/O yok. */
export function buildPanelExport(input: BuildPanelExportInput): PanelExport {
  const rooms = new Map<string, string>();
  const occupied: PanelExport["occupied"] = [];

  for (const m of input.months) {
    for (const room of m.rooms) {
      if (!room.roomType) continue;
      if (!rooms.has(room.roomLabel)) rooms.set(room.roomLabel, room.roomType);
      for (const [date, cell] of room.cells) {
        if (!isCellOccupied(cell)) continue;
        occupied.push({
          date,
          roomLabel: room.roomLabel,
          text: (cell.value ?? "").trim(),
        });
      }
    }
  }

  return {
    version: 1,
    exportedAt: input.exportedAt,
    rooms: [...rooms].map(([label, roomType]) => ({ label, roomType })),
    logs: input.logs.map((l) => ({
      reservationId: l.reservationId,
      status: l.status,
      checkIn: l.checkIn,
      checkOut: l.checkOut,
      roomType: l.roomType,
      roomLabel: l.roomLabel,
      firstName: l.firstName,
      lastName: l.lastName,
      email: l.email,
      phone: l.phone,
      adults: Number(l.adults),
      children: Number(l.children),
      notes: l.notes ?? "",
      locale: l.locale || "tr",
      createdAt: l.createdAt,
      depositAmount:
        Number.isFinite(Number(l.depositAmount)) && Number(l.depositAmount) >= 0
          ? Number(l.depositAmount)
          : 0,
      nights:
        Number.isInteger(Number(l.nights)) && Number(l.nights) >= 1
          ? Number(l.nights)
          : nightsOf(l.checkIn, l.checkOut),
    })),
    occupied,
    prices: input.pricing,
  };
}
