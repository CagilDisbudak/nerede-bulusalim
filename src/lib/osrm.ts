import { metres } from "./geo";
import type { Point, Road } from "./types";

// Herkese açık deneme sunucusu saniyede en çok 1 istek kabul ediyor ve yoğun kullanıma uygun değil.
// Yayına çıkmadan önce OSRM_URL ile kendi sunucunu göster.
const BASE = process.env.OSRM_URL ?? "https://router.project-osrm.org";
const GAP_MS = process.env.OSRM_URL ? 0 : 1100;
const CACHE_LIMIT = 500;

const STEP_M = 20; // çizgide bundan sık nokta ekranda fark edilmez

type Matrix = (number | null)[][];
/** [kişi][bölge]: süre (saniye, trafiksiz) ve yol (metre). */
type Table = { seconds: Matrix; metres: Matrix };
let nextSlot = 0;

/** Aynı anda gelen aynı istekler tek çağrıyı bekler; hata saklanmaz. */
function remembered<T>() {
  const cache = new Map<string, Promise<T>>();
  return (key: string, load: () => Promise<T>) => {
    const hit = cache.get(key);
    if (hit) return hit;
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    const fresh = load();
    cache.set(key, fresh);
    fresh.catch(() => cache.delete(key));
    return fresh;
  };
}
const tables = remembered<Table>();
const roads = remembered<Road[]>();

/** Sırası gelince sorar; sıra patience milisaniyeden uzunsa hiç beklemeden vazgeçer. */
async function ask<T>(path: string, patience: number): Promise<T> {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  if (wait > patience) throw new Error("Yol servisi sırası dolu");
  nextSlot = now + wait + GAP_MS;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  const res = await fetch(`${BASE}/${path}`, { headers: { "User-Agent": "nerede-bulusalim/0.1" }, signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(`Yol servisi HTTP ${res.status}`);
  const body = (await res.json()) as T & { code: string };
  if (body.code !== "Ok") throw new Error(`Yol servisi: ${body.code}`);
  return body;
}
const join = (points: Point[]) => points.map((p) => `${p.lon},${p.lat}`).join(";");

/** Her kişiden her bölgeye araç yolu. */
export function travelTable(people: Point[], areas: Point[]): Promise<Table> {
  return tables(join(people), async () => {
    const sources = people.map((_, i) => i).join(";");
    const destinations = areas.map((_, i) => i + people.length).join(";");
    const query = `sources=${sources}&destinations=${destinations}&annotations=duration,distance`;
    const body = await ask<{ durations?: Matrix; distances?: Matrix }>(`table/v1/driving/${join([...people, ...areas])}?${query}`, 6000);
    if (!body.durations || !body.distances) throw new Error("Yol servisi süre vermedi");
    return { seconds: body.durations, metres: body.distances };
  });
}

type Route = { routes: { legs: { steps: { geometry: { coordinates: Road } }[] }[] }[] };

/** Her kişinin hedefe araç yolu, kişi sırasıyla. Süre tablosu önceliklidir; sıra uzunsa çizgiden vazgeçilir. */
export function travelRoads(people: Point[], to: Point): Promise<Road[]> {
  return roads(join([...people, to]), async () => {
    // Tek istek: 1. kişi > hedef > 2. kişi > hedef... Çift sıradaki bacaklar kişilerin yoludur, aradakiler atılır.
    const stops = join(people.flatMap((p) => [p, to]));
    const query = "overview=false&steps=true&geometries=geojson&continue_straight=false";
    const body = await ask<Route>(`route/v1/driving/${stops}?${query}`, 2500);
    return people.map((_, i) => thin(body.routes[0].legs[i * 2].steps.flatMap((s) => s.geometry.coordinates)));
  });
}

/** İlk ve son nokta kalır, aradakiler seyreltilir. */
export function thin(road: Road): Road {
  let last = road[0];
  return road.filter((p, i) => {
    if (i > 0 && i < road.length - 1 && metres({ lon: p[0], lat: p[1] }, { lon: last[0], lat: last[1] }) < STEP_M) return false;
    last = p;
    return true;
  });
}
