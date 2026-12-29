"use client";

import { useEffect, useId, useState } from "react";
import { CITIES, type City } from "@/lib/cities";
import { searchPlaces } from "@/lib/search";
import type { Place } from "@/lib/types";
import { fromSearch, fromStop, loadPlaces, loadStops, type Spot } from "./place";

type Props = {
  city: City;
  question: string;
  label: string | null;
  onPick: (spot: Spot) => void;
  onLocate: () => void;
  onUseMap: () => void;
};

export function PlaceSearch({ city, question, label, onPick, onLocate, onUseMap }: Props) {
  const id = useId();
  const [query, setQuery] = useState<string | null>(null); // null: yazılmıyor, seçili yer görünür
  const [active, setActive] = useState(0);
  const [loaded, setLoaded] = useState<{ city: City; places: Place[] } | null>(null);
  useEffect(() => {
    let current = true;
    loadPlaces(city).then((places) => current && setLoaded({ city, places }), () => {});
    return () => void (current = false);
  }, [city]);
  const [stops, setStops] = useState<{ city: City; list: Place[] } | null>(null);
  const places = loaded?.city === city ? loaded.places : null;
  const open = query !== null;
  const matches = open && places ? searchPlaces(query, stops?.city === city ? [...places, ...stops.list] : places) : [];
  const options = open
    ? [
        ...matches.map((p) => ({ key: `${p.name}|${p.district}|${p.stop}`, title: p.name, note: p.stop ? `${p.stop}, ${p.district}` : p.district, run: () => onPick(p.stop ? fromStop(city, p, places!) : fromSearch(city, p)) })),
        ...(query.trim() === ""
          ? [
              { key: "gps", title: "Konumumu kullan", note: "", run: onLocate },
              { key: "map", title: "Haritadan seç", note: "", run: onUseMap },
            ]
          : []),
      ]
    : [];

  const choose = (i: number) => {
    options[i]?.run();
    setQuery(null);
  };

  return (
    <div className="search">
      <input
        role="combobox"
        aria-label={question}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={options[active] ? `${id}-${active}` : undefined}
        autoComplete="off"
        placeholder={CITIES[city].transit ? "Semt ya da durak" : "Semt ya da mahalle"}
        value={query ?? label ?? ""}
        onFocus={() => {
          setQuery("");
          setActive(0);
          loadStops(city).then((list) => setStops({ city, list }), () => {}); // inmezse semtlerle devam edilir
        }}
        onBlur={() => setQuery(null)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const n = options.length;
            if (n) setActive((active + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
          } else if (e.key === "Enter" && options.length) {
            e.preventDefault();
            choose(active);
            e.currentTarget.blur();
          } else if (e.key === "Escape") e.currentTarget.blur();
        }}
      />
      {open && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label="Yer önerileri"
          // Dokununca kutu odağını yitirmesin, yoksa liste seçimden önce kapanır. Safari'de pointerdown'ı durdurmak yetmez.
          onMouseDown={(e) => e.preventDefault()}
        >
          {options.map((o, i) => (
            <li
              key={o.key}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerEnter={() => setActive(i)}
              onClick={(e) => {
                choose(i);
                (e.currentTarget.closest(".search")?.querySelector("input") as HTMLInputElement | null)?.blur();
              }}
            >
              {o.title} {o.note && <span>{o.note}</span>}
            </li>
          ))}
          {!options.length && <li className="none">{places ? "Bulunamadı. Yakındaki bir semti dene." : "Semtler yükleniyor…"}</li>}
        </ul>
      )}
    </div>
  );
}
