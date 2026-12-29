import { beforeAll, describe, expect, it } from "vitest";
import istanbul from "@/data/istanbul/transit.json";
import izmir from "@/data/izmir/transit.json";
import type { City } from "./cities";
import { AREAS, PLACES } from "./data";
import { areaKey } from "./rank";
import { transitOf } from "./transit";
import type { Area, Point } from "./types";

type Table = Awaited<ReturnType<typeof transitOf>>;
const tables = {} as Record<"istanbul" | "izmir", Table>;
beforeAll(async () => {
  tables.istanbul = await transitOf("istanbul");
  tables.izmir = await transitOf("izmir");
});

const from = (city: City, name: string, district = name) => PLACES[city].find((p) => p.name === name && p.district === district)!;
const to = (city: City, name: string, district = name) => AREAS[city].find((a) => a.name === name && a.district === district)!;
const minutes = (city: "istanbul" | "izmir", a: Point, b: Area) => (tables[city].seconds(a, b) ?? NaN) / 60;
const lines = (city: "istanbul" | "izmir", a: Point, b: Area) => tables[city].rides(a, b).map((r) => r.line);

describe("toplu taşıma tablosu", () => {
  it("semt verisiyle aynı bölgeleri içerir", () => {
    // Kırılırsa: npm run data sonrasında npm run transit da çalıştırılmalı.
    for (const [city, data] of [["istanbul", istanbul], ["izmir", izmir]] as const) {
      const size = (data.cells.length / 2) * data.areas.length;
      expect(data.areas).toEqual(AREAS[city].map(areaKey));
      expect(Buffer.from(data.minutes, "base64").length).toBe(size);
      expect(Buffer.from(data.routes, "base64").length).toBe(size * 3);
    }
  });
  it("bilinen yollarda makul süre verir", () => {
    const ranges: ["istanbul" | "izmir", number, Point, Area, number][] = [
      ["istanbul", 35, from("istanbul", "Kadıköy"), to("istanbul", "Taksim", "Beyoğlu"), 60],
      ["istanbul", 80, from("istanbul", "Beylikdüzü"), to("istanbul", "Zincirlikuyu", "Şişli"), 135],
      ["istanbul", 40, from("istanbul", "Sarıyer"), to("istanbul", "Taksim", "Beyoğlu"), 70],
      ["istanbul", 45, from("istanbul", "Kadıköy"), to("istanbul", "Pendik"), 75],
      ["izmir", 25, from("izmir", "Karşıyaka"), to("izmir", "Alsancak", "Konak"), 60],
      ["izmir", 30, from("izmir", "Bornova"), to("izmir", "Kemeraltı", "Konak"), 60],
      ["izmir", 80, from("izmir", "Aliağa"), to("izmir", "Alsancak", "Konak"), 130],
    ];
    for (const [city, low, a, b, high] of ranges) {
      expect(minutes(city, a, b), b.name).toBeGreaterThan(low);
      expect(minutes(city, a, b), b.name).toBeLessThan(high);
    }
  });
  it("yakın yere yürünür, Boğaz ve Körfez yürüyerek geçilmez", () => {
    const moda = to("istanbul", "Moda", "Kadıköy");
    expect(minutes("istanbul", moda, moda)).toBeLessThan(12);
    expect(lines("istanbul", moda, moda)).toEqual([]);
    expect(minutes("istanbul", from("istanbul", "Üsküdar"), to("istanbul", "Akaretler", "Beşiktaş"))).toBeGreaterThan(20);
    expect(lines("izmir", from("izmir", "Karşıyaka"), to("izmir", "Alsancak", "Konak"))).not.toEqual([]);
  });
  it("binilecek hatları sırasıyla verir", () => {
    expect(lines("istanbul", { lat: 41.066, lon: 28.993 }, to("istanbul", "Kadıköy"))).toContain("Metrobüs");
    expect(tables.istanbul.rides(from("istanbul", "Yenikapı", "Fatih") ?? { lat: 41.005, lon: 28.951 }, to("istanbul", "Taksim", "Beyoğlu"))).toEqual([{ line: "M2", to: "Taksim" }]);
    expect(lines("izmir", from("izmir", "Aliağa"), to("izmir", "Alsancak", "Konak"))).toEqual(["İZBAN"]);
  });
  it("her yol biter, art arda aynı hat çıkmaz ve okunur adlar taşır", () => {
    for (const city of ["istanbul", "izmir"] as const)
      for (const place of PLACES[city].filter((_, i) => i % 9 === 0))
        for (const area of AREAS[city]) {
          const rides = tables[city].rides(place, area);
          expect(rides.length).toBeLessThan(9);
          rides.forEach((r, i) => {
            if (!r.line || !r.to || r.line === rides[i - 1]?.line) throw new Error(`${place.name} > ${area.name}: ${JSON.stringify(rides)}`);
          });
        }
  });
  it("vapurla Adalar'dan ulaşılır, seferi olmayan yerden null döner", () => {
    expect(minutes("istanbul", from("istanbul", "Adalar"), to("istanbul", "Kadıköy"))).toBeGreaterThan(40);
    expect(AREAS.istanbul.every((a) => tables.istanbul.seconds({ lat: 41.55, lon: 28.2 }, a) === null)).toBe(true);
  });
  it("tablosu olmayan şehirde hata verir", () => expect(transitOf("ankara")).rejects.toThrow());
});
