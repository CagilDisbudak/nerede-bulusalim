import { describe, expect, it } from "vitest";
import { CITY_KEYS } from "@/lib/cities";
import { driveCost, rideCost } from "@/lib/cost";
import { AREAS, PLACES } from "@/lib/data";
import { areaKey } from "@/lib/rank";
import { transitOf } from "@/lib/transit";
import { EXAMPLES } from "./Example";

describe("ilk ekrandaki örnek", () => {
  // Kırılırsa: uygulamayı açıp npm run example çalıştır.
  it.each(CITY_KEYS)("%s: güncel semt ve sefer verisiyle aynıdır", async (city) => {
    const { people, area, middle } = EXAMPLES[city];
    const real = AREAS[city].find((a) => areaKey(a) === areaKey(area))!;
    expect(area.counts).toEqual(real.counts);
    for (const [i, p] of people.entries()) {
      expect(PLACES[city]).toContainEqual({ name: p.semt, district: p.semt, lat: p.lat, lon: p.lon });
      expect(p.road === null).toBe(p.mode === "transit");
      if (p.mode === "car") {
        expect(Math.abs(area.costs[i] - driveCost(city, area.km[i]! * 1000))).toBeLessThanOrEqual(5);
        continue;
      }
      // Uygulama konumu üç haneye yuvarlar.
      const at = { lat: Math.round(p.lat * 1000) / 1000, lon: Math.round(p.lon * 1000) / 1000 };
      const table = await transitOf(city);
      expect(area.seconds[i]).toBe(table.seconds(at, real));
      const legs = table.legs(at, real);
      expect(area.rides[i]).toEqual(legs.map(({ line, to }) => ({ line, to })));
      expect(area.costs[i]).toBe(rideCost(city, legs));
    }
    if (middle) expect(middle.minutes * 60).toBeGreaterThan(Math.max(...area.seconds) + 540);
  });
});
