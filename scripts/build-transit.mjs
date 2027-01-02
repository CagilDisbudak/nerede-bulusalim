// Toplu taşıma sürelerini ve yollarını hesaplar: src/data/<şehir>/transit.json (hafta içi akşam) ve transit-weekend.json
// (cumartesi). Hafta içi çalışınca aramada çıkan durakları da yazar: src/data/<şehir>/stops.json
// Kullanım: node scripts/build-transit.mjs istanbul|izmir [--hafta-sonu]
// Önce: node scripts/fetch-transit.mjs
// Bir yolun ayrıntısı: node scripts/build-transit.mjs istanbul --yol 40.9905,29.029 "Taksim|Beyoğlu"
//
// Yöntem: her bölge için "saat T'de orada olmak istersem en geç ne zaman çıkmalıyım?" sorusu, seferler sondan
// başa taranarak yanıtlanır (tersten bağlantı taraması). T hafta içi 19:00-20:00 arasında 5'er, cumartesi 13:00-18:00
// arasında 25'er dakika gezer; ortanca alınır.
// Yol seçilirken her araç PENALTY kadar uzun sayılır: 3 dakika için bir kez daha aktarma yapılmaz. Süreye eklenmez.
import { readFileSync, writeFileSync } from "node:fs";

const city = process.argv[2];
const DIR = `.cache/transit/${city}`;
const PENALTY = 240;
const WEEKEND = process.argv.includes("--hafta-sonu");
const DAY = WEEKEND ? "saturday" : "wednesday";
const DAY_NAME = WEEKEND ? "cumartesi" : "hafta içi";
const ARRIVALS = Array.from({ length: 13 }, (_, i) => (WEEKEND ? 13 * 3600 + i * 1500 : 19 * 3600 + i * 300));
const OPEN = ARRIVALS[0] - 4 * 3600; // bu saatten önceki seferler hesaba girmez
const CLOSE = ARRIVALS.at(-1);
const WALK = 1.25 / 1.3; // m/sn; kuş uçuşu mesafenin gerçek yolu yaklaşık 1,3 kat
const ACCESS = 1300; // duraktan eve ya da mekâna en çok yürüyüş (kuş uçuşu m)
const CHANGE = 450; // aktarmada en çok yürüyüş
const CELL = { lat: 0.005, lon: 0.0066 }; // yaklaşık 550 m
const UNREACHABLE = 255;

const areas = JSON.parse(readFileSync(`src/data/${city}/areas.json`, "utf8"));

// ---------- yardımcılar
const rad = Math.PI / 180;
function metres(a, b) {
  const x = (b.lon - a.lon) * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, b.lat - a.lat) * rad * 6371000;
}
const secs = (t) => t.split(":").reduce((sum, part) => sum * 60 + Number(part), 0) * (t.split(":").length === 2 ? 60 : 1);
const clock = (s) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;

function decode(file) {
  const bytes = readFileSync(`${DIR}/${file}`);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1254").decode(bytes);
  }
}
// İETT adları iki kez UTF-8'e çevrilmiş: "KADIKÃ–Y" -> "KADIKÖY"
const LATIN = new Map(Array.from({ length: 256 }, (_, b) => [new TextDecoder("windows-1252").decode(Uint8Array.of(b)), b]));
function repair(text) {
  // Ş'nin ikinci baytı (9E) tabloda yoktur, olduğu gibi kalır.
  const bytes = [...text].map((c) => LATIN.get(c) ?? (c >= "\x80" && c <= "\x9f" ? c.charCodeAt(0) : undefined));
  if (bytes.includes(undefined)) return text;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bytes));
  } catch {
    return text;
  }
}
function csv(file, sep) {
  const cells = (line) => [...line.matchAll(new RegExp(`(?:^|${sep})(?:"((?:[^"]|"")*)"|([^${sep}]*))`, "g"))].map((m) => m[1] ?? m[2]);
  const [head, ...lines] = decode(file).replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const names = cells(head);
  return lines.map((line) => Object.fromEntries(cells(line).map((v, i) => [names[i], v])));
}

// ---------- ağ: duraklar ve seferler
// board: durağa varınca araca binene dek, leave: araçtan inip sokağa çıkana dek geçen süre
const MODES = { bus: [60, 0], metro: [150, 90], train: [150, 90], tram: [60, 20], ferry: [180, 60] };
const stops = [];
const trips = []; // { name, stops: [durak], times: [saniye] }
const addStop = (lat, lon, name, mode) => stops.push({ lat, lon, name, mode, board: MODES[mode][0], leave: MODES[mode][1] }) - 1;
const addTrip = (name, at, times) => {
  if (times.at(-1) >= OPEN && times[0] <= CLOSE) trips.push({ name, stops: at, times });
};
/** Aralıklı sefer: ilk duraktan `first` anında ve ondan önce/sonra her `gap` saniyede bir. */
function addEvery(name, at, offsets, first, gap, from = OPEN, to = CLOSE) {
  for (let t = first - Math.floor((first - from) / gap) * gap; t <= to; t += gap) addTrip(name, at, offsets.map((o) => t + o));
}

