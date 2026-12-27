/**
 * Panel HTTP API (v1) sözleşmesinin site tarafındaki tipleri.
 *
 * Yalnızca JSON sözleşmesi tanımlanır; panelin iç tipleri buraya girmez.
 * Tutarlar tam TL; oda tipleri sitenin anahtarlarıdır (ROOM_TYPE_MAP).
 */

export type PanelResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; details?: unknown };

export interface PanelSearchParams {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  roomType?: string;
}

export interface PanelAvailableRoom {
  roomType: string;
  label: string;
  available: number;
  maxGuests: number;
  /** Kapora (tam TL). */
  depositAmount: number;
  /** Konaklamanın toplam bedeli (tam TL, KDV dahil). */
  totalPrice: number;
}

export interface PanelSearchData {
  rooms: PanelAvailableRoom[];
  alternatives?: { checkIn: string; checkOut: string }[];
}

export interface PanelRatesData {
  roomType: string | null;
  from: boolean;
  /** Gün (YYYY-MM-DD) → gecelik fiyat (tam TL). */
  prices: Record<string, number>;
  /** Oda tipi anahtarı → yaklaşan en düşük gecelik fiyat ya da null. */
  startingPrices: Record<string, number | null>;
}

export interface PanelBookingBody {
  roomType: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  notes?: string;
  locale?: "tr" | "en";
}

export interface PanelBookingData {
  reservationId: string;
  roomLabel: string;
  depositAmount: number;
  totalPrice: number;
}

export interface PanelLookupBody {
  reservationId: string;
  email: string;
}

export interface PanelLookupData {
  reservationId: string;
  status: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  roomLabel: string;
  roomTypeName: string;
  /** Gecelik ücret (tam TL); panelde saklanan tutar yoksa (ör. eski sistemden aktarılmış kayıt) null. */
  depositAmount: number | null;
  adults: number;
  children: number;
}
