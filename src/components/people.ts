import type { Mode, Point } from "@/lib/types";
import type { City } from "@/lib/cities";

export type Person = { id: number; name: string; color: string; mode: Mode; place: (Point & { label: string; city: City }) | null };

/** Değerleri globals.css'te; koyu temada açılırlar. */
export const COLORS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `var(--person-${n})`);
/** Haritadaki işarette ve listede aynı harf. */
export const initialOf = (name: string) => name.charAt(0).toLocaleUpperCase("tr");
export const nameOf = (p: Person, index: number) => p.name.trim() || `${index + 1}. kişi`;
