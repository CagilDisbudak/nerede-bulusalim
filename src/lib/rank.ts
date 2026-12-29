import { metres } from "./geo";
import type { Area, Kind, TimedArea, VenueKind } from "./types";

const RESULTS = 3;
const MIN_GAP_M = 2500; // üç öneri birbirinin kopyası olmasın
const MAX_EXTRA_S = 45 * 60; // ilk öneriden bu kadar kötü olan yer öneri sayılmaz
const MIN_ALL = 14; // mekân avantajı bu sayıdan sonra başlar
// Tür seçildiyse o türden en az bu kadar seçenek olsun; park ve sinemanın bir tanesi yeter.
const LEAST: Record<VenueKind, number> = { cafe: 5, restaurant: 5, bar: 2, park: 1, cinema: 1 };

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

/** Ekranda görünen ad; öneriler arasında aynı adlı başka semt varsa ilçesiyle birlikte. */
export const titleOf = (a: Area, among: Area[]) =>
  among.some((b) => b.name === a.name && b.district !== a.district) ? `${a.name}, ${a.district}` : a.name;

/**
 * Mekânı bol semte küçük avantaj: mekân sayısının her iki katına çıkışı 1 dakika, en çok 3 dakika.
 * Bir dakika için kafesiz bir mahalleyi öne almamaya yeter, adaleti bozmaya yetmez.
 */
export function venueBonus(count: number, least = MIN_ALL) {
  return Math.min(180, Math.max(0, 60 * Math.log2(count / least)));
}

export const countOf = (a: Area, kind: Kind) => (kind === "all" ? a.counts.cafe + a.counts.restaurant : a.counts[kind]);

/** table[kişi][bölge] = saniye; yol bulunamadıysa null. */
export function rankAreas(areas: Area[], table: (number | null)[][], kind: Kind = "all"): TimedArea[] {
  const least = kind === "all" ? 0 : LEAST[kind];
  const reachable = areas.flatMap((area, i) => {
    if (countOf(area, kind) < least) return [];
    const seconds = table.map((row) => row[i]);
    return seconds.every((s): s is number => typeof s === "number") ? [{ ...area, seconds }] : [];
  });
  const cost = (a: TimedArea) => score(a.seconds) - venueBonus(countOf(a, kind), least || MIN_ALL);
  reachable.sort((a, b) => cost(a) - cost(b));

  const picked: TimedArea[] = [];
  for (const area of reachable) {
    if (picked.length === RESULTS || cost(area) > cost(reachable[0]) + MAX_EXTRA_S) break;
    if (picked.every((p) => metres(p, area) >= MIN_GAP_M)) picked.push(area);
  }
  return picked;
}
