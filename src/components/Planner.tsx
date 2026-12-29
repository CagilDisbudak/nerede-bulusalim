"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import places from "@/data/places.json";
import { type Kind, MAX_PEOPLE, MIN_PEOPLE, type Mode, type Point, type RankedArea } from "@/lib/types";
import { NoArea, Sources } from "./Notes";
import { COLORS, nameOf, type Person } from "./people";
import { fromPoint, fromSearch, locateMe, OUTSIDE } from "./place";
import { KindPicker, ModePicker } from "./Pickers";
import { PlaceSearch } from "./PlaceSearch";
import { Results } from "./Results";
import { Stage } from "./Stage";

type Answer = { key: string; areas: RankedArea[]; people: number[]; error?: string };

const blank = (id: number, color: string, mode: Mode = "car"): Person => ({ id, name: "", color, mode, place: null });
const EXAMPLE: [string, string, string, Mode][] = [
  ["Ayşe", "Kadıköy", "Kadıköy", "transit"],
  ["Mehmet", "Beylikdüzü", "Beylikdüzü", "car"],
  ["Can", "Şişli", "Şişli", "transit"],
];

export function Planner() {
  const [people, setPeople] = useState<Person[]>([blank(1, COLORS[0]), blank(2, COLORS[1])]);
  const [picking, setPicking] = useState<number | null>(null); // haritadan yeri seçilen kişi
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [selected, setSelected] = useState(0);
  const [kind, setKind] = useState<Kind>("all");
  const [retry, setRetry] = useState(0);
  const [note, setNote] = useState("");

  const located = people.filter((p) => p.place);
  const ready = located.length >= MIN_PEOPLE;
  const key = ready ? located.map((p) => `${p.id}:${p.place!.lat.toFixed(3)},${p.place!.lon.toFixed(3)},${p.mode}`).join(";") : "";
  const current = answer && answer.key === `${key}#${kind}#${retry}` ? answer : null;

  useEffect(() => {
    if (!key) return;
    const stop = new AbortController();
    const rows = key.split(";").map((row) => {
      const [id, at] = row.split(":");
      const [lat, lon, mode] = at.split(",");
      return { id: Number(id), lat: Number(lat), lon: Number(lon), mode };
    });
    const done = (part: Pick<Answer, "areas" | "error">) => {
      if (stop.signal.aborted) return;
      setAnswer({ key: `${key}#${kind}#${retry}`, people: rows.map((r) => r.id), ...part });
      setSelected(0);
    };
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/areas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind, people: rows.map(({ lat, lon, mode }) => ({ lat, lon, mode })) }), // isimler gönderilmez
          signal: stop.signal,
        });
        const body = await res.json();
        done(res.ok ? { areas: body.areas } : { areas: [], error: body.error });
      } catch {
        done({ areas: [], error: "Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene." });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [key, kind, retry]);

  const update = (id: number, change: Partial<Person>) =>
    setPeople((list) => list.map((p) => (p.id === id ? { ...p, ...change } : p)));

  const placeAt = (id: number, point: Point) => {
    const place = fromPoint(point);
    if (!place) {
      setNote(OUTSIDE);
      return;
    }
    setNote("");
    update(id, { place });
  };

  const locate = (id: number) => {
    setNote("");
    locateMe().then((point) => placeAt(id, point), (error: Error) => setNote(error.message));
  };

  const add = () => {
    const color = COLORS.find((c) => people.every((p) => p.color !== c))!;
    setPeople([...people, blank(Math.max(...people.map((p) => p.id)) + 1, color, people.at(-1)!.mode)]);
  };

  const example = () => {
    setNote("");
    setPicking(null);
    setPeople(
      EXAMPLE.map(([name, semt, district, mode], i) => {
        const p = places.find((x) => x.name === semt && x.district === district)!;
        return { id: i + 1, name, color: COLORS[i], mode, place: { lat: p.lat, lon: p.lon, label: semt } };
      }),
    );
  };

  const pickingIndex = people.findIndex((p) => p.id === picking);
  const areas = current?.areas ?? [];

  return (
    <main>
      <Stage
        people={people}
        areas={areas}
        selected={selected}
        pickingFor={pickingIndex >= 0 ? `${nameOf(people[pickingIndex], pickingIndex)} nereden geliyor?` : null}
        onCancel={() => setPicking(null)}
        onSelect={setSelected}
        onMove={placeAt}
        onPoint={(point) => {
          if (picking === null) return;
          placeAt(picking, point);
          setPicking(null);
        }}
      />

      <section className="panel" aria-label="Buluşma planı">
        <h1>Nerede buluşalım?</h1>
        <p className="lead">Herkesin geldiği yeri ekle, yolu en adil paylaştıran semti bulalım.</p>

        <ul className="people">
          {people.map((p, i) => (
            <li key={p.id}>
              <span className="dot" style={{ background: p.color }} />
              <input
                className="name"
                aria-label={`${i + 1}. kişinin adı`}
                placeholder={`${i + 1}. kişi`}
                maxLength={20}
                value={p.name}
                onChange={(e) => update(p.id, { name: e.target.value })}
              />
              <PlaceSearch
                question={`${nameOf(p, i)} nereden geliyor?`}
                label={p.place?.label ?? null}
                onPick={(x) => {
                  setNote("");
                  update(p.id, { place: fromSearch(x) });
                }}
                onLocate={() => locate(p.id)}
                onUseMap={() => {
                  setPicking(p.id);
                  window.scrollTo({ top: 0 }); // telefonda harita sayfanın başında
                }}
              />
              {people.length > MIN_PEOPLE && (
                <button
                  type="button"
                  className="remove"
                  aria-label={`${nameOf(p, i)} listeden çıksın`}
                  onClick={() => {
                    setPeople(people.filter((x) => x.id !== p.id));
                    if (picking === p.id) setPicking(null);
                  }}
                >
                  ×
                </button>
              )}
              {p.place && (
                <ModePicker question={`${nameOf(p, i)} nasıl geliyor?`} value={p.mode} onChange={(mode) => update(p.id, { mode })} />
              )}
            </li>
          ))}
        </ul>
        <div className="actions">
          {people.length < MAX_PEOPLE && (
            <button type="button" onClick={add}>
              Kişi ekle
            </button>
          )}
          {!located.length && (
            <button type="button" onClick={example}>
              Örnekle dene
            </button>
          )}
        </div>
        <p className="invite">
          Herkes kendi yerini girsin istersen <Link href="/b/yeni">grup linki oluştur</Link>.
        </p>
        {note && <p className="note" role="alert">{note}</p>}

        {ready && <KindPicker value={kind} onChange={setKind} />}

        <div aria-live="polite" aria-busy={ready && !current}>
          {ready && !current && <p className="status">Yol süreleri hesaplanıyor…</p>}
          {current?.error && (
            <p className="note">
              {current.error}{" "}
              <button type="button" onClick={() => setRetry((n) => n + 1)}>
                Tekrar dene
              </button>
            </p>
          )}
          {current && !current.error && !areas.length && (
            <NoArea />
          )}
          {areas.length > 0 && (
            <>
              <Results
                areas={areas}
                kind={kind}
                people={current!.people.map((id) => people.find((p) => p.id === id)!)}
                selected={selected}
                onSelect={setSelected}
              />
              <Sources modes={people.filter((p) => p.place).map((p) => p.mode)} />
            </>
          )}
        </div>
      </section>
    </main>
  );
}
