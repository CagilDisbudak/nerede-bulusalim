import { CITIES, type City } from "@/lib/cities";
import { placeIn } from "@/lib/geo";
import type { Place, Point } from "@/lib/types";

/** semt: paylaşılan linke tam nokta yerine yazılan semt merkezi. */
export type Spot = Point & { label: string; city: City; semt: Point };
export const outside = (city: City) => `Bu yer ${CITIES[city].name} dışında kalıyor. Seçili şehirden bir yer ekle.`;

// Her şehrin semt listesi yalnızca o şehir seçilince iner.
const SOURCES: Record<City, () => Promise<{ default: Place[] }>> = {
  istanbul: () => import("@/data/istanbul/places.json"),
  ankara: () => import("@/data/ankara/places.json"),
  izmir: () => import("@/data/izmir/places.json"),
};
export const loadPlaces = (city: City) => SOURCES[city]().then((m) => m.default);

export const fromSearch = (city: City, p: Place): Spot => ({
  city,
  lat: p.lat,
  lon: p.lon,
  semt: { lat: p.lat, lon: p.lon },
  label: p.name === p.district ? p.name : `${p.name}, ${p.district}`,
});

/** Haritadan ya da konumdan gelen nokta; şehrin dışındaysa null. */
export async function fromPoint(city: City, p: Point): Promise<Spot | null> {
  const place = placeIn(city, p, await loadPlaces(city));
  return place && { ...p, city, label: `${place.name} çevresi`, semt: { lat: place.lat, lon: place.lon } };
}

/** Tarayıcıdan konum ister; olmazsa ne yapılacağını söyleyen bir hata verir. */
export function locateMe(): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Tarayıcın konum paylaşmıyor. Semtini yazabilirsin."));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      () => reject(new Error("Konumuna ulaşılamadı. Tarayıcı iznini kontrol et ya da semtini yaz.")),
      { timeout: 10_000 },
    );
  });
}
