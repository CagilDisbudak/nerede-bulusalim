import { describe, expect, it } from "vitest";
import { cityOf } from "./api";
import { CITY_KEYS } from "./cities";
import { AREAS, PLACES } from "./data";
import { metres } from "./geo";
import { rankAreas, score, venueBonus } from "./rank";
import { fromStop, loadStops } from "@/components/place";
import { fold, searchPlaces } from "./search";
import { type Area, MAX_PEOPLE, type VenueKind } from "./types";

const placesJson = PLACES.istanbul;
const counts = (cafe: number, restaurant: number, rest = {}) => ({ cafe, restaurant, bar: 0, park: 0, cinema: 0, ...rest });
const area = (name: string, lat: number): Area => ({ name, district: "x", lat, lon: 29, counts: counts(10, 10), venues: [] });
const areas = [area("A", 41.0), area("B", 41.05), area("C", 41.1), area("D", 41.15)];

describe("rankAreas", () => {
  it("birini uzağa yollayan kısa ortalama yerine dengeli bölgeyi seçer", () => {
    const [best] = rankAreas(areas.slice(0, 2), [[60, 1500], [2700, 1600]]);
    expect(best.name).toBe("B");
    expect(best.seconds).toEqual([1500, 1600]);
  });

  it("herkes için daha yakın bir bölgeyi asla geride bırakmaz", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2000; i++) {
      const far = Array.from({ length: 2 + Math.floor(rnd() * 4) }, () => 300 + rnd() * 5000);
      const near = far.map((s) => s - 1 - rnd() * 200);
      expect(score(near)).toBeLessThan(score(far));
    }
  });

  it("yakın sürelerde mekânı bol semti öne alır, ama avantaj 3 dakikayı geçmez", () => {
    const lively = { ...areas[1], counts: counts(30, 30) };
    expect(rankAreas([areas[0], lively], [[1200, 1260], [1200, 1260]])[0].name).toBe("B");
    expect(rankAreas([areas[0], lively], [[1200, 1500], [1200, 1500]])[0].name).toBe("A");
    expect([venueBonus(1), venueBonus(14), venueBonus(100_000)]).toEqual([0, 0, 180]);
  });

  it("tür seçilince o türden mekânı az olan semti atlar, süreler doğru semtte kalır", () => {
    const list = [{ ...areas[0], counts: counts(2, 18, { park: 1 }) }, { ...areas[1], counts: counts(17, 3, { bar: 2 }) }];
    const table = [[100, 200], [100, 300]];
    expect(rankAreas(list, table)[0].name).toBe("A");
    expect(rankAreas(list, table, "cafe")).toMatchObject([{ name: "B", seconds: [200, 300] }]);
    expect(rankAreas(list, table, "restaurant").map((a) => a.name)).toEqual(["A"]);
    expect(rankAreas(list, table, "bar").map((a) => a.name)).toEqual(["B"]);
    expect(rankAreas(list, table, "park").map((a) => a.name)).toEqual(["A"]);
    expect(rankAreas(list, table, "cinema")).toEqual([]);
  });

  it("birinin ulaşamadığı bölgeyi önermez", () => {
    expect(rankAreas(areas.slice(0, 2), [[null, 900], [100, 900]]).map((a) => a.name)).toEqual(["B"]);
    expect(rankAreas(areas.slice(0, 1), [[null], [null]])).toEqual([]);
  });

  it("ilk öneriden çok daha uzak yeri listeyi doldurmak için eklemez", () => {
    expect(rankAreas(areas.slice(0, 3), [[1200, 2400, 9000], [1200, 2400, 9000]]).map((a) => a.name)).toEqual(["A", "B"]);
  });

  it("en çok üç ve birbirinden uzak bölge verir", () => {
    const close = [area("A", 41.0), area("A2", 41.001), ...areas.slice(1)];
    expect(rankAreas(close, [[1, 2, 3, 4, 5], [1, 2, 3, 4, 5]]).map((a) => a.name)).toEqual(["A", "B", "C"]);
  });
});

