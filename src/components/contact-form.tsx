"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Send, CheckCircle, AlertCircle, MessageCircle } from "lucide-react";
import { Turnstile } from "@marsidev/react-turnstile";
import { trackEvent } from "@/lib/analytics";
import { CONTACT_SUBJECTS } from "@/lib/utils/validation";
import { HOTEL } from "@/lib/config/hotel";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const PHONE_DIGITS = HOTEL.phone.replace(/\D/g, "");

type Status = "idle" | "submitting" | "success" | "error";

export default function ContactForm() {
  const t = useTranslations("contact.form");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("+90 ");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  // Spam katmanı (bkz. spam-guard.ts): gizli honeypot ve doldurma süresi.
  const [website, setWebsite] = useState("");
  const renderedAt = useRef(0);
  useEffect(() => {
    renderedAt.current = Date.now();
  }, []);

  const [status, setStatus] = useState<Status>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const whatsappUrl =
    `https://wa.me/${PHONE_DIGITS}?text=` +
    encodeURIComponent(t("whatsappMessage", { hotel: HOTEL.name }));

  // API hata KODU döndürür (apiErrors.*); bilinmeyen koda zarif fallback.
  function translateError(code: unknown): string {
    return typeof code === "string" && tErr.has(code) ? tErr(code) : tErr("unknown");
  }

  // Konu, backend şemasıyla (CONTACT_SUBJECTS — TR kanonik değerler) aynı
  // DEĞERLE gönderilir; yalnızca görünen etiket çevrilir.
  const subjectLabels: Record<(typeof CONTACT_SUBJECTS)[number], string> = {
    "Genel Bilgi": t("subjectGeneral"),
    "Rezervasyon": t("subjectReservation"),
    "Fiyat Bilgisi": t("subjectPrice"),
    "Şikayet / Öneri": t("subjectComplaint"),
    "Diğer": t("subjectOther"),
  };

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("submitting");
    setErrorMessage(null);

    // Alan opsiyonel: kullanıcı yalnızca varsayılan "+90 " ön ekini bırakıp
    // hiç rakam eklemediyse boş kabul edilir (aksi halde sunucu regex'i
    // "+90" gibi eksik bir değeri geçersiz sayıp opsiyonel alanı bloklar).
    const trimmedPhone = phone.trim();
    const phoneToSend =
      trimmedPhone && trimmedPhone !== "+90" ? trimmedPhone : undefined;

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone: phoneToSend,
          subject,
          message,
          turnstileToken,
          locale,
          website,
          elapsedMs: renderedAt.current ? Date.now() - renderedAt.current : undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setStatus("error");
        setErrorMessage(translateError(data.error));
        return;
      }

      trackEvent("contact_submitted");
      setStatus("success");
      setName("");
      setEmail("");
      setPhone("+90 ");
      setSubject("");
      setMessage("");
    } catch {
      setStatus("error");
      setErrorMessage(t("connectionError"));
    }
  }

  // "Onaylandı" sinyali: olive-signal. Animasyonsuz — iyi haberin
  // vurgulanmaya ihtiyacı yok.
  if (status === "success") {
    return (
      <div className="border border-olive-signal/25 bg-olive-signal/10 text-olive-signal px-5 py-6 rounded-[var(--radius-sm)] flex items-start gap-3">
        <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold m-0 mb-1">{t("successTitle")}</p>
          <p className="text-[13.5px] m-0">
            {t("successText")}{" "}
            <a href={`tel:+${PHONE_DIGITS}`} className="underline">{HOTEL.phone}</a>.
          </p>
          <button
            type="button"
            onClick={() => setStatus("idle")}
            className="text-[12px] font-semibold tracking-[0.15em] uppercase underline mt-3 bg-transparent border-0 cursor-pointer p-0 text-olive-signal"
          >
            {t("newMessage")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleSubmit} noValidate>
        {status === "error" && errorMessage && (
          <div className="field-error border border-clay/25 bg-clay/8 px-4 py-3 mb-5 text-[14px] rounded-[var(--radius-sm)] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="form-label" htmlFor="cf-name">
              {t("name")}
            </label>
            <input
              id="cf-name"
              type="text"
              className="form-input"
              placeholder={t("namePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={80}
              autoComplete="name"
            />
          </div>
          <div>
            <label className="form-label" htmlFor="cf-phone">
              {t("phone")} <span className="text-text-light font-normal normal-case tracking-normal">{t("optional")}</span>
            </label>
            <input
              id="cf-phone"
              type="tel"
              className="form-input"
              placeholder="+90 5__ ___ __ __"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              autoComplete="tel"
            />
          </div>
        </div>
        <div className="mt-5">
          <label className="form-label" htmlFor="cf-email">
            {t("email")}
          </label>
          <input
            id="cf-email"
            type="email"
            className="form-input"
            placeholder={t("emailPlaceholder")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </div>
        <div className="mt-5">
          <label className="form-label" htmlFor="cf-subject">
            {t("subject")}
          </label>
          <select
            id="cf-subject"
            className="form-input"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
          >
            <option value="" disabled>
              {t("subjectPlaceholder")}
            </option>
            {CONTACT_SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {subjectLabels[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-5">
          <label className="form-label" htmlFor="cf-message">
            {t("message")}
          </label>
          <textarea
            id="cf-message"
            className="form-input"
            rows={5}
            placeholder={t("messagePlaceholder")}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
            minLength={10}
            maxLength={1000}
          />
        </div>

        {/* Honeypot: insanlar görmez (ekran dışı, tab sırası ve ekran
            okuyucudan çıkarılmış); dolu gelirse bot sayılır. */}
        <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
          <label htmlFor="cf-website">Website</label>
          <input
            id="cf-website"
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        {TURNSTILE_SITE_KEY && (
          <div className="mt-5">
            <Turnstile
              siteKey={TURNSTILE_SITE_KEY}
              options={{ size: "invisible" }}
              onSuccess={(token) => setTurnstileToken(token)}
              onExpire={() => setTurnstileToken(undefined)}
            />
          </div>
        )}

        <div className="mt-6">
          <button
            type="submit"
            className="btn-gold w-full border-none cursor-pointer disabled:opacity-60"
            disabled={status === "submitting"}
          >
            {status === "submitting" ? (
              t("sending")
            ) : (
              <>
                <Send className="inline w-4 h-4 mr-2" />
                {t("submit")}
              </>
            )}
          </button>
        </div>
      </form>

      <div className="mt-6 pt-6 border-t border-border text-center">
        <p className="text-[13px] text-text-light mb-3">{t("whatsappHint")}</p>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent("whatsapp_click")}
          className="inline-flex items-center gap-2 text-[12.5px] font-semibold tracking-[0.1em] uppercase text-white bg-[#25D366] px-5 py-2.5 rounded-[var(--radius-sm)] no-underline hover:opacity-90 transition-opacity"
        >
          <MessageCircle className="w-4 h-4" />
          {t("whatsappCta")}
        </a>
      </div>

      {/* Bulgu Y4: KVKK linki 12px yüksekliğindeydi — sitedeki en küçük
          dokunma hedefi. Yasal onay metni olduğu için erişilebilir olması
          ayrıca önemli. */}
      <p className="text-[14px] text-stone-55 mt-6 text-center leading-relaxed">
        {t.rich("kvkkNote", {
          link: (chunks) => (
            <Link
              href="/kvkk"
              className="inline-flex items-center min-h-[44px] text-sea underline underline-offset-4"
            >
              {chunks}
            </Link>
          ),
        })}
      </p>
    </>
  );
}
