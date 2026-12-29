import { areaKey, countOf } from "@/lib/rank";
import type { Kind, RankedArea, Ride } from "@/lib/types";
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
};

const KIND_TEXT: Record<Kind, string> = { all: "kafe ve restoran", cafe: "kafe", restaurant: "restoran", bar: "bar", park: "park", cinema: "sinema" };

const minutes = (s: number) => Math.max(1, Math.round(s / 60));

/** "Marmaray ile Yenikapı, M2 ile Taksim" */
const Rides = ({ rides }: { rides: Ride[] }) => (
  <span className="rides">
    {rides.length === 0 && "Yürüyerek"}
    {rides.map(({ line, to }, i) => (
      <span key={i}>
        {i > 0 && ", "}
        <b>{line}</b> ile {to}
      </span>
    ))}
  </span>
);

export function Results({ areas, people, kind, selected, onSelect, votes }: Props) {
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
        const shown = a.venues.filter((v) => (kind === "all" ? v.kind === "cafe" || v.kind === "restaurant" : v.kind === kind)).slice(0, 6);
        const total = countOf(a, kind);
        const gap = minutes(Math.max(...a.seconds)) - minutes(Math.min(...a.seconds));
        return (
          <li key={`${a.name}|${a.district}`} className={on ? "on" : undefined}>
            <button type="button" className="pick" aria-expanded={on} onClick={() => onSelect(i)}>
              <span className="area-name">{a.name}</span>
              {a.name !== a.district && <span className="district">{a.district}</span>}
              <span className="gap">{gap === 0 ? "Herkese eşit yol" : `Aradaki fark ${gap} dk`}</span>
            </button>
            <ul className="bars">
              {people.map((p, k) => (
                <li key={p.id}>
                  <span className="who">{nameOf(p, k)}</span>
                  <span className="track">
                    <span style={{ width: `${(a.seconds[k] / longest) * 100}%`, background: p.color }} />
                  </span>
                  <span className="min">
                    {minutes(a.seconds[k])}
                    <small> dk</small>
                  </span>
                  {on && a.rides[k] && <Rides rides={a.rides[k]} />}
                </li>
              ))}
            </ul>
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
                  Yürüme mesafesinde {total} {KIND_TEXT[kind]} var{total > shown.length ? ". Merkeze en yakınları:" : ":"}
                </p>
                <ul>
                  {shown.map((v) => (
                    <li key={`${v.name}${v.lat}`}>
                      <a href={directions(v.lat, v.lon)} target="_blank" rel="noreferrer">
                        {v.name}
                      </a>
                      {kind === "all" && <span>{KIND_LABELS[v.kind]}</span>}
                    </li>
                  ))}
                </ul>
                <a className="go" href={directions(a.lat, a.lon)} target="_blank" rel="noreferrer">
                  {a.name} için yol tarifi al
                </a>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