function loadBuses() {
  // Koordinatlar "410.191.700.005.564" biçiminde bozulmuş; ilk iki haneden sonrası ondalıktır.
  const degree = (raw) => Number(raw.replace(/\D/g, "").replace(/^(\d\d)/, "$1."));
  const index = new Map();
  for (const s of csv("iett/stops.csv", ";")) {
    const lat = degree(s.stop_lat), lon = degree(s.stop_lon);
    if (lat > 40.5 && lat < 41.7 && lon > 27.5 && lon < 30.2) index.set(s.stop_id, addStop(lat, lon, s.stop_name, "bus"));
  }
  const route = new Map(csv("iett/routes.csv", ";").map((r) => [r.route_id, repair(r.route_short_name)]));
  const weekday = new Map(csv("iett/trips.csv", ";").filter((t) => t.service_id === (WEEKEND ? "6" : "0")).map((t) => [t.trip_id, route.get(t.route_id)]));

  const rows = new Map();
  const text = readFileSync(`${DIR}/iett/stop_times.txt`, "latin1");
  for (let from = text.indexOf("\n") + 1; from < text.length; ) {
    let to = text.indexOf("\n", from);
    if (to < 0) to = text.length;
    const id = text.slice(from, text.indexOf(",", from));
    if (weekday.has(id)) {
      const [, stop, seq, time] = text.slice(from, to).split(",");
      if (!rows.has(id)) rows.set(id, []);
      rows.get(id).push([Number(seq), index.get(stop), time ? secs(time) : null]);
    }
    from = to + 1;
  }
  let used = 0;
  for (const [id, list] of rows) {
    list.sort((a, b) => a[0] - b[0]);
    const known = list.filter((r) => r[1] !== undefined);
    const start = list.find((r) => r[2] !== null)?.[2], end = list.findLast((r) => r[2] !== null)?.[2];
    if (known.length < 2 || start === undefined || end <= start) continue;
    // Yalnızca ilk ve son durağın saati var; aradakiler mesafeye ve durak sayısına göre dağıtılır.
    const at = [0];
    for (let i = 1; i < known.length; i++) at.push(at[i - 1] + metres(stops[known[i - 1][1]], stops[known[i][1]]) + 150);
    addTrip(weekday.get(id), known.map((r) => r[1]), at.map((d) => Math.round(start + ((end - start) * d) / at.at(-1))));
    used++;
  }
  return `otobüs: ${index.size} durak, ${DAY_NAME} ${used} sefer`;
}

const plain = (s) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/[^a-zı]/g, "").replace(/ı/g, "i");
function alike(a, b) {
  const grams = (s) => new Set(Array.from({ length: Math.max(1, plain(s).length - 2) }, (_, i) => plain(s).slice(i, i + 3)));
  const x = grams(a), y = grams(b);
  return [...x].filter((g) => y.has(g)).length / Math.min(x.size, y.size);
}
const SPEED = { metro: [45, 15.5], tram: [30, 6.4] }; // [durak başına sn, m/sn]; M4 ve T1'in bilinen sürelerine göre

