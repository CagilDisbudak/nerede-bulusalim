import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/areas/route";
import { AREAS } from "./data";
import { areaKey } from "./rank";
import { pack, type Shared, unpack } from "./share";

const shared: Shared = {
  city: "istanbul",
  kind: "cafe",
  day: "weekend",
  area: "Karaköy|Beyoğlu",
  people: [{ name: "Ayşe Ğü 🙂", lat: 40.99123, lon: 29.02987, mode: "transit" }, { name: "", lat: 41.063, lon: 28.992, mode: "car" }],
};
const raw = (value: unknown) => btoa(JSON.stringify(value));

describe("öneri linki", () => {
  it("Türkçe adlarla gidip gelir, konumu yuvarlar", () => {
    const text = pack(shared);
    expect(text).toMatch(/^[\w-]+$/); // mesajlaşma uygulamaları linki kesmesin
    expect(unpack(text)).toEqual({ ...shared, people: [{ ...shared.people[0], lat: 40.991, lon: 29.03 }, shared.people[1]] });
  });
  it("yarım ya da oynanmış linki tanımaz", () => {
    const person = ["a", 41, 29, 0];
    const bad = ["", "%%%", pack(shared).slice(0, 40), raw(null), raw([2, "istanbul", "all", "x", [person, person]]), raw([1, "paris", "all", "x", [person, person]]),
      raw([1, "istanbul", "yok", "x", [person, person]]), raw([1, "istanbul", "all", "x", [person]]), raw([1, "istanbul", "all", "x", Array(9).fill(person)]),
      raw([1, "istanbul", "all", "x", [person, ["b", "41", 29, 0]]]), raw([1, "istanbul", "all", "x", [person, null]]), raw([1, "istanbul", "all", 5, [person, person]]), raw([1, "istanbul", "all", "x", [person, person], 7])];
    for (const text of bad) expect(unpack(text), text).toBeNull();
  });
});

describe("yalnızca gönderilen semt", () => {
  const people = [{ lat: 40.991, lon: 29.029, mode: "transit" }, { lat: 41.063, lon: 28.992, mode: "transit" }];
  const post = (only: unknown) => POST(new Request("http://x/api/areas", { method: "POST", body: JSON.stringify({ people, kind: "all", only }) }));
  afterEach(() => vi.unstubAllGlobals());

  it("ilk üçe girmese de o semti ve sürelerini verir", async () => {
    vi.stubGlobal("fetch", vi.fn(() => { throw new Error("dış servise gidilmemeli"); }));
    const { areas: best } = await (await post(undefined)).json();
    const names = best.map(areaKey);
    const other = AREAS.istanbul.map(areaKey).find((k) => !names.includes(k) && k.endsWith("|Beşiktaş"))!;
    const { areas } = await (await post(other)).json();
    expect(areas.map(areaKey)).toEqual([other]);
    expect(areas[0].seconds).toHaveLength(2);
    const { areas: same } = await (await post(names[1])).json();
    expect(same).toEqual([best[1]]);
  });
  it("bilinmeyen semtte boş döner, bozuk istekte 400", async () => {
    expect(await (await post("Yok|Yok")).json()).toEqual({ areas: [] });
    expect((await post(5)).status).toBe(400);
  });
});
