"use client";

import { useState } from "react";
import { MAX_TIMES, type Meeting } from "@/lib/types";
import { dayOf, hourOf, turkeyNow } from "@/lib/when";

type Props = {
  times: Meeting["times"];
  people: Meeting["people"];
  /** Kendi sıram; katılmamış kişi yalnızca listeyi görür. */
  mine: number | undefined;
  busy: boolean;
  /** Kaydedilirse true döner. */
  onFit: (at: string, fits: boolean) => Promise<boolean>;
};

export function Times({ times, people, mine, busy, onFit }: Props) {
  const [draft, setDraft] = useState("");
  const names = (slots: number[]) => people.filter((p) => slots.includes(p.slot)).map((p) => p.name).join(", ");

  return (
    <section className="when">
      <h2>Ne zaman?</h2>
      {times.length > 0 && (
        <ul>
          {times.map(({ at, slots, over }) => {
            const fits = mine !== undefined && slots.includes(mine);
            const everyone = people.length > 1 && slots.length === people.length;
            return (
              <li key={at}>
                <span>
                  <span className="at">
                    {dayOf(at)} <b>{hourOf(at)}</b>
                  </span>
                  <span className={everyone ? "fits all" : "fits"}>{everyone ? "Herkese uyuyor" : `Uyanlar: ${names(slots)}`}</span>
                </span>
                {over ? (
                  <span className="fits">Zamanı geçti</span>
                ) : (
                  mine !== undefined && (
                    <button type="button" aria-pressed={fits} disabled={busy} onClick={() => void onFit(at, !fits)}>
                      {fits ? "Uyuyor" : "Bana uyar"}
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mine !== undefined && times.length < MAX_TIMES && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (draft && (await onFit(new Date(`${draft}:00+03:00`).toISOString(), true))) setDraft("");
          }}
        >
          <input
            type="datetime-local"
            data-empty={!draft || undefined}
            aria-label="Önereceğin gün ve saat"
            required
            value={draft}
            onFocus={(e) => (e.currentTarget.min = turkeyNow())}
            onChange={(e) => setDraft(e.target.value.slice(0, 16))}
          />
          <button type="submit" disabled={busy || !draft}>
            Bu zamanı öner
          </button>
        </form>
      )}
    </section>
  );
}