function loadMetro(report) {
  const { lines } = JSON.parse(readFileSync(`${DIR}/metro${WEEKEND ? "-cumartesi" : ""}.json`, "utf8"));
  for (const line of lines) {
    const mode = /^M/.test(line.line) ? "metro" : "tram";
    const seen = new Set();
    const stations = line.stations.filter((s) => !seen.has(s.Description) && seen.add(s.Description));
    const nodes = stations.map((s) => addStop(Number(s.DetailInfo.Latitude), Number(s.DetailInfo.Longitude), `${s.Description} (${line.line})`, mode));
    for (const d of line.directions) {
      const [from, to] = d.DirectionName.split("->");
      let run = stations.map((s, i) => ({ node: nodes[i], name: s.Description, times: (s.times[d.DirectionId] ?? []).map(secs) })).filter((s) => s.times.length > 1);
      if (run.length < 2) continue;
      const ends = [run[0].name, run.at(-1).name];
      const forward = alike(from, ends[0]) + alike(to, ends[1]) >= alike(from, ends[1]) + alike(to, ends[0]);
      if (!forward && line.line !== "T3") run = run.reverse(); // T3 tek yönlü halka
      const first = run[0].times;
      const gap = (first.at(-1) - first[0]) / (first.length - 1);
      const offsets = [0];
      let corrected = 0;
      for (let i = 1; i < run.length; i++) {
        const [dwell, speed] = SPEED[mode];
        const guess = dwell + (metres(stops[run[i - 1].node], stops[run[i].node]) * 1.08) / speed;
        // Aynı trenin iki istasyondaki saat farkı. Saatler dakikaya yuvarlı; ortalama almak hatayı küçültür.
        const gaps = run[i - 1].times.map((t) => run[i].times.map((u) => u - t).reduce((a, b) => (Math.abs(b - guess) < Math.abs(a - guess) ? b : a)));
        const seen = gaps.slice(0, -1).reduce((a, b) => a + b, 0) / (gaps.length - 1);
        const ok = seen > guess * 0.4 && seen < guess * 2.2;
        if (ok) corrected++;
        offsets.push(offsets[i - 1] + (ok ? seen : guess));
      }
      addEvery(line.line, run.map((r) => r.node), offsets.map(Math.round), first[0], gap);
      report.push(`${line.line} ${d.DirectionName}: ${run.length} istasyon, ${Math.round(offsets.at(-1) / 60)} dk, ${(gap / 60).toFixed(1)} dk'da bir, tarifeden ${corrected}/${run.length - 1}`);
    }
  }
}

/** Marmaray ve vapurlar: 2024'te biten eski dosyadan. Hatlar sürüyor ama saatler değişmiş olabilir. */
function loadRailFile() {
  const OPERATORS = { 4: "train", 6: "ferry", 33: "ferry", 48: "ferry" };
  const routes = new Map(csv("rail/routes.csv", ",").map((r) => [r.route_id, r]));
  const weekday = new Set(csv("rail/calendar.csv", ",").filter((c) => c[DAY] === "1").map((c) => c.service_id));
  const place = new Map(csv("rail/stops.csv", ",").map((s) => [s.stop_id, s]));
  const every = Map.groupBy(csv("rail/frequencies.csv", ","), (f) => f.trip_id);
  const times = Map.groupBy(csv("rail/stop_times.csv", ","), (s) => s.trip_id);
  const nodes = new Map();
  let count = 0;
  for (const t of csv("rail/trips.csv", ",")) {
    const r = routes.get(t.route_id);
    const mode = OPERATORS[r?.agency_id];
    const list = times.get(t.trip_id)?.sort((a, b) => a.stop_sequence - b.stop_sequence);
    if (!mode || !list || !weekday.has(t.service_id)) continue;
    const at = list.map((s) => {
      const p = place.get(s.stop_id);
      if (!nodes.has(s.stop_id)) nodes.set(s.stop_id, addStop(Number(p.stop_lat), Number(p.stop_lon), p.stop_name, mode));
      return nodes.get(s.stop_id);
    });
    const start = secs(list[0].departure_time);
    const offsets = list.map((s) => secs(s.arrival_time) - start);
    offsets[0] = 0;
    if (offsets.some((o, i) => i && o < offsets[i - 1])) continue;
    const name = mode === "train" ? "Marmaray" : `Vapur ${r.route_long_name}`;
    const spans = every.get(t.trip_id);
    if (!spans) addTrip(name, at, offsets.map((o) => start + o));
    for (const f of spans ?? []) {
      const from = secs(f.start_time), to = Math.min(CLOSE, secs(f.end_time) - 1);
      if (to >= OPEN - 7200) addEvery(name, at, offsets, from, Number(f.headway_secs), from, to);
    }
    count++;
  }
  return `Marmaray ve vapur: ${nodes.size} durak, ${count} sefer tanımı`;
}

