import { type City, CITY_KEYS } from "./cities";
import { type Day, DAYS, type Kind, KINDS, MAX_PEOPLE, MIN_PEOPLE, type Traveller } from "./types";

export type Shared = { city: City; kind: Kind; day: Day; /** areaKey */ area: string; people: (Traveller & { name: string })[] };

const VERSION = 1;
const short = (n: number) => Math.round(n * 1000) / 1000;

/** Öneri linkin # sonrasında taşınır: tarayıcı bu bölümü sunucuya göndermez, veritabanına da bir şey yazılmaz. */
export function pack({ city, kind, day, area, people }: Shared) {
  const json = JSON.stringify([VERSION, city, kind, area, people.map((p) => [p.name, short(p.lat), short(p.lon), p.mode === "transit" ? 1 : 0]), DAYS.indexOf(day)]);
  const bytes = String.fromCharCode(...new TextEncoder().encode(json));
  return btoa(bytes).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** Link elle değiştirilmiş ya da yarım kopyalanmış olabilir; tanınmayan her şey için null. */
export function unpack(text: string): Shared | null {
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    const [version, cityName, kindName, area, rows, dayIndex = 0] = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    const city = CITY_KEYS.find((c) => c === cityName);
    const kind = KINDS.find((k) => k === kindName);
    const day = DAYS[dayIndex];
    if (version !== VERSION || !city || !kind || !day || typeof area !== "string" || !Array.isArray(rows)) return null;
    if (rows.length < MIN_PEOPLE || rows.length > MAX_PEOPLE) return null;
    const people = rows.map(([name, lat, lon, transit]) => {
      if (typeof name !== "string" || !Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error("bozuk kişi");
      return { name: name.slice(0, 20), lat, lon, mode: transit === 1 ? ("transit" as const) : ("car" as const) };
    });
    return { city, kind, day, area, people };
  } catch {
    return null;
  }
}
