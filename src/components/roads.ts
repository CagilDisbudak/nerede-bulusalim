import { useEffect, useState } from "react";
import { areaKey } from "@/lib/rank";
import type { RankedArea, Road } from "@/lib/types";
import type { Person } from "./people";

export type Roads = Record<number, Road>;
const NONE: Roads = {};

/**
 * Seçili öneriye araçla gelenlerin yolu, kişi kimliğine göre. Grupta sunucu, başkasının tam yerini çizgiyle açık etmesin
 * diye yalnızca bu ekranda zaten görünen (yuvarlanmış) konumlar kullanılır. Yol gelmezse haritada noktalı çizgi kalır.
 */
export function useRoads(people: Person[], area: RankedArea | undefined): Roads {
  const [known, setKnown] = useState<Record<string, Roads>>({});
  const drivers = people.flatMap((p) => (p.place && p.mode === "car" ? [[p.id, p.place.lat.toFixed(3), p.place.lon.toFixed(3)]] : []));
  const key = area && drivers.length ? JSON.stringify([areaKey(area), drivers]) : "";
  const have = key in known;

  useEffect(() => {
    if (!key || have) return;
    const stop = new AbortController();
    const [target, rows] = JSON.parse(key) as [string, [number, string, string][]];
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/roads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ area: target, people: rows.map(([, lat, lon]) => ({ lat: Number(lat), lon: Number(lon) })) }),
          signal: stop.signal,
        });
        if (!res.ok) return;
        const { roads } = (await res.json()) as { roads: Road[] };
        setKnown((all) => ({ ...all, [key]: Object.fromEntries(rows.map(([id], i) => [id, roads[i]])) }));
      } catch {}
    }, 200);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [key, have]);

  return known[key] ?? NONE;
}
