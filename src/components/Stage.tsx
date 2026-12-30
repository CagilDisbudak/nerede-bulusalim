"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type MapViewType from "./MapView";
import type { Person } from "./people";
import { type Roads, useRoads } from "./roads";

const MapView = dynamic(() => import("./MapView"), { ssr: false, loading: () => <div className="map" /> });

type Props = Omit<ComponentProps<typeof MapViewType>, "picking" | "roads"> & {
  pickingFor: string | null;
  onCancel: () => void;
  /** Hazır yollar (ilk ekrandaki örnek); verilirse yol servisine sorulmaz. */
  roads?: Roads;
};
const NOBODY: Person[] = [];

/** Harita ve "haritaya dokun" uyarısı. */
export function Stage({ pickingFor, onCancel, roads: ready, ...map }: Props) {
  const asked = useRoads(ready ? NOBODY : map.people, map.areas[map.selected]);
  return (
    <div className={`stage${pickingFor !== null ? " asking" : !ready && map.people.some((p) => p.place) ? "" : " idle"}`}>
      <MapView {...map} roads={ready ?? asked} picking={pickingFor !== null} />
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
