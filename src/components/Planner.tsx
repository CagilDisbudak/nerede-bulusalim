"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CITIES, type City } from "@/lib/cities";
import { areaKey, titleOf } from "@/lib/rank";
import { pack } from "@/lib/share";
import { type Day, type Kind, MAX_PEOPLE, MIN_PEOPLE, type Mode, type Point, type RankedArea } from "@/lib/types";
import { askAreas, type Found } from "./ask";
import { useCity } from "./city";
import { blank, type Row, START, useRows } from "./list";
import { NoArea, Sources } from "./Notes";
import { Headline } from "./Headline";
import { COLORS, initialOf, nameOf } from "./people";
import { fromPoint, fromSearch, loadPlaces, locateMe, outside, type Spot } from "./place";
import { DayPicker, KindPicker, ModePicker } from "./Pickers";
import { PlaceSearch } from "./PlaceSearch";
import { Results, Waiting } from "./Results";
import { ShareLinks } from "./ShareLinks";
import { Stage } from "./Stage";

type Answer = Found & { key: string; people: number[] };

const EXAMPLE_NAMES = ["Ayşe", "Mehmet", "Can"];
const EXAMPLE: Record<City, [string, Mode][]> = {
  istanbul: [["Kadıköy", "transit"], ["Beylikdüzü", "car"], ["Şişli", "transit"]],
  ankara: [["Keçiören", "car"], ["Etimesgut", "car"], ["Mamak", "car"]],
  izmir: [["Karşıyaka", "transit"], ["Buca", "car"], ["Bornova", "transit"]],
};

export function Planner() {
  const [city, setCity] = useCity();
  const [list, setPeople] = useRows();
  const [picking, setPicking] = useState<number | null>(null); // haritadan yeri seçilen kişi
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [selected, setSelected] = useState(0);
  const [kind, setKind] = useState<Kind>("all");
  const [day, setDay] = useState<Day>("weekday");
  const [retry, setRetry] = useState(0);
  const [note, setNote] = useState("");

  const people = list.map(({ places, mode, ...p }) => ({ ...p, place: places[city] ?? null, mode: CITIES[city].transit ? mode : ("car" as const) }));
  const located = people.filter((p) => p.place);
  const ready = located.length >= MIN_PEOPLE;
  const key = ready ? located.map((p) => `${p.id}:${p.place!.lat.toFixed(3)},${p.place!.lon.toFixed(3)},${p.mode}`).join(";") : "";
  const transit = located.some((p) => p.mode === "transit");
  const asked = `${key}#${kind}#${transit && day}#${retry}`; // herkes araçlaysa gün sonucu değiştirmez
  const current = answer && answer.key === asked ? answer : null;

  useEffect(() => {
    if (!key) return;
    const stop = new AbortController();
    const rows = key.split(";").map((row) => {
      const [id, at] = row.split(":");
      const [lat, lon, mode] = at.split(",");
      return { id: Number(id), lat: Number(lat), lon: Number(lon), mode: mode as Mode };
    });
    const done = (part: Found) => {
      if (stop.signal.aborted) return;
      setAnswer({ key: asked, people: rows.map((r) => r.id), ...part });
      setSelected(0);
    };
    const timer = setTimeout(() => void askAreas(rows, kind, day, stop.signal).then(done), 350);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [key, kind, day, asked]);

  const update = (id: number, change: Partial<Row>) =>
    setPeople((list) => list.map((p) => (p.id === id ? { ...p, ...change } : p)));
  const settle = (id: number, place: Spot) =>
    setPeople((list) => list.map((p) => (p.id === id ? { ...p, places: { ...p.places, [place.city]: place } } : p)));

  const placeAt = async (id: number, point: Point) => {
    const place = await fromPoint(city, point).catch(() => null);
    setNote(place ? "" : outside(city));
    if (place) settle(id, place);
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
    // Kişinin yazdığı adlar ve öbür şehirlerdeki yerler kalır.
    setPeople((rows) =>
      EXAMPLE[city].map(([semt, mode], i) => {
        const p = places.find((x) => x.name === semt && x.district === semt)!;
        const row = rows[i] ?? blank(i + 1, COLORS[i]);
        return { ...row, id: i + 1, color: COLORS[i], name: row.name || EXAMPLE_NAMES[i], mode, places: { ...row.places, [city]: fromSearch(city, p) } };
      }).concat(rows.slice(3).map((row, i) => ({ ...row, color: COLORS[i + 3] }))),
    );
  };

  /** Linke tam nokta değil semt merkezi yazılır. */
  const linkTo = (area: RankedArea) => {
    const guests = people.flatMap((p) => (p.place ? [{ ...p.place.semt, name: p.name.trim(), mode: p.mode }] : []));
    return `${window.location.origin}/oneri#${pack({ city, kind, day, area: areaKey(area), people: guests })}`;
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
                    settle(p.id, x);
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
          {located.length > 0 && (
            <>
              <Link href="/b/yeni">Grup linki oluştur</Link>
              <button
                type="button"
                className="clear"
                onClick={() => {
                  setPeople(START);
                  setPicking(null);
                  setNote("");
                }}
              >
                Temizle
              </button>
            </>
          )}
        </div>
        {!located.length && (
          <p className="invite">
            Herkes kendi yerini girsin istersen <Link href="/b/yeni">grup linki oluştur</Link>.
          </p>
        )}
        {note && <p className="note" role="alert">{note}</p>}

        {ready && <KindPicker value={kind} onChange={setKind} />}
        {ready && transit && <DayPicker value={day} onChange={setDay} />}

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
                share={(area) => (
                  <>
                    <ShareLinks soft text={`Burada buluşalım mı? ${titleOf(area, areas)}:`} link={linkTo(area)} />
                    <p className="fine plain">Linki açanlar adları ve semtleri görür, tam konumu görmez.</p>
                  </>
                )}
              />
              <Sources city={city} modes={people.filter((p) => p.place).map((p) => p.mode)} day={day} />
            </>
          )}
        </div>
      </section>
    </main>
  );
}