/** Hiçbir tarife dosyasında olmayanlar: istasyon noktaları İBB'den, aralık ve hız basındaki bilgilerden. */
function loadByHand(report) {
  const { features } = JSON.parse(readFileSync(`${DIR}/points.geojson`, "utf8"));
  const station = (project, name, mode) => {
    const f = features.find((x) => x.properties.PROJE_ADI.startsWith(project) && x.properties.ISTASYON.trim() === name && x.properties.PROJE_ASAMA.startsWith("Mevcut"));
    if (!f) throw new Error(`${project}: ${name} bulunamadı`);
    return addStop(f.geometry.coordinates[1], f.geometry.coordinates[0], `${name} (${project})`, mode);
  };
  const line = (name, project, names, mode, gap, speed) => {
    const at = names.map((n) => station(project, n, mode));
    const offsets = [0];
    for (let i = 1; i < at.length; i++) offsets.push(offsets[i - 1] + Math.round(45 + (metres(stops[at[i - 1]], stops[at[i]]) * 1.08) / speed));
    addEvery(name, at, offsets, OPEN, gap);
    addEvery(name, [...at].reverse(), offsets.map((o) => offsets.at(-1) - o).reverse(), OPEN + 120, gap);
    report.push(`${name}: ${at.length} istasyon, ${Math.round(offsets.at(-1) / 60)} dk, ${gap / 60} dk'da bir (elle)`);
  };
  line("M11", "M11", ["Gayrettepe", "Kağıthane", "Hasdal", "Kemerburgaz", "Göktürk", "İhsaniye", "Yeni Havalimanı - 2", "Yeni Havalimanı - 1", "Kargo Terminali", "Taşoluk", "Arnavutköy", "Fenertepe", "Kayaşehir Merkez", "Olimpiyat", "Tema Park", "Halkalı"], "metro", 900, 24);
  line("T6", "Sirkeci - Kazlıçeşme", ["Sirkeci", "Cankurtaran", "Kumkapı", "Yenikapı", "Cerrahpaşa", "Kocamustafapaşa", "Yedikule", "Kazlıçeşme"], "tram", 1500, 10);
  line("F2 Tünel", "F2", ["Karaköy", "Tünel"], "tram", 300, 7);
  // M7 onarımı sürerken Mecidiyeköy-Çağlayan arası ücretsiz ring otobüsü. Hat açılınca `npm run transit` ile yenile.
  const m7 = (name) => stops.findIndex((s) => s.name === `${name} (M7)`);
  if (!trips.some((t) => t.name === "M7" && t.stops.includes(m7("Mecidiyeköy")) && t.stops.includes(m7("Çağlayan")))) {
    addEvery("M7 ring otobüsü", [m7("Mecidiyeköy"), m7("Çağlayan")], [0, 600], OPEN, 420);
    addEvery("M7 ring otobüsü", [m7("Çağlayan"), m7("Mecidiyeköy")], [0, 600], OPEN, 420);
    report.push("M7: Mecidiyeköy-Çağlayan arası kapalı, ring otobüsü eklendi");
  }
}

/** Standart GTFS klasörü; İzmir'in otobüs, metro, tramvay ve İZBAN dosyaları. */
function loadGtfs(dir, mode, label) {
  const weekday = new Set(csv(`${dir}/calendar.txt`, ",").filter((c) => c[DAY] === "1").map((c) => c.service_id));
  const route = new Map(csv(`${dir}/routes.txt`, ",").map((r) => [r.route_id, label(r)]));
  const line = new Map(csv(`${dir}/trips.txt`, ",").filter((t) => weekday.has(t.service_id)).map((t) => [t.trip_id, route.get(t.route_id)]));
  const index = new Map(csv(`${dir}/stops.txt`, ",").map((s) => [s.stop_id, addStop(Number(s.stop_lat), Number(s.stop_lon), s.stop_name, mode)]));
  const rows = new Map();
  for (const r of csv(`${dir}/stop_times.txt`, ",")) {
    if (!line.has(r.trip_id) || !index.has(r.stop_id)) continue;
    if (!rows.has(r.trip_id)) rows.set(r.trip_id, []);
    rows.get(r.trip_id).push([Number(r.stop_sequence), index.get(r.stop_id), secs(r.arrival_time)]);
  }
  let used = 0;
  for (const [id, list] of rows) {
    list.sort((a, b) => a[0] - b[0]);
    if (list.length < 2 || list.some((r, i) => i && r[2] < list[i - 1][2])) continue;
    addTrip(line.get(id), list.map((r) => r[1]), list.map((r) => r[2]));
    used++;
  }
  return `${dir}: ${index.size} durak, ${DAY_NAME} ${used} sefer`;
}

function loadIzmirFerries() {
  const { piers, sailings } = JSON.parse(readFileSync(`${DIR}/ferries${WEEKEND ? "-cumartesi" : ""}.json`, "utf8"));
  const node = new Map(piers.map((p) => [p.id, addStop(p.lat, p.lon, p.name, "ferry")]));
  let used = 0;
  for (const [a, b, from, to] of sailings) {
    if (secs(to) <= secs(from)) continue;
    addTrip("Vapur", [node.get(a), node.get(b)], [secs(from), secs(to)]);
    used++;
  }
  return `vapur: ${piers.length} iskele, ${used} sefer`;
}

