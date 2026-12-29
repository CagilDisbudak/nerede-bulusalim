import type { Map, StyleSpecification } from "maplibre-gl";

type Property = "background-color" | "fill-color" | "fill-outline-color" | "line-color" | "text-color" | "text-halo-color" | "icon-opacity" | "text-opacity";

const TOWNS = ["label_other", "label_village", "label_town", "label_state", "label_city", "label_city_capital"];
const SEAS = ["waterway_line_label", "water_name_point_label", "water_name_line_label"];
const STREET_NAMES = ["highway-name-path", "highway-name-minor", "highway-name-major", "airport"];
const SHIELDS = ["highway-shield-non-us", "highway-shield-us-interstate", "road_shield_us"];

// Hazır harita soluk gridir; uygulamanın açık ve koyu renklerine çekilir. Tema değişince geri dönülebilsin diye her satırda ikisi de vardır.
const PAINT: [property: Property, light: string | number, dark: string | number, layers: string[]][] = [
  ["background-color", "#f8f5fa", "#231a2b", ["background"]],
  ["fill-color", "#b9d9e8", "#12303f", ["water"]],
  ["line-color", "#b9d9e8", "#12303f", ["waterway"]],
  ["fill-color", "#d9ead6", "#20352a", ["park", "landcover_wood"]],
  ["fill-color", "#f2edf5", "#2a2033", ["landuse_residential", "building"]],
  ["fill-outline-color", "#dbd9da", "#35293f", ["building"]],
  ["fill-color", "#f8f5fa", "#231a2b", ["road_area_pier", "aeroway-area"]],
  ["line-color", "#f8f5fa", "#231a2b", ["road_pier"]],
  ["line-color", "#e9e2ee", "#372b42", ["highway_minor", "highway_path", "highway_major_subtle", "highway_motorway_subtle", "aeroway-taxiway", "aeroway-runway-casing"]],
  ["line-color", "#d9cde1", "#3b2e47", ["highway_major_casing", "highway_motorway_casing", "highway_motorway_bridge_casing", "tunnel_motorway_casing"]],
  ["line-color", "#ffffff", "#54435f", ["highway_major_inner", "highway_motorway_inner", "highway_motorway_bridge_inner", "aeroway-runway"]],
  ["line-color", "#f2edf5", "#463751", ["tunnel_motorway_inner"]],
  ["line-color", "#dddddd", "#43364e", ["railway", "railway_transit", "railway_service"]],
  ["line-color", "#fafafa", "#2a2033", ["railway_dashline", "railway_transit_dashline", "railway_service_dashline"]],
  ["line-color", "#cdbcd8", "#5d4b6b", ["boundary_2", "boundary_3"]],
  ["text-color", "#4a3a57", "#d9cce3", TOWNS],
  ["text-halo-color", "#ffffff", "#1a1220", [...TOWNS, ...STREET_NAMES]],
  ["text-color", "#666666", "#a596b1", STREET_NAMES],
  ["text-color", "#2f6d8c", "#84bcd6", SEAS],
  ["text-halo-color", "rgba(255,255,255,0.7)", "rgba(18,48,63,0.7)", SEAS],
  ["icon-opacity", 1, 0.5, SHIELDS],
  ["text-opacity", 1, 0.8, SHIELDS],
];

/** Harita ilk çizilmeden boyanır; yoksa koyu temada bir an açık renk parlar. */
export function dyeStyle(style: StyleSpecification, dark: boolean): StyleSpecification {
  const colors: Record<string, Record<string, string | number>> = {};
  for (const [property, light, night, layers] of PAINT) for (const id of layers) (colors[id] ??= {})[property] = dark ? night : light;
  const layers = style.layers.map((layer) => (colors[layer.id] ? { ...layer, paint: { ...layer.paint, ...colors[layer.id] } } : layer));
  return { ...style, layers: layers as StyleSpecification["layers"] };
}

/** Açık duran haritayı yeni temaya geçirir. */
export function paintMap(map: Map, dark: boolean) {
  for (const [property, light, night, layers] of PAINT)
    for (const id of layers) if (map.getLayer(id)) map.setPaintProperty(id, property, dark ? night : light);
}
