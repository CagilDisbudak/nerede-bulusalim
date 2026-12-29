import type { Mode } from "@/lib/types";
import type { Spot } from "./place";

export type Person = { id: number; name: string; color: string; mode: Mode; place: Spot | null };

export const COLORS = ["#0f6fa3", "#c8283c", "#2f7d4f", "#b0560a", "#4b3fa8"];
/** Haritadaki işarette ve listede aynı harf. */
export const initialOf = (name: string) => name.charAt(0).toLocaleUpperCase("tr");
export const nameOf = (p: Person, index: number) => p.name.trim() || `${index + 1}. kişi`;
