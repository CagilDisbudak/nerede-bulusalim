"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { nearest } from "@/lib/geo";
import { unpack } from "@/lib/share";
import { askAreas, type Found } from "./ask";
import { Headline } from "./Headline";
import { Sources } from "./Notes";
import { COLORS, initialOf, nameOf, type Person } from "./people";
import { MODE_LABELS, ModeIcon } from "./Pickers";
import { fromSearch, loadPlaces } from "./place";
import { Results, Waiting } from "./Results";
import { Stage } from "./Stage";

const subscribe = (f: () => void) => {
  window.addEventListener("hashchange", f);
  return () => window.removeEventListener("hashchange", f);
};
const nothing = () => {};

/** Linkle gönderilen tek öneri. Her şey linkin içindedir; süreler açılınca yeniden hesaplanır. */
export function Shared() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => null);
  const shared = useMemo(() => (hash === null ? null : unpack(hash)), [hash]);
  const [people, setPeople] = useState<{ hash: string; list: Person[] } | null>(null);
  const [found, setFound] = useState<(Found & { key: string }) | null>(null);
  const [retry, setRetry] = useState(0);
  const key = `${hash}#${retry}`;

  useEffect(() => {
    if (!shared || hash === null) return;
    const stop = new AbortController();
    askAreas(shared.people, shared.kind, shared.day, stop.signal, shared.area).then((next) => {
      if (!stop.signal.aborted) setFound({ ...next, key });
    });
    loadPlaces(shared.city).then((places) => {
      if (stop.signal.aborted) return;
      const list = shared.people.map((p, i) => ({ id: i + 1, name: p.name, color: COLORS[i], mode: p.mode, place: { ...fromSearch(shared.city, nearest(p, places)), lat: p.lat, lon: p.lon } }));
      setPeople({ hash, list });
    }, nothing);
    return () => stop.abort();
  }, [shared, hash, key]);

  if (hash === null) return <main />;
  if (!shared)
    return (
      <main className="lost">
        <h1>Bu link eksik görünüyor</h1>
        <p className="lead">Kopyalanırken yarım kalmış olabilir. Gönderenden yeniden iste.</p>
        <Link className="go" href="/">
          Kendin bir yer bul
        </Link>
      </main>
    );

  const list = people?.hash === hash ? people.list : [];
  const answer = found?.key === key ? found : null;
  const areas = answer && list.length ? answer.areas : [];

  return (
    <main>
      <Stage city={shared.city} people={list} areas={areas} selected={0} movable={0} pickingFor={null} onCancel={nothing} onSelect={nothing} onMove={nothing} onPoint={nothing} />
      <section className="panel" aria-label="Gönderilen öneri">
        <Headline home city={shared.city}>Sana bir buluşma yeri önerildi. Herkesin yolu ne kadar sürüyor, aşağıda.</Headline>
        <ul className="people">
          {list.map((p, i) => (
            <li key={p.id}>
              <span className="face" style={{ background: p.color }} aria-hidden="true">{initialOf(nameOf(p, i))}</span>
              <span className="name">{nameOf(p, i)}</span>
              <span className="from">
                <span>{p.place!.label}</span>
                <span title={MODE_LABELS[p.mode]}>
                  <ModeIcon mode={p.mode} />
                  <span className="hidden">{MODE_LABELS[p.mode]}</span>
                </span>
              </span>
            </li>
          ))}
        </ul>
        <div aria-live="polite" aria-busy={!answer}>
          {!answer && list.length > 0 && <Waiting people={list} />}
          {answer?.error && (
            <p className="note">
              {answer.error}{" "}
              <button type="button" onClick={() => setRetry((n) => n + 1)}>
                Tekrar dene
              </button>
            </p>
          )}
          {answer && !answer.error && !answer.areas.length && <p className="note">Bu öneri artık bulunamıyor. Semt listesi yenilenmiş olabilir.</p>}
          {areas.length > 0 && (
            <>
              <Results areas={areas} kind={shared.kind} people={list} selected={0} onSelect={nothing} />
              <div className="actions">
                <Link href="/">Başka bir yer bul</Link>
              </div>
              <Sources city={shared.city} modes={list.map((p) => p.mode)} day={shared.day} />
            </>
          )}
        </div>
      </section>
    </main>
  );
}
