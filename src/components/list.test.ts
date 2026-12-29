import { describe, expect, it } from "vitest";
import { fromText, type Row, toText } from "./list";
import { COLORS } from "./people";

const spot = { lat: 40.99123, lon: 29.02987, city: "istanbul" as const, label: "Moda çevresi", semt: { lat: 40.98, lon: 29.02 } };
const rows: Row[] = [
  { id: 1, name: "Ayşe", color: COLORS[2], mode: "transit", places: { istanbul: spot, izmir: { lat: 38.45, lon: 27.1, city: "izmir", label: "Karşıyaka", semt: { lat: 38.45, lon: 27.1 } } } },
  { id: 4, name: "", color: COLORS[0], mode: "car", places: {} },
];

describe("hatırlanan kişiler", () => {
  it("her şehirdeki yeriyle geri gelir, konum yuvarlanır", () => {
    const back = fromText(toText(rows))!;
    expect(back.map((r) => [r.id, r.name, r.color, r.mode])).toEqual([[1, "Ayşe", COLORS[2], "transit"], [2, "", COLORS[0], "car"]]);
    expect(back[0].places.istanbul).toEqual({ ...spot, lat: 40.991, lon: 29.03 });
    expect(back[0].places.izmir!.label).toBe("Karşıyaka");
  });
  it("bozuk kaydı yok sayar, bozuk yeri atlar", () => {
    for (const text of [null, "", "{", "5", "[]", "[null,null]", JSON.stringify(Array(6).fill(rows[1]))]) expect(fromText(text), String(text)).toBeNull();
    const odd = [{ ...rows[0], places: { istanbul: { ...spot, lat: 10 }, izmir: { ...spot, semt: undefined } } }, { name: 5, mode: "uçak", color: "red" }];
    const back = fromText(JSON.stringify(odd))!;
    expect(back.map((r) => [r.name, r.mode, r.color, r.places])).toEqual([["Ayşe", "transit", COLORS[0], {}], ["", "car", COLORS[1], {}]]);
  });
});
