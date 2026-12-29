import type { Point } from "./types";

// Herkese açık deneme sunucusu saniyede en çok 1 istek kabul ediyor ve yoğun kullanıma uygun değil.
// Yayına çıkmadan önce OSRM_URL ile kendi sunucunu göster.
const BASE = process.env.OSRM_URL ?? "https://router.project-osrm.org";
const GAP_MS = process.env.OSRM_URL ? 0 : 1100;
const CACHE_LIMIT = 500;

type Table = (number | null)[][];
const cache = new Map<string, Promise<Table>>();
let nextSlot = 0;

/** Her kişiden her bölgeye araçla yol süresi (saniye, trafiksiz). */
export function travelTable(people: Point[], areas: Point[]): Promise<Table> {
  const key = people.map((p) => `${p.lat},${p.lon}`).join(";");
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
  const fresh = load(people, areas);
  cache.set(key, fresh); // aynı anda gelen aynı istekler tek çağrıyı bekler
  fresh.catch(() => cache.delete(key));
  return fresh;
}

async function load(people: Point[], areas: Point[]): Promise<Table> {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  if (wait > 6000) throw new Error("Yol servisi sırası dolu");
  nextSlot = now + wait + GAP_MS;
  if (wait) await new Promise((r) => setTimeout(r, wait));

  const coords = [...people, ...areas].map((p) => `${p.lon},${p.lat}`).join(";");
  const sources = people.map((_, i) => i).join(";");
  const destinations = areas.map((_, i) => i + people.length).join(";");
  const url = `${BASE}/table/v1/driving/${coords}?sources=${sources}&destinations=${destinations}&annotations=duration`;
  const res = await fetch(url, { headers: { "User-Agent": "nerede-bulusalim/0.1" }, signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(`Yol servisi HTTP ${res.status}`);
  const body = (await res.json()) as { code: string; durations?: Table };
  if (body.code !== "Ok" || !body.durations) throw new Error(`Yol servisi: ${body.code}`);

  return body.durations;
}
