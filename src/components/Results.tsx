import type { ReactNode } from "react";
import { areaKey, countOf } from "@/lib/rank";
import type { Kind, RankedArea, Ride, VenueKind } from "@/lib/types";
import { lineStyle } from "./lines";
import { nameOf, type Person } from "./people";
import { KIND_LABELS } from "./Pickers";

type Votes = {
  /** Kişi sırasıyla her oyun semti. */
  of: (string | null)[];
  /** Kendi oyum; katılmamış kişi için undefined, düğme gösterilmez. */
  mine: string | null | undefined;
  busy: boolean;
  cast: (area: string | null) => void;
};
type Props = {
  areas: RankedArea[];
  people: Person[];
  kind: Kind;
  selected: number;
  onSelect: (i: number) => void;
  votes?: Votes;
  /** Açık önerinin altında paylaşma düğmeleri. */
  share?: (area: RankedArea) => ReactNode;
};

const KIND_TEXT: Record<Kind, string> = { all: "kafe ve restoran", cafe: "kafe", restaurant: "restoran", bar: "bar", park: "park", cinema: "sinema" };

const minutes = (s: number) => Math.max(1, Math.round(s / 60));

/** Her hat kendi renginde bir tabela, yanında inilecek durak. */
const Rides = ({ rides }: { rides: Ride[] }) => (
  <span className="rides">
    {rides.length === 0 && "Yürüyerek"}
    {rides.map(({ line, to }, i) => (
      <span key={i}>
        <b className="line" style={lineStyle(line)}>{line}</b> ile {to}
        {i < rides.length - 1 && ", "}
      </span>
    ))}
  </span>
);

/** Kişi başına bir çubuk: ne kadar sürüyor, hangi yolla, yaklaşık kaç lira. longest: çubukların ölçeği. */
export const Bars = ({ people, area, longest }: { people: Person[]; area: RankedArea; longest: number }) => (
  <ul className="bars">
    {people.map((p, k) => (
      <li key={p.id}>
        <span className="who">{nameOf(p, k)}</span>
        <span className="track">
          <span style={{ width: `${(area.seconds[k] / longest) * 100}%`, background: p.color }} />
        </span>
        <span className="min">
          {minutes(area.seconds[k])}
          <small> dk</small>
        </span>
        <span className="how">
          {area.costs[k] > 0 && (
            <span className="cost">
              <span aria-hidden="true">≈</span>
              <span className="hidden">yaklaşık</span> {area.costs[k]} TL
            </span>
          )}
          {area.rides[k] ? <Rides rides={area.rides[k]} /> : <>{area.km[k] || "1’den az"} km{area.tolls[k] && ", köprü/tünel hariç"}</>}
        </span>
      </li>
    ))}
  </ul>
);
export const gapText = (a: RankedArea) => {
  const gap = minutes(Math.max(...a.seconds)) - minutes(Math.min(...a.seconds));
  return gap === 0 ? "Herkese eşit yol" : `${gap} dk fark`;
};

/** Süreler gelene dek kişilerin çubukları boş görünür; sayfa sonuç gelince yerinden oynamaz. */
export const Waiting = ({ people }: { people: Person[] }) => (
  <div className="waiting">
    <p className="status">Yol süreleri hesaplanıyor…</p>
    <ul className="bars" aria-hidden="true">
      {people.map((p, k) => (
        <li key={p.id}>
          <span className="who">{nameOf(p, k)}</span>
          <span className="track">
            <span style={{ width: `${88 - k * 9}%` }} />
          </span>
        </li>
      ))}
    </ul>
  </div>
);

export function Results({ areas, people, kind, selected, onSelect, votes, share }: Props) {
  // Herkes toplu taşımayla geliyorsa yol tarifi de öyle açılır; karışıksa seçim haritada yapılır.
  const by = people.every((p) => p.mode === "transit") ? "&travelmode=transit" : "";
  const directions = (lat: number, lon: number) =>
    `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}${by}`;
  const longest = Math.max(...areas.flatMap((a) => a.seconds)); // üç kart aynı ölçeği kullanır
  return (
    <ol className="results">
      {areas.map((a, i) => {
        const on = i === selected;
        const id = areaKey(a);
        const voters = people.filter((_, k) => votes?.of[k] === id);
        const mine = votes?.mine === id;
        const kinds: VenueKind[] = kind === "all" ? ["cafe", "restaurant"] : [kind];
        const groups = kinds.map((k) => [k, a.venues.filter((v) => v.kind === k).slice(0, 6 / kinds.length + 1)] as const).filter(([, list]) => list.length);
        const shown = groups.reduce((sum, [, list]) => sum + list.length, 0);
        const total = countOf(a, kind);
        return (
          <li key={`${a.name}|${a.district}`} className={on ? "on" : undefined}>
            <button type="button" className="pick" aria-expanded={on} onClick={() => onSelect(i)}>
              <span className="number">{i + 1}</span>
              <span className="area-name">{a.name}</span>
              {a.name !== a.district && <span className="district">{a.district}</span>}
              <span className="gap">{gapText(a)}</span>
              {!on && (
                <span className="brief">
                  {people.map((p, k) => (
                    <span key={p.id}>
                      <i style={{ background: p.color }} />
                      <span className="hidden">{nameOf(p, k)}</span> {minutes(a.seconds[k])}
                      <small> dk</small>
                    </span>
                  ))}
                </span>
              )}
            </button>
            {on && <Bars people={people} area={a} longest={longest} />}
            {votes && (votes.mine !== undefined || voters.length > 0) && (
              <div className="vote">
                {votes.mine !== undefined && (
                  <button type="button" aria-pressed={mine} disabled={votes.busy} onClick={() => votes.cast(mine ? null : id)}>
                    {mine ? "Oyun burada" : "Buraya oy ver"}
                  </button>
                )}
                {voters.length > 0 && (
                  <span>
                    {voters.length} oy: {voters.map((p) => p.name).join(", ")}
                  </span>
                )}
              </div>
            )}
            {on && (
              <div className="venues">
                <p>
                  Çevrede {total} {KIND_TEXT[kind]} var{total > shown ? ". En yakınları:" : ":"}
                </p>
                <dl>
                  {groups.map(([k, list]) => (
                    <div key={k}>
                      <dt>{KIND_LABELS[k]}</dt>
                      <dd>
                        {list.map((v) => (
                          <a key={`${v.name}${v.lat}`} href={directions(v.lat, v.lon)} target="_blank" rel="noreferrer">
                            {v.name}
                          </a>
                        ))}
                      </dd>
                    </div>
                  ))}
                </dl>
                <a className="go" href={directions(a.lat, a.lon)} target="_blank" rel="noreferrer">
                  {a.name} için yol tarifi al
                </a>
                {share?.(a)}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
