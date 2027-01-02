import { createHash, randomBytes } from "node:crypto";
import type { City } from "./cities";
import { PLACES } from "./data";
import type { Db } from "./db";
import { nearest } from "./geo";
import { areaKey } from "./rank";
import { type Day, type Kind, MAX_PEOPLE, MAX_TIMES, type Meeting, MIN_PEOPLE, type RankedArea, type Traveller } from "./types";

export const DAYS = 7;
export type Entry = Traveller & { name: string };
type Row = Entry & { slot: number; key_hash: string; owner: boolean; vote: string | null };
type Rank = (city: City, people: Traveller[], kind: Kind, day: Day) => Promise<RankedArea[]>;

const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const token = (bytes: number) => randomBytes(bytes).toString("base64url");
const coarse = (n: number) => Math.round(n * 100) / 100;

export async function createMeeting(db: Db, city: City, me: Entry) {
  await db.query("DELETE FROM meetings WHERE expires_at < now()");
  const id = token(9);
  await db.query("INSERT INTO meetings (id, city, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))", [id, city, DAYS]);
  const key = await addPerson(db, id, me, true);
  return { id, key: key! };
}

/** Boş ilk sıraya ekler. Aynı anda gelenler aynı sırayı alamaz; çakışan yeniden dener. Yer yoksa null. */
async function addPerson(db: Db, id: string, me: Entry, owner: boolean): Promise<string | null> {
  const key = token(18);
  for (let attempt = 0; attempt < MAX_PEOPLE; attempt++) {
    const { rows } = await db.query(
      `INSERT INTO people (meeting_id, slot, key_hash, owner, name, lat, lon, mode)
       SELECT $1, s, $2, $3, $4, $5, $6, $7 FROM generate_series(0, ${MAX_PEOPLE - 1}) s
       WHERE NOT EXISTS (SELECT 1 FROM people WHERE meeting_id = $1 AND slot = s)
       ORDER BY s LIMIT 1
       ON CONFLICT DO NOTHING RETURNING slot`,
      [id, hash(key), owner, me.name, me.lat, me.lon, me.mode],
    );
    if (rows.length) return key;
  }
  return null;
}

async function alive(db: Db, id: string) {
  const { rows } = await db.query<{ ranked_for: string | null; ranked: RankedArea[] | null; kind: Kind; day: Day; city: City }>(
    "SELECT ranked_for, ranked, kind, day, city FROM meetings WHERE id = $1 AND expires_at > now()",
    [id],
  );
  return rows[0];
}

/** Anahtar bu buluşmada geçerliyse kaydı günceller, değilse yeni kişi ekler. Herkes buluşmanın şehrinde olmalı. */
export async function saveMe(db: Db, id: string, key: string | null, city: City, me: Entry) {
  const meeting = await alive(db, id);
  if (!meeting) return { status: "missing" as const };
  if (meeting.city !== city) return { status: "elsewhere" as const, city: meeting.city };
  if (key) {
    const { rows } = await db.query(
      "UPDATE people SET name = $3, lat = $4, lon = $5, mode = $6 WHERE meeting_id = $1 AND key_hash = $2 RETURNING slot",
      [id, hash(key), me.name, me.lat, me.lon, me.mode],
    );
    if (rows.length) return { status: "ok" as const, key };
  }
  const added = await addPerson(db, id, me, false);
  return added ? { status: "ok" as const, key: added } : { status: "full" as const };
}

/** Herkes kendini, buluşmayı kuran kişi herkesi çıkarabilir. */
export async function removePerson(db: Db, id: string, key: string, slot: number) {
  const { rows } = await db.query(
    `DELETE FROM people p USING people me
     WHERE me.meeting_id = $1 AND me.key_hash = $2 AND p.meeting_id = $1 AND p.slot = $3
       AND (me.owner OR p.slot = me.slot) RETURNING p.slot`,
    [id, hash(key), slot],
  );
  return rows.length > 0;
}

export async function vote(db: Db, id: string, key: string, area: string | null) {
  const { rows } = await db.query(
    `UPDATE people SET vote = $3 FROM meetings m
     WHERE m.id = $1 AND m.expires_at > now() AND meeting_id = $1 AND key_hash = $2 RETURNING slot`,
    [id, hash(key), area],
  );
  return rows.length > 0;
}

