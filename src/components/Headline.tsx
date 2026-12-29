import type { ReactNode } from "react";
import { CITIES, type City, CITY_KEYS } from "@/lib/cities";

type Props = {
  /** Buluşma henüz açılmadıysa null: başlık şehirsiz görünür. */
  city: City | null;
  /** Verilirse şehir başlığın içinden değiştirilir. */
  onCity?: (city: City) => void;
  disabled?: boolean;
  children: ReactNode;
};

/** Sayfanın başlık bandı; şehir seçimi cümlenin bir parçasıdır. */
export function Headline({ city, onCity, disabled, children }: Props) {
  return (
    <header className="band">
      <h1>
        {city && onCity ? (
          <select aria-label="Şehir" value={city} disabled={disabled} onChange={(e) => onCity(e.target.value as City)}>
            {CITY_KEYS.map((c) => (
              <option key={c} value={c}>
                {CITIES[c].at}
              </option>
            ))}
          </select>
        ) : (
          city && <span className="at">{CITIES[city].at}</span>
        )}
        <span>{city ? "nerede" : "Nerede"} buluşalım?</span>
      </h1>
      <p>{children}</p>
    </header>
  );
}
