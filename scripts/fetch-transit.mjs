// Toplu taşıma kaynaklarını .cache/transit altına indirir. Kaynaklar: İBB ve İzmir Büyükşehir açık veri portalları.
// Ankara yok: EGO'nun açık lisanslı durak ve sefer verisi bulunamadı (Aralık 2026).
// Sunucu büyük dosyalarda bağlantıyı sık sık yarıda kesiyor; bu yüzden boyut her seferinde denetlenir.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";

const ROOT = ".cache/transit";
const DIR = `${ROOT}/istanbul`;
const IZMIR = `${ROOT}/izmir`;
const FERRY = "https://openapi.izmir.bel.tr/api/izdeniz";
const UA = "transit-table-build/0.1";
const IETT = "https://data.ibb.gov.tr/dataset/8540e256-6df5-4719-85bc-e64e91508ede/resource";
const RAIL = "https://data.ibb.gov.tr/dataset/121a9892-7945-419a-9b89-49f6083926df/resource";
const METRO = "https://api.ibb.gov.tr/MetroIstanbul/api/MetroMobile/V2";
const FILES = {
  "iett/routes.csv": `${IETT}/46dbe388-c8c2-45c4-ac72-c06953de56a2/download/routes.csv`,
  "iett/stops.csv": `${IETT}/2299bc82-983b-4bdf-8520-5cef8c555e29/download/stops.csv`,
  "iett/trips.csv": `${IETT}/7ff49bdd-b0d2-4a6e-9392-b598f77f5070/download/trips.csv`,
  // CSV hali Excel'in satır sınırında kesilmiş (seferlerin %14'ü); tam veri yalnızca ZIP'te.
  "iett/stop_times.zip": `${IETT}/80401c1c-c240-4a32-8f40-ef697100a681/download/stop_times.zip`,
  "rail/calendar.csv": `${RAIL}/c84ca913-29ac-4f15-87cd-076aef3dccd6/download/calendar.csv`,
  "rail/frequencies.csv": `${RAIL}/a4c86ce6-64da-41e2-9584-5d83b5fb895c/download/frequencies.csv`,
  "rail/routes.csv": `${RAIL}/36b554c7-cae0-4b7e-978f-fc6a43664e88/download/routes.csv`,
  "rail/stop_times.csv": `${RAIL}/ac646b83-3b6f-4ca2-afb4-9071ab44d9af/download/stop_times.csv`,
  "rail/stops.csv": `${RAIL}/d1f7c258-bbc1-406f-9ab2-7a7c1797c673/download/stops.csv`,
  "rail/trips.csv": `${RAIL}/dcee1700-e59f-4a5f-8009-f602045a4507/download/trips.csv`,
  "points.geojson":
    "https://data.ibb.gov.tr/dataset/04ec9805-2483-46c7-914f-30c50857a846/resource/3dc8203f-3613-48a8-85e9-24fffb7821ad/download/rayli_sistem_istasyon_poi_verisi.geojson",
};

const IZMIR_FILES = {
  "bus.zip": "https://www.eshot.gov.tr/gtfs/bus-eshot-gtfs.zip",
  "metro.zip": "https://www.izmirmetro.com.tr/gtfs/rail-metro-gtfs.zip",
  "tram.zip": "https://www.tramizmir.com/gtfs/rail-tramizmir-gtfs.zip",
  "izban.zip": "https://www.izban.com.tr/gtfs/rail-izban-gtfs.zip",
};

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function retry(what, run, tries = 8) {
  for (let i = 1; ; i++) {
    try {
      return await run();
    } catch (error) {
      if (i === tries) throw new Error(`${what}: ${error.message}`);
      await pause(1500 * i);
    }
  }
}

