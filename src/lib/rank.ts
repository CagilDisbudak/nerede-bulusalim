import { metres } from "./geo";
import type { Area, Kind, RankedArea } from "./types";

const RESULTS = 3;
const MIN_GAP_M = 2500; // üç öneri birbirinin kopyası olmasın
const MIN_ALL = 14; // verideki her bölgede en az bu kadar mekân var
const MIN_OF_KIND = 5; // tür seçildiyse o türden en az bu kadar seçenek olsun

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
export function venueBonus(count: number, least = MIN_ALL) {
  return Math.min(180, Math.max(0, 60 * Math.log2(count / least)));
}

export const countOf = (a: Area, kind: Kind) => (kind === "all" ? a.count : kind === "cafe" ? a.cafes : a.count - a.cafes);

/** table[kişi][bölge] = saniye; yol bulunamadıysa null. */
export function rankAreas(areas: Area[], table: (number | null)[][], kind: Kind = "all"): RankedArea[] {
  const least = kind === "all" ? 0 : MIN_OF_KIND;
  const reachable = areas.flatMap((area, i) => {
    if (countOf(area, kind) < least) return [];
    const seconds = table.map((row) => row[i]);
    return seconds.every((s): s is number => typeof s === "number") ? [{ ...area, seconds }] : [];
  });
  const cost = (a: RankedArea) => score(a.seconds) - venueBonus(countOf(a, kind), least || MIN_ALL);
  reachable.sort((a, b) => cost(a) - cost(b));

  const picked: RankedArea[] = [];
  for (const area of reachable) {
    if (picked.length === RESULTS) break;
    if (picked.every((p) => metres(p, area) >= MIN_GAP_M)) picked.push(area);
  }
  return picked;
}
