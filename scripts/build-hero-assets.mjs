/**
 * Anasayfa açılış fotoğraflarını üretir.
 *
 *   1. `hero-koy-v1.jpg` (2560 px) - img/hero.JPG'den; alacakaranlık çekimin gölgeleri açılır (gamma), renk hafif
 *      canlandırılır. Kadraj ve içerik değişmez.
 *   2. `hero-poster-mobile.jpg` (720x1280) - hero-poster.jpg'nin dikey kadrajı (pergola + koy).
 *
 * `/img/*` bir yıl `immutable` önbelleklenir: içerik değişirse dosya adındaki sürümü artırın.
 *
 * Kullanım: node scripts/build-hero-assets.mjs [--force]   (var olan dosya --force olmadan yeniden üretilmez)
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IMG = path.join(ROOT, "public", "img");
const FORCE = process.argv.includes("--force");

const jobs = [
  {
    src: path.join(ROOT, "img", "hero.JPG"),
    out: "hero-koy-v1.jpg",
    build: (s) => s.rotate().resize(2560).gamma(1.5).modulate({ saturation: 1.12 }).jpeg({ quality: 78, mozjpeg: true }),
  },
  {
    src: path.join(IMG, "hero-poster.jpg"),
    out: "hero-poster-mobile.jpg",
    build: (s) =>
      s
        .extract({ left: 859, top: 0, width: 720, height: 1280 })
        .jpeg({ quality: 78, mozjpeg: true, chromaSubsampling: "4:4:4" }),
  },
];

for (const { src, out, build } of jobs) {
  const target = path.join(IMG, out);
  if (!FORCE && existsSync(target)) {
    console.log(`atlandi  ${out}`);
    continue;
  }
  const info = await build(sharp(src)).toFile(target);
  console.log(`uretildi ${out}  ${info.width}x${info.height}  ${Math.round(info.size / 1024)} KB`);
}
