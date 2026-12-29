// Şehirlerin verisini OpenStreetMap'ten hazırlar: `npm run data` (yeniden indirmek için .cache klasörünü sil).
//   src/data/<şehir>/places.json : arama kutusundaki semt ve mahalleler (tarayıcıya gider)
//   src/data/<şehir>/areas.json  : buluşma bölgeleri ve mekânları (yalnızca sunucuda kalır)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const OVERPASS = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";
// least: bir bölgede aranan en az kafe + restoran. Ankara ve İzmir OpenStreetMap'te daha seyrek işlenmiş.
const CITIES = { istanbul: { code: "TR-34", least: 14 }, ankara: { code: "TR-06", least: 6 }, izmir: { code: "TR-35", least: 6 } };
const inside = (code) => `area["ISO3166-2"="${code}"]->.a;`;
const QUERIES = {
  venues: (c) => `[out:json][timeout:120];${inside(c)}(nwr[amenity~"^(cafe|restaurant|bar|pub|cinema)$"][name](area.a););out center tags qt;`,
  parks: (c) => `[out:json][timeout:120];${inside(c)}wr[leisure=park][name](area.a);out bb tags qt;`,
  places: (c) => `[out:json][timeout:90];${inside(c)}(nwr[place~"^(suburb|quarter|neighbourhood|town|village)$"][name](area.a);rel[boundary=administrative][admin_level~"^(6|8)$"](area.a););out center tags qt;`,
  districts: (c) => `[out:json][timeout:120];${inside(c)}rel[boundary=administrative][admin_level=6](area.a);out geom qt;`,
};
const MAX_AREAS = 94; // OSRM tablosu 100 nokta kabul ediyor; 5 kişi + bölgeler buna sığmalı
const RADIUS_M = 450; // bir bölgenin yürüme çevresi
const MIN_GAP_M = 1000;
// Kafe ve restoran bölgenin kendisini belirler; bar, park ve sinema için biraz daha uzağa yürünür.
const REACH = { cafe: RADIUS_M, restaurant: RADIUS_M, bar: RADIUS_M, park: 700, cinema: 700 };
const MIN_PARK_M2 = 10_000; // apartman arası küçük bahçeler buluşma yeri sayılmaz

async function load(city, name) {
  const file = `.cache/${city}/${name}.json`;
  if (!existsSync(file)) {
    mkdirSync(`.cache/${city}`, { recursive: true });
    for (let attempt = 1; ; attempt++) {
      console.log(`${city}/${name} indiriliyor...`);
      const res = await fetch(OVERPASS, {
        method: "POST",
        headers: { "User-Agent": "nerede-bulusalim-data/0.1" },
        body: new URLSearchParams({ data: QUERIES[name](CITIES[city].code) }),
      });
      const text = await res.text();
      const remark = res.ok ? JSON.parse(text).remark : `HTTP ${res.status}`;
      if (!remark) {
        writeFileSync(file, text);
        break;
      }
      if (attempt === 4) throw new Error(`Overpass ${city}/${name}: ${remark}`);
      await new Promise((r) => setTimeout(r, 15_000 * attempt)); // ortak sunucu yoğunsa bekle
    }
  }
  return JSON.parse(readFileSync(file, "utf8")).elements;
}

const at = (e) =>
  e.bounds && !e.center
    ? { lat: (e.bounds.minlat + e.bounds.maxlat) / 2, lon: (e.bounds.minlon + e.bounds.maxlon) / 2 }
    : { lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon };
const round = (n) => Math.round(n * 1e5) / 1e5;
function metres(a, b) {
  const k = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot((a.lat - b.lat) * 110_574, (a.lon - b.lon) * 111_320 * k);
}

/** Parkın dikdörtgen sınırının yaklaşık alanı ve bir noktanın mekâna uzaklığı (büyük parkta kenarına olan). */
const size = (b) => metres({ lat: b.minlat, lon: b.minlon }, { lat: b.maxlat, lon: b.minlon }) * metres({ lat: b.minlat, lon: b.minlon }, { lat: b.minlat, lon: b.maxlon });
const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
const away = (p, v) => metres(p, v.box ? { lat: clamp(p.lat, v.box.minlat, v.box.maxlat), lon: clamp(p.lon, v.box.minlon, v.box.maxlon) } : v);

async function build(city) {
  const venuesRaw = [...(await load(city, "venues")), ...(await load(city, "parks"))];
  const placesRaw = await load(city, "places");
  const districtsRaw = await load(city, "districts");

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
    const kind = e.tags.leisure === "park" ? "park" : e.tags.amenity === "pub" ? "bar" : e.tags.amenity;
    const box = kind === "park" ? e.bounds : undefined;
    if (kind === "park" && (!box || size(box) < MIN_PARK_M2)) continue;
    venues.push({ name: e.tags.name.trim(), kind, lat: round(p.lat), lon: round(p.lon), box });
  }

  // Buluşma bölgeleri: çevresinde en çok mekân olan semtler, birbirinden yeterince uzak.
  // Adalar'a araçla gidilemediği için aday değil.
  const food = venues.filter((v) => v.kind === "cafe" || v.kind === "restaurant");
  const near = (p, list) => list.filter((v) => Math.abs(v.lat - p.lat) < 0.03 && away(p, v) <= REACH[v.kind]);
  const candidates = [...places.values()]
    .filter((p) => p.district !== "Adalar")
    .map((p) => ({ ...p, count: near(p, food).length }))
    .filter((p) => p.count >= CITIES[city].least)
    // Bilinen semt adı (Moda, Karaköy) aynı yerdeki resmî mahalle adına tercih edilir.
    .sort((a, b) => b.count * (b.rank <= 1 ? 2.4 : 1) - a.count * (a.rank <= 1 ? 2.4 : 1));
  const areas = [];
  for (const c of candidates) {
    if (areas.length === MAX_AREAS) break;
    if (areas.some((a) => metres(a, c) < MIN_GAP_M)) continue;
    const spots = near(c, venues).sort((a, b) => away(c, a) - away(c, b));
    const counts = Object.fromEntries(Object.keys(REACH).map((kind) => [kind, spots.filter((v) => v.kind === kind).length]));
    // Her türden en yakın 6 mekân: hangi tür seçilirse seçilsin listelenecek yer bulunur.
    const shown = new Set(Object.keys(REACH).flatMap((kind) => spots.filter((v) => v.kind === kind).slice(0, 6)));
    areas.push({
      name: c.name,
      district: c.district,
      lat: c.lat,
      lon: c.lon,
      counts,
      venues: spots.filter((v) => shown.has(v)).map(({ name, kind, lat, lon }) => ({ name, kind, lat, lon })),
    });
  }

  const list = [...places.values()].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, "tr"));
  mkdirSync(`src/data/${city}`, { recursive: true });
  writeFileSync(`src/data/${city}/places.json`, JSON.stringify(list.map(({ name, district, lat, lon }) => ({ name, district, lat, lon }))));
  writeFileSync(`src/data/${city}/areas.json`, JSON.stringify(areas));
  const total = Object.keys(REACH).map((kind) => `${kind} ${venues.filter((v) => v.kind === kind).length}`).join(", ");
  console.log(`${city}: ${total}`);
  console.log(`${city}: ${list.length} semt, ${venues.length} mekân, ${candidates.length} adaydan ${areas.length} buluşma bölgesi`);
}

// Sırayla: Overpass herkese açık, aynı anda birden çok ağır sorgu istemez.
for (const city of Object.keys(CITIES)) await build(city);
