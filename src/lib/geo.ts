import { CITIES, type City, inBox } from "./cities";
import type { Place, Point } from "./types";

const REACH_M = 6000;

export function metres(a: Point, b: Point) {
  const k = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot((a.lat - b.lat) * 110_574, (a.lon - b.lon) * 111_320 * k);
}

export function nearest(p: Point, places: Place[]) {
  return places.reduce((best, x) => (metres(p, x) < metres(p, best) ? x : best));
}

/** Noktanın şehirdeki en yakın semti. Kutu komşu illere taştığı için (Manisa gibi) semtlerden uzak nokta şehir dışı sayılır: null. */
export function placeIn(city: City, p: Point, places: Place[]): Place | null {
  if (!places.length || !inBox(CITIES[city], p)) return null;
  const place = nearest(p, places);
  return metres(p, place) <= REACH_M ? place : null;
}