describe("arama", () => {
  const first = (q: string) => searchPlaces(q, placesJson)[0];
  it("Türkçe harf ve büyük harf farkını önemsemez", () => {
    expect(fold("ŞİŞLİ")).toBe("sisli");
    expect(first("sisli").name).toBe("Şişli");
    expect(first("ISTINYE").name).toBe("İstinye");
  });
  it("ilçeyle daraltır", () => {
    expect(first("moda")).toMatchObject({ name: "Moda", district: "Kadıköy" });
    expect(searchPlaces("yenimahalle bagcilar", placesJson)[0].district).toBe("Bağcılar");
  });
  it("durakları da bulur, aynı adda önce semti sonra istasyonu gösterir", async () => {
    const all = [...placesJson, ...(await loadStops("istanbul"))];
    expect(searchPlaces("kadikoy", all)[0]).toEqual(placesJson.find((p) => p.name === "Kadıköy"));
    expect(searchPlaces("kadikoy iskele", all)[0]).toMatchObject({ name: "Kadıköy", stop: "iskele" });
    expect(searchPlaces("zincirlikuyu metrobüs", all)[0]).toMatchObject({ name: "Zincirlikuyu", stop: "metrobüs" });
    expect(await loadStops("ankara")).toEqual([]);
  });
  it("durağın paylaşılan yeri en yakın semttir", async () => {
    const pier = (await loadStops("istanbul")).find((p) => p.name === "Kadıköy" && p.stop === "iskele")!;
    const spot = fromStop("istanbul", pier, placesJson);
    expect(spot.label).toBe("Kadıköy iskelesi");
    expect([spot.lat, spot.lon]).toEqual([pier.lat, pier.lon]);
    expect(placesJson.some((p) => p.lat === spot.semt.lat && p.lon === spot.semt.lon)).toBe(true);
  });
  it("boş aramada sonuç vermez", () => expect(searchPlaces("  ", placesJson)).toEqual([]));
});

describe("veri", () => {
  it.each(CITY_KEYS)("%s: bölgeler OSRM sınırına sığar, şehrin içindedir ve listelenen mekânlar yürüme mesafesindedir", (city) => {
    expect(AREAS[city].length + MAX_PEOPLE).toBeLessThanOrEqual(100);
    for (const a of AREAS[city]) {
      expect(cityOf(a)).toBe(city);
      expect(a.district).not.toBe("Adalar");
      for (const [kind, count] of Object.entries(a.counts) as [VenueKind, number][])
        expect(a.venues.filter((v) => v.kind === kind)).toHaveLength(Math.min(6, count));
      for (const v of a.venues) if (v.kind !== "park") expect(metres(a, v)).toBeLessThanOrEqual(v.kind === "cinema" ? 710 : 460);
    }
  });
  it.each(CITY_KEYS)("%s: listedeki her semt kabul edilir", (city) => {
    expect(PLACES[city].filter((p) => cityOf(p) !== city)).toEqual([]);
  });
  it("komşu iller ve deniz ötesi kabul edilmez", () => {
    const outside = { Manisa: [38.614, 27.43], Yalova: [40.655, 29.277], Kırıkkale: [39.846, 33.515], Eskişehir: [39.776, 30.52], Bursa: [40.195, 29.06] };
    for (const [name, [lat, lon]] of Object.entries(outside)) expect(cityOf({ lat, lon }), name).toBeNull();
  });
  it("bilinen semtler doğru ilçede", () => {
    const has = (city: (typeof CITY_KEYS)[number], name: string, district: string) => PLACES[city].some((p) => p.name === name && p.district === district);
    for (const [n, d] of [["Karaköy", "Beyoğlu"], ["Nişantaşı", "Şişli"], ["Bostancı", "Kadıköy"], ["Florya", "Bakırköy"]]) expect(has("istanbul", n, d), n).toBe(true);
    for (const [n, d] of [["Kızılay", "Çankaya"], ["Batıkent", "Yenimahalle"], ["Etimesgut", "Etimesgut"]]) expect(has("ankara", n, d), n).toBe(true);
    for (const [n, d] of [["Alsancak", "Konak"], ["Bostanlı", "Karşıyaka"], ["Alaçatı", "Çeşme"]]) expect(has("izmir", n, d), n).toBe(true);
  });
});
