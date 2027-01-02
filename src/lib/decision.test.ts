import { afterEach, describe, expect, it, vi } from "vitest";
import { parseEntry, rankFor } from "./api";
import { calendar, decide } from "./decision";
import type { Meeting, RankedArea } from "./types";

const area = (name: string): RankedArea => ({ name, district: "Şişli", lat: 41.06, lon: 28.99, counts: { cafe: 10, restaurant: 10, bar: 0, park: 0, cinema: 0 }, venues: [], seconds: [], rides: [], km: [], costs: [], tolls: [] });
const person = (slot: number, vote: string | null): Meeting["people"][number] => ({ slot, name: `${slot}`, label: "", lat: 41, lon: 29, mode: "car", vote });
const areas = [area("Bomonti"), area("Zincirlikuyu")];
const [B, Z] = ["Bomonti|Şişli", "Zincirlikuyu|Şişli"];
const time = (at: string, slots: number[], over = false) => ({ at, slots, over });
const cast = (votes: (string | null)[], times: Meeting["times"] = []) => decide({ areas, times, people: votes.map((v, i) => person(i, v)) });

describe("karar", () => {
  it("ancak yarıdan fazlası aynı semtteyse çıkar", () => {
    expect(cast([Z, null])).toBeNull();
    expect(cast([Z, B])).toBeNull();
    expect(cast([Z, Z, B, null])).toBeNull();
    expect(cast([Z])).toBeNull();
    expect(cast([Z, Z, B])!.area.name).toBe("Zincirlikuyu");
  });
  it("aynı adlı iki öneri varsa ilçeyi de yazar, yoksa yazmaz", () => {
    const twins = [{ ...area("Hürriyet"), district: "Bağcılar" }, { ...area("Hürriyet"), district: "Bahçelievler" }, area("Bomonti")];
    const pick = (vote: string) => decide({ areas: twins, times: [], people: [person(0, vote), person(1, vote)] })!;
    expect(pick("Hürriyet|Bahçelievler").title).toBe("Hürriyet, Bahçelievler");
    expect(pick(B).title).toBe("Bomonti");
    const file = calendar("abc", "İstanbul", pick("Hürriyet|Bağcılar"), "2027-01-08T16:00:00.000Z", "https://ornek.test");
    expect(file).toContain("SUMMARY:Buluşma: Hürriyet\\, Bağcılar\r\n");
  });
  it("zamanı yalnızca çoğunluğa uyan tek seçenek varsa ekler", () => {
    const at = (times: Meeting["times"]) => cast([Z, Z, Z], times)!.at;
    expect(at([])).toBeNull();
    expect(at([time("a", [0])])).toBeNull();
    expect(at([time("a", [0, 1]), time("b", [0, 1, 2])])).toBe("b");
    expect(at([time("a", [0, 1]), time("b", [1, 2])])).toBeNull();
    expect(at([time("a", [0, 1, 2], true), time("b", [0, 1])])).toBe("b");
  });
  it("takvim dosyası kurallara uyar", () => {
    const text = calendar("abc", "İstanbul", { area: areas[1], title: areas[1].name, at: null }, "2027-01-08T16:00:00.000Z", `https://ornek.test/b/${"x".repeat(80)}`);
    expect(text).toContain("DTSTART:20270108T160000Z\r\nDTEND:20270108T180000Z\r\n");
    expect(text).toContain("LOCATION:Zincirlikuyu\\, Şişli\\, İstanbul");
    for (const line of text.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(text.replaceAll("\r\n ", "")).toContain("x".repeat(80));
  });
});

describe("karışık ulaşım", () => {
  afterEach(() => vi.unstubAllGlobals());
  const kadikoy = { lat: 40.991, lon: 29.029 }, sisli = { lat: 41.063, lon: 28.992 };

  it("yol servisine yalnızca arabayla gelen gider, süreler kişi sırasını korur", async () => {
    const ask = vi.fn<(url: string) => Promise<Response>>(async () => Response.json({ code: "Ok", durations: [Array(77).fill(600)], distances: [Array(77).fill(10_000)] }));
    vi.stubGlobal("fetch", ask);
    const best = await rankFor("istanbul", [{ ...kadikoy, mode: "transit" }, { ...sisli, mode: "car" }], "all", "weekday");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0][0]).toContain("28.992,41.063");
    expect(ask.mock.calls[0][0]).not.toContain("29.029,40.991");
    for (const a of best) {
      expect(a.seconds[1]).toBeGreaterThan(600); // trafik
      expect(a.seconds[1]).toBeLessThan(600 * 4);
      expect(a.km).toEqual([null, 10]);
      expect(a.costs).toEqual([expect.any(Number), 55]);
      expect(a.rides).toEqual([expect.any(Array), null]);
    }
  });
  it("herkes toplu taşımadaysa yol servisi hiç çağrılmaz", async () => {
    const ask = vi.fn();
    vi.stubGlobal("fetch", ask);
    expect(await rankFor("istanbul", [{ ...kadikoy, mode: "transit" }, { ...sisli, mode: "transit" }], "all", "weekend")).toHaveLength(3);
    expect(ask).not.toHaveBeenCalled();
  });
  it("geçersiz ulaşımı reddeder, belirtilmemişi araç sayar", () => {
    expect(parseEntry({ ...sisli, name: "Can", mode: "uçak" })).toBeNull();
    expect(parseEntry({ ...sisli, name: "Can" })!.mode).toBe("car");
    const kizilay = { lat: 39.92, lon: 32.854, name: "Can" };
    expect(parseEntry({ ...kizilay, mode: "transit" })).toBeNull(); // Ankara'nın tablosu yok
    expect(parseEntry({ ...kizilay, mode: "car" })).not.toBeNull();
  });
});
