import { describe, expect, it } from "vitest";
import { type Pin, spread } from "./spread";

const dot = (x: number, y: number, weight = 1): Pin => ({ x, y, half: 0, r: 19, weight });
const pill = (x: number, y: number): Pin => ({ x, y, half: 60, r: 20, weight: 0 });

/** İki işaretin kenarları arasındaki boşluk. */
function room(pins: Pin[], i: number, j: number) {
  const by = spread(pins);
  const [a, b] = [i, j].map((k) => ({ x: pins[k].x + by[k].x, y: pins[k].y + by[k].y }));
  const dx = Math.max(0, Math.abs(a.x - b.x) - pins[i].half - pins[j].half);
  return Math.hypot(dx, a.y - b.y) - pins[i].r - pins[j].r;
}

describe("spread", () => {
  it("uzaktaki işaretlere dokunmaz", () => {
    expect(spread([dot(0, 0), dot(200, 0), pill(100, 200)])).toEqual([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]);
  });

  it("binenleri ayırır, seçili öneriyi yerinde bırakır", () => {
    const pins = [pill(100, 100), dot(60, 95, 3), dot(150, 112), dot(90, 130), dot(140, 90, 3)];
    expect(spread(pins)[0]).toEqual({ x: 0, y: 0 });
    for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) expect(room(pins, i, j)).toBeGreaterThan(2);
  });

  it("aynı noktadaki işaretleri de ayırır", () => {
    expect(room([dot(50, 50), dot(50, 50)], 0, 1)).toBeGreaterThan(2);
    expect(room([pill(50, 50), dot(50, 50)], 0, 1)).toBeGreaterThan(2);
  });
});
