"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CITIES, type City } from "@/lib/cities";
import { type Kind, MAX_PEOPLE, MIN_PEOPLE, type Mode, type Point, type RankedArea } from "@/lib/types";
import { useCity } from "./city";
import { NoArea, Sources } from "./Notes";
import { Headline } from "./Headline";
import { COLORS, initialOf, nameOf, type Person } from "./people";
import { fromPoint, fromSearch, loadPlaces, locateMe, outside } from "./place";
import { KindPicker, ModePicker } from "./Pickers";
import { PlaceSearch } from "./PlaceSearch";
import { Results, Waiting } from "./Results";
import { Stage } from "./Stage";

type Answer = { key: string; areas: RankedArea[]; people: number[]; error?: string };

const blank = (id: number, color: string, mode: Mode = "car"): Person => ({ id, name: "", color, mode, place: null });
const EXAMPLE_NAMES = ["Ayşe", "Mehmet", "Can"];
const EXAMPLE: Record<City, [string, Mode][]> = {
  istanbul: [["Kadıköy", "transit"], ["Beylikdüzü", "car"], ["Şişli", "transit"]],
  ankara: [["Keçiören", "car"], ["Etimesgut", "car"], ["Mamak", "car"]],
  izmir: [["Karşıyaka", "transit"], ["Buca", "car"], ["Bornova", "transit"]],
};

export function Planner() {
  const [city, setCity] = useCity();
  const [list, setPeople] = useState<Person[]>([blank(1, COLORS[0]), blank(2, COLORS[1])]);
  const [picking, setPicking] = useState<number | null>(null); // haritadan yeri seçilen kişi
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [selected, setSelected] = useState(0);
  const [kind, setKind] = useState<Kind>("all");
  const [retry, setRetry] = useState(0);
  const [note, setNote] = useState("");

  // Başka şehirde seçilen yerler saklı kalır, o şehre dönülünce yine görünür.
  const people = list.map((p): Person => ({
    ...p,
    place: p.place?.city === city ? p.place : null,
    mode: CITIES[city].transit ? p.mode : "car",
  }));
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

  const placeAt = async (id: number, point: Point) => {
    const place = await fromPoint(city, point).catch(() => null);
    setNote(place ? "" : outside(city));
    if (place) update(id, { place });
  };

  const locate = (id: number) => {
    setNote("");
    locateMe().then((point) => placeAt(id, point), (error: Error) => setNote(error.message));
  };

  const add = () => {
    const color = COLORS.find((c) => people.every((p) => p.color !== c))!;
    setPeople([...list, blank(Math.max(...people.map((p) => p.id)) + 1, color, list.at(-1)!.mode)]);
  };

  const example = async () => {
    setNote("");
    setPicking(null);
    const places = await loadPlaces(city).catch(() => null);
    if (!places) return setNote("Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.");
    setPeople(
      EXAMPLE[city].map(([semt, mode], i) => {
        const p = places.find((x) => x.name === semt && x.district === semt)!;
        return { id: i + 1, name: EXAMPLE_NAMES[i], color: COLORS[i], mode, place: fromSearch(city, p) };
      }),
    );
  };

  const pickingIndex = people.findIndex((p) => p.id === picking);
  const areas = current?.areas ?? [];

  return (
    <main>
      <Stage
        city={city}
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
        <Headline
          city={city}
          onCity={(next) => {
            setCity(next);
            setPicking(null);
            setNote("");
          }}
        >
          Herkesin yerini ekle, yolu en adil bölen semti gör.
        </Headline>

        <ul className="people">
          {people.map((p, i) => (
            <li key={p.id}>
              <span className="face" style={{ background: p.color }} aria-hidden="true">{initialOf(nameOf(p, i))}</span>
              <input
                className="name"
                aria-label={`${i + 1}. kişinin adı`}
                placeholder={`${i + 1}. kişi`}
                maxLength={20}
                value={p.name}
                onChange={(e) => update(p.id, { name: e.target.value })}
              />
              <div className="field">
                <PlaceSearch
                  city={city}
                  question={`${nameOf(p, i)} nereden geliyor?`}
                  label={p.place?.label ?? null}
                  onPick={(x) => {
                    setNote("");
                    update(p.id, { place: fromSearch(city, x) });
                  }}
                  onLocate={() => locate(p.id)}
                  onUseMap={() => {
                    setPicking(p.id);
                    window.scrollTo({ top: 0 }); // telefonda harita sayfanın başında
                  }}
                />
                {p.place && CITIES[city].transit && (
                  <ModePicker question={`${nameOf(p, i)} nasıl geliyor?`} value={p.mode} onChange={(mode) => update(p.id, { mode })} />
                )}
              </div>
              {people.length > MIN_PEOPLE && (
                <button
                  type="button"
                  className="remove"
                  aria-label={`${nameOf(p, i)} listeden çıksın`}
                  onClick={() => {
                    setPeople(list.filter((x) => x.id !== p.id));
                    if (picking === p.id) setPicking(null);
                  }}
                >
                  ×
                </button>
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
          {located.length > 0 && <Link href="/b/yeni">Grup linki oluştur</Link>}
        </div>
        {!located.length && (
          <p className="invite">
            Herkes kendi yerini girsin istersen <Link href="/b/yeni">grup linki oluştur</Link>.
          </p>
        )}
        {note && <p className="note" role="alert">{note}</p>}

        {ready && <KindPicker value={kind} onChange={setKind} />}

        <div aria-live="polite" aria-busy={ready && !current}>
          {ready && !current && <Waiting people={located} />}
          {current?.error && (
            <p className="note">
              {current.error}{" "}
              <button type="button" onClick={() => setRetry((n) => n + 1)}>
                Tekrar dene
              </button>
            </p>
          )}
          {current && !current.error && !areas.length && (
            <NoArea city={city} kind={kind} />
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
              <Sources city={city} modes={people.filter((p) => p.place).map((p) => p.mode)} />
            </>
          )}
        </div>
      </section>
    </main>
  );
}
