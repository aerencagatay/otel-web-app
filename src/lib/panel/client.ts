import "server-only";

/**
 * Panel HTTP API istemcisi (yalnızca sunucu tarafı: route handler'lar ve
 * sunucu bileşenleri). İstemci bileşenleri bu dosyayı import ETMEZ —
 * anahtar `PANEL_API_KEY` yalnızca sunucuda okunur.
 *
 * - `Authorization: Bearer ${PANEL_API_KEY}`, 10 sn zaman aşımı.
 * - Panel 5xx / zaman aşımı / ağ hatası / geçersiz yanıt / 401-403 →
 *   `{ ok: false, status: 503, error: "serviceUnavailable" }`.
 * - İstisna: rezervasyon POST'unda zaman aşımı / ağ hatası →
 *   `{ ok: false, status: 503, error: "bookingUncertain" }` (panel kaydı
 *   commit etmiş olabilir; misafir tekrar denemeden önce aramalı).
 * - Diğer 4xx yanıtlar panelin `{ error, details? }` gövdesiyle aynen döner.
 * - Log'a yalnızca yöntem, yol ve durum yazılır; anahtar ve gövde yazılmaz.
 */
import type {
  PanelBookingBody,
  PanelBookingData,
  PanelLookupBody,
  PanelLookupData,
  PanelRatesData,
  PanelResult,
  PanelSearchData,
  PanelSearchParams,
} from "./types";

export type * from "./types";

const TIMEOUT_MS = 10_000;
const STARTING_PRICES_REVALIDATE = 3600;

const UNAVAILABLE = {
  ok: false,
  status: 503,
  error: "serviceUnavailable",
} as const;

const UNCERTAIN = {
  ok: false,
  status: 503,
  error: "bookingUncertain",
} as const;

type CacheMode = { cache: "no-store" } | { next: { revalidate: number } };

export function panelConfigured(): boolean {
  return Boolean(process.env.PANEL_API_URL && process.env.PANEL_API_KEY);
}

function baseUrl(): string {
  return (process.env.PANEL_API_URL ?? "").replace(/\/+$/, "");
}

async function request<T>(
  method: "GET" | "POST",
  path: string,
  options: {
    query?: Record<string, string | undefined>;
    body?: unknown;
    cacheMode?: CacheMode;
    /** Zaman aşımı / ağ hatasında sonuç belirsiz (yazma isteği panelde işlenmiş olabilir). */
    uncertainOnNetworkError?: boolean;
  } = {}
): Promise<PanelResult<T>> {
  if (!panelConfigured()) {
    console.warn(`[panel] yapılandırılmamış (PANEL_API_URL/PANEL_API_KEY) — ${method} ${path}`);
    return { ...UNAVAILABLE };
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${process.env.PANEL_API_KEY}`,
    Accept: "application/json",
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    const url = new URL(`${baseUrl()}${path}`);
    for (const [k, v] of Object.entries(options.query ?? {})) {
      if (v !== undefined && v !== "") url.searchParams.set(k, v);
    }
    res = await fetch(url, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(options.cacheMode ?? { cache: "no-store" }),
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : "unknown";
    console.error(`[panel] ${method} ${path} -> network error (${name})`);
    return options.uncertainOnNetworkError ? { ...UNCERTAIN } : { ...UNAVAILABLE };
  }

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (res.ok) {
    if (payload === null || typeof payload !== "object") {
      console.error(`[panel] ${method} ${path} -> ${res.status} invalid body`);
      return { ...UNAVAILABLE };
    }
    return { ok: true, data: payload as T };
  }

  if (res.status >= 500 || res.status === 401 || res.status === 403) {
    console.error(`[panel] ${method} ${path} -> ${res.status}`);
    return { ...UNAVAILABLE };
  }

  const body = (payload ?? {}) as { error?: unknown; details?: unknown };
  const error = typeof body.error === "string" ? body.error : "panelError";
  return body.details !== undefined
    ? { ok: false, status: res.status, error, details: body.details }
    : { ok: false, status: res.status, error };
}

export function panelSearch(params: PanelSearchParams): Promise<PanelResult<PanelSearchData>> {
  return request<PanelSearchData>("GET", "/api/v1/availability", {
    query: {
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      adults: String(params.adults),
      children: String(params.children),
      roomType: params.roomType,
    },
  });
}

/**
 * Gün bazlı fiyatlar. Varsayılan `no-store`; sunucu bileşenleri (statik/ISR
 * sayfalar) `revalidate` saniyesi geçerek Next veri önbelleğini kullanabilir.
 */
export function panelRates(
  roomType: string | undefined,
  months: string[],
  options: { revalidate?: number } = {}
): Promise<PanelResult<PanelRatesData>> {
  return request<PanelRatesData>("GET", "/api/v1/rates", {
    query: { roomType, months: months.join(",") },
    cacheMode:
      options.revalidate !== undefined
        ? { next: { revalidate: options.revalidate } }
        : { cache: "no-store" },
  });
}

export function panelCreateBooking(
  body: PanelBookingBody
): Promise<PanelResult<PanelBookingData>> {
  return request<PanelBookingData>("POST", "/api/v1/bookings", {
    body,
    uncertainOnNetworkError: true,
  });
}

export function panelLookup(body: PanelLookupBody): Promise<PanelResult<PanelLookupData>> {
  return request<PanelLookupData>("POST", "/api/v1/bookings/lookup", { body });
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Oda tipi → yaklaşan en düşük gecelik fiyat (tam TL) ya da null.
 * Saatlik önbelleklenir. Panel erişilemezse `{}` döner; çağıran taraf
 * eksik/null değerde "Fiyat için bize ulaşın" fallback'ini gösterir.
 */
export async function panelStartingPrices(): Promise<Record<string, number | null>> {
  const result = await request<PanelRatesData>("GET", "/api/v1/rates", {
    query: { months: currentMonth() },
    cacheMode: { next: { revalidate: STARTING_PRICES_REVALIDATE } },
  });
  if (!result.ok) return {};
  const sp = result.data.startingPrices;
  return sp && typeof sp === "object" ? sp : {};
}
