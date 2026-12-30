import examples from "@/data/examples.json";
import type { City } from "@/lib/cities";
import type { Mode, RankedArea, Road } from "@/lib/types";
import { COLORS, type Person } from "./people";
import type { Roads } from "./roads";
import { Bars, gapText } from "./Results";

type Example = {
  people: { name: string; semt: string; lat: number; lon: number; mode: Mode; road: Road | null }[];
  area: RankedArea;
  /** Haritadaki orta noktaya en yakın bölge; belirgin biçimde daha kötüyse yazılır. */
  middle: { name: string; district: string; minutes: number } | null;
};
/** scripts/build-example.mjs hesaplar; sayfa açılırken yol servisine istek gitmez. */
export const EXAMPLES = examples as unknown as Record<City, Example>;

const STORY: Record<City, string> = {
  istanbul: "Ayşe Kadıköy’den, Mehmet Beylikdüzü’nden, Can Şişli’den gelsin. En adil yer:",
  ankara: "Ayşe Keçiören’den, Mehmet Etimesgut’tan, Can Mamak’tan gelsin. En adil yer:",
  izmir: "Ayşe Karşıyaka’dan, Mehmet Buca’dan, Can Bornova’dan gelsin. En adil yer:",
};

const guests = (city: City): Person[] =>
  EXAMPLES[city].people.map((p, i) => ({ id: i + 1, name: p.name, color: COLORS[i], mode: p.mode, place: { lat: p.lat, lon: p.lon, label: p.semt, city } }));

/** Kimse girilmeden haritada görünen örnek. */
export const exampleOnMap = (city: City) => ({
  people: guests(city),
  areas: [EXAMPLES[city].area],
  roads: Object.fromEntries(EXAMPLES[city].people.flatMap((p, i) => (p.road ? [[i + 1, p.road]] : []))) as Roads,
});

/** İlk ekran: uygulamanın ne yaptığını gerçek bir sonuçla gösterir. */
export function Example({ city, onTry }: { city: City; onTry: () => void }) {
  const { area, middle } = EXAMPLES[city];
  return (
    <section className="example" aria-labelledby="ornek">
      <h2 id="ornek">Örneğin</h2>
      <p>{STORY[city]}</p>
      <p className="answer">
        <b>{area.name}</b>
        {area.name !== area.district && <span>{area.district}</span>}
        <span className="gap">{gapText(area)}</span>
      </p>
      <Bars people={guests(city)} area={area} longest={Math.max(...area.seconds)} />
      {middle && (
        <p className="middle">
          Haritadaki orta noktaya en yakın yerde ({middle.name}, {middle.district}) buluşsalar en uzun yol <b>{middle.minutes} dk</b> olurdu.
        </p>
      )}
      <button type="button" onClick={onTry}>
        Örnekle dene
      </button>
    </section>
  );
}
