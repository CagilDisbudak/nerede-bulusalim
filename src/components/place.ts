import places from "@/data/places.json";
import { inIstanbul, nearest } from "@/lib/geo";
import type { Place, Point } from "@/lib/types";

export type Spot = Point & { label: string };
export const OUTSIDE = "Şimdilik yalnızca İstanbul içindeki konumlar çalışıyor.";

export const fromSearch = (p: Place): Spot => ({
  lat: p.lat,
  lon: p.lon,
  label: p.name === p.district ? p.name : `${p.name}, ${p.district}`,
});

/** Haritadan ya da konumdan gelen nokta; İstanbul dışındaysa null. */
export const fromPoint = (p: Point): Spot | null =>
  inIstanbul(p) ? { ...p, label: `${nearest(p, places).name} çevresi` } : null;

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
