const TURKISH_MONTH_NAMES = [
  "",
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
];

/** "2026-07" -> "Temmuz 2026" (Sheet sekme adi). */
export function monthToTabName(yearMonth: string): string {
  const [year, month] = yearMonth.split("-").map(Number);
  return `${TURKISH_MONTH_NAMES[month]} ${year}`;
}