// ---------- yürüyüş: Boğaz, Haliç (Galata ve Unkapanı köprüleri dışında) ve İzmir Körfezi yürüyerek geçilmez
const WATER = [
  [[40.9, 28.985], [41.0, 28.995], [41.018, 28.993], [41.026, 29.003], [41.036, 29.012], [41.043, 29.026], [41.052, 29.038], [41.063, 29.046], [41.076, 29.05], [41.085, 29.058], [41.097, 29.062], [41.108, 29.068], [41.122, 29.078], [41.136, 29.068], [41.15, 29.06], [41.165, 29.068], [41.18, 29.085], [41.2, 29.11], [41.24, 29.14]],
  [[41.018, 28.993], [41.0192, 28.977]],
  [[41.0215, 28.97], [41.0235, 28.9665]],
  [[41.026, 28.962], [41.032, 28.955], [41.037, 28.947], [41.044, 28.943], [41.052, 28.943], [41.057, 28.947]],
  [[38.41, 26.9], [38.418, 27.0], [38.425, 27.09], [38.442, 27.125], [38.4525, 27.155]],
];
const side = (a, b, c) => (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
const barriers = WATER.flatMap((l) => l.slice(1).map((p, i) => [l[i], p]));
function dry(a, b) {
  const p = [a.lat, a.lon], q = [b.lat, b.lon];
  return !barriers.some(([u, v]) => side(p, q, u) * side(p, q, v) < 0 && side(u, v, p) * side(u, v, q) < 0);
}

let boxes;
const boxOf = (p) => [Math.floor(p.lat / 0.01), Math.floor(p.lon / 0.013)];
/** p'nin çevresindeki duraklar ve oraya yürüme süresi (sn). */
function around(p, limit) {
  const [y, x] = boxOf(p);
  const out = [];
  const reach = Math.ceil(limit / 1050);
  for (let i = -reach; i <= reach; i++)
    for (let j = -reach; j <= reach; j++)
      for (const s of boxes.get(`${y + i},${x + j}`) ?? []) {
        const d = metres(p, stops[s]);
        if (d <= limit && dry(p, stops[s])) out.push([s, Math.round(d / WALK)]);
      }
  return out;
}

// ---------- arama
const report = [];
if (city === "istanbul") {
  console.log(loadBuses());
  loadMetro(report);
  console.log(loadRailFile());
  loadByHand(report);
} else if (city === "izmir") {
  console.log(loadGtfs("bus", "bus", (r) => r.route_short_name));
  console.log(loadGtfs("metro", "metro", () => "Metro"));
  console.log(loadGtfs("tram", "tram", (r) => (r.route_id.startsWith("KONAK") ? "Konak tramvayı" : "Karşıyaka tramvayı")));
  console.log(loadGtfs("izban", "train", () => "İZBAN"));
  console.log(loadIzmirFerries());
} else throw new Error("Şehir gerekli: istanbul ya da izmir");
console.log(report.map((r) => `  ${r}`).join("\n"));

boxes = Map.groupBy(stops.keys(), (s) => boxOf(stops[s]).join());
const change = stops.map((s, i) => around(s, CHANGE).filter(([o]) => o !== i));

const legs = trips.flatMap((t, k) => t.stops.slice(1).map((_, i) => [t.times[i], k, i])).filter(([d]) => d >= OPEN && d <= CLOSE);
legs.sort((a, b) => b[0] - a[0] || b[2] - a[2]);
const N = legs.length;
const legTrip = new Int32Array(N), legFrom = new Int32Array(N), legTo = new Int32Array(N), legDep = new Int32Array(N), legArr = new Int32Array(N);
legs.forEach(([dep, k, i], n) => {
  legDep[n] = dep;
  legTrip[n] = k;
  legFrom[n] = trips[k].stops[i];
  legTo[n] = trips[k].stops[i + 1];
  legArr[n] = trips[k].times[i + 1];
});
const board = Int32Array.from(stops, (s) => s.board), leave = Int32Array.from(stops, (s) => s.leave);
console.log(`${stops.length} durak, ${trips.length} sefer, ${N} durak arası`);

// Yol düğümü: hangi durak arasında binildi, hangisinde inildi, sonra ne geldi. 0: yalnızca yürüyüş.
let rideOn = new Int32Array(1 << 20), rideOff = new Int32Array(1 << 20), rideNext = new Int32Array(1 << 20);
let rides = 1;
function ride(on, off, next) {
  if (rides === rideOn.length) [rideOn, rideOff, rideNext] = [rideOn, rideOff, rideNext].map((old) => { const big = new Int32Array(old.length * 2); big.set(old); return big; });
  rideOn[rides] = on;
  rideOff[rides] = off;
  rideNext[rides] = next;
  return rides++;
}

/** Her durak için, hedefte T'de olmak üzere: sokaktan ayrılma anı, yolun ceza toplamı ve yol düğümü. */
function latest(target, T) {
  const at = new Int32Array(stops.length), fee = new Int32Array(stops.length), path = new Int32Array(stops.length);
  const riding = new Int32Array(trips.length).fill(-1), tripFee = new Int32Array(trips.length), tripPath = new Int32Array(trips.length);
  for (const [s, w] of around(target, ACCESS)) at[s] = T - w;
  for (let n = 0; n < N; n++) {
    const k = legTrip[n], to = legTo[n];
    if (at[to] && legArr[n] + leave[to] <= at[to] && (riding[k] < 0 || fee[to] < tripFee[k])) {
      riding[k] = n;
      tripFee[k] = fee[to];
      tripPath[k] = path[to];
    }
    if (riding[k] < 0) continue;
    const from = legFrom[n], t = legDep[n] - board[from], cost = tripFee[k] + PENALTY;
    if (at[from] && t - cost <= at[from] - fee[from]) continue;
    const step = ride(n, riding[k], tripPath[k]);
    at[from] = t;
    fee[from] = cost;
    path[from] = step;
    for (const [o, w] of change[from]) {
      if (at[o] && t - w - cost <= at[o] - fee[o]) continue;
      at[o] = t - w;
      fee[o] = cost;
      path[o] = step;
    }
  }
  return { at, fee, path };
}

/** Karenin en iyi başlangıcı: [süre sn, yol, durağa yürüyüş]. Yakınsa doğrudan yürünür. */
function start(near, direct, run, T) {
  let best = direct === null ? null : { took: direct, cost: direct, path: 0, walk: direct };
  for (const [s, w] of near) {
    if (!run.at[s]) continue;
    const took = T - run.at[s] + w, cost = took + run.fee[s];
    if (!best || cost < best.cost) best = { took, cost, path: run.path[s], walk: w };
  }
  return best;
}
const byFoot = (p, area) => (metres(p, area) < 3000 && dry(p, area) ? metres(p, area) / WALK : null);
const middle = (list) => list.toSorted((a, b) => (a?.took ?? Infinity) - (b?.took ?? Infinity))[Math.floor(list.length / 2)];

// ---------- ekranda görünen adlar
const title = (s) => s.toLocaleLowerCase("tr").replace(/(^|[\s\-/(.])(\p{L})/gu, (_, gap, c) => gap + c.toLocaleUpperCase("tr"));
const KIND = { F: "füniküler", TF: "teleferik" };
function lineName(name) {
  if (name.startsWith("Vapur")) return "Vapur";
  if (city === "istanbul" && /^34(A|AS|BZ|C|G|T|U|Z)?$/.test(name)) return "Metrobüs";
  const cable = name.match(/^(TF|F)\d$/);
  return cable ? `${name} ${KIND[cable[1]]}` : name;
}
function stopName(stop) {
  const pier = stop.board === MODES.ferry[0];
  let name = stop.name.replace(/\s*\((M|T|F|U|Sirkeci)[^)]*\)?\)$/, "").replace(/\s+/g, " ").trim();
  if (pier) name = name.replace(/\s*(ŞH\.?|Dentur|Turyol|İDO)\s*$/, "").replace(/^(Eminönü|Kadıköy|Beşiktaş)-.*/, "$1").replace(/^Yeni /, "");
  return name === name.toLocaleUpperCase("tr") ? title(name) : name;
}

