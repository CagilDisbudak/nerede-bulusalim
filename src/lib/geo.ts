import type { Place, Point } from "./types";

/** İstanbul ilinin yaklaşık sınırları; dışarıdaki noktalar kabul edilmez. */
export const BOUNDS = { south: 40.78, north: 41.6, west: 27.95, east: 29.96 };

export function inIstanbul(p: Point) {
  return p.lat >= BOUNDS.south && p.lat <= BOUNDS.north && p.lon >= BOUNDS.west && p.lon <= BOUNDS.east;
}

export function metres(a: Point, b: Point) {
  const k = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot((a.lat - b.lat) * 110_574, (a.lon - b.lon) * 111_320 * k);
}

export function nearest(p: Point, places: Place[]) {
  return places.reduce((best, x) => (metres(p, x) < metres(p, best) ? x : best));
}
