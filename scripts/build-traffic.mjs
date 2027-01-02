// İstanbul'da trafiğin araba yolunu kaç kat uzattığını hesaplar: src/data/istanbul/traffic.json
// Kullanım: node scripts/build-traffic.mjs (yeniden indirmek için .cache/traffic klasörünü sil)
// Bir yolun katsayısı: node scripts/build-traffic.mjs --yol 40.9905,29.029 "Karaköy|Beyoğlu"
//
// Yöntem: İBB'nin saatlik hız verisinden her kare için "gece hızı / o saatteki hız" oranı bulunur. Ana yol ağında her
// bölgeye boş yolda ve trafikte en hızlı yol ayrı ayrı aranır; ikisinin süre oranı saklanır. OSRM süresi bununla çarpılır.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const DIR = ".cache/traffic";
const OVERPASS = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";
const IBB = "https://data.ibb.gov.tr/api/3/action/datastore_search";
const MONTHS = { "2024-11": "bedd5ab2-9a00-4966-9921-9672d4478a51", "2024-12": "76671ebe-2fd2-426f-b85a-e3772263f483" };
// Toplu taşıma tablosuyla aynı saatler: hafta içi 19:00-20:00, cumartesi 13:00-18:00 varışları.
const HOURS = { night: [3, 4], weekday: [18, 19], weekend: [12, 13, 14, 15, 16, 17] };
const DAYS = ["weekday", "weekend"];
const CELL = { lat: 0.01, lon: 0.0132 }; // yaklaşık 1,1 km
const SCALE = 50; // 1 bayt: katsayı × 50
const MOST = 3; // bir karede en çok bu kadar yavaşlama; az araçlı karelerin uç değerlerini keser
// OSRM'in araba profilindeki hızlar (km/sa). Yalnızca iki yolun oranı kullanılır, mutlak süre değil.
const SPEED = { motorway: 90, motorway_link: 45, trunk: 85, trunk_link: 40, primary: 65, primary_link: 30, secondary: 55, secondary_link: 25, tertiary: 40, tertiary_link: 20 };

// Otoyol ve anayol dışındaki caddelerde gece ölçülen hız, bu varsayımın ortancada 0,7'si (ışıklar, park eden araçlar).
const STREET = 0.7;

const rad = Math.PI / 180;
const metres = (a, b) => Math.hypot((a.lat - b.lat) * 110_574, (a.lon - b.lon) * 111_320 * Math.cos(((a.lat + b.lat) / 2) * rad));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- indirme
mkdirSync(DIR, { recursive: true });
async function roads() {
  const file = `${DIR}/roads.json`;
  if (!existsSync(file)) {
    console.log("yol ağı indiriliyor...");
    const kinds = Object.keys(SPEED).join("|");
    const data = `[out:json][timeout:180][bbox:40.78,27.95,41.6,29.96];way["highway"~"^(${kinds})$"]["access"!~"^(no|private)$"];out geom qt;`;
    const res = await fetch(OVERPASS, { method: "POST", headers: { "User-Agent": "nerede-bulusalim-data/0.1" }, body: new URLSearchParams({ data }) });
    const text = await res.text();
    if (!res.ok || JSON.parse(text).remark) throw new Error(`Overpass: HTTP ${res.status}`);
    writeFileSync(file, text);
  }
  return JSON.parse(readFileSync(file, "utf8")).elements;
}

/** Her kare ve dönem için araç sayısıyla ağırlıklı ortalama hız. */
async function speeds() {
  const file = `${DIR}/speeds.json`;
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const cells = {};
  for (const [month, id] of Object.entries(MONTHS)) {
    const asked = [];
    for (let d = 1; d <= 31; d++) {
      const day = new Date(`${month}-${String(d).padStart(2, "0")}T12:00:00Z`);
      if (Number.isNaN(day.getTime()) || day.getUTCMonth() + 1 !== Number(month.slice(5)) || d === 31) continue;
      const week = day.getUTCDay();
      const spans = week === 6 ? ["weekend"] : week === 0 ? [] : ["night", "weekday"];
      for (const span of spans) for (const h of HOURS[span]) asked.push([span, `${day.toISOString().slice(0, 10)} ${String(h).padStart(2, "0")}:00:00`]);
    }
    for (let i = 0; i < asked.length; i += 10) {
      const part = new Map(asked.slice(i, i + 10).map(([span, at]) => [at, span]));
      const query = new URLSearchParams({ resource_id: id, limit: "32000", fields: "DATE_TIME,GEOHASH,LATITUDE,LONGITUDE,AVERAGE_SPEED,NUMBER_OF_VEHICLES", filters: JSON.stringify({ DATE_TIME: [...part.keys()] }) });
      const res = await fetch(`${IBB}?${query}`, { headers: { "User-Agent": "nerede-bulusalim-data/0.1" } });
      if (!res.ok) throw new Error(`İBB: HTTP ${res.status}`);
      const { records, total } = (await res.json()).result;
      if (total > records.length) throw new Error("İBB yanıtı kesildi");
      for (const r of records) {
        const cell = (cells[r.GEOHASH] ??= { lat: Number(r.LATITUDE), lon: Number(r.LONGITUDE), night: [0, 0], weekday: [0, 0], weekend: [0, 0] });
        const n = Number(r.NUMBER_OF_VEHICLES), sum = cell[part.get(r.DATE_TIME)];
        sum[0] += n * Number(r.AVERAGE_SPEED);
        sum[1] += n;
      }
      console.log(`${month}: ${Math.min(i + 10, asked.length)}/${asked.length} saat`);
      await pause(300);
    }
  }
  writeFileSync(file, JSON.stringify(cells));
  return cells;
}

