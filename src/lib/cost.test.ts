import { describe, expect, it } from "vitest";
import { crosses, driveCost, rideCost } from "./cost";
import { AREAS, PLACES } from "./data";
import { trafficOf } from "./traffic";
import { transitOf } from "./transit";
import type { Leg } from "./types";

const leg = (line: string, units = 0): Leg => ({ line, to: "x", units });
const place = (city: "istanbul" | "izmir", name: string) => PLACES[city].find((p) => p.name === name && p.district === name)!;
const area = (city: "istanbul" | "izmir", name: string) => AREAS[city].find((a) => a.name === name)!;

describe("ücret", () => {
  it("İstanbul'da ilk biniş tam, aktarmalar indirimlidir", () => {
    expect(rideCost("istanbul", [])).toBe(0);
    expect(rideCost("istanbul", [leg("M2")])).toBe(46);
    expect(rideCost("istanbul", [leg("19F"), leg("M4"), leg("T1")])).toBe(107); // 46,20 + 34,40 + 26,42
    expect(rideCost("istanbul", [leg("M7 ring otobüsü"), leg("M7")])).toBe(46);
  });
  it("metrobüs ve Marmaray durak sayısına, vapur mesafeye göre değişir", () => {
    expect([1, 3, 4, 9, 10, 43, 50].map((n) => rideCost("istanbul", [leg("Metrobüs", n)]))).toEqual([33, 46, 53, 53, 58, 69, 69]);
    expect([7, 8, 43].map((n) => rideCost("istanbul", [leg("Marmaray", n)]))).toEqual([37, 48, 82]);
    expect([leg("Vapur", 2), leg("Vapur", 5), leg("Vapur", 0)].map((l) => rideCost("istanbul", [l]))).toEqual([59, 65, 151]);
    expect(rideCost("istanbul", [leg("M4"), leg("Metrobüs", 2)])).toBe(86); // metrobüse aktarmada indirim yok
  });
  it("İzmir'de merkez hatlarında aktarma bedava, İZBAN mesafeye göre, uzak hatlar ayrıdır", () => {
    expect(rideCost("izmir", [leg("152"), leg("Metro"), leg("Vapur", 5)])).toBe(35);
    // Resmi hesaplayıcı: Aliağa-Alsancak 57 km 95,59 TL, aktarmayla 55,59 TL.
    expect(rideCost("izmir", [leg("İZBAN", 57)])).toBe(96);
    expect(rideCost("izmir", [leg("152"), leg("İZBAN", 57)])).toBe(35 + 56);
    expect(rideCost("izmir", [leg("İZBAN", 12), leg("Metro")])).toBe(40);
    expect(rideCost("izmir", [leg("982", 30)])).toBe(55);
    expect(rideCost("izmir", [leg("761")])).toBe(78);
  });
  it("yakıt yola göre artar, 5 liraya yuvarlanır", () => {
    expect(driveCost("istanbul", 36_000)).toBe(195);
    expect(driveCost("ankara", 300)).toBe(5);
  });
  it("geçiş ücreti notu yalnızca araçla Boğaz'ı geçende çıkar", () => {
    expect(crosses("istanbul", "Bakırköy", "Üsküdar")).toBe(true);
    expect(crosses("istanbul", "Kartal", "Üsküdar")).toBe(false);
    expect(crosses("istanbul", "Bakırköy", "Şişli")).toBe(false);
    expect(crosses("izmir", "Buca", "Karşıyaka")).toBe(false);
  });
  it("sefer tablosu durak ve km sayılarını taşır", async () => {
    const istanbul = await transitOf("istanbul"), izmir = await transitOf("izmir");
    const long = istanbul.legs(place("istanbul", "Beylikdüzü"), area("istanbul", "Zincirlikuyu")).find((l) => l.line === "Metrobüs")!;
    expect(long.units).toBeGreaterThan(20);
    expect(long.units).toBeLessThan(44);
    const [train] = izmir.legs(place("izmir", "Aliağa"), area("izmir", "Alsancak"));
    expect(train.line).toBe("İZBAN");
    expect(train.units).toBeGreaterThan(40);
    expect(train.units).toBeLessThan(75);
    const island = PLACES.istanbul.find((p) => p.name === "Adalar")!;
    for (const to of AREAS.istanbul) if (istanbul.seconds(island, to)) expect(rideCost("istanbul", istanbul.legs(island, to)), to.name).toBeGreaterThanOrEqual(151);
    // Mesafesiz ücretlenen hatta sayı olmaz, mesafeli olanda eksik kalmaz.
    for (const from of PLACES.istanbul.filter((_, i) => i % 25 === 0))
      for (const to of AREAS.istanbul)
        for (const l of istanbul.legs(from, to)) if (l.line !== "Vapur" && /^(Metrobüs|Marmaray)$/.test(l.line) !== l.units > 0) throw new Error(JSON.stringify([from.name, to.name, l]));
  });
});

describe("trafik tablosu", () => {
  it("yalnızca İstanbul'da vardır", () => expect([trafficOf("ankara"), trafficOf("izmir")]).toEqual([null, null]));
  it("semt verisiyle aynı bölgeleri içerir ve her yerden makul katsayı verir", async () => {
    // Kırılırsa: npm run data sonrasında npm run traffic da çalıştırılmalı.
    const factor = await trafficOf("istanbul")!;
    const all = PLACES.istanbul.filter((_, i) => i % 9 === 0).flatMap((p) => AREAS.istanbul.flatMap((a) => [factor(p, "weekday")(a), factor(p, "weekend")(a)]));
    expect(Math.min(...all)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...all)).toBeLessThan(4.5);
  });
  it("iş çıkışında Boğaz'a giden yol, boş yoldan belirgin uzundur", async () => {
    const factor = await trafficOf("istanbul")!;
    const rush = factor(place("istanbul", "Ümraniye"), "weekday")(area("istanbul", "Zincirlikuyu"));
    expect(rush).toBeGreaterThan(1.7);
    expect(rush).toBeGreaterThan(factor(place("istanbul", "Ümraniye"), "weekend")(area("istanbul", "Zincirlikuyu")));
  });
});
