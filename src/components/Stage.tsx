"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type MapViewType from "./MapView";

const MapView = dynamic(() => import("./MapView"), { ssr: false, loading: () => <div className="map" /> });

type Props = Omit<ComponentProps<typeof MapViewType>, "picking"> & { pickingFor: string | null; onCancel: () => void };

/** Harita ve "haritada dokun" uyarısı. */
export function Stage({ pickingFor, onCancel, ...map }: Props) {
  return (
    <div className="stage">
      <MapView {...map} picking={pickingFor !== null} />
      {pickingFor !== null && (
        <div className="picker" role="status">
          {pickingFor} Haritada dokun.
          <button type="button" onClick={onCancel}>
            Vazgeç
          </button>
        </div>
      )}
    </div>
  );
}
