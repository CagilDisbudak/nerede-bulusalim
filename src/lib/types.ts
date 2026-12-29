export type Point = { lat: number; lon: number };
export type Place = Point & { name: string; district: string };
export type Venue = Point & { name: string; kind: "cafe" | "restaurant" };
/** count: tüm mekânlar, cafes: bunların kafe olanları. venues her türden en yakın 6 mekânı içerir. */
export type Area = Place & { count: number; cafes: number; venues: Venue[] };

export const KINDS = ["all", "cafe", "restaurant"] as const;
export type Kind = (typeof KINDS)[number];
export const MODES = ["car", "transit"] as const;
export type Mode = (typeof MODES)[number];
/** Nereden ve nasıl geldiği. */
export type Traveller = Point & { mode: Mode };
/** Bir buluşma bölgesi ve her kişinin oraya yol süresi (saniye, istekteki kişi sırasıyla). */
export type RankedArea = Area & { seconds: number[] };

export const MIN_PEOPLE = 2;
export const MAX_PEOPLE = 5;
export const MAX_TIMES = 6;
export const MAX_DAYS_AHEAD = 30;

/** Grup linkini açan kişinin gördüğü buluşma. */
export type Meeting = {
  me: { slot: number; owner: boolean } | null;
  failed: boolean;
  kind: Kind;
  areas: RankedArea[];
  /** Önerilen zamanlar (ISO, erkenden geçe) ve uyan kişilerin sıraları. over: zamanı geçti. */
  times: { at: string; slots: number[]; over: boolean }[];
  people: (Traveller & { slot: number; name: string; label: string; vote: string | null })[];
};
