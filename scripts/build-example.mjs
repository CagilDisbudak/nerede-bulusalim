// İlk ekrandaki örneği hesaplar: src/data/examples.json. Sayılar uygulamanın kendisinden alınır, elle yazılmaz.
// Sefer verisi yenilenince (npm run transit) yeniden çalıştırılmalı. Önce uygulamayı aç: npm run dev
// Kullanım: node scripts/build-example.mjs [http://localhost:3000]
import { readFileSync, writeFileSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const PEOPLE = {
  istanbul: [["Ayşe", "Kadıköy", "transit"], ["Mehmet", "Beylikdüzü", "car"], ["Can", "Şişli", "transit"]],
  ankara: [["Ayşe", "Keçiören", "car"], ["Mehmet", "Etimesgut", "car"], ["Can", "Mamak", "car"]],
  izmir: [["Ayşe", "Karşıyaka", "transit"], ["Mehmet", "Buca", "car"], ["Can", "Bornova", "transit"]],
};
const WORTH = 10; // orta nokta en uzun yolu bundan az uzatıyorsa söylenmez (dakika)

async function ask(path, body) {
  await new Promise((r) => setTimeout(r, 1100)); // yol servisi saniyede bir istek kabul eder
  const res = await fetch(`${base}/api/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}
/** Örnek sayfayla birlikte iner: yol, haritada fark edilmeyecek kadar seyreltilir (yaklaşık 100 metre). */
const thin = (road) => {
  const kept = [road[0]];
  for (const p of road) if (Math.hypot(p[0] - kept.at(-1)[0], p[1] - kept.at(-1)[1]) > 0.001) kept.push(p);
  return [...kept, road.at(-1)].map((p) => p.map((x) => Math.round(x * 1e4) / 1e4));
};
const read = (city, file) => JSON.parse(readFileSync(`src/data/${city}/${file}.json`, "utf8"));
const minutes = (area) => Math.round(Math.max(...area.seconds) / 60);

const out = {};
for (const [city, list] of Object.entries(PEOPLE)) {
  const places = read(city, "places");
  const people = list.map(([name, semt, mode]) => {
    const { lat, lon } = places.find((p) => p.name === semt && p.district === semt);
    return { name, semt, lat, lon, mode };
  });
  const travellers = people.map(({ lat, lon, mode }) => ({ lat, lon, mode }));
  const [best] = (await ask("areas", { people: travellers })).areas;
  const key = (a) => `${a.name}|${a.district}`;
  const drivers = people.filter((p) => p.mode === "car");
  const { roads } = await ask("roads", { people: drivers.map(({ lat, lon }) => ({ lat, lon })), area: key(best) });

  const mean = (k) => people.reduce((sum, p) => sum + p[k], 0) / people.length;
  const middle = { lat: mean("lat"), lon: mean("lon") };
  const far = (a) => Math.hypot(a.lat - middle.lat, (a.lon - middle.lon) * Math.cos((middle.lat * Math.PI) / 180));
  const near = read(city, "areas").reduce((a, b) => (far(b) < far(a) ? b : a));
  const [there] = (await ask("areas", { people: travellers, only: key(near) })).areas;

  out[city] = {
    people: people.map((p) => ({ ...p, road: p.mode === "car" ? thin(roads[drivers.indexOf(p)]) : null })),
    area: { ...best, venues: [] },
    middle: there && minutes(there) - minutes(best) >= WORTH ? { name: near.name, district: near.district, minutes: minutes(there) } : null,
  };
  console.log(city, best.name, best.seconds.map((s) => Math.round(s / 60)), "orta:", near.name, there && minutes(there));
}
writeFileSync("src/data/examples.json", JSON.stringify(out) + "\n");
