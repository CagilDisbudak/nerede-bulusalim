import { describe, expect, it } from "vitest";
import areasJson from "@/data/areas.json";
import placesJson from "@/data/places.json";
import { inIstanbul, metres } from "./geo";
import { rankAreas, score, venueBonus } from "./rank";
import { fold, searchPlaces } from "./search";
import { MAX_PEOPLE, type Area } from "./types";

const area = (name: string, lat: number): Area => ({ name, district: "x", lat, lon: 29, count: 20, cafes: 10, venues: [] });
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
    const lively = { ...areas[1], count: 60 };
    expect(rankAreas([areas[0], lively], [[1200, 1260], [1200, 1260]])[0].name).toBe("B");
    expect(rankAreas([areas[0], lively], [[1200, 1500], [1200, 1500]])[0].name).toBe("A");
    expect([venueBonus(1), venueBonus(14), venueBonus(100_000)]).toEqual([0, 0, 180]);
  });

  it("tür seçilince o türden mekânı az olan semti atlar, süreler doğru semtte kalır", () => {
    const list = [{ ...areas[0], cafes: 2 }, { ...areas[1], cafes: 17 }];
    const table = [[100, 200], [100, 300]];
    expect(rankAreas(list, table)[0].name).toBe("A");
    expect(rankAreas(list, table, "cafe")).toMatchObject([{ name: "B", seconds: [200, 300] }]);
    expect(rankAreas(list, table, "restaurant").map((a) => a.name)).toEqual(["A"]);
  });

  it("birinin ulaşamadığı bölgeyi önermez", () => {
    expect(rankAreas(areas.slice(0, 2), [[null, 900], [100, 900]]).map((a) => a.name)).toEqual(["B"]);
    expect(rankAreas(areas.slice(0, 1), [[null], [null]])).toEqual([]);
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
  it("boş aramada sonuç vermez", () => expect(searchPlaces("  ", placesJson)).toEqual([]));
});

describe("veri", () => {
  it("bölgeler OSRM sınırına sığar, İstanbul içindedir ve mekân içerir", () => {
    expect(areasJson.length + MAX_PEOPLE).toBeLessThanOrEqual(100);
    for (const a of areasJson) {
      expect(inIstanbul(a)).toBe(true);
      expect(a.district).not.toBe("Adalar");
      const listed = (kind: string) => a.venues.filter((v) => v.kind === kind).length;
      expect(listed("cafe")).toBe(Math.min(6, a.cafes));
      expect(listed("restaurant")).toBe(Math.min(6, a.count - a.cafes));
      for (const v of a.venues) expect(metres(a, v)).toBeLessThanOrEqual(460);
    }
  });
  it("bilinen semtler doğru ilçede", () => {
    const has = (name: string, district: string) => placesJson.some((p) => p.name === name && p.district === district);
    for (const [n, d] of [["Karaköy", "Beyoğlu"], ["Nişantaşı", "Şişli"], ["Bostancı", "Kadıköy"], ["Florya", "Bakırköy"]]) expect(has(n, d), n).toBe(true);
  });
});
