// Hafta içi akşam toplu taşıma sürelerini hesaplar ve src/data/transit.json dosyasını üretir.
// Önce: node scripts/fetch-transit.mjs
// Bir yolun ayrıntısı: node scripts/build-transit.mjs --yol 40.9905,29.029 "Taksim|Beyoğlu"
//
// Yöntem: her bölge için "saat T'de orada olmak istersem en geç ne zaman çıkmalıyım?" sorusu, seferler sondan
// başa taranarak yanıtlanır (tersten bağlantı taraması). T, 19:00-20:00 arasında 5'er dakika gezer; ortanca alınır.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const DIR = ".cache/transit";
const ARRIVALS = Array.from({ length: 13 }, (_, i) => 19 * 3600 + i * 300);
const OPEN = 15 * 3600; // bu saatten önceki seferler hesaba girmez
const CLOSE = 20 * 3600;
const WALK = 1.25 / 1.3; // m/sn; kuş uçuşu mesafenin gerçek yolu yaklaşık 1,3 kat
const ACCESS = 1300; // duraktan eve ya da mekâna en çok yürüyüş (kuş uçuşu m)
const CHANGE = 450; // aktarmada en çok yürüyüş
const CELL = { lat: 0.005, lon: 0.0066 }; // yaklaşık 550 m
const UNREACHABLE = 255;

const areas = JSON.parse(readFileSync("src/data/areas.json", "utf8"));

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
const addStop = (lat, lon, name, mode) => stops.push({ lat, lon, name, board: MODES[mode][0], leave: MODES[mode][1] }) - 1;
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
  const route = new Map(csv("iett/routes.csv", ";").map((r) => [r.route_id, r.route_short_name]));
  const weekday = new Map(csv("iett/trips.csv", ";").filter((t) => t.service_id === "0").map((t) => [t.trip_id, route.get(t.route_id)]));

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
  return `otobüs: ${index.size} durak, hafta içi ${used} sefer`;
}

const plain = (s) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/[^a-zı]/g, "").replace(/ı/g, "i");
function alike(a, b) {
  const grams = (s) => new Set(Array.from({ length: Math.max(1, plain(s).length - 2) }, (_, i) => plain(s).slice(i, i + 3)));
  const x = grams(a), y = grams(b);
  return [...x].filter((g) => y.has(g)).length / Math.min(x.size, y.size);
}
const SPEED = { metro: [45, 15.5], tram: [30, 6.4] }; // [durak başına sn, m/sn]; M4 ve T1'in bilinen sürelerine göre