const wanted = process.argv.indexOf("--yol");
if (wanted > 0) {
  const args = process.argv.slice(wanted + 1);
  for (let i = 0; i + 1 < args.length; i += 2) {
    const [lat, lon] = args[i].split(",").map(Number);
    const area = areas.find((a) => `${a.name}|${a.district}` === args[i + 1]);
    const near = around({ lat, lon }, ACCESS);
    const all = ARRIVALS.map((T) => start(near, byFoot({ lat, lon }, area), latest(area, T), T));
    const best = middle(all);
    console.log(`\n${args[i]} > ${args[i + 1]}: ${best ? Math.round(best.took / 60) : "-"} dk (${all.map((x) => (x ? Math.round(x.took / 60) : "-")).join(" ")})`);
    if (!best) continue;
    console.log(`   yürü ${Math.round(best.walk / 60)} dk`);
    for (let r = best.path; r; r = rideNext[r]) {
      const [on, off] = [rideOn[r], rideOff[r]];
      console.log(`   ${lineName(trips[legTrip[on]].name)} ${clock(legDep[on])} ${stopName(stops[legFrom[on]])} > ${clock(legArr[off])} ${stopName(stops[legTo[off]])}`);
    }
  }
  process.exit();
}

// ---------- aramada çıkan duraklar
const KINDS = ["metro", "tramvay", "Marmaray", "İZBAN", "füniküler", "teleferik", "metrobüs", "iskele", "durak"];
const kindOf = (line) =>
  /^(M\d|Metro$)/.test(line) ? "metro" : /^T\d|tramvayı$/.test(line) ? "tramvay" : line === "Vapur" ? "iskele" : line === "Metrobüs" ? "metrobüs"
    : /^TF\d/.test(line) ? "teleferik" : /^F\d/.test(line) ? "füniküler" : KINDS.includes(line) ? line : "durak";
