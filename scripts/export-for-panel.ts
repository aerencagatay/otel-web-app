/**
 * Sheet + rezervasyon logu + statik fiyatlari panelin importer'i icin
 * export/karadut-panel.json'a doker.
 *
 * Kullanim: npm run export:panel   (tsx --env-file=.env.local)
 * Yalnizca sayilari yazdirir; misafir verisi ciktiya basilmaz.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { parseMonthSheet } from "../src/lib/sheets/parser";
import type { ParsedMonth } from "../src/lib/sheets/parser";
import { monthToTabName } from "../src/lib/sheets/availability";
import { getReservationLogs } from "../src/lib/sheets/log";
import { ROOM_PRICING } from "../src/lib/config/pricing";
import { buildPanelExport } from "../src/lib/panel/export";

function istanbulYearMonth(): [number, number] {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return [get("year"), get("month")];
}

async function main() {
  const [y, m] = istanbulYearMonth();
  const months: ParsedMonth[] = [];
  let missing = 0;

  for (let i = 0; i <= 12; i++) {
    const idx = y * 12 + (m - 1) + i;
    const ym = `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
    try {
      const parsed = await parseMonthSheet(monthToTabName(ym));
      if (parsed) months.push(parsed);
      else missing++;
    } catch (err) {
      if (err instanceof Error && /Unable to parse range/i.test(err.message)) {
        missing++;
      } else {
        throw err;
      }
    }
  }

  const logs = await getReservationLogs();
  const out = buildPanelExport({
    months,
    logs,
    pricing: ROOM_PRICING,
    exportedAt: new Date().toISOString(),
  });

  const unmapped = new Set<string>();
  for (const mo of months)
    for (const r of mo.rooms) if (!r.roomType) unmapped.add(r.roomLabel);

  mkdirSync("export", { recursive: true });
  writeFileSync("export/karadut-panel.json", JSON.stringify(out, null, 2));

  console.log(
    `months: ${months.length} (skipped ${missing}), rooms: ${out.rooms.length}, ` +
      `unmapped room rows: ${unmapped.size}, logs: ${out.logs.length}, ` +
      `occupied cells: ${out.occupied.length}, ` +
      `price months: ${Object.values(out.prices).reduce((n, t) => n + Object.keys(t).length, 0)}`
  );
}

main().catch((err) => {
  console.error("export failed:", err instanceof Error ? err.message : "unknown");
  process.exit(1);
});
