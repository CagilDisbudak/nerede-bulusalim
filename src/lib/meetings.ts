import { createHash, randomBytes } from "node:crypto";
import places from "@/data/places.json";
import type { Db } from "./db";
import { nearest } from "./geo";
import { areaKey } from "./rank";
import { MAX_PEOPLE, MIN_PEOPLE, type Meeting, type Point, type RankedArea } from "./types";

export const DAYS = 7;
export type Entry = Point & { name: string };
type Row = Entry & { slot: number; key_hash: string; owner: boolean; vote: string | null };
type Rank = (people: Point[]) => Promise<RankedArea[]>;

const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const token = (bytes: number) => randomBytes(bytes).toString("base64url");
const coarse = (n: number) => Math.round(n * 100) / 100;

export async function createMeeting(db: Db, me: Entry) {
  await db.query("DELETE FROM meetings WHERE expires_at < now()");
  const id = token(9);
  await db.query("INSERT INTO meetings (id, expires_at) VALUES ($1, now() + make_interval(days => $2))", [id, DAYS]);
  const key = await addPerson(db, id, me, true);
  return { id, key: key! };
}

/** Boş ilk sıraya ekler. Aynı anda gelenler aynı sırayı alamaz; çakışan yeniden dener. Yer yoksa null. */
async function addPerson(db: Db, id: string, me: Entry, owner: boolean): Promise<string | null> {
  const key = token(18);
  for (let attempt = 0; attempt < MAX_PEOPLE; attempt++) {
    const { rows } = await db.query(
      `INSERT INTO people (meeting_id, slot, key_hash, owner, name, lat, lon)
       SELECT $1, s, $2, $3, $4, $5, $6 FROM generate_series(0, ${MAX_PEOPLE - 1}) s
       WHERE NOT EXISTS (SELECT 1 FROM people WHERE meeting_id = $1 AND slot = s)
       ORDER BY s LIMIT 1
       ON CONFLICT DO NOTHING RETURNING slot`,
      [id, hash(key), owner, me.name, me.lat, me.lon],
    );
    if (rows.length) return key;
  }
  return null;
}

async function alive(db: Db, id: string) {
  const { rows } = await db.query<{ ranked_for: string | null; ranked: RankedArea[] | null }>(
    "SELECT ranked_for, ranked FROM meetings WHERE id = $1 AND expires_at > now()",
    [id],
  );
  return rows[0];
}

/** Anahtar bu buluşmada geçerliyse kaydı günceller, değilse yeni kişi ekler. */
export async function saveMe(db: Db, id: string, key: string | null, me: Entry) {
  if (!(await alive(db, id))) return { status: "missing" as const };
  if (key) {
    const { rows } = await db.query(
      "UPDATE people SET name = $3, lat = $4, lon = $5 WHERE meeting_id = $1 AND key_hash = $2 RETURNING slot",
      [id, hash(key), me.name, me.lat, me.lon],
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

export async function viewMeeting(db: Db, id: string, key: string | null, rank: Rank): Promise<Meeting | null> {
  const meeting = await alive(db, id);
  if (!meeting) return null;
  const { rows } = await db.query<Row>("SELECT * FROM people WHERE meeting_id = $1 ORDER BY slot", [id]);

  let areas: RankedArea[] = [];
  let failed = false;
  if (rows.length >= MIN_PEOPLE) {
    // Yol servisine yalnızca biri yer değiştirince gidilir; sonuç buluşmayla saklanır.
    const key = rows.map((p) => `${p.lat},${p.lon}`).join(";");
    if (meeting.ranked_for === key && meeting.ranked) areas = meeting.ranked;
    else {
      try {
        areas = await rank(rows.map(({ lat, lon }) => ({ lat, lon })));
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
    areas,
    people: rows.map((p) => ({
      slot: p.slot,
      name: p.name,
      label: nearest(p, places).name,
      // Başkasının konumu yaklaşık 1 km'ye yuvarlanır; tam noktayı yalnızca sahibi görür.
      lat: p === me ? p.lat : coarse(p.lat),
      lon: p === me ? p.lon : coarse(p.lon),
      vote: p.vote && offered.has(p.vote) ? p.vote : null,
    })),
  };
}
