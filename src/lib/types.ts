import type { City } from "./cities";

export type Point = { lat: number; lon: number };
/** stop: durak ya da istasyonsa türü ("metro", "iskele"...). */
export type Place = Point & { name: string; district: string; stop?: string };
export type Venue = Point & { name: string; kind: VenueKind };
/** counts: yürüme mesafesindeki mekânlar, türe göre. venues her türden en yakın 6 mekânı içerir. */
export type Area = Place & { counts: Record<VenueKind, number>; venues: Venue[] };

/** all: kafe ve restoran birlikte. */
export const KINDS = ["all", "cafe", "restaurant", "bar", "park", "cinema"] as const;
export type Kind = (typeof KINDS)[number];
export type VenueKind = Exclude<Kind, "all">;
export const MODES = ["car", "transit"] as const;
export type Mode = (typeof MODES)[number];
/** Toplu taşıma hangi günün seferlerine göre hesaplanır. */
export const DAYS = ["weekday", "weekend"] as const;
export type Day = (typeof DAYS)[number];
/** Nereden ve nasıl geldiği. */
export type Traveller = Point & { mode: Mode };
/** Bir buluşma bölgesi ve her kişinin oraya yol süresi (saniye, istekteki kişi sırasıyla). */
export type TimedArea = Area & { seconds: number[] };
/** Araç yolu: [boylam, enlem] noktaları. */
export type Road = [number, number][];
/** Binilecek hat ve inilecek durak. */
export type Ride = { line: string; to: string };
/** units: ücreti mesafeye bağlı hatlarda gidilen durak ya da km sayısı, diğerlerinde 0. Adalar vapurunda da 0. */
export type Leg = Ride & { units: number };
/**
 * Hepsi kişi sırasıyla. rides: binilecek hatlar; boş liste yürüyüş, null araçla gelen.
 * km: araç yolu, toplu taşımayla gelende null. costs: tek yön yaklaşık ücret (TL).
 * tolls: araçla Boğaz'ı geçiyor mu; geçiş ücreti costs içinde değildir.
 */
export type RankedArea = TimedArea & { rides: (Ride[] | null)[]; km: (number | null)[]; costs: number[]; tolls: boolean[] };

export const MIN_PEOPLE = 2;
export const MAX_PEOPLE = 8;
export const MAX_TIMES = 6;
export const MAX_DAYS_AHEAD = 30;

/** Grup linkini açan kişinin gördüğü buluşma. */
export type Meeting = {
  me: { slot: number; owner: boolean } | null;
  failed: boolean;
  city: City;
  kind: Kind;
  day: Day;
  areas: RankedArea[];
  /** Önerilen zamanlar (ISO, erkenden geçe) ve uyan kişilerin sıraları. over: zamanı geçti. */
  times: { at: string; slots: number[]; over: boolean }[];
  people: (Traveller & { slot: number; name: string; label: string; vote: string | null })[];
};
