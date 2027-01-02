import type { Point } from "./types";

type Box = { south: number; north: number; west: number; east: number };

/** Kutular birbiriyle kesişmez. transit, traffic: o şehir için toplu taşıma ve trafik tablosu var mı. */
export const CITIES = {
  istanbul: { name: "İstanbul", at: "İstanbul’da", transit: true, traffic: true, center: [29.0, 41.04], zoom: 9.6, box: { south: 40.78, north: 41.6, west: 27.95, east: 29.96 } },
  ankara: { name: "Ankara", at: "Ankara’da", transit: false, traffic: false, center: [32.8, 39.92], zoom: 10.2, box: { south: 38.72, north: 40.75, west: 30.82, east: 33.86 } },
  izmir: { name: "İzmir", at: "İzmir’de", transit: true, traffic: false, center: [27.12, 38.42], zoom: 10.2, box: { south: 37.8, north: 39.42, west: 26.2, east: 28.52 } },
} satisfies Record<string, { name: string; at: string; transit: boolean; traffic: boolean; center: [number, number]; zoom: number; box: Box }>;

export type City = keyof typeof CITIES;
export const CITY_KEYS = Object.keys(CITIES) as City[];
export const CITY_NAMES = "İstanbul, Ankara ya da İzmir";

export const inBox = ({ box }: { box: Box }, p: Point) =>
  p.lat >= box.south && p.lat <= box.north && p.lon >= box.west && p.lon <= box.east;