function loadMetro(report) {
  const { lines } = JSON.parse(readFileSync(`${DIR}/metro.json`, "utf8"));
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
  const weekday = new Set(csv("rail/calendar.csv", ",").filter((c) => c.wednesday === "1").map((c) => c.service_id));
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

// ---------- yürüyüş: Boğaz ve Haliç yürüyerek geçilmez (Galata ve Unkapanı köprüleri dışında)
const WATER = [
  [[40.9, 28.985], [41.0, 28.995], [41.018, 28.993], [41.026, 29.003], [41.036, 29.012], [41.043, 29.026], [41.052, 29.038], [41.063, 29.046], [41.076, 29.05], [41.085, 29.058], [41.097, 29.062], [41.108, 29.068], [41.122, 29.078], [41.136, 29.068], [41.15, 29.06], [41.165, 29.068], [41.18, 29.085], [41.2, 29.11], [41.24, 29.14]],
  [[41.018, 28.993], [41.0192, 28.977]],
  [[41.0215, 28.97], [41.0235, 28.9665]],
  [[41.026, 28.962], [41.032, 28.955], [41.037, 28.947], [41.044, 28.943], [41.052, 28.943], [41.057, 28.947]],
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
console.log(loadBuses());
loadMetro(report);
console.log(loadRailFile());
loadByHand(report);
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

/** Her durak için: hedefte T'de olmak üzere sokaktan en geç ayrılma anı. steps verilirse yolu da yazar. */
function latest(target, T, steps) {
  const at = new Int32Array(stops.length);
  const riding = new Int32Array(trips.length).fill(-1);
  for (const [s, w] of around(target, ACCESS)) {
    at[s] = T - w;
    if (steps) steps[s] = { walk: w };
  }
  for (let n = 0; n < N; n++) {
    const k = legTrip[n], to = legTo[n];
    if (riding[k] < 0) {
      if (legArr[n] + leave[to] > at[to]) continue;
      riding[k] = n;
    }
    const from = legFrom[n], t = legDep[n] - board[from];
    if (t <= at[from]) continue;
    at[from] = t;
    if (steps) steps[from] = { leg: n, off: riding[k] };
    for (const [o, w] of change[from]) {
      if (t - w > at[o]) {
        at[o] = t - w;
        if (steps) steps[o] = { walk: w, next: from };
      }
    }
  }
  return at;
}
const median = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];

const wanted = process.argv.indexOf("--yol");
if (wanted > 0) {
  const args = process.argv.slice(wanted + 1);
  for (let i = 0; i + 1 < args.length; i += 2) {
    const [lat, lon] = args[i].split(",").map(Number);
    const area = areas.find((a) => `${a.name}|${a.district}` === args[i + 1]);
    const runs = ARRIVALS.map((T) => {
      const steps = [];
      const at = latest(area, T, steps);
      const best = around({ lat, lon }, ACCESS).map(([s, w]) => [at[s] ? at[s] - w : 0, s, w]).sort((a, b) => b[0] - a[0])[0];
      return { T, took: best?.[0] ? T - best[0] : Infinity, best, steps };
    }).sort((a, b) => a.took - b.took);
    const { T, took, best, steps } = runs[6];
    const text = [];
    if (best?.[0]) {
      text.push(`yürü ${Math.round(best[2] / 60)}`);
      for (let s = best[1], step; (step = steps[s]); ) {
        if (step.leg === undefined) {
          text.push(`yürü ${Math.round(step.walk / 60)}`);
          if (step.next === undefined) break;
          s = step.next;
        } else {
          text.push(`${trips[legTrip[step.leg]].name} ${clock(legDep[step.leg])} ${stops[s].name} > ${clock(legArr[step.off])} ${stops[legTo[step.off]].name}`);
          s = legTo[step.off];
        }
      }
    }
    console.log(`\n${args[i]} > ${args[i + 1]}: ${Math.round(took / 60)} dk (en iyi ${Math.round(runs[0].took / 60)}, en kötü ${Math.round(runs[12].took / 60)}; varış ${clock(T)})\n   ${text.join("\n   ")}`);
  }
  process.exit();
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
  return { y, x, centre, near: around(centre, ACCESS) };
}).filter((c) => c.near.length).sort((a, b) => a.y - b.y || a.x - b.x);

const minutes = new Uint8Array(grid.length * areas.length).fill(UNREACHABLE);
areas.forEach((area, a) => {
  const runs = ARRIVALS.map((T) => latest(area, T));
  grid.forEach((cell, c) => {
    const took = median(ARRIVALS.map((T, r) => T - cell.near.reduce((best, [s, w]) => (runs[r][s] ? Math.max(best, runs[r][s] - w) : best), 0)));
    const direct = metres(cell.centre, area);
    const best = direct < 3000 && dry(cell.centre, area) ? Math.min(took, direct / WALK) : took; // yakınsa yürü
    if (best < UNREACHABLE * 60) minutes[c * areas.length + a] = Math.max(1, Math.round(best / 60));
  });
});
const metroDay = existsSync(`${DIR}/metro.json`) ? JSON.parse(readFileSync(`${DIR}/metro.json`, "utf8")).date : null;
writeFileSync("src/data/transit.json", JSON.stringify({
  day: metroDay,
  cell: CELL,
  areas: areas.map((a) => `${a.name}|${a.district}`),
  cells: grid.map((c) => [c.y, c.x]).flat(),
  minutes: Buffer.from(minutes).toString("base64"),
}) + "\n");
const reached = minutes.filter((m) => m !== UNREACHABLE).length;
console.log(`src/data/transit.json: ${grid.length} kare × ${areas.length} bölge, ulaşılan %${((100 * reached) / minutes.length).toFixed(1)}`);
