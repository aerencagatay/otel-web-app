"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import Image from "next/image";
import { Ruler, Users, Waves, Wifi } from "lucide-react";
import { getRoomCoverImage, getRoomHoverImage } from "@/lib/config/room-images";
import { approxEur } from "@/lib/config/hotel";

/* ---------------------------------------------------------------------------
   K1 (Kritik) çözümü — UI_UX_AUDIT.md §4 / §8.11
   ---------------------------------------------------------------------------
   ESKİ KURULUM: `md:grid-cols-[minmax(0,420px)_1fr] ... items-stretch` +
   video kutusunda `aspect-[3/4]`. `items-stretch` kutuyu satır yüksekliğine
   (~1136px) uzatıyor, `aspect-ratio` ise GENİŞLİĞİ YÜKSEKLİKTEN türetiyordu:
   1136 × 0.75 ≈ 852px. 420px'lik sütunda 852px'lik kutu → video kartların
   altına taşıyor, saydam kartların içinden görünüyor ve 768px'te sayfa
   yatay kaydırma alıyordu (scrollWidth 868 > 768).

   YENİ KURULUM:
   1. "Solda dev video + sağda liste" düzeni tamamen bırakıldı (§8.11):
      ≥1024px 3 eşit sütun · 768–1023px 2 sütun · <768px tek sütun.
   2. Her grid item'da açık `min-w-0` (grid item varsayılanı `min-width:auto`
      olduğu için taşmanın kök nedeni buydu — §8.7 zorunlu kuralı).
   3. Görsel oranı yalnızca GENİŞLİKTEN yüksekliğe hesaplanıyor
      (`w-full aspect-[4/3]`); hiçbir yerde yükseklikten genişlik türetilmiyor.
   4. Kartların AÇIK arka planı var (`bg-white`) — hiçbir koşulda saydam değil.
   5. Gömülü "DETAY SEVENLER İÇİN" yazısı taşıyan `oda-video.mp4` bu modülden
      tamamen çıkarıldı (bulgu K4). Yazısız master gelene kadar geri konmaz.
--------------------------------------------------------------------------- */

interface FeaturedRoom {
  roomType: string;
  name: string;
  features: { icon: typeof Ruler; text: string }[];
}

interface CardProps {
  room: FeaturedRoom;
  priceLabel: string;
  ctaLabel: string;
}

/* ---------------------------------------------------------------------------
   HAREKET DİLİ — kart yüzeyi
   ---------------------------------------------------------------------------
   Kartta JS tabanlı hareket YOK: 3B tilt, yay (spring) ve scroll-triggered
   stagger kaldırıldı (taşın kütlesi yaylanmaz; kaydırma bir eylem değildir).
   Kartlar giriş animasyonu olmadan doğrudan görünür render edilir.

   Geriye kalan tek hareket, kullanıcının az önce yaptığı bir şeye cevap:
   hover/active'de kenar denize döner (120ms), görsel %2 büyür (240ms) ve
   odanın ikinci karesi çapraz geçişle belirir (240ms) — bu crossfade gerçek
   bilgi taşıdığı için korunur. Hover kuralları yalnızca gerçek işaretçili
   cihazlarda (`@media (hover:hover)`) uygulanır; dokunmatikte aynı sinyal
   `:active` ile verilir, böylece tap sonrası "yapışan hover" oluşmaz.
--------------------------------------------------------------------------- */

function RoomCard({ room, priceLabel, ctaLabel }: CardProps) {
  const cover = getRoomCoverImage(room.roomType);
  const hover = getRoomHoverImage(room.roomType);

  return (
    <div className="min-w-0">
      <Link href="/reservation" className="group block h-full no-underline">
        <article className="flex h-full min-w-0 flex-col rounded-[var(--radius-md)] border border-stone-15 bg-white p-3 transition-colors duration-[var(--dur-micro)] ease-[var(--ease)] group-active:border-sea [@media(hover:hover)]:group-hover:border-sea">
          <div className="relative w-full aspect-[4/3] overflow-hidden rounded-[var(--radius-xs)] bg-stone-05">
            <div className="absolute inset-0 transition-transform duration-[var(--dur-panel)] ease-[var(--ease)] group-active:scale-[1.02] [@media(hover:hover)]:group-hover:scale-[1.02]">
              <Image
                src={cover.src}
                alt={room.name}
                fill
                sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
                className="object-cover transition-opacity duration-[var(--dur-panel)] ease-[var(--ease)] group-active:opacity-0 [@media(hover:hover)]:group-hover:opacity-0"
              />
              <Image
                src={hover.src}
                alt=""
                aria-hidden="true"
                fill
                sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
                className="absolute inset-0 object-cover opacity-0 transition-opacity duration-[var(--dur-panel)] ease-[var(--ease)] group-active:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
              />
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col px-2 pt-5 pb-1">
            <h3 className="m-0 mb-1 font-heading text-[1.3rem] font-semibold text-ink">
              {room.name}
            </h3>
            {/* Fiyat elle yazılmaz: panelden gelir (§AGENTS.md). */}
            <p className="m-0 mb-3 text-[13px] font-medium text-sea">{priceLabel}</p>

            <ul className="m-0 mb-4 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-[13px] text-stone-55">
              {room.features.map((feature) => (
                <li key={feature.text} className="flex min-w-0 items-center gap-1.5">
                  <feature.icon size={14} strokeWidth={1.5} className="shrink-0 text-sea" />
                  {feature.text}
                </li>
              ))}
            </ul>

            <span className="mt-auto inline-flex min-h-[44px] items-center self-start border-b border-stone-15 text-[14px] font-semibold text-ink transition-colors duration-[var(--dur-micro)] ease-[var(--ease)] group-active:border-ink [@media(hover:hover)]:group-hover:border-ink">
              {ctaLabel}
            </span>
          </div>
        </article>
      </Link>
    </div>
  );
}