const MIN_CALLS = 30; // akşam saatlerinde bundan az sefer gören otobüs durağı aramayı kalabalıklaştırır
if (!WEEKEND) {
  const places = JSON.parse(readFileSync(`src/data/${city}/places.json`, "utf8"));
  const found = new Map();
  for (const t of trips) {
    const kind = t.name.includes("ring") ? "durak" : kindOf(lineName(t.name));
    for (const s of new Set(t.stops)) {
      const stop = stops[s];
      if (!stop.semt) stop.semt = places.reduce((a, b) => (metres(stop, b) < metres(stop, a) ? b : a));
      const name = stopName(stop).replace(/\s*\((Kara|Deniz)\)$|\d\(.*\)$/, "").replace(/\s+(İskelesi|İskele|İstasyonu|Metrobüs|Metro)$/i, "").trim();
      if (metres(stop, stop.semt) > 5000 || !/\p{L}{3}/u.test(name)) continue;
      const key = `${name}|${stop.semt.district}|${kind}`;
      const one = found.get(key) ?? { name, district: stop.semt.district, kind, calls: 0, at: new Map() };
      one.calls++;
      one.at.set(s, (one.at.get(s) ?? 0) + 1);
      found.set(key, one);
    }
  }
  const list = [...found.values()].filter((x) => {
    if (x.kind !== "durak") return true;
    if (x.calls < MIN_CALLS) return false;
    return !KINDS.some((k) => k !== "durak" && found.has(`${x.name}|${x.district}|${k}`)) && !places.some((p) => p.name === x.name && p.district === x.district);
  });
  list.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.calls - a.calls);
  const districts = [...new Set(list.map((x) => x.district))];
  // Aynı adlı peronların en işleği gösterilir: ortalama nokta yolun ya da denizin ortasına düşebilir.
  const rows = list.map((x) => {
    const s = stops[[...x.at].reduce((a, b) => (b[1] > a[1] ? b : a))[0]];
    return [x.name, districts.indexOf(x.district), KINDS.indexOf(x.kind), Math.round(s.lat * 1e4) / 1e4, Math.round(s.lon * 1e4) / 1e4];
  });
  writeFileSync(`src/data/${city}/stops.json`, JSON.stringify({ kinds: KINDS, districts, rows }) + "\n");
  console.log(`stops.json: ${rows.length} durak; ${KINDS.map((k, i) => `${k} ${rows.filter((r) => r[2] === i).length}`).join(", ")}`);
}

// ---------- tablo: şehir yaklaşık 550 metrelik karelere bölünür
const cells = new Set();
for (const s of stops) {
  const y = Math.floor(s.lat / CELL.lat), x = Math.floor(s.lon / CELL.lon);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) cells.add(`${y + i},${x + j}`);
}
const grid = [...cells].map((c) => {
  const [y, x] = c.split(",").map(Number);
  const centre = { lat: (y + 0.5) * CELL.lat, lon: (x + 0.5) * CELL.lon };
  return { y, x, centre, near: around(centre, ACCESS), minutes: [], routes: [] };
}).filter((c) => c.near.length).sort((a, b) => a.y - b.y || a.x - b.x);

