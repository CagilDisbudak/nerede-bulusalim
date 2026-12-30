"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { type GeoJSONSource, LngLatBounds, Map as MapLibre, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { CITIES, type City } from "@/lib/cities";
import { titleOf } from "@/lib/rank";
import { spread } from "@/lib/spread";
import type { Point, RankedArea } from "@/lib/types";
import { dyeStyle, paintMap } from "./mapColors";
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
const DARK = "(prefers-color-scheme: dark)";
/** Harita CSS değişkenini tanımaz; o anki temadaki rengi okunur. */
const shade = (color: string) => getComputedStyle(document.documentElement).getPropertyValue(color.slice(4, -1)).trim();

const FIT = { padding: 64, maxZoom: 12.5 };
const boundsOf = (points: [number, number][]) => points.reduce((b, p) => b.extend(p), new LngLatBounds(points[0], points[0]));

/** Haritadaki işaret: yeri kaydırılırsa ince bir sap gerçek noktasını gösterir. */
type Placed = { marker: Marker; stem: HTMLElement; half: number; r: number; weight: number };

function place(m: MapLibre, pin: HTMLElement, at: [number, number], weight: number, options: { draggable?: boolean; color?: string } = {}): Placed {
  const box = document.createElement("div");
  box.className = `pin${weight ? "" : " on"}`;
  const stem = document.createElement("i");
  stem.hidden = true;
  if (options.color) stem.style.background = options.color;
  box.append(stem, pin);
  const marker = new Marker({ element: box, draggable: options.draggable }).setLngLat(at).addTo(m);
  box.removeAttribute("aria-label"); // adı içindeki işaret taşır
  const [w, h] = [pin.offsetWidth, pin.offsetHeight];
  return { marker, stem, half: Math.max(0, w - h) / 2, r: h / 2, weight };
}

/** Üst üste binen işaretleri o anki yakınlığa göre ayırır. */
function arrange(m: MapLibre, placed: Placed[]) {
  const pins = placed.map(({ marker, half, r, weight }) => ({ ...m.project(marker.getLngLat()), half, r, weight }));
  spread(pins).forEach(({ x, y }, i) => {
    const { marker, stem, r } = placed[i];
    marker.setOffset([x, y]);
    const far = Math.hypot(x, y);
    stem.hidden = far < r / 2;
    stem.style.width = `${far}px`;
    stem.style.transform = `rotate(${Math.atan2(-y, -x)}rad)`;
  });
}

export default function MapView(props: Props) {
  const { city, people, areas, selected, picking, movable } = props;
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const markers = useRef<Placed[]>([]);
  const latest = useRef(props);
  // Haritanın en son neye, hangi boyda sığdırıldığı; kişi haritayı kendisi kaydırınca null olur ve dokunulmaz.
  const fitted = useRef<{ points: [number, number][]; w: number; h: number } | null>(null);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
    const theme = window.matchMedia(DARK);
    const m = new MapLibre({
      container: box.current!,
      style: STYLE,
      transformStyle: (_, next) => dyeStyle(next, theme.matches),
      attributionControl: { compact: true },
      locale: {
        "Map.Title": "Harita",
        "NavigationControl.ZoomIn": "Yakınlaştır",
        "NavigationControl.ZoomOut": "Uzaklaştır",
        "AttributionControl.ToggleAttribution": "Harita kaynakları",
      },
      dragRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");
    m.on("click", (e) => latest.current.onPoint({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
    const dress = () => {
      paintMap(m, theme.matches);
      drawLinks(m, latest.current);
    };
    theme.addEventListener("change", dress);
    m.on("movestart", (e) => {
      if ("originalEvent" in e && e.originalEvent) fitted.current = null;
    });
    // Pencere boyu değişince işaretler ekran dışında kalmasın. Telefonda adres çubuğunun açılıp kapanması sayılmaz.
    m.on("resize", () => {
      const last = fitted.current;
      const { clientWidth: w, clientHeight: h } = m.getContainer();
      if (!last || latest.current.picking || Math.max(Math.abs(w - last.w), Math.abs(h - last.h)) < 60) return;
      fitted.current = { ...last, w, h };
      m.fitBounds(boundsOf(last.points), { ...FIT, duration: 0 });
    });
    m.on("zoom", () => arrange(m, markers.current));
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
      theme.removeEventListener("change", dress);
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
    markers.current.forEach((x) => x.marker.remove());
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
      markers.current.push(place(m, el, [a.lon, a.lat], i === selected ? 0 : 3));
    });
    people.forEach((p, i) => {
      if (!p.place) return;
      const el = document.createElement("div");
      el.className = "person-pin";
      el.style.background = p.color;
      el.textContent = initialOf(nameOf(p, i));
      const draggable = movable === undefined || movable === p.id;
      if (!draggable) el.classList.add("fixed");
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", `${nameOf(p, i)}: ${p.place.label}`);
      const placed = place(m, el, [p.place.lon, p.place.lat], 1, { draggable, color: p.color });
      const { marker } = placed;
      marker.on("dragstart", () => {
        placed.stem.hidden = true;
      });
      marker.on("dragend", () => {
        const { lat, lng } = m.unproject(m.project(marker.getLngLat()).add(marker.getOffset())); // işaretin göründüğü yer
        marker.setLngLat([p.place!.lon, p.place!.lat]); // yeni yer kabul edilirse işaret oradan yeniden çizilir
        arrange(m, markers.current);
        latest.current.onMove(p.id, { lat, lon: lng });
      });
      markers.current.push(placed);
    });
    arrange(m, markers.current);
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
    const m = map.current;
    fitted.current = null;
    if (!m || !points.length) return;
    m.resize(); // telefonda ilk yer eklenince harita büyür; yeni boya göre sığdır
    fitted.current = { points, w: m.getContainer().clientWidth, h: m.getContainer().clientHeight };
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    m.fitBounds(boundsOf(points), { ...FIT, duration: calm ? 0 : 700 });
  }, [frameKey]);

  // Yer seçilirken şehir görünsün; harita önceki kişinin semtine yakınlaşmış olabilir.
  useEffect(() => {
    const m = map.current;
    const { center, zoom } = CITIES[city];
    if (!picking || !m || m.getZoom() <= zoom + 1) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    m.resize();
    m.easeTo({ center, zoom, duration: calm ? 0 : 500 });
  }, [picking, city]);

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
          properties: { color: shade(p.color), road: !!road, shift: road ? (order++ - (count - 1) / 2) * 4 : 0 },
          geometry: { type: "LineString" as const, coordinates: road ?? [[p.place.lon, p.place.lat], [area.lon, area.lat]] },
        },
      ];
    }),
  });
}
