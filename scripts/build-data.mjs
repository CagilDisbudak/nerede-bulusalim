// İstanbul verisini OpenStreetMap'ten hazırlar: `npm run data` (yeniden indirmek için .cache klasörünü sil).
//   src/data/places.json : arama kutusundaki semt ve mahalleler (tarayıcıya gider)
//   src/data/areas.json  : buluşma bölgeleri ve mekânları (yalnızca sunucuda kalır)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const OVERPASS = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";
const IST = 'area["ISO3166-2"="TR-34"]->.a;';
const QUERIES = {
  venues: `[out:json][timeout:90];${IST}(nwr[amenity~"^(cafe|restaurant)$"][name](area.a););out center tags qt;`,
  places: `[out:json][timeout:60];${IST}(nwr[place~"^(suburb|quarter|neighbourhood|town|village)$"][name](area.a);rel[boundary=administrative][admin_level~"^(6|8)$"](area.a););out center tags qt;`,
  districts: `[out:json][timeout:90];${IST}rel[boundary=administrative][admin_level=6](area.a);out geom qt;`,
};
const MAX_AREAS = 94; // OSRM tablosu 100 nokta kabul ediyor; 5 kişi + bölgeler buna sığmalı
const RADIUS_M = 450; // bir bölgenin yürüme çevresi
const MIN_VENUES = 14;
const MIN_GAP_M = 1000;

async function load(name) {
  const file = `.cache/${name}.json`;
  if (!existsSync(file)) {
    mkdirSync(".cache", { recursive: true });
    console.log(`${name} indiriliyor...`);
    const res = await fetch(OVERPASS, {
      method: "POST",
      headers: { "User-Agent": "nerede-bulusalim-data/0.1" },
      body: new URLSearchParams({ data: QUERIES[name] }),
    });
    if (!res.ok) throw new Error(`Overpass ${name}: HTTP ${res.status}`);
    const text = await res.text();
    if (JSON.parse(text).remark) throw new Error(`Overpass ${name}: ${JSON.parse(text).remark}`);
    writeFileSync(file, text);
  }
  return JSON.parse(readFileSync(file, "utf8")).elements;
}

const at = (e) => ({ lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon });
const round = (n) => Math.round(n * 1e5) / 1e5;
function metres(a, b) {
  const k = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot((a.lat - b.lat) * 110_574, (a.lon - b.lon) * 111_320 * k);
}

const [venuesRaw, placesRaw, districtsRaw] = await Promise.all(["venues", "places", "districts"].map(load));

// İlçe: sınır çizgilerine karşı ışın testi (çift/tek kuralı parçaların sırasından bağımsızdır).
const districts = districtsRaw.map((d) => ({
  name: d.tags.name,
  bounds: d.bounds,
  ways: d.members.filter((m) => m.type === "way" && m.geometry && m.role !== "subarea").map((m) => m.geometry),
}));
function districtOf(p) {
  for (const d of districts) {
    const b = d.bounds;
    if (p.lat < b.minlat || p.lat > b.maxlat || p.lon < b.minlon || p.lon > b.maxlon) continue;
    let inside = false;
    for (const way of d.ways)
      for (let i = 1; i < way.length; i++) {
        const [a, c] = [way[i - 1], way[i]];
        if (a.lat > p.lat !== c.lat > p.lat && p.lon < ((c.lon - a.lon) * (p.lat - a.lat)) / (c.lat - a.lat) + a.lon)
          inside = !inside;
      }
    if (inside) return d.name;
  }
  return null;
}

// Arama listesi: "Caferağa Mahallesi" -> "Caferağa"; aynı ilçede aynı ad bir kez.
const RANK = { town: 0, quarter: 1, suburb: 2, neighbourhood: 3, village: 4 };
const places = new Map();
for (const e of placesRaw) {
  if (e.tags.admin_level === "6" && !e.tags.place) continue; // ilçe merkezleri "town" noktasıyla geliyor
  const name = e.tags.name?.replace(/\s+(Mahallesi|Mah\.?|Köyü)$/i, "").trim();
  const p = at(e);
  if (!name || p.lat == null) continue;
  const district = districtOf(p);
  if (!district) continue;
  const rank = RANK[e.tags.place] ?? 2;
  const key = `${name}|${district}`;
  if (!places.has(key) || rank < places.get(key).rank) places.set(key, { name, district, rank, lat: round(p.lat), lon: round(p.lon) });
}

const seen = new Set();
const venues = [];
for (const e of venuesRaw) {
  const p = at(e);
  const key = `${e.tags.name}|${p.lat?.toFixed(3)}|${p.lon?.toFixed(3)}`;
  if (p.lat == null || seen.has(key)) continue;
  seen.add(key);
  venues.push({ name: e.tags.name.trim(), kind: e.tags.amenity, lat: round(p.lat), lon: round(p.lon) });
}

// Buluşma bölgeleri: çevresinde en çok mekân olan semtler, birbirinden yeterince uzak.
// Adalar'a araçla gidilemediği için aday değil.
const near = (p, r) => venues.filter((v) => Math.abs(v.lat - p.lat) < 0.006 && metres(v, p) <= r);
const candidates = [...places.values()]
  .filter((p) => p.district !== "Adalar")
  .map((p) => ({ ...p, count: near(p, RADIUS_M).length }))
  .filter((p) => p.count >= MIN_VENUES)
  // Bilinen semt adı (Moda, Karaköy) aynı yerdeki resmî mahalle adına tercih edilir.
  .sort((a, b) => b.count * (b.rank <= 1 ? 2.4 : 1) - a.count * (a.rank <= 1 ? 2.4 : 1));
const areas = [];
for (const c of candidates) {
  if (areas.length === MAX_AREAS) break;
  if (areas.some((a) => metres(a, c) < MIN_GAP_M)) continue;
  const spots = near(c, RADIUS_M).sort((a, b) => metres(a, c) - metres(b, c));
  const cafes = spots.filter((v) => v.kind === "cafe");
  // Her türden en yakın 6 mekân: hangi tür seçilirse seçilsin listelenecek yer bulunur.
  const shown = new Set([...cafes.slice(0, 6), ...spots.filter((v) => v.kind !== "cafe").slice(0, 6)]);
  areas.push({
    name: c.name,
    district: c.district,
    lat: c.lat,
    lon: c.lon,
    count: spots.length,
    cafes: cafes.length,
    venues: spots.filter((v) => shown.has(v)).map(({ name, kind, lat, lon }) => ({ name, kind, lat, lon })),
  });
}

const list = [...places.values()].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, "tr"));
writeFileSync("src/data/places.json", JSON.stringify(list.map(({ name, district, lat, lon }) => ({ name, district, lat, lon }))));
writeFileSync("src/data/areas.json", JSON.stringify(areas));
console.log(`${list.length} semt, ${venues.length} mekân, ${candidates.length} adaydan ${areas.length} buluşma bölgesi`);
