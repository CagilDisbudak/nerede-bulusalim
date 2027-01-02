import type { City } from "./cities";
import { metres } from "./geo";
import { areaKey } from "./rank";
import type { Day, Place, Point } from "./types";

// scripts/build-traffic.mjs hesaplar: yaklaşık 1,1 km'lik her kareden her bölgeye, araba süresinin kaç katına çıktığı.
type Data = {
  cell: { lat: number; lon: number };
  scale: number;
  areas: string[];
  cells: number[];
} & Record<Day, string>;
const SOURCES: Partial<Record<City, () => Promise<{ default: Data }>>> = { istanbul: () => import("@/data/istanbul/traffic.json") };

function open(data: Data) {
  const width = data.areas.length;
  const column = new Map(data.areas.map((key, i) => [key, i]));
  const centres: Point[] = [];
  for (let i = 0; i < data.cells.length; i += 2)
    centres.push({ lat: (data.cells[i] + 0.5) * data.cell.lat, lon: (data.cells[i + 1] + 0.5) * data.cell.lon });
  const tables = { weekday: Buffer.from(data.weekday, "base64"), weekend: Buffer.from(data.weekend, "base64") };
  return (p: Point, day: Day) => {
    const row = centres.reduce((best, c, i) => (metres(p, c) < metres(p, centres[best]) ? i : best), 0);
    return (area: Place) => tables[day][row * width + column.get(areaKey(area))!] / data.scale;
  };
}

type Traffic = ReturnType<typeof open>;
const opened = new Map<City, Promise<Traffic>>();

/** Kişinin her bölgeye araba süresinin trafik katsayısı; şehrin trafik verisi yoksa null. */
export function trafficOf(city: City): Promise<Traffic> | null {
  const source = SOURCES[city];
  if (!source) return null;
  if (!opened.has(city)) opened.set(city, source().then((m) => open(m.default)));
  return opened.get(city)!;
}
