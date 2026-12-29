import type { Mode, Point } from "@/lib/types";

export type Person = { id: number; name: string; color: string; mode: Mode; place: (Point & { label: string }) | null };

export const COLORS = ["#0f6fa3", "#c8283c", "#2f7d4f", "#b0560a", "#4b3fa8"];
export const nameOf = (p: Person, index: number) => p.name.trim() || `${index + 1}. kişi`;
