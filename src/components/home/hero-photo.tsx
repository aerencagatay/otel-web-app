import { getImageProps } from "next/image";

const ALT = "Assos Karadut Taş Otel — taş mimari ve Ege manzarası";

/**
 * Anasayfa açılış fotoğrafı (LCP elementi). Hareketli görüntü bilerek yok (kullanıcı kararı 2026-12-27): eldeki
 * klipler 720x1280 dikey ve gömülü yazılı; tam ekranda bulanık, küçük pencerede ise dikkat dağıtıyordu.
 *
 * Sanat yönlü kadraj: mobilde dikey, masaüstünde yatay dosya. `<Image>` `media` desteklemediği için Next.js'in
 * belgelenmiş yolu `getImageProps()` + `<picture>` kullanılır. İki LCP adayı olduğundan `preload` değil
 * `fetchPriority="high"` + `loading="eager"`.
 *
 * `/img/*` bir yıl `immutable` önbelleklenir: fotoğraf değişirse dosya adındaki sürüm de artmalı. Dosyaları
 * `scripts/build-hero-assets.mjs` üretir.
 */
export default function HeroPhoto() {
  const common = { alt: ALT, sizes: "100vw" };
  const {
    props: { srcSet: desktopSrcSet },
  } = getImageProps({ ...common, src: "/img/hero-koy-v2.jpg", width: 2560, height: 1707 });
  const {
    props: { srcSet: mobileSrcSet, ...rest },
  } = getImageProps({ ...common, src: "/img/hero-kusbakisi-v1.jpg", width: 1080, height: 1440 });

  return (
    <picture>
      {/* Dikey tablette 3:2 fotoğraf yüksekliğe göre büyür: genişliği ekranın değil yüksekliğin 1,5 katıdır. */}
      <source media="(min-width: 768px)" srcSet={desktopSrcSet} sizes="(max-aspect-ratio: 3/2) 150vh, 100vw" />
      {/* Mobilde kutu ~1150px yüksek: 3:4 fotoğraf yüksekliğe göre ~870px genişliğe büyür, 100vw az gelirdi. */}
      <source srcSet={mobileSrcSet} sizes="870px" />
      <img
        {...rest}
        alt={ALT}
        className="hero-media"
        loading="eager"
        fetchPriority="high"
        decoding="async"
      />
    </picture>
  );
}
