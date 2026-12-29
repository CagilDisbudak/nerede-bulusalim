import ankaraAreas from "@/data/ankara/areas.json";
import ankaraPlaces from "@/data/ankara/places.json";
import istanbulAreas from "@/data/istanbul/areas.json";
import istanbulPlaces from "@/data/istanbul/places.json";
import izmirAreas from "@/data/izmir/areas.json";
import izmirPlaces from "@/data/izmir/places.json";
import type { City } from "./cities";
import type { Area, Place } from "./types";

// Yalnızca sunucuda kullanılır; tarayıcı seçili şehrin semtlerini places.ts ile indirir.
export const AREAS = { istanbul: istanbulAreas, ankara: ankaraAreas, izmir: izmirAreas } as Record<City, Area[]>;
export const PLACES: Record<City, Place[]> = { istanbul: istanbulPlaces, ankara: ankaraPlaces, izmir: izmirPlaces };