const numbered = () => {
  const ids = new Map();
  return { ids, of: (key) => ids.get(key) ?? (ids.set(key, ids.size), ids.size - 1) };
};
const lineIds = numbered(), stopIds = numbered(), routeIds = numbered();
routeIds.of("");
const parts = []; // yol parçası: { line, stop, units, next }
// Ücreti mesafeye bağlı hatlar: metrobüs ve Marmaray'da durak sayısı, vapur, İZBAN ve aşağıdaki ESHOT hatlarında km.
// Adalar vapuru 0 yazılır. Ücretler src/lib/cost.ts içinde.
const BY_KM = new Set("602 608 661 675 684 727 750 756 796 800 801 803 909 966 975 981 982 983 984 985 986 987 988 660 697 806 858".split(" "));
const ISLANDS = { south: 40.84, north: 40.925, west: 29.03, east: 29.145 };
const onIsland = (s) => s.lat > ISLANDS.south && s.lat < ISLANDS.north && s.lon > ISLANDS.west && s.lon < ISLANDS.east;
function unitsOf(on, off) {
  const trip = trips[legTrip[on]], name = lineName(trip.name);
  const first = legs[on][2], last = legs[off][2] + 1;
  if (name === "Metrobüs" || name === "Marmaray") return last - first;
  const ferry = name === "Vapur";
  if (!ferry && name !== "İZBAN" && !(city === "izmir" && BY_KM.has(name))) return 0;
  const at = trip.stops.slice(first, last + 1).map((s) => stops[s]);
  if (ferry && city === "istanbul" && (onIsland(at[0]) || onIsland(at.at(-1)))) return 0;
  return Math.max(1, Math.round(at.slice(1).reduce((sum, s, i) => sum + metres(at[i], s), 0) / 1000));
}
/** Yol düğümünü ortak listeye yazar; aynı hatta devam eden aktarmalar tek satır olur. */
function publish(r, seen) {
  if (!r) return 0;
  if (seen.has(r)) return seen.get(r);
  let next = publish(rideNext[r], seen);
  const line = lineIds.of(lineName(trips[legTrip[rideOn[r]]].name));
  let stop = stopIds.of(stopName(stops[legTo[rideOff[r]]])), units = unitsOf(rideOn[r], rideOff[r]);
  if (next && parts[next].line === line) {
    // Adalar vapuru (0) başka vapura aktarılınca da Adalar ücretiyle kalır.
    const island = city === "istanbul" && lineName(trips[legTrip[rideOn[r]]].name) === "Vapur" && !(units && parts[next].units);
    units = island ? 0 : units + parts[next].units;
    stop = parts[next].stop;
    next = parts[next].next;
  }
  // Durak numarası 16 bite sığar; üst bitlerde ücretin bağlı olduğu durak ya da km sayısı durur.
  const id = routeIds.of(`${line},${stop + units * 65536},${next}`);
  parts[id] = { line, stop, units, next };
  seen.set(r, id);
  return id;
}
areas.forEach((area) => {
  rides = 1;
  const runs = ARRIVALS.map((T) => latest(area, T));
  const seen = new Map();
  for (const cell of grid) {
    const direct = byFoot(cell.centre, area);
    const best = middle(ARRIVALS.map((T, r) => start(cell.near, direct, runs[r], T)));
    const ok = best && best.took < UNREACHABLE * 60 - 30;
    cell.minutes.push(ok ? Math.max(1, Math.round(best.took / 60)) : UNREACHABLE);
    cell.routes.push(ok ? publish(best.path, seen) : 0);
  }
});
const kept = grid.filter((c) => c.minutes.some((m) => m !== UNREACHABLE));
const nodes = [...routeIds.ids.keys()].slice(1).flatMap((key) => key.split(",").map(Number));
if (stopIds.ids.size > 65535) throw new Error("Durak sayısı 16 bite sığmıyor");
if (nodes.length / 3 >= 1 << 24) throw new Error("Yol sayısı 3 bayta sığmıyor");
const routes = Buffer.alloc(kept.length * areas.length * 3);
kept.flatMap((c) => c.routes).forEach((id, i) => routes.writeUIntLE(id, i * 3, 3));
const file = `src/data/${city}/transit${WEEKEND ? "-weekend" : ""}.json`;
writeFileSync(file, JSON.stringify({
  cell: CELL,
  areas: areas.map((a) => `${a.name}|${a.district}`),
  cells: kept.flatMap((c) => [c.y, c.x]),
  minutes: Buffer.from(kept.flatMap((c) => c.minutes)).toString("base64"),
  lines: [...lineIds.ids.keys()],
  stops: [...stopIds.ids.keys()],
  nodes: Buffer.from(Uint32Array.from(nodes).buffer).toString("base64"),
  routes: routes.toString("base64"),
}) + "\n");
const reached = kept.flatMap((c) => c.minutes).filter((m) => m !== UNREACHABLE).length;
console.log(`${file}: ${kept.length} kare × ${areas.length} bölge, ulaşılan %${((100 * reached) / kept.length / areas.length).toFixed(1)}, ${nodes.length / 3} yol parçası, ${lineIds.ids.size} hat, ${stopIds.ids.size} durak adı`);