async function choose(db: Db, id: string, key: string, column: "kind" | "day", value: string) {
  const { rows } = await db.query(
    `UPDATE meetings SET ${column} = $3 WHERE id = $1 AND expires_at > now()
       AND EXISTS (SELECT 1 FROM people WHERE meeting_id = $1 AND key_hash = $2) RETURNING id`,
    [id, hash(key), value],
  );
  return rows.length > 0;
}
/** Mekan türü ve gün herkes için ortaktır; buluşmadaki herkes değiştirebilir. */
export const setKind = (db: Db, id: string, key: string, kind: Kind) => choose(db, id, key, "kind", kind);
export const setDay = (db: Db, id: string, key: string, day: Day) => choose(db, id, key, "day", day);

/** Zamana "uyar" der (yeni zamansa önerir) ya da vazgeçer. Buluşma, seçilen zamandan bir gün sonrasına dek açık kalır. */
export async function setTime(db: Db, id: string, key: string, at: Date, fits: boolean) {
  const { rows } = await db.query<{ slot: number }>(
    `SELECT p.slot FROM people p JOIN meetings m ON m.id = p.meeting_id
     WHERE p.meeting_id = $1 AND p.key_hash = $2 AND m.expires_at > now()`,
    [id, hash(key)],
  );
  if (!rows.length) return "denied" as const;
  const args = [id, rows[0].slot, at.toISOString()];
  if (!fits) {
    await db.query("DELETE FROM time_votes WHERE meeting_id = $1 AND slot = $2 AND at = $3", args);
    return "ok" as const;
  }
  const added = await db.query(
    `INSERT INTO time_votes (meeting_id, slot, at)
     SELECT $1, $2, $3 WHERE (SELECT count(DISTINCT at) FROM time_votes
       WHERE meeting_id = $1 AND at > now() AND at <> $3::timestamptz) < ${MAX_TIMES}
     ON CONFLICT (meeting_id, at, slot) DO UPDATE SET slot = EXCLUDED.slot RETURNING slot`,
    args,
  );
  if (!added.rows.length) return "full" as const;
  await db.query("UPDATE meetings SET expires_at = greatest(expires_at, $2::timestamptz + interval '1 day') WHERE id = $1", [id, args[2]]);
  return "ok" as const;
}

export async function viewMeeting(db: Db, id: string, key: string | null, rank: Rank): Promise<Meeting | null> {
  const meeting = await alive(db, id);
  if (!meeting) return null;
  const [{ rows }, times] = await Promise.all([
    db.query<Row>("SELECT * FROM people WHERE meeting_id = $1 ORDER BY slot", [id]),
    db.query<{ at: Date; slots: number[]; over: boolean }>(
      `SELECT at, at <= now() AS over, array_agg(slot::int ORDER BY slot) AS slots FROM time_votes
       WHERE meeting_id = $1 AND at > now() - interval '1 day' GROUP BY at ORDER BY at`,
      [id],
    ),
  ]);

  let areas: RankedArea[] = [];
  let failed = false;
  if (rows.length >= MIN_PEOPLE) {
    // Yalnızca birinin yeri ya da ulaşımı veya mekan türü değişince yeniden sıralanır; sonuç buluşmayla saklanır.
    // Baştaki 2, sonucun biçimidir: biçim değişince artırılır, eski kayıtlı sonuçlar yeniden hesaplanır.
    const key = `2;${meeting.city};${meeting.kind};${meeting.day};${rows.map((p) => `${p.lat},${p.lon},${p.mode}`).join(";")}`;
    if (meeting.ranked_for === key && meeting.ranked) areas = meeting.ranked;
    else {
      try {
        areas = await rank(meeting.city, rows.map(({ lat, lon, mode }) => ({ lat, lon, mode })), meeting.kind, meeting.day);
        await db.query("UPDATE meetings SET ranked_for = $2, ranked = $3::jsonb WHERE id = $1", [id, key, JSON.stringify(areas)]);
      } catch (error) {
        console.error("buluşma sıralaması:", error);
        failed = true;
      }
    }
  }

  const mine = key ? hash(key) : null;
  const me = rows.find((p) => p.key_hash === mine);
  const offered = new Set(areas.map(areaKey));
  return {
    me: me ? { slot: me.slot, owner: me.owner } : null,
    failed,
    city: meeting.city,
    kind: meeting.kind,
    day: meeting.day,
    areas,
    times: times.rows.map((t) => ({ at: t.at.toISOString(), slots: t.slots, over: t.over })),
    people: rows.map((p) => ({
      slot: p.slot,
      name: p.name,
      mode: p.mode,
      label: nearest(p, PLACES[meeting.city]).name,
      // Başkasının konumu yaklaşık 1 km'ye yuvarlanır; tam noktayı yalnızca sahibi görür.
      lat: p === me ? p.lat : coarse(p.lat),
      lon: p === me ? p.lon : coarse(p.lon),
      vote: p.vote && offered.has(p.vote) ? p.vote : null,
    })),
  };
}
