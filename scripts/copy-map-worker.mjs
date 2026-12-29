// MapLibre'nin çalışan (worker) dosyası ayrı bir adresten yüklenmeli; kurulumdan sonra public altına kopyalanır.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/maplibre", { recursive: true });
for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"])
  cpSync(`node_modules/maplibre-gl/dist/${file}`, `public/maplibre/${file}`);