interface FeaturedRoomsProps {
  /**
   * Oda tipi → yaklaşan en düşük gecelik fiyat (tam TL) ya da null. Sunucu
   * tarafında panelden alınıp (anasayfa) prop olarak geçilir.
   */
  startingPrices: Record<string, number | null>;
}

export default function FeaturedRooms({ startingPrices }: FeaturedRoomsProps) {
  const t = useTranslations("home.featured");
  const tp = useTranslations("pricing");
  const tr = useTranslations("roomTypes");
  const locale = useLocale();
  const intlLocale = locale === "en" ? "en-US" : "tr-TR";

  // Fiyat etiketi panelin başlangıç fiyatından türetilir (elle yazılmaz);
  // fiyat yoksa / panel erişilemezse zarif "bize ulaşın" fallback'i. EN
  // tarafında yaklaşık EUR eklenir (hotel.ts EUR_RATE — canlı kur yok).
  function priceLabel(roomType: string): string {
    const price = startingPrices[roomType] ?? null;
    if (price == null) return tp("contactForPrice");
    const formatted = price.toLocaleString(intlLocale);
    return locale === "en"
      ? tp("startingFrom", { price: formatted, eur: approxEur(price).toLocaleString(intlLocale) })
      : tp("startingFrom", { price: formatted });
  }

  const rooms: FeaturedRoom[] = [
    {
      roomType: "deluxe_sea_view",
      name: tr("deluxe_sea_view"),
      features: [
        { icon: Ruler, text: t("featSize24") },
        { icon: Users, text: t("feat2guests") },
        { icon: Waves, text: t("featSeaView") },
      ],
    },
    {
      roomType: "traditional_room",
      name: tr("traditional_room"),
      features: [
        { icon: Ruler, text: t("featSize22") },
        { icon: Users, text: t("feat2guests") },
        { icon: Wifi, text: t("featWifi") },
      ],
    },
    {
      roomType: "premium_family",
      name: tr("premium_family"),
      features: [
        { icon: Ruler, text: t("featSize44") },
        { icon: Users, text: t("feat4guests") },
        { icon: Wifi, text: t("featWifi") },
      ],
    },
  ];

  return (
    <section className="section-py bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 max-w-2xl md:mb-12">
          <h2 className="type-section-title m-0 mb-4 text-ink">{t("title")}</h2>
          <div className="divider-gold" />
          <p className="type-lede measure m-0">{t("lede")}</p>
        </div>

        {/* K1: eşit sütunlu grid. Tailwind'in grid-cols-* yardımcıları
            repeat(n, minmax(0,1fr)) üretir; ayrıca her karta açık min-w-0
            verildi. Hiçbir sütun içeriğinden geniş olamaz. */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8 lg:grid-cols-3">
          {rooms.map((room) => (
            <RoomCard
              key={room.roomType}
              room={room}
              priceLabel={priceLabel(room.roomType)}
              ctaLabel={t("availability")}
            />
          ))}
        </div>

        <div className="mt-10 flex flex-col items-start gap-4 border-t border-stone-15 pt-10 sm:flex-row sm:items-center md:mt-12">
          <Link href="/rooms" className="btn-dark-sq no-underline">
            {t("allDetails")}
          </Link>
          <Link
            href="/reservation"
            className="inline-flex min-h-[44px] items-center border-b border-sea/40 text-[14px] font-semibold text-sea no-underline transition-colors hover:border-sea"
          >
            {t("pickDates")}
          </Link>
        </div>
      </div>
    </section>
  );
}
