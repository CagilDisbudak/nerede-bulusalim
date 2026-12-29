import { areaKey, titleOf } from "./rank";
import type { Meeting, RankedArea } from "./types";

export type Decision = { area: RankedArea; title: string; at: string | null };

/** Katılanların yarısından fazlası aynı semte oy verdiyse karar çıkar; zaman da çoğunluğa uyuyorsa eklenir. */
export function decide({ people, areas, times }: Pick<Meeting, "people" | "areas" | "times">): Decision | null {
  const most = (count: number) => people.length > 1 && count * 2 > people.length;
  const area = areas.find((a) => most(people.filter((p) => p.vote === areaKey(a)).length));
  if (!area) return null;
  const fitting = times.filter((t) => !t.over && most(t.slots.length));
  const top = Math.max(...fitting.map((t) => t.slots.length));
  const best = fitting.filter((t) => t.slots.length === top);
  return { area, title: titleOf(area, areas), at: best.length === 1 ? best[0].at : null }; // eşitlikte uygulama seçim yapmaz
}

const HOURS = 2;
const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, "");
const escape = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`);

/** Takvim biçimi bir satırda en çok 75 bayta izin verir; devamı boşlukla başlayan yeni satırdadır. */
function fold(line: string) {
  let out = "";
  let size = 0;
  for (const c of line) {
    const bytes = Buffer.byteLength(c);
    if (size + bytes > 74) {
      out += "\r\n ";
      size = 1;
    }
    out += c;
    size += bytes;
  }
  return out;
}

export function calendar(id: string, city: string, { area, title }: Decision, at: string, link: string) {
  const start = Date.parse(at);
  const where = area.name === area.district ? area.name : `${area.name}, ${area.district}`;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nerede Bulusalim//TR",
    "BEGIN:VEVENT",
    `UID:${id}@nerede-bulusalim`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + HOURS * 3_600_000)}`,
    `SUMMARY:${escape(`Buluşma: ${title}`)}`,
    `LOCATION:${escape(area.name === city ? city : `${where}, ${city}`)}`,
    `GEO:${area.lat};${area.lon}`,
    `DESCRIPTION:${escape(`Ayrıntılar: ${link}`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].map(fold).join("\r\n");
}
