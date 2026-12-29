"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type MapViewType from "./MapView";
import { useRoads } from "./roads";

const MapView = dynamic(() => import("./MapView"), { ssr: false, loading: () => <div className="map" /> });

type Props = Omit<ComponentProps<typeof MapViewType>, "picking" | "roads"> & { pickingFor: string | null; onCancel: () => void };

/** Harita ve "haritaya dokun" uyarısı. */
export function Stage({ pickingFor, onCancel, ...map }: Props) {
  const roads = useRoads(map.people, map.areas[map.selected]);
  return (
    <div className={`stage${pickingFor !== null ? " asking" : map.people.some((p) => p.place) ? "" : " idle"}`}>
      <MapView {...map} roads={roads} picking={pickingFor !== null} />
      {pickingFor !== null && (
        <div className="picker" role="status">
          {pickingFor} Haritaya dokun.
          <button type="button" onClick={onCancel}>
            Vazgeç
          </button>
        </div>
      )}
    </div>
  );
}
