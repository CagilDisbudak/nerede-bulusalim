import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/roads/route";
import { AREAS } from "./data";
import { thin } from "./osrm";
import { areaKey } from "./rank";
import type { Road } from "./types";

const kadikoy = { lat: 40.991, lon: 29.029 }, sisli = { lat: 41.063, lon: 28.992 }, kizilay = { lat: 39.92, lon: 32.854 };
const [first, second] = AREAS.istanbul.map(areaKey);
const post = (body: unknown) => POST(new Request("http://x/api/roads", { method: "POST", body: JSON.stringify(body) }));
/** Her bacak, sırasını enlemde taşıyan iki adımdan oluşur. */
const reply = (url: string) => {
  const legs = url.split("/driving/")[1].split("?")[0].split(";").length - 1;
  const step = (i: number, a: number, b: number) => ({ geometry: { coordinates: [[a, i], [b, i]] } });
  return Response.json({ code: "Ok", routes: [{ legs: Array.from({ length: legs }, (_, i) => ({ steps: [step(i, 29, 29.1), step(i, 29.1, 29.2)] })) }] });
};

describe("yol çizgisi", () => {
  const ask = vi.fn(async (url: string) => reply(url));
  beforeEach(() => {
    vi.stubGlobal("fetch", ask);
    ask.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("herkesin yolunu tek istekle alır, dönüş bacaklarını atar ve sonucu saklar", async () => {
    const body = { area: first, people: [kadikoy, sisli] };
    const { roads } = await (await post(body)).json();
    expect(roads).toEqual([[[29, 0], [29.1, 0], [29.2, 0]], [[29, 2], [29.1, 2], [29.2, 2]]]);
    await post(body);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0][0].split("?")[0].split(";")).toHaveLength(4);
  });
  it("bilinmeyen hedefi, şehir dışını ve farklı şehirleri servise sormaz", async () => {
    const bad = [{ area: "Yok|Yok", people: [kadikoy] }, { area: first, people: [] }, { area: first, people: [kadikoy, kizilay] },
      { area: first, people: [{ lat: 48.85, lon: 2.35 }] }, { area: first, people: Array(6).fill(kadikoy) }, null];
    for (const body of bad) expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    expect(ask).not.toHaveBeenCalled();
  });
  it("servis çalışmazsa 503 döner ve hatayı saklamaz", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    ask.mockResolvedValueOnce(new Response(null, { status: 429 }));
    const body = { area: second, people: [kadikoy] };
    expect((await post(body)).status).toBe(503);
    expect((await post(body)).status).toBe(200);
    quiet.mockRestore();
  });
  it("seyreltirken ilk ve son noktayı korur", () => {
    const road: Road = [[29, 41], [29.00005, 41], [29.0001, 41], [29.001, 41], [29.00101, 41]];
    expect(thin(road)).toEqual([road[0], road[3], road[4]]);
  });
});
