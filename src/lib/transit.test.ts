import { describe, expect, it } from "vitest";
import areasJson from "@/data/areas.json";
import placesJson from "@/data/places.json";
import transit from "@/data/transit.json";
import { areaKey } from "./rank";
import { transitTable } from "./transit";

const from = (name: string, district = name) => placesJson.find((p) => p.name === name && p.district === district)!;
const to = (name: string, district = name) => areasJson.find((a) => a.name === name && a.district === district)!;
const minutes = (a: { lat: number; lon: number }, b: (typeof areasJson)[number]) => (transitTable([a], [b])[0][0] ?? NaN) / 60;

describe("toplu taşıma tablosu", () => {
  it("semt verisiyle aynı bölgeleri içerir", () => {
    // Kırılırsa: npm run data sonrasında npm run transit da çalıştırılmalı.
    expect(transit.areas).toEqual(areasJson.map(areaKey));
    expect(Buffer.from(transit.minutes, "base64").length).toBe((transit.cells.length / 2) * transit.areas.length);
  });
  it("bilinen yollarda makul süre verir", () => {
    const ranges: [number, { lat: number; lon: number }, (typeof areasJson)[number], number][] = [
      [35, from("Kadıköy"), to("Taksim", "Beyoğlu"), 60],
      [80, from("Beylikdüzü"), to("Zincirlikuyu", "Şişli"), 135],
      [40, from("Sarıyer"), to("Taksim", "Beyoğlu"), 70],
      [45, from("Kadıköy"), to("Pendik"), 75],
    ];
    for (const [low, a, b, high] of ranges) {
      expect(minutes(a, b), b.name).toBeGreaterThan(low);
      expect(minutes(a, b), b.name).toBeLessThan(high);
    }
  });
  it("yakın yere yürünür, Boğaz yürüyerek geçilmez", () => {
    expect(minutes(to("Moda", "Kadıköy"), to("Moda", "Kadıköy"))).toBeLessThan(12);
    expect(minutes(from("Üsküdar"), to("Akaretler", "Beşiktaş"))).toBeGreaterThan(20);
  });
  it("vapurla Adalar'dan ulaşılır, seferi olmayan yerden null döner", () => {
    expect(minutes(from("Adalar"), to("Kadıköy"))).toBeGreaterThan(40);
    expect(transitTable([{ lat: 41.55, lon: 28.2 }], areasJson).flat().every((s) => s === null)).toBe(true);
  });
});
