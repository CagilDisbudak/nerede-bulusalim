"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CITIES } from "@/lib/cities";
import { decide } from "@/lib/decision";
import type { Day, Meeting, Mode, Point } from "@/lib/types";
import { dayKind } from "@/lib/when";
import { useCity } from "./city";
import { Decided } from "./Decided";
import { NoArea, Sources } from "./Notes";
import { Headline } from "./Headline";
import { COLORS, initialOf, type Person } from "./people";
import { fromPoint, locateMe, outside, type Spot } from "./place";
import { DAY_LABELS, DayPicker, KindPicker, MODE_LABELS, ModeIcon, ModePicker } from "./Pickers";
import { PlaceSearch } from "./PlaceSearch";
import { Results } from "./Results";
import { ShareLinks } from "./ShareLinks";
import { Stage } from "./Stage";
import { Times } from "./Times";

const POLL_MS = 5000;
const NOBODY: Meeting["people"] = [];

// Kişinin bu buluşmadaki anahtarı yalnızca kendi tarayıcısında durur.
const listeners = new Set<() => void>();
const memory = new Map<string, string>(); // gizli sekmede depolama kapalıysa
const keyName = (id: string) => `bulusma:${id}`;
function readKey(id: string) {
  try {
    return localStorage.getItem(keyName(id)) ?? memory.get(id) ?? null;
  } catch {
    return memory.get(id) ?? null;
  }
}
function writeKey(id: string, key: string | null) {
  if (key) memory.set(id, key);
  else memory.delete(id);
  try {
    if (key) localStorage.setItem(keyName(id), key);
    else localStorage.removeItem(keyName(id));
  } catch {}
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

async function call<T>(path: string, method: string, key: string | null, body?: unknown): Promise<T> {
  const res = await fetch(`/api/meetings${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(key && { Authorization: `Bearer ${key}` }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error("Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.");
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.error ?? "Bir sorun oldu. Tekrar dene."), { status: res.status });
  return data as T;
}

/** id yoksa yeni buluşma kurulur; varsa linki açan kişi katılır ya da buluşmayı izler. */
export function Group({ id }: { id: string | null }) {
  const router = useRouter();
  const key = useSyncExternalStore(subscribe, () => (id ? readKey(id) : null), () => null);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [gone, setGone] = useState(false);
  const [offline, setOffline] = useState("");
  const [name, setName] = useState<string | null>(null); // null: sunucudaki ad gösterilir
  const [picked, setSpot] = useState<Spot | null>(null);
  const [draftCity, setCity] = useCity();
  const [mode, setMode] = useState<Mode | null>(null); // null: sunucudaki seçim gösterilir
  const [picking, setPicking] = useState(false);
  const [chosen, setSelected] = useState<number | null>(null); // null: karar, yoksa ilk öneri açık durur
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const turn = useRef(0); // geç gelen eski yanıt yenisinin üstüne yazmasın

  const refresh = useCallback(async () => {
    if (!id) return;
    const mine = ++turn.current;
    try {
      const next = await call<Meeting>(`/${id}`, "GET", readKey(id));
      if (mine !== turn.current) return;
      setMeeting(next);
      setOffline("");
    } catch (error) {
      if (mine !== turn.current) return;
      if ((error as { status?: number }).status === 404) setGone(true);
      else setOffline((error as Error).message);
    }
  }, [id]);

  useEffect(() => {
    if (!id || gone) return;
    const tick = () => {
      if (!document.hidden) void refresh();
    };
    const first = setTimeout(refresh, 0); // arka plan sekmesinde de bir kez yüklensin
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [id, gone, key, refresh]);

  const city = meeting?.city ?? draftCity;
  const spot = picked?.city === city ? picked : null;
  const people = meeting?.people ?? NOBODY;
  const me = people.find((p) => p.slot === meeting?.me?.slot);
  const areas = meeting?.areas ?? [];
  const shownName = name ?? me?.name ?? "";
  const shownMode = CITIES[city].transit ? (mode ?? me?.mode ?? "car") : "car";
  const decision = meeting && decide(meeting);
  const selected = Math.min(chosen ?? Math.max(0, areas.findIndex((a) => a === decision?.area)), Math.max(0, areas.length - 1));
  const full = !me && people.length >= COLORS.length;

  // En çok kişiye uyan zaman başka bir güne denk geliyorsa süreleri o güne çevirmek önerilir.
  const lead = meeting?.times.filter((t) => !t.over).reduce<Meeting["times"][number] | null>((a, b) => (a && a.slots.length >= b.slots.length ? a : b), null);
  const leadDay = lead ? dayKind(lead.at) : null;

  /** İşi yapar, sonra buluşmayı yeniden okur. Başarılıysa true döner. */
  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setNote("");
    try {
      await work();
      await refresh();
      return true;
    } catch (error) {
      setNote((error as Error).message);
      if (me) {
        setSpot(null); // kaydedilemeyen seçim gösterilmesin
        setMode(null);
      }
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = (nextName: string, at: Point, by = shownMode) =>
    act(async () => {
      const entry = { name: nextName, lat: at.lat, lon: at.lon, mode: by };
      if (!id) {
        const made = await call<{ id: string; key: string }>("", "POST", null, entry);
        writeKey(made.id, made.key);
        router.push(`/b/${made.id}`);
        return;
      }
      const saved = await call<{ key: string }>(`/${id}/person`, "PUT", readKey(id), entry);
      if (saved.key !== readKey(id)) writeKey(id, saved.key);
      setName(null);
      setSpot(null);
      setMode(null);
    });

  const choose = (next: Spot | null) => {
    if (!next) return setNote(outside(city));
    setNote("");
    setSpot(next);
    if (me) void save(shownName.trim() || me.name, next);
  };

  const chooseAt = (p: Point) => fromPoint(city, p).catch(() => null).then(choose);

  const remove = (slot: number, question: string) => {
    if (!window.confirm(question)) return;
    void act(async () => {
      await call(`/${id}/person?slot=${slot}`, "DELETE", key);
      if (slot === me?.slot) writeKey(id!, null);
    });
  };

  const changeDay = (day: Day) => {
    setSelected(null);
    void act(() => call(`/${id}/day`, "PUT", key, { day }));
  };

  const submit = () => {
    if (!shownName.trim()) return setNote("Adını yaz, arkadaşların seni tanısın.");
    if (!spot) return setNote("Nereden geleceğini ekle.");
    void save(shownName, spot);
  };

  const pins: Person[] = people.map((p) => ({
    id: p.slot,
    name: p.name,
    color: COLORS[p.slot],
    mode: p === me ? shownMode : p.mode,
    place: p === me && spot ? spot : { city, lat: p.lat, lon: p.lon, label: p.label },
  }));
  const DRAFT = -1;
  if (!me && spot) pins.push({ id: DRAFT, name: shownName || "Sen", color: "#2a1b36", mode: shownMode, place: spot });

  const myInputs = (
    <>
      <input
        className="name"
        aria-label="Adın"
        placeholder="Adın"
        maxLength={20}
        value={shownName}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => {
          if (!me || name === null) return;
          if (name.trim() && name.trim() !== me.name) void save(name, me);
          else setName(null);
        }}
      />
      <div className="field">
        <PlaceSearch
          city={city}
          question="Nereden geliyorsun?"
          label={spot?.label ?? me?.label ?? null}
          onPick={choose}
          onLocate={() => locateMe().then(chooseAt, (e: Error) => setNote(e.message))}
          onUseMap={() => {
            setPicking(true);
            window.scrollTo({ top: 0 });
          }}
        />
        {(me || spot) && CITIES[city].transit && (
          <ModePicker
            question="Nasıl geliyorsun?"
            value={shownMode}
            disabled={busy}
            onChange={(next) => {
              setMode(next);
              if (me) void save(shownName.trim() || me.name, me, next);
            }}
          />
        )}
      </div>
    </>
  );

  if (gone)
    return (
      <main className="lost">
        <h1>Bu buluşma artık yok</h1>
        <p className="lead">Link hatalı olabilir ya da süresi dolmuştur.</p>
        <Link className="go" href="/b/yeni">
          Yeni buluşma kur
        </Link>
      </main>
    );

  return (
    <main>
      <Stage
        city={city}
        people={pins}
        areas={areas}
        selected={selected}
        movable={me ? me.slot : DRAFT}
        pickingFor={picking ? "Nereden geliyorsun?" : null}
        onCancel={() => setPicking(false)}
        onSelect={setSelected}
        onMove={(_, p) => void chooseAt(p)}
        onPoint={(p) => {
          if (!picking) return;
          setPicking(false);
          void chooseAt(p);
        }}
      />
      <section className="panel" aria-label="Grup buluşması">
        <Headline
          home
          city={id && !meeting ? null : city}
          disabled={busy}
          onCity={
            id
              ? undefined
              : (next) => {
                  setCity(next);
                  setPicking(false);
                  setNote("");
                }
          }
        >
          {!id
            ? "Kendi yerini ekle, linki gönder; herkes kendi yerini girsin."
            : me
              ? "Linki açan herkes yerini ekler, öneriler kendiliğinden yenilenir."
              : "Yerini ekle, yolu en adil bölen semti birlikte bulalım."}
        </Headline>

        {id && decision && <Decided id={id} decision={decision} />}

        {id && me && <ShareLinks text="Nerede buluşalım? Nereden geldiğini ekle:" link={window.location.href} />}

        {id && !meeting && !offline && <p className="status">Buluşma açılıyor…</p>}

        <ul className="people">
          {people.map((p) => (
            <li key={p.slot}>
              <span className="face" style={{ background: COLORS[p.slot] }} aria-hidden="true">{initialOf((p === me && shownName.trim()) || p.name)}</span>
              {p === me ? (
                myInputs
              ) : (
                <>
                  <span className="name">{p.name}</span>
                  <span className="from">
                    <span>{p.label} çevresi</span>
                    <span title={MODE_LABELS[p.mode]}>
                      <ModeIcon mode={p.mode} />
                      <span className="hidden">{MODE_LABELS[p.mode]}</span>
                    </span>
                  </span>
                </>
              )}
              {(p === me || meeting?.me?.owner) && (
                <button
                  type="button"
                  className="remove"
                  disabled={busy}
                  aria-label={p === me ? "Buluşmadan ayrıl" : `${p.name} buluşmadan çıksın`}
                  onClick={() => remove(p.slot, p === me ? "Buluşmadan ayrılmak istiyor musun?" : `${p.name} buluşmadan çıksın mı?`)}
                >
                  ×
                </button>
              )}
            </li>
          ))}
          {!me && !full && (!id || meeting) && (
            <li className="mine">
              <span className="face" aria-hidden="true">{initialOf(shownName.trim() || "Sen")}</span>
              {myInputs}
            </li>
          )}
        </ul>

        {!me && !full && (!id || meeting) && (
          <>
            <div className="actions">
              <button type="button" className="main" disabled={busy} onClick={submit}>
                {id ? "Buluşmaya katıl" : "Grup linki oluştur"}
              </button>
            </div>
            <p className="fine plain">
              Linki açanlar adını ve geldiğin semti görür, tam konumunu görmez. Buluşma 7 gün sonra, daha ileri bir
              zaman seçilirse o günün ertesinde kapanır.
            </p>
          </>
        )}
        {full && <p className="note">Bu buluşma dolu. En çok {COLORS.length} kişi katılabilir.</p>}
        {(note || offline) && (
          <p className="note" role="alert">
            {note || offline}
          </p>
        )}

        {!id && (
          <section className="example" aria-labelledby="nasil">
            <h2 id="nasil">Nasıl işliyor?</h2>
            <ol className="steps">
              <li>Adını ve nereden geleceğini ekle, linki al.</li>
              <li>Linki arkadaşlarına gönder, herkes kendi yerini girsin.</li>
              <li>Önerilen semtlere ve zamanlara birlikte oy verin.</li>
              <li>Çoğunluk anlaşınca yer ve saat belli olur, takvimine eklersin.</li>
            </ol>
          </section>
        )}

        {meeting && (me || meeting.times.length > 0) && (
          <Times
            times={meeting.times}
            people={people}
            mine={me?.slot}
            busy={busy}
            onFit={(at, fits) => act(() => call(`/${id}/time`, "PUT", key, { at, fits }))}
          />
        )}

        {meeting && people.length > 1 && (
          <>
            <h2>Nerede?</h2>
            {me && (
              <KindPicker
                value={meeting.kind}
                disabled={busy}
                onChange={(kind) => {
                  setSelected(null);
                  void act(() => call(`/${id}/kind`, "PUT", key, { kind }));
                }}
              />
            )}
            {me && (CITIES[city].traffic || people.some((p) => p.mode === "transit")) && (
              <>
                <DayPicker value={meeting.day} disabled={busy} onChange={changeDay} />
                {leadDay && leadDay !== meeting.day && (
                  <p className="note">
                    Önerilen zaman {leadDay === "weekend" ? "hafta sonuna" : "hafta içine"} denk geliyor.{" "}
                    <button type="button" disabled={busy} onClick={() => changeDay(leadDay)}>
                      {DAY_LABELS[leadDay]} sürelerini göster
                    </button>
                  </p>
                )}
              </>
            )}
          </>
        )}

        <div aria-live="polite">
          {meeting && people.length === 1 && me && <p className="status">Öneriler, bir kişi daha katılınca çıkacak.</p>}
          {meeting?.failed && <p className="note">Yol süreleri şu an alınamıyor. Birkaç saniyede bir yeniden deneniyor.</p>}
          {people.length > 1 && !meeting?.failed && !areas.length && (
            <NoArea city={city} kind={meeting!.kind} />
          )}
          {areas.length > 0 && (
            <>
              <Results
                areas={areas}
                kind={meeting!.kind}
                people={pins.filter((p) => p.id !== DRAFT)}
                selected={selected}
                onSelect={setSelected}
                votes={{
                  of: people.map((p) => p.vote),
                  mine: me ? me.vote : undefined,
                  busy,
                  cast: (area) => void act(() => call(`/${id}/vote`, "PUT", key, { area })),
                }}
              />
              <Sources city={city} modes={people.map((p) => p.mode)} day={meeting!.day} />
            </>
          )}
        </div>
      </section>
    </main>
  );
}
