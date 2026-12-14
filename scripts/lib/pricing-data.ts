// Yalnizca scripts/export-for-panel.ts icin: Sheet doneminin statik fiyat tablosu.
// Uygulama kodu fiyati panel API'sinden alir; bu dosya gecis sonrasi silinebilir.

/**
 * Seasonal nightly room prices, by room type and year-month (YYYY-MM).
 * Values are in TRY and assumed KDV (VAT) dahil.
 *
 * To add new months/seasons, just add more "YYYY-MM": price entries.
 * Nights that fall in a month with no entry are treated as "price unknown"
 * and the UI falls back to a "call us" message instead of a wrong total.
 */
export const ROOM_PRICING: Record<string, Record<string, number>> = {
  deluxe_sea_view: {
    "2026-06": 7700,
    "2026-07": 9500,
    "2026-08": 10500,
    "2026-09": 8000,
  },
  traditional_room: {
    "2026-06": 7200,
    "2026-07": 9000,
    "2026-08": 10000,
    "2026-09": 7500,
  },
  premium_family: {
    "2026-06": 11500,
    "2026-07": 15000,
    "2026-08": 15500,
    "2026-09": 12000,
  },
};
