"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { type GeoJSONSource, LngLatBounds, Map as MapLibre, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { CITIES, type City } from "@/lib/cities";
import { titleOf } from "@/lib/rank";
import type { Point, RankedArea } from "@/lib/types";
import { initialOf, nameOf, type Person } from "./people";
import type { Roads } from "./roads";

type Props = {
  city: City;
  people: Person[];
  areas: RankedArea[];
  /** Araçla gelenlerin yolu; yolu olmayan kişi noktalı düz çizgiyle bağlanır. */
  roads: Roads;
  selected: number;
  picking: boolean;
  /** Yalnızca bu kişinin işareti sürüklenebilir; verilmezse hepsi. */
  movable?: number;
  onPoint: (p: Point) => void;
  onMove: (personId: number, p: Point) => void;
  onSelect: (index: number) => void;
};

const STYLE = "https://tiles.openfreemap.org/styles/positron";
// Hazır harita soluk gridir; kara, deniz ve park uygulamanın renklerine çekilir.
const [LAND, WATER, GREEN, STREET, CASING, NAME] = ["#f8f5fa", "#b9d9e8", "#d9ead6", "#e9e2ee", "#d9cde1", "#4a3a57"];
const PAINT: [property: "background-color" | "fill-color" | "line-color" | "text-color", color: string, layers: string[]][] = [
  ["background-color", LAND, ["background"]],
  ["fill-color", WATER, ["water"]],
  ["fill-color", GREEN, ["park", "landcover_wood"]],
  ["fill-color", "#f2edf5", ["landuse_residential", "building"]],
  ["fill-color", LAND, ["road_area_pier"]],
  ["line-color", LAND, ["road_pier"]],
  ["line-color", WATER, ["waterway"]],
  ["line-color", STREET, ["highway_minor", "highway_path", "highway_major_subtle"]],
  ["line-color", CASING, ["highway_major_casing", "highway_motorway_casing", "highway_motorway_bridge_casing", "tunnel_motorway_casing"]],
  ["line-color", "#cdbcd8", ["boundary_2", "boundary_3"]],
  ["text-color", NAME, ["label_other", "label_village", "label_town", "label_city", "label_city_capital"]],
  ["text-color", "#2f6d8c", ["water_name_point_label", "water_name_line_label"]],
];