// ---------- yavaşlama: karenin kendisi ve komşuları, araç sayısıyla ağırlıklı
const boxOf = (p) => [Math.floor(p.lat / CELL.lat), Math.floor(p.lon / CELL.lon)];
function slowness(cells) {
  const boxes = new Map();
  for (const c of Object.values(cells)) {
    const key = boxOf(c).join();
    boxes.set(key, [...(boxes.get(key) ?? []), c]);
  }
  const known = new Map();
  return (p) => {
    const key = `${Math.round(p.lat / 0.0025)},${Math.round(p.lon / 0.0033)}`;
    if (known.has(key)) return known.get(key);
    const [y, x] = boxOf(p);
    const out = DAYS.map((day) => {
      let sum = 0, weight = 0;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const c of boxes.get(`${y + i},${x + j}`) ?? []) {
        if (c.night[1] < 50 || c[day][1] < 50) continue;
        const ratio = c.night[0] / c.night[1] / (c[day][0] / c[day][1]);
        const w = Math.exp(-((metres(p, c) / 700) ** 2)) * Math.log(c[day][1]);
        sum += w * Math.log(ratio);
        weight += w;
      }
      return weight ? Math.min(MOST, Math.max(1, Math.exp(sum / weight))) : 1;
    });
    known.set(key, out);
    return out;
  };
}

// ---------- yol ağı: kavşaklar arası parçalar. Sütunlar: boş yolda, hafta içi, hafta sonu süre (sn)
function network(ways, slow) {
  const uses = new Map();
  for (const w of ways) w.nodes.forEach((n, i) => uses.set(n, (uses.get(n) ?? 0) + (i === 0 || i === w.nodes.length - 1 ? 2 : 1)));
  const ids = new Map(), nodes = [];
  const nodeOf = (id, p, major) => {
    if (!ids.has(id)) ids.set(id, nodes.push({ lat: p.lat, lon: p.lon, local: false }) - 1);
    const n = ids.get(id);
    if (!major) nodes[n].local = true;
    return n;
  };
  const edges = [];
  for (const w of ways) {
    const { highway, oneway, junction, maxspeed } = w.tags;
    const limit = Number(maxspeed);
    const speed = (limit ? Math.min(limit, 120) * 0.9 : SPEED[highway]) / 3.6;
    const major = /^(motorway|trunk)/.test(highway);
    const single = oneway === "yes" || oneway === "1" || oneway === "-1" || junction === "roundabout" || (/^motorway/.test(highway) && oneway !== "no");
    let from = 0, cost = [0, 0, 0];
    for (let i = 1; i < w.nodes.length; i++) {
      const a = w.geometry[i - 1], b = w.geometry[i];
      const free = metres(a, b) / speed;
      const [d, e] = slow({ lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 });
      const real = major ? free : free / STREET;
      cost = [cost[0] + free, cost[1] + real * d, cost[2] + real * e];
      if (uses.get(w.nodes[i]) < 2) continue;
      const s = nodeOf(w.nodes[from], w.geometry[from], major), t = nodeOf(w.nodes[i], b, major);
      if (oneway !== "-1") edges.push([s, t, cost]);
      if (!single || oneway === "-1") edges.push([t, s, cost]);
      from = i;
      cost = [0, 0, 0];
    }
  }
  return { nodes, edges };
}
/** Komşuluk dizileri; back: kenarlar ters çevrilir (hedefe gelen yollar). */
function links(count, edges, back) {
  const head = new Int32Array(count + 1), to = new Int32Array(edges.length);
  const cost = [0, 1, 2].map(() => new Float32Array(edges.length));
  const at = back ? 1 : 0;
  for (const e of edges) head[e[at] + 1]++;
  for (let i = 0; i < count; i++) head[i + 1] += head[i];
  const next = head.slice();
  for (const e of edges) {
    const k = next[e[at]]++;
    to[k] = e[1 - at];
    for (let c = 0; c < 3; c++) cost[c][k] = e[2][c];
  }
  return { head, to, cost };
}
function dijkstra({ head, to, cost }, column, source) {
  const far = new Float64Array(head.length - 1).fill(Infinity);
  const keys = [0], heap = [source];
  const price = cost[column];
  far[source] = 0;
  while (heap.length) {
    const d = keys[0], n = heap[0];
    const k = keys.pop(), v = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= k) break;
        keys[i] = keys[c];
        heap[i] = heap[c];
        i = c;
      }
      keys[i] = k;
      heap[i] = v;
    }
    if (d > far[n]) continue;
    for (let e = head[n]; e < head[n + 1]; e++) {
      const t = to[e], nd = d + price[e];
      if (nd >= far[t]) continue;
      far[t] = nd;
      let i = heap.length;
      keys.push(nd);
      heap.push(t);
      while (i) {
        const up = (i - 1) >> 1;
        if (keys[up] <= nd) break;
        keys[i] = keys[up];
        heap[i] = heap[up];
        i = up;
      }
      keys[i] = nd;
      heap[i] = t;
    }
  }
  return far;
}