async function download(dir, name, url) {
  const path = `${dir}/${name}`;
  if (existsSync(path)) return;
  await retry(name, async () => {
    const head = await fetch(url, { method: "HEAD", headers: { "User-Agent": UA } });
    const size = Number(head.headers.get("content-length"));
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(180_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = Buffer.from(await res.arrayBuffer());
    if (size && body.length !== size) throw new Error(`eksik indi (${body.length}/${size})`);
    if (name.endsWith(".zip") && body.readUInt32BE(0) !== 0x504b0304) throw new Error("ZIP yerine web sayfası geldi");
    writeFileSync(`${path}.part`, body);
    renameSync(`${path}.part`, path);
  });
  console.log(`${name} ${(statSync(path).size / 1e6).toFixed(1)} MB`);
}

async function metro(path, body) {
  return retry(path, async () => {
    const res = await fetch(`${METRO}/${path}`, {
      method: body ? "POST" : "GET",
      headers: { "User-Agent": UA, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
    const json = await res.json();
    if (!json.Success) throw new Error("servis hata döndü");
    return json.Data;
  }, 4);
}

/** Her istasyonun hattın bir yönündeki kalkışları: hafta içi akşam ya da cumartesi öğleden sonra. */
async function timetables(saturday) {
  const path = `${DIR}/metro${saturday ? "-cumartesi" : ""}.json`;
  if (existsSync(path)) return;
  const day = new Date(Date.now() + 86_400_000);
  while (saturday ? day.getUTCDay() !== 6 : [0, 6].includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() + 1);
  const date = day.toISOString().slice(0, 10);
  const stations = await metro("GetStations");
  const lines = Object.groupBy(stations, (s) => s.LineId);
  const out = [];
  for (const [id, list] of Object.entries(lines)) {
    const directions = await metro(`GetDirectionById/${id}`);
    out.push({ line: list[0].LineName.replace(/[^\w]/g, ""), directions, stations: list.sort((a, b) => a.Order - b.Order) });
  }
  const jobs = out.flatMap((l) => l.stations.map((s) => ({ l, s })));
  let failed = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job; (job = jobs.pop()); ) {
      const { l, s } = job;
      s.times = {};
      for (const d of l.directions) {
        try {
          const data = await metro("GetTimeTable", { BoardingStationId: s.Id, DirectionId: d.DirectionId, DateTime: `${date}T${saturday ? 15 : 18}:00:00` });
          s.times[d.DirectionId] = data.flatMap((x) => x.TimeInfos?.Times ?? []);
        } catch {
          failed++; // son istasyondan ileri yönde kalkış yoktur, bu olağan
        }
      }
    }
  }));
  writeFileSync(path, JSON.stringify({ date, lines: out }));
  console.log(`${path} ${out.length} hat, ${date}, yanıtsız ${failed}`);
}

/** İzmir vapurları: iskele çiftleri arasında pazartesi ya da cumartesi seferleri. GTFS bağlantısı bozuk olduğu için servisten alınır. */
async function ferries(saturday) {
  const path = `${IZMIR}/ferries${saturday ? "-cumartesi" : ""}.json`;
  if (existsSync(path)) return;
  const get = (what) =>
    retry(what, async () => {
      const res = await fetch(`${FERRY}/${what}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(25_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }, 4);
  const piers = (await get("iskeleler")).filter((p) => p.AktifMi).map((p) => ({ id: p.IskeleId, name: p.Adi, lat: p.Enlem, lon: p.Boylam }));
  const pairs = piers.flatMap((a) => piers.filter((b) => a !== b).map((b) => [a.id, b.id]));
  const sailings = [];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let pair; (pair = pairs.pop()); ) {
      for (const line of await get(`vapursaatleri/${pair.join("/")}/${saturday ? 6 : 1}/1`))
        for (const row of line.seferSatirlari) {
          const from = row.seferSaatleri[0]?.KalkisSaati, to = row.seferSaatleri.at(-1)?.VarisSaati;
          if (from && to && !row.IptalMi) sailings.push([...pair, from, to]);
        }
    }
  }));
  writeFileSync(path, JSON.stringify({ piers, sailings }));
  console.log(`${path} ${piers.length} iskele, ${sailings.length} sefer`);
}

mkdirSync(IZMIR, { recursive: true });
mkdirSync(`${DIR}/iett`, { recursive: true });
mkdirSync(`${DIR}/rail`, { recursive: true });
await Promise.all([
  ...Object.entries(FILES).map(([name, url]) => download(DIR, name, url)),
  ...Object.entries(IZMIR_FILES).map(([name, url]) => download(IZMIR, name, url)),
  timetables(false).then(() => timetables(true)),
  ferries(false).then(() => ferries(true)),
]);
for (const name of Object.keys(IZMIR_FILES)) {
  const out = `${IZMIR}/${name.replace(".zip", "")}`;
  if (!existsSync(out)) execFileSync("unzip", ["-ojq", `${IZMIR}/${name}`, "*.txt", "-x", "*shapes.txt", "-d", out]); // -j: klasör adlarını at
}
if (!existsSync(`${DIR}/iett/stop_times.txt`)) {
  execFileSync("unzip", ["-oq", `${DIR}/iett/stop_times.zip`, "stop_times.txt", "-d", `${DIR}/iett`]);
}
console.log("Kaynaklar hazır:", readFileSync(`${DIR}/iett/routes.csv`, "utf8").split("\n").length - 2, "otobüs güzergâhı");
