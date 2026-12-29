import type { Mode } from "@/lib/types";
import type { Spot } from "./place";

export type Person = { id: number; name: string; color: string; mode: Mode; place: Spot | null };

/** Değerleri globals.css'te; koyu temada açılırlar. */
export const COLORS = [1, 2, 3, 4, 5].map((n) => `var(--person-${n})`);
/** Haritadaki işarette ve listede aynı harf. */
export const initialOf = (name: string) => name.charAt(0).toLocaleUpperCase("tr");
export const nameOf = (p: Person, index: number) => p.name.trim() || `${index + 1}. kişi`;