const slow = slowness(await speeds());
const { nodes, edges } = network(await roads(), slow);
const into = links(nodes.length, edges, true);
const areas = JSON.parse(readFileSync("src/data/istanbul/areas.json", "utf8"));
const nearest = (p, list) => list.reduce((best, n) => (metres(p, nodes[n]) < metres(p, nodes[best]) ? n : best));
// Otoyola değil, sokağa bağlanan kavşaklar; yalnızca Taksim'le iki yönde de bağlantısı olanlar.
const local = [...nodes.keys()].filter((n) => nodes[n].local);
const hub = nearest({ lat: 41.037, lon: 28.985 }, local);
const reachIn = dijkstra(into, 0, hub), reachOut = dijkstra(links(nodes.length, edges, false), 0, hub);
const usable = local.filter((n) => reachIn[n] < Infinity && reachOut[n] < Infinity);
console.log(`${nodes.length} kavşak, ${edges.length} yol parçası, kullanılabilir ${usable.length}`);

const LOCAL = 60; // ana yola çıkana dek sokakta geçen süre (sn); çok kısa yolda katsayı oynamasın
/** Hedefe boş yol ve trafik süreleri; kavşağın katsayısını verir. */
function towards(area) {
  const runs = [0, 1, 2].map((c) => dijkstra(into, c, nearest(area, usable)));
  return (n) => DAYS.map((_, d) => (runs[d + 1][n] + (LOCAL / STREET) * slow(nodes[n])[d]) / (runs[0][n] + LOCAL));
}

const wanted = process.argv.indexOf("--yol");
if (wanted > 0) {
  const [lat, lon] = process.argv[wanted + 1].split(",").map(Number);
  const area = areas.find((a) => `${a.name}|${a.district}` === process.argv[wanted + 2]);
  console.log(towards(area)(nearest({ lat, lon }, usable)).map((f, i) => `${DAYS[i]} × ${f.toFixed(2)}`).join(", "));
  process.exit();
}

// ---------- tablo
const inBox = Map.groupBy(usable, (n) => boxOf(nodes[n]).join());
const grid = [...inBox].map(([key, list]) => {
  const [y, x] = key.split(",").map(Number);
  return { y, x, node: nearest({ lat: (y + 0.5) * CELL.lat, lon: (x + 0.5) * CELL.lon }, list) };
}).sort((a, b) => a.y - b.y || a.x - b.x);
const table = DAYS.map(() => Buffer.alloc(grid.length * areas.length));
areas.forEach((area, a) => {
  const factor = towards(area);
  grid.forEach((cell, g) => factor(cell.node).forEach((f, d) => table[d].writeUInt8(Math.min(255, Math.round(f * SCALE)), g * areas.length + a)));
});
writeFileSync("src/data/istanbul/traffic.json", JSON.stringify({
  cell: CELL,
  scale: SCALE,
  areas: areas.map((a) => `${a.name}|${a.district}`),
  cells: grid.flatMap((c) => [c.y, c.x]),
  ...Object.fromEntries(DAYS.map((day, d) => [day, table[d].toString("base64")])),
}) + "\n");
for (const [d, day] of DAYS.entries()) {
  const all = [...table[d]].sort((a, b) => a - b).map((x) => x / SCALE);
  console.log(`${day}: ${grid.length} kare, katsayı ortanca ${all[all.length >> 1]}, %10 ${all[Math.floor(all.length * 0.1)]}, %90 ${all[Math.floor(all.length * 0.9)]}`);
}
