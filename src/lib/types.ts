export type Point = { lat: number; lon: number };
export type Place = Point & { name: string; district: string };
export type Venue = Point & { name: string; kind: "cafe" | "restaurant" };
export type Area = Place & { count: number; venues: Venue[] };
/** Bir buluşma bölgesi ve her kişinin oraya yol süresi (saniye, istekteki kişi sırasıyla). */
export type RankedArea = Area & { seconds: number[] };

export const MIN_PEOPLE = 2;
export const MAX_PEOPLE = 5;

/** Grup linkini açan kişinin gördüğü buluşma. */
export type Meeting = {
  me: { slot: number; owner: boolean } | null;
  failed: boolean;
  areas: RankedArea[];
  people: (Point & { slot: number; name: string; label: string; vote: string | null })[];
};
