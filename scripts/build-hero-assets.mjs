/**
 * Anasayfa açılış fotoğraflarını üretir.
 *
 *   1. `hero-koy-v2.jpg` (2560 px) - img/hero.JPG'den; alacakaranlık çekimin gölgeleri açılır (gamma), renk hafif
 *      canlandırılır. Kadraj ve içerik değişmez.
 *   2. `hero-kusbakisi-v1.jpg` (1080x1440) - telefon; img/otel kusbakısı foto.jpeg'den, kadraj aynı.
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
    out: "hero-koy-v2.jpg",
    // gamma(1, x): tek parametreli gamma(x) küçültmeden sonra kendini geri alır, fotoğraf aydınlanmaz.
    build: (s) => s.rotate().resize(2560).gamma(1, 1.4).modulate({ saturation: 1.12 }).jpeg({ quality: 78, mozjpeg: true }),
  },
  {
    src: path.join(ROOT, "img", "otel kusbakısı foto.jpeg"),
    out: "hero-kusbakisi-v1.jpg",
    build: (s) => s.rotate().jpeg({ quality: 82, mozjpeg: true }),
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
