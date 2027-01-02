import { CITIES, type City, CITY_KEYS, CITY_NAMES } from "./cities";
import { crosses, driveCost, rideCost } from "./cost";
import { AREAS, PLACES } from "./data";
import { NoDatabase } from "./db";
import { placeIn, nearest } from "./geo";
import type { Entry } from "./meetings";
import { travelTable } from "./osrm";
import { areaKey, rankAreas } from "./rank";
import { trafficOf } from "./traffic";
import { transitOf } from "./transit";
import { type Day, DAYS, type Kind, KINDS, MAX_DAYS_AHEAD, type Mode, MODES, type Point, type RankedArea, type Traveller } from "./types";

export const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Süreler kişinin geliş biçimine göre bulunur; toplu taşımayla gelenin konumu dış servise gitmez. only: yalnızca bu semt. */
export async function rankFor(city: City, people: Traveller[], kind: Kind, day: Day, only?: string): Promise<RankedArea[]> {
  const all = AREAS[city];
  const drivers = people.filter((p) => p.mode === "car");
  const [byCar, traffic, transit] = await Promise.all([
    drivers.length ? travelTable(drivers, all) : null,
    drivers.length ? trafficOf(city) : null,
    drivers.length < people.length ? transitOf(city, day) : null,
  ]);
  const table = people.map((p) => {
    if (p.mode === "transit") return all.map((a) => transit!.seconds(p, a));
    const free = byCar!.seconds[drivers.indexOf(p)];
    const factor = traffic?.(p, day);
    return factor ? free.map((s, i) => s && Math.round(s * factor(all[i]))) : free;
  });
  const asked = all.findIndex((a) => areaKey(a) === only);
  const ranked = only === undefined ? rankAreas(all, table, kind) : asked < 0 ? [] : rankAreas([all[asked]], table.map((row) => [row[asked]]), kind);
  return ranked.map((area) => {
    const column = all.findIndex((a) => areaKey(a) === areaKey(area));
    const legs = people.map((p) => (p.mode === "car" ? null : transit!.legs(p, area)));
    const metres = people.map((p) => (p.mode === "car" ? (byCar!.metres[drivers.indexOf(p)][column] ?? 0) : null));
    return {
      ...area,
      rides: legs.map((list) => list && list.map(({ line, to }) => ({ line, to }))),
      km: metres.map((m) => (m === null ? null : Math.round(m / 1000))),
      costs: people.map((_, i) => (legs[i] ? rideCost(city, legs[i]) : driveCost(city, metres[i]!))),
      tolls: people.map((p) => p.mode === "car" && crosses(city, nearest(p, PLACES[city]).district, area.district)),
    };
  });
}

/** Noktanın bulunduğu şehir; desteklenen şehirlerin dışındaysa null. */
export const cityOf = (p: Point) => CITY_KEYS.find((city) => placeIn(city, p, PLACES[city])) ?? null;

export const parseKind = (value: unknown): Kind | null => KINDS.find((k) => k === value) ?? null;
export const parseDay = (value: unknown): Day | null => DAYS.find((d) => d === value) ?? null;
export const parseMode = (value: unknown): Mode | null => MODES.find((m) => m === value) ?? null;

/** Gelecekteki, en çok 30 gün sonrası bir an; saniyeler atılır. */
export function parseTime(value: unknown, now = Date.now()): Date | null {
  const ms = typeof value === "string" ? Date.parse(value) : NaN;
  if (Number.isNaN(ms) || ms <= now || ms > now + MAX_DAYS_AHEAD * 86_400_000) return null;
  return new Date(Math.floor(ms / 60_000) * 60_000);
}

export function parsePoint(value: unknown): Point | null {
  const v = value as Partial<Point> | null;
  if (typeof v?.lat !== "number" || typeof v?.lon !== "number") return null;
  // Yaklaşık 100 metreye yuvarla: tam adres ne yol servisine ne de veritabanına gider.
  const p = { lat: Math.round(v.lat * 1000) / 1000, lon: Math.round(v.lon * 1000) / 1000 };
  return cityOf(p) && p;
}

export function parseTraveller(value: unknown): Traveller | null {
  const point = parsePoint(value);
  const mode = parseMode((value as { mode?: unknown } | null)?.mode ?? "car");
  if (!point || !mode || (mode === "transit" && !CITIES[cityOf(point)!].transit)) return null;
  return { ...point, mode };
}

export function parseEntry(value: unknown): Entry | null {
  const point = parseTraveller(value);
  const raw = (value as { name?: unknown } | null)?.name;
  const name = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  return point && name && name.length <= 20 ? { ...point, name } : null;
}

export const keyOf = (request: Request) => request.headers.get("authorization")?.replace(/^Bearer /, "") || null;

/** Veritabanı hatalarını okunur bir yanıta çevirir. */
export async function guarded(run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    console.error("buluşma:", error);
    return error instanceof NoDatabase
      ? fail(503, "Grup linki bu sunucuda henüz açılmadı.")
      : fail(503, "Buluşmaya şu an ulaşılamıyor. Birazdan tekrar dene.");
  }
}

export const GONE = "Bu buluşma bulunamadı ya da süresi doldu.";
export const BAD_ENTRY = `Adını ve ${CITY_NAMES} içinde bir yer ekle.`;
