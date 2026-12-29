import { metres } from "./geo";
import type { Area, RankedArea } from "./types";

const RESULTS = 3;
const MIN_GAP_M = 2500; // üç öneri birbirinin kopyası olmasın

/**
 * Adil bölge: en uzun yolu en kısa yapan yer. Eşitliğe yakın durumlarda ortalama süre belirler.
 * İki terim de süreler arttıkça artar; bu yüzden herkes için daha yakın bir bölge asla geride kalmaz.
 */
export function score(seconds: number[]) {
  const mean = seconds.reduce((a, b) => a + b, 0) / seconds.length;
  return Math.max(...seconds) + 0.3 * mean;
}

/** Bir bölgenin oylamada kullanılan kimliği. */
export const areaKey = (a: { name: string; district: string }) => `${a.name}|${a.district}`;

/**
 * Mekânı bol semte küçük avantaj: mekân sayısının her iki katına çıkışı 1 dakika, en çok 3 dakika.
 * Bir dakika için kafesiz bir mahalleyi öne almamaya yeter, adaleti bozmaya yetmez.
 */
export function venueBonus(count: number) {
  return Math.min(180, Math.max(0, 60 * Math.log2(count / 14)));
}

/** table[kişi][bölge] = saniye; yol bulunamadıysa null. */
export function rankAreas(areas: Area[], table: (number | null)[][]): RankedArea[] {
  const reachable = areas.flatMap((area, i) => {
    const seconds = table.map((row) => row[i]);
    return seconds.every((s): s is number => typeof s === "number") ? [{ ...area, seconds }] : [];
  });
  const cost = (a: RankedArea) => score(a.seconds) - venueBonus(a.count);
  reachable.sort((a, b) => cost(a) - cost(b));

  const picked: RankedArea[] = [];
  for (const area of reachable) {
    if (picked.length === RESULTS) break;
    if (picked.every((p) => metres(p, area) >= MIN_GAP_M)) picked.push(area);
  }
  return picked;
}
