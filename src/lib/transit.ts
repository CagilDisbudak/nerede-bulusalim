import type { City } from "./cities";
import { areaKey } from "./rank";
import type { Day, Leg, Place, Point } from "./types";

// Tablolar scripts/build-transit.mjs ile önceden hesaplanır: şehir karelere bölünür, her kare için bölge başına
// 1 bayt dakika ve 3 bayt yol numarası tutulur. Yol, ortak bir listede [hat, inilecek durak, sonraki] zinciridir;
// durak numarasının üst 16 bitinde ücretin bağlı olduğu durak ya da km sayısı durur.
type Data = {
  cell: { lat: number; lon: number };
  areas: string[];
  cells: number[];
  minutes: string;
  lines: string[];
  stops: string[];
  nodes: string;
  routes: string;
};
const UNREACHABLE = 255;
const SOURCES: Partial<Record<City, Record<Day, () => Promise<{ default: Data }>>>> = {
  istanbul: { weekday: () => import("@/data/istanbul/transit.json"), weekend: () => import("@/data/istanbul/transit-weekend.json") },
  izmir: { weekday: () => import("@/data/izmir/transit.json"), weekend: () => import("@/data/izmir/transit-weekend.json") },
};

function open(data: Data) {
  const width = data.areas.length;
  const minutes = Buffer.from(data.minutes, "base64");
  const routes = Buffer.from(data.routes, "base64");
  const nodes = new Uint32Array(Uint8Array.from(Buffer.from(data.nodes, "base64")).buffer);
  const column = new Map(data.areas.map((key, i) => [key, i]));
  const row = new Map<string, number>();
  for (let i = 0; i < data.cells.length; i += 2) row.set(`${data.cells[i]},${data.cells[i + 1]}`, i / 2);

  /** Noktayı saran dört kareden, bölgeye yolu olanlar. */
  function corners(p: Point, area: Place) {
    const c = column.get(areaKey(area));
    if (c === undefined) return [];
    const y = p.lat / data.cell.lat - 0.5;
    const x = p.lon / data.cell.lon - 0.5;
    return [0, 1].flatMap((i) =>
      [0, 1].flatMap((j) => {
        const cy = Math.floor(y) + i;
        const cx = Math.floor(x) + j;
        const r = row.get(`${cy},${cx}`);
        if (r === undefined || minutes[r * width + c] === UNREACHABLE) return [];
        return [{ at: r * width + c, weight: (1 - Math.abs(y - cy)) * (1 - Math.abs(x - cx)) }];
      }),
    );
  }

  return {
    /** Tablonun gününde süre (saniye; bekleme ve yürüme dahil). Yol yoksa null. */
    seconds(p: Point, area: Place): number | null {
      // Karelerin ağırlıklı ortalaması: karenin kenarında duran biri için süre birden sıçramaz.
      const near = corners(p, area);
      const weight = near.reduce((sum, c) => sum + c.weight, 0);
      return weight ? Math.round((near.reduce((sum, c) => sum + minutes[c.at] * c.weight, 0) / weight) * 60) : null;
    },
    /** En yakın karenin yolu. Boş liste: yürüyerek. */
    legs(p: Point, area: Place): Leg[] {
      const [best] = corners(p, area).sort((a, b) => b.weight - a.weight);
      const list: Leg[] = [];
      for (let id = best ? routes.readUIntLE(best.at * 3, 3) : 0; id; id = nodes[(id - 1) * 3 + 2]) {
        const stop = nodes[(id - 1) * 3 + 1];
        list.push({ line: data.lines[nodes[(id - 1) * 3]], to: data.stops[stop & 0xffff], units: stop >>> 16 });
      }
      return list;
    },
  };
}

type Transit = ReturnType<typeof open>;
const opened = new Map<string, Promise<Transit>>();

/** Şehrin o güne ait tablosu ilk istekte açılır. */
export function transitOf(city: City, day: Day = "weekday"): Promise<Transit> {
  const id = `${city} ${day}`;
  const known = opened.get(id);
  if (known) return known;
  const source = SOURCES[city]?.[day];
  if (!source) return Promise.reject(new Error(`${city} için toplu taşıma tablosu yok`));
  const fresh = source().then((m) => open(m.default));
  opened.set(id, fresh);
  return fresh;
}
