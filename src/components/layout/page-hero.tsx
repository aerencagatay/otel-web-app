"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

interface PageHeroProps {
  /** Başlık; iki satırlık kompozisyon için ReactNode da verilebilir. */
  title: ReactNode;
  breadcrumb: string;
  /** Başlığın altında duran kısa açıklama cümlesi (opsiyonel). */
  lede?: ReactNode;
  /**
   * Hero arka planı. YATAY kadraj olmalı: eski varsayılan `/img/hotel-web.jpg`
   * 2000×3000 dikeydi ve yatay hero çerçevesinde fotoğrafın yarısından fazlası
   * merkezden kırpılıyordu (bulgu Y11). Varsayılan artık 2000×1333 dış cephe.
   */
  backgroundImage?: string;
  /** Kırpma odağı — dikey bir kaynak verilmek zorunda kalınırsa ayarlanır. */
  focalPoint?: string;
}

export default function PageHero({
  title,
  breadcrumb,
  lede,
  backgroundImage = "/img/dis-cephe-web.jpg",
  focalPoint = "center 50%",
}: PageHeroProps) {
  const t = useTranslations("pageHero");

  return (
    <div className="page-hero overflow-hidden">
      {/*
        Katman sırası (hepsi z-index:auto, boyama DOM sırasına göre):
        globals.css'teki `.page-hero::before` en altta kalır ve bu görsel
        katman tarafından örtülür; bu yüzden scrim'i burada kendimiz kuruyoruz.
        İçerik `z-2` ile her ikisinin de üstünde durur.

        HAREKET DİLİ: burada parallax YOKTUR. Taş duvar kaydırma hızına göre
        yer değiştirmez; ayrıca scroll-linked değer ana iş parçacığında sürekli
        iş üretir. Arka plan sabittir.
      */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cover"
        style={{
          backgroundImage: `url('${backgroundImage}')`,
          backgroundPosition: focalPoint,
        }}
      />
      {/* Deterministik scrim: kontrast fotoğrafın parlaklığına bağlı kalmaz. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(180deg,rgba(29,27,24,.42)_0%,rgba(29,27,24,.55)_55%,rgba(29,27,24,.78)_100%)]"
      />

      <div className="relative z-2 w-full px-5 text-white">
        {/* Giriş animasyonu yok: başlık ve lede doğrudan görünür render edilir. */}
        <h1
          className="m-0 font-heading font-semibold tracking-tight text-white"
          style={{ fontSize: "clamp(2rem, 4.6vw, 3.25rem)", lineHeight: 1.12 }}
        >
          {title}
        </h1>

        {lede ? (
          <p className="measure-tight mx-auto mt-5 mb-0 text-[17px] leading-relaxed text-white/85">
            {lede}
          </p>
        ) : null}

        {/* Bulgu Y4: kırıntı yolu linkleri mobilde 44px dokunma alanı alır. */}
        <nav
          aria-label={breadcrumb}
          className="mt-4 flex items-center justify-center gap-2 text-[14px]"
        >
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center px-2 text-white/70 no-underline transition-colors hover:text-white"
          >
            {t("home")}
          </Link>
          <span aria-hidden="true" className="text-white/35">
            /
          </span>
          <span className="inline-flex min-h-[44px] items-center px-2 text-white">
            {breadcrumb}
          </span>
        </nav>
      </div>
    </div>
  );
}
