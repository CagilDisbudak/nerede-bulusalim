import { useSyncExternalStore } from "react";
import { CITIES, type City, CITY_KEYS, inBox } from "@/lib/cities";
import { MAX_PEOPLE, MIN_PEOPLE, type Mode, MODES, type Point } from "@/lib/types";
import { COLORS } from "./people";
import type { Spot } from "./place";

/** Ana sayfadaki kişi: her şehirdeki yeri ayrı durur, şehir değişip geri dönünce kaybolmaz. */
export type Row = { id: number; name: string; color: string; mode: Mode; places: Partial<Record<City, Spot>> };

export const blank = (id: number, color: string, mode: Mode = "car"): Row => ({ id, name: "", color, mode, places: {} });
export const START: Row[] = [blank(1, COLORS[0]), blank(2, COLORS[1])];

// Girilen kişiler yalnızca bu tarayıcıda hatırlanır; sayfa yenilenince geri gelir.
const KEY = "bulusma-kisiler";
const short = (n: number) => Math.round(n * 1000) / 1000; // konum yaklaşık 100 metreye yuvarlanıp saklanır
const point = (v: unknown): Point | null => {
  const p = v as Partial<Point> | null | undefined;
  return typeof p?.lat === "number" && typeof p.lon === "number" ? { lat: p.lat, lon: p.lon } : null;
};

export function toText(rows: Row[]) {
  return JSON.stringify(rows, (_, v) => {
    const p = point(v);
    return p ? { ...v, lat: short(p.lat), lon: short(p.lon) } : v;
  });
}

/** Saklanan metin eski ya da bozuk olabilir; kullanılamıyorsa null. */
export function fromText(text: string | null): Row[] | null {
  try {
    const saved = JSON.parse(text ?? "null");
    if (!Array.isArray(saved) || saved.length < MIN_PEOPLE || saved.length > MAX_PEOPLE) return null;
    const rows = saved.map((r, i): Row => {
      const row = blank(i + 1, COLORS.includes(r.color) ? r.color : "", MODES.find((m) => m === r.mode));
      if (typeof r.name === "string") row.name = r.name.slice(0, 20);
      for (const city of CITY_KEYS) {
        const s = r.places?.[city];
        const [at, semt] = [point(s), point(s?.semt)];
        if (!at || !semt || !inBox(CITIES[city], at) || typeof s.label !== "string") continue;
        row.places[city] = { ...at, city, label: s.label, semt };
      }
      return row;
    });
    const distinct = new Set(rows.map((r) => r.color)).size === rows.length && rows.every((r) => r.color);
    return distinct ? rows : rows.map((r, i) => ({ ...r, color: COLORS[i] }));
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();
let memory: Row[] | null = null;

function read(): Row[] {
  if (memory) return memory;
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {}
  return (memory = fromText(saved) ?? START);
}

function write(change: Row[] | ((rows: Row[]) => Row[])) {
  memory = typeof change === "function" ? change(read()) : change;
  try {
    if (memory === START) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, toText(memory));
  } catch {}
  listeners.forEach((f) => f());
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

export function useRows() {
  return [useSyncExternalStore(subscribe, read, () => START), write] as const;
}
