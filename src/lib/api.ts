import areas from "@/data/areas.json";
import { NoDatabase } from "./db";
import { inIstanbul } from "./geo";
import type { Entry } from "./meetings";
import { travelTable } from "./osrm";
import { rankAreas } from "./rank";
import { transitTable } from "./transit";
import { type Area, type Kind, KINDS, MAX_DAYS_AHEAD, type Mode, MODES, type Point } from "./types";

export const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function rankFor(people: Point[], kind: Kind, mode: Mode) {
  const all = areas as Area[];
  return rankAreas(all, mode === "transit" ? transitTable(people, all) : await travelTable(people, all), kind);
}

export const parseKind = (value: unknown): Kind | null => KINDS.find((k) => k === value) ?? null;
export const parseMode = (value: unknown): Mode | null => MODES.find((m) => m === value) ?? null;

/** Gelecekteki, en çok 30 gün sonrası bir an; saniyeler atılır. */
export function parseTime(value: unknown, now = Date.now()): Date | null {
  const ms = typeof value === "string" ? Date.parse(value) : NaN;
  if (Number.isNaN(ms) || ms <= now || ms > now + MAX_DAYS_AHEAD * 86_400_000) return null;
  return new Date(Math.floor(ms / 60_000) * 60_000);
}

export function parsePoint(value: unknown): Point | null {
  const v = value as Partial<Point> | null;
  if (typeof v?.lat !== "number" || typeof v?.lon !== "number") return null;
  // Yaklaşık 100 metreye yuvarla: tam adres ne yol servisine ne de veritabanına gider.
  const p = { lat: Math.round(v.lat * 1000) / 1000, lon: Math.round(v.lon * 1000) / 1000 };
  return inIstanbul(p) ? p : null;
}

export function parseEntry(value: unknown): Entry | null {
  const point = parsePoint(value);
  const raw = (value as { name?: unknown } | null)?.name;
  const name = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  return point && name && name.length <= 20 ? { ...point, name } : null;
}

export const keyOf = (request: Request) => request.headers.get("authorization")?.replace(/^Bearer /, "") || null;

/** Veritabanı hatalarını okunur bir yanıta çevirir. */
export async function guarded(run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    console.error("buluşma:", error);
    return error instanceof NoDatabase
      ? fail(503, "Grup linki bu sunucuda henüz açılmadı.")
      : fail(503, "Buluşmaya şu an ulaşılamıyor. Birazdan tekrar dene.");
  }
}

export const GONE = "Bu buluşma bulunamadı ya da süresi doldu.";
export const BAD_ENTRY = "Adını ve İstanbul içinde bir yer ekle.";
