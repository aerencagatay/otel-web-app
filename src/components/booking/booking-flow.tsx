"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import AvailabilitySearch from "./availability-search";
import RoomCard from "./room-card";
import BookingForm from "./booking-form";
import BookingSummary from "./booking-summary";
import { trackEvent } from "@/lib/analytics";
import { setBookingContext } from "@/lib/booking-context";

export type RoomResult = {
  roomType: string;
  label: string;
  available: number;
  depositAmount: number;
  maxGuests: number;
  /** Konaklamanın toplam bedeli (tam TL, KDV dahil) — panelin arama yanıtından. */
  totalPrice: number;
};

export type SearchParams = {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  roomType?: string;
};

export default function BookingFlow() {
  const t = useTranslations("booking");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const autoRan = useRef(false);

  // API artık hata KODU döndürür (apiErrors namespace anahtarı). Bilinmeyen
  // kod gelirse zarif fallback. runSearch'ün useCallback bağımlılığı olduğu
  // için stabil referansla (useCallback) sarılır.
  const translateError = useCallback(
    (code: unknown): string =>
      typeof code === "string" && tErr.has(code) ? tErr(code) : tErr("unknown"),
    [tErr]
  );

  const [step, setStep] = useState<"search" | "select" | "form">("search");
  const [search, setSearch] = useState<SearchParams | null>(null);
  const [rooms, setRooms] = useState<RoomResult[]>([]);
  const [alternatives, setAlternatives] = useState<
    { checkIn: string; checkOut: string }[]
  >([]);
  const [selectedRoom, setSelectedRoom] = useState<RoomResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Bekleme göstergesinin 400ms eşiği: hızlı cevapta skeleton hiç görünmez,
  // böylece yanıp sönme (flash) olmaz. Spinner yerine skeleton kullanılıyor —
  // cevabın ŞEKLİ biliniyor (N adet oda kartı) ve sonsuz dönen ikon
  // döngüsü reduced-motion altında donarak bozuk arayüz sinyali veriyordu.
  const [showSkeleton, setShowSkeleton] = useState(false);

  useEffect(() => {
    if (!loading) {
      setShowSkeleton(false);
      return;
    }
    const timer = setTimeout(() => setShowSkeleton(true), 400);
    return () => clearTimeout(timer);
  }, [loading]);

  const [prefill, setPrefill] = useState<Partial<SearchParams> | undefined>(
    undefined
  );

  useEffect(() => {
    const ci = searchParams.get("checkIn") || undefined;
    const co = searchParams.get("checkOut") || undefined;
    const a = searchParams.get("adults");
    const c = searchParams.get("children");
    const rt = searchParams.get("roomType") || undefined;
    if (ci && co) {
      setPrefill({
        checkIn: ci,
        checkOut: co,
        adults: a ? Number(a) : 2,
        children: c ? Number(c) : 0,
        roomType: rt || undefined,
      });
    }
  }, [searchParams]);

  const runSearch = useCallback(async (params: SearchParams) => {
    setLoading(true);
    setError(null);
    setSearch(params);

    try {
      const qs = new URLSearchParams({
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        adults: String(params.adults),
        children: String(params.children),
        ...(params.roomType ? { roomType: params.roomType } : {}),
      });

      const res = await fetch(`/api/availability?${qs}`);
      const data = await res.json();

      if (!res.ok) {
        setError(translateError(data.error));
        return;
      }

      setRooms(data.rooms || []);
      setAlternatives(data.alternatives || []);
      setStep("select");
      trackEvent("availability_search", {
        check_in: params.checkIn,
        check_out: params.checkOut,
        guests: params.adults + params.children,
        results: (data.rooms || []).length,
      });
    } catch {
      setError(t("errors.connection"));
    } finally {
      setLoading(false);
    }
  }, [t, translateError]);

  // Adım 2-3'teyken seçili tarih/oda bağlamını sayfa geneline yayınla
  // (WhatsApp butonu mesajı parametreleştirir). Adım 1'e dönüşte ve
  // unmount'ta temizlenir — URL'ye yazmıyoruz; gerekçe: booking-context.ts.
  useEffect(() => {
    if (step !== "search" && search) {
      setBookingContext({
        checkIn: search.checkIn,
        checkOut: search.checkOut,
        roomType: selectedRoom?.roomType ?? search.roomType,
      });
    } else {
      setBookingContext(null);
    }
    return () => setBookingContext(null);
  }, [step, search, selectedRoom]);

  useEffect(() => {
    if (autoRan.current) return;
    if (searchParams.get("auto") !== "1") return;
    const ci = searchParams.get("checkIn");
    const co = searchParams.get("checkOut");
    if (!ci || !co || ci >= co) return;
    autoRan.current = true;
    runSearch({
      checkIn: ci,
      checkOut: co,
      adults: Number(searchParams.get("adults") || 2),
      children: Number(searchParams.get("children") || 0),
      roomType: searchParams.get("roomType") || undefined,
    });
  }, [searchParams, runSearch]);

  function handleSelectRoom(room: RoomResult) {
    setSelectedRoom(room);
    setStep("form");
    trackEvent("room_selected", { room_type: room.roomType });
  }

  async function handleBookingSubmit(formData: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    notes?: string;
    turnstileToken?: string;
    consent: boolean;
  }) {
    if (!search || !selectedRoom) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          checkIn: search.checkIn,
          checkOut: search.checkOut,
          adults: search.adults,
          children: search.children,
          roomType: selectedRoom.roomType,
          locale,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        trackEvent("reservation_failed", {
          room_type: selectedRoom.roomType,
          status: res.status,
        });
        setError(translateError(data.error));
        setSubmitting(false);
        return;
      }

      trackEvent("reservation_submitted", {
        room_type: selectedRoom.roomType,
        check_in: search.checkIn,
        check_out: search.checkOut,
      });
      router.push(`/booking-success?id=${data.reservationId}`);
    } catch {
      trackEvent("reservation_failed", {
        room_type: selectedRoom.roomType,
        status: "network",
      });
      setError(t("errors.connection"));
      setSubmitting(false);
    }
  }

  const progressLabels = [
    t("progress.step1"),
    t("progress.step2"),
    t("progress.step3"),
  ];

  return (
    <div>
      <div className="booking-progress" aria-hidden="true">
        {progressLabels.map((label, i) => {
          const idx = step === "search" ? 0 : step === "select" ? 1 : 2;
          let cls = "booking-progress-step";
          if (i === idx) cls += " booking-progress-step--active";
          else if (i < idx) cls += " booking-progress-step--done";
          return (
            <div key={label} className={cls}>
              {i + 1}. {label}
            </div>
          );
        })}
      </div>

      {error && (
        <div className="field-error border border-clay/25 bg-clay/8 px-4 py-3 mb-6 text-[14px] rounded-[var(--radius-sm)]">
          {error}
        </div>
      )}

      {step === "search" && (
        <div>
          <AvailabilitySearch
            onSearch={runSearch}
            loading={loading}
            prefill={prefill}
          />
          {/* Form YERİNDE kalır: overlay/blur yok, kullanıcı az önce girdiği
              tarihleri görmeye devam eder. Sonucun geleceği yere, cevabın
              şeklini önceden çizen parıltısız skeleton satırları gelir. */}
          {showSkeleton && (
            <div className="mt-8" aria-live="polite">
              <p className="text-stone-55 text-[14px] m-0 mb-4">
                {t("flow.checking")}
              </p>
              <div className="flex flex-col gap-5" aria-hidden="true">
                <div className="skeleton-row h-[120px]" />
                <div className="skeleton-row h-[120px]" />
                <div className="skeleton-row h-[120px]" />
              </div>
            </div>
          )}
        </div>
      )}

      {step === "select" && search && (
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-8">
            <h3 className="font-heading text-2xl font-semibold text-dark m-0">
              {t("flow.availableRooms")}
            </h3>
            <button
              type="button"
              onClick={() => {
                setStep("search");
                setRooms([]);
              }}
              className="text-gold-dark text-[11px] font-semibold tracking-[0.2em] uppercase hover:underline underline-offset-4 transition-colors bg-transparent border-0 cursor-pointer p-0"
            >
              {t("flow.changeDates")}
            </button>
          </div>

          {rooms.length === 0 ? (
            <div className="state-surface">
              {/* "Dolu" durumu: sinyal rengi clay, animasyonsuz. Kötü haber
                  sakin ve doğrudan verilir; vurgulanmaz. */}
              <p className="text-clay text-[16px] mb-4 m-0">
                {t("flow.noRooms")}
              </p>
              {alternatives.length > 0 ? (
                <>
                  <p className="text-dark text-[14px] font-semibold mb-4">
                    {t("flow.alternativesTitle")}
                  </p>
                  <div className="flex flex-wrap gap-3 justify-center mb-2">
                    {alternatives.map((alt) => (
                      <button
                        key={`${alt.checkIn}-${alt.checkOut}`}
                        type="button"
                        onClick={() => {
                          if (!search) return;
                          runSearch({ ...search, checkIn: alt.checkIn, checkOut: alt.checkOut });
                        }}
                        className="date-alternative-chip"
                      >
                        {new Date(alt.checkIn).toLocaleDateString(
                          locale === "en" ? "en-US" : "tr-TR",
                          { day: "2-digit", month: "short" }
                        )}
                        {" – "}
                        {new Date(alt.checkOut).toLocaleDateString(
                          locale === "en" ? "en-US" : "tr-TR",
                          { day: "2-digit", month: "short" }
                        )}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
              <button type="button" onClick={() => setStep("search")} className="btn-gold mt-3">
                {t("flow.tryDifferent")}
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {rooms.map((room) => (
                <RoomCard
                  key={room.roomType}
                  room={room}
                  checkIn={search.checkIn}
                  checkOut={search.checkOut}
                  onSelect={() => handleSelectRoom(room)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {step === "form" && search && selectedRoom && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-10">
          <div className="lg:col-span-2 order-2 lg:order-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
              <h3 className="font-heading text-2xl font-semibold text-dark m-0">
                {t("flow.guestInfo")}
              </h3>
              <button
                type="button"
                onClick={() => setStep("select")}
                className="text-gold-dark text-[11px] font-semibold tracking-[0.2em] uppercase hover:underline underline-offset-4 transition-colors bg-transparent border-0 cursor-pointer p-0"
              >
                {t("flow.changeRoom")}
              </button>
            </div>
            <BookingForm
              onSubmit={handleBookingSubmit}
              submitting={submitting}
            />
          </div>
          <div className="order-1 lg:order-2">
            <BookingSummary search={search} room={selectedRoom} />
          </div>
        </div>
      )}
    </div>
  );
}
