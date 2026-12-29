import data from "@/data/transit.json";
import { areaKey } from "./rank";
import type { Place, Point } from "./types";

// Tablo scripts/build-transit.mjs ile önceden hesaplanır: şehir karelere bölünür, her kare için bölge başına 1 bayt dakika.
const UNREACHABLE = 255;
const width = data.areas.length;
const minutes = Buffer.from(data.minutes, "base64");
const column = new Map(data.areas.map((key, i) => [key, i]));
const row = new Map<string, number>();
for (let i = 0; i < data.cells.length; i += 2) row.set(`${data.cells[i]},${data.cells[i + 1]}`, i / 2);

/** Her kişiden her bölgeye hafta içi akşam toplu taşımayla süre (saniye; bekleme ve yürüme dahil). Yol yoksa null. */
export function transitTable(people: Point[], areas: Place[]): (number | null)[][] {
  return people.map((p) => {
    // Noktayı saran dört karenin ortalaması: karenin kenarında duran biri için süre birden sıçramaz.
    const y = p.lat / data.cell.lat - 0.5;
    const x = p.lon / data.cell.lon - 0.5;
    const corners = [0, 1].flatMap((i) =>
      [0, 1].map((j) => {
        const cy = Math.floor(y) + i;
        const cx = Math.floor(x) + j;
        return { at: row.get(`${cy},${cx}`), weight: (1 - Math.abs(y - cy)) * (1 - Math.abs(x - cx)) };
      }),
    );
    return areas.map((area) => {
      const c = column.get(areaKey(area));
      let sum = 0;
      let weight = 0;
      for (const corner of corners) {
        const value = corner.at === undefined || c === undefined ? UNREACHABLE : minutes[corner.at * width + c];
        if (value === UNREACHABLE) continue;
        sum += value * corner.weight;
        weight += corner.weight;
      }
      return weight ? Math.round((sum / weight) * 60) : null;
    });
  });
}