export default function MapView(props: Props) {
  const { city, people, areas, selected, picking, movable } = props;
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const markers = useRef<Marker[]>([]);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
    const m = new MapLibre({
      container: box.current!,
      style: STYLE,
      attributionControl: { compact: true },
      dragRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");
    m.on("click", (e) => latest.current.onPoint({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
    m.on("style.load", () => {
      for (const [property, color, layers] of PAINT) for (const id of layers) if (m.getLayer(id)) m.setPaintProperty(id, property, color);
    });
    m.on("load", () => {
      for (const layer of m.getStyle().layers)
        if (layer.type === "symbol" && JSON.stringify(layer.layout?.["text-field"] ?? "").includes("name"))
          m.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name:tr"], ["get", "name"]]);
      m.addSource("links", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      const names = m.getStyle().layers.find((layer) => layer.type === "symbol")?.id; // semt adları çizgilerin üstünde kalsın
      m.addLayer({
        id: "links",
        type: "line",
        source: "links",
        filter: ["!", ["get", "road"]],
        layout: { "line-cap": "round" },
        paint: { "line-color": ["get", "color"], "line-width": 3, "line-dasharray": [0.1, 2] },
      }, names);
      m.addLayer({
        id: "roads",
        type: "line",
        source: "links",
        filter: ["get", "road"],
        layout: { "line-cap": "round", "line-join": "round" },
        // Aynı yoldan gelenlerin çizgileri üst üste binmez, yan yana gider.
        paint: { "line-color": ["get", "color"], "line-width": 4, "line-offset": ["get", "shift"] },
      }, names);
      drawLinks(m, latest.current);
    });
    map.current = m;
    return () => {
      map.current = null;
      m.remove();
    };
  }, []);

  // Şehir değişince harita oraya geçer; sığdırma etkisi bundan sonra çalışır.
  useEffect(() => {
    const { center, zoom, box: b } = CITIES[city];
    map.current?.setMaxBounds(null);
    map.current?.jumpTo({ center, zoom });
    map.current?.setMaxBounds([[b.west - 0.7, b.south - 0.5], [b.east + 0.7, b.north + 0.4]]);
  }, [city]);

  // İşaretler: kişiler sürüklenebilir, bölgeler tıklanabilir.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((x) => x.remove());
    markers.current = [];
    areas.forEach((a, i) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = `area-pin${i === selected ? " on" : ""}`;
      el.textContent = i === selected ? titleOf(a, areas) : String(i + 1);
      el.setAttribute("aria-label", `${i + 1}. öneri: ${titleOf(a, areas)}`);
      el.onclick = (e) => {
        e.stopPropagation();
        latest.current.onSelect(i);
      };
      markers.current.push(new Marker({ element: el }).setLngLat([a.lon, a.lat]).addTo(m));
    });
    people.forEach((p, i) => {
      if (!p.place) return;
      const el = document.createElement("div");
      el.className = "person-pin";
      el.style.background = p.color;
      el.textContent = initialOf(nameOf(p, i));
      const draggable = movable === undefined || movable === p.id;
      if (!draggable) el.classList.add("fixed");
      const marker = new Marker({ element: el, draggable }).setLngLat([p.place.lon, p.place.lat]).addTo(m);
      el.setAttribute("aria-label", `${nameOf(p, i)}: ${p.place.label}`);
      marker.on("dragend", () => {
        const { lat, lng } = marker.getLngLat();
        marker.setLngLat([p.place!.lon, p.place!.lat]); // yeni yer kabul edilirse işaret oradan yeniden çizilir
        latest.current.onMove(p.id, { lat, lon: lng });
      });
      markers.current.push(marker);
    });
    drawLinks(m, latest.current);
    // people her çizimde yeni dizi olabilir; işaretler yalnızca içerik değişince yenilenir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(people), JSON.stringify(areas.map((a) => [a.name, a.lat])), selected, movable]);

  useEffect(() => {
    if (map.current) drawLinks(map.current, latest.current);
  }, [props.roads]);

  // Yeni konum veya yeni öneri gelince hepsi görünsün.
  const frame = [...people.flatMap((p) => (p.place ? [[p.place.lon, p.place.lat]] : [])), ...areas.map((a) => [a.lon, a.lat])];
  const frameKey = JSON.stringify(frame);
  useEffect(() => {
    const points = JSON.parse(frameKey) as [number, number][];
    if (!map.current || !points.length) return;
    const bounds = points.reduce((b, p) => b.extend(p), new LngLatBounds(points[0], points[0]));
    map.current.resize(); // telefonda ilk yer eklenince harita büyür; yeni boya göre sığdır
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.current.fitBounds(bounds, { padding: 64, maxZoom: 12.5, duration: calm ? 0 : 700 });
  }, [frameKey]);

  return <div ref={box} className={`map${picking ? " picking" : ""}`} role="region" aria-label={`${CITIES[city].name} haritası`} />;
}

function drawLinks(m: MapLibre, { people, areas, selected, roads }: Props) {
  const source = m.getSource("links") as GeoJSONSource | undefined;
  const area = areas[selected];
  const count = people.filter((p) => roads[p.id]).length;
  let order = 0;
  source?.setData({
    type: "FeatureCollection",
    features: people.flatMap((p) => {
      if (!p.place || !area) return [];
      const road = roads[p.id];
      return [
        {
          type: "Feature" as const,
          properties: { color: p.color, road: !!road, shift: road ? (order++ - (count - 1) / 2) * 4 : 0 },
          geometry: { type: "LineString" as const, coordinates: road ?? [[p.place.lon, p.place.lat], [area.lon, area.lat]] },
        },
      ];
    }),
  });
}
