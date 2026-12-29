"use client";

import { useId, useState } from "react";
import places from "@/data/places.json";
import { searchPlaces } from "@/lib/search";
import type { Place } from "@/lib/types";

type Props = {
  question: string;
  label: string | null;
  onPick: (place: Place) => void;
  onLocate: () => void;
  onUseMap: () => void;
};

export function PlaceSearch({ question, label, onPick, onLocate, onUseMap }: Props) {
  const id = useId();
  const [query, setQuery] = useState<string | null>(null); // null: yazılmıyor, seçili yer görünür
  const [active, setActive] = useState(0);
  const open = query !== null;
  const matches = open ? searchPlaces(query, places) : [];
  const options = open
    ? [
        ...matches.map((p) => ({ key: `${p.name}|${p.district}`, title: p.name, note: p.district, run: () => onPick(p) })),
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
        placeholder="Semt veya mahalle"
        value={query ?? label ?? ""}
        onFocus={() => {
          setQuery("");
          setActive(0);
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
        <ul id={`${id}-list`} role="listbox" aria-label="Yer önerileri">
          {options.map((o, i) => (
            <li
              key={o.key}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => e.preventDefault() /* odak kaybolmadan seçilsin */}
              onPointerEnter={() => setActive(i)}
              onClick={(e) => {
                choose(i);
                (e.currentTarget.closest(".search")?.querySelector("input") as HTMLInputElement | null)?.blur();
              }}
            >
              {o.title} {o.note && <span>{o.note}</span>}
            </li>
          ))}
          {!options.length && <li className="none">Bulunamadı. Yakındaki bir semti dene.</li>}
        </ul>
      )}
    </div>
  );
}
