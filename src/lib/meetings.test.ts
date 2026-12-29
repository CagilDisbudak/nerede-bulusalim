import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type Db, SCHEMA } from "./db";
import { createMeeting, removePerson, saveMe, viewMeeting, vote } from "./meetings";
import { areaKey } from "./rank";
import type { RankedArea } from "./types";

const ayse = { name: "Ayşe", lat: 40.987, lon: 29.028 };
const can = { name: "Can", lat: 41.061, lon: 28.987 };
const area: RankedArea = { name: "Moda", district: "Kadıköy", lat: 40.98, lon: 29.02, count: 20, venues: [], seconds: [300, 900] };
const rank = vi.fn(async () => [area]);
let lite: PGlite;
let db: Db;

beforeAll(async () => {
  lite = new PGlite();
  await lite.exec(SCHEMA);
  await lite.exec(SCHEMA); // ikinci kurulum zararsız olmalı
  db = lite as unknown as Db;
});
beforeEach(async () => {
  rank.mockClear();
  await lite.exec("TRUNCATE meetings CASCADE");
});

async function pair() {
  const { id, key } = await createMeeting(db, ayse);
  const joined = await saveMe(db, id, null, can);
  if (joined.status !== "ok") throw new Error("katılamadı");
  return { id, owner: key, guest: joined.key };
}

describe("buluşma", () => {
  it("ikinci kişi katılınca öneri çıkar ve sonuç saklanır", async () => {
    const { id, key } = await createMeeting(db, ayse);
    expect((await viewMeeting(db, id, key, rank))!.areas).toEqual([]);
    expect(rank).not.toHaveBeenCalled();
    await saveMe(db, id, null, can);
    expect((await viewMeeting(db, id, key, rank))!.areas).toEqual([area]);
    await viewMeeting(db, id, null, rank);
    expect(rank).toHaveBeenCalledTimes(1);
  });

  it("biri yer değiştirince yeniden hesaplar, kişi sayısı artmaz", async () => {
    const { id, guest } = await pair();
    await viewMeeting(db, id, guest, rank);
    await saveMe(db, id, guest, { ...can, lat: 41.1 });
    const view = (await viewMeeting(db, id, guest, rank))!;
    expect(rank).toHaveBeenCalledTimes(2);
    expect(view.people).toHaveLength(2);
  });

  it("tam konumu yalnızca sahibi görür, anahtar hiç dönmez", async () => {
    const { id, owner, guest } = await pair();
    const [a, c] = (await viewMeeting(db, id, owner, rank))!.people;
    expect([a.lat, a.lon]).toEqual([40.987, 29.028]);
    expect([c.lat, c.lon]).toEqual([41.06, 28.99]);
    const stranger = JSON.stringify(await viewMeeting(db, id, "yanlış", rank));
    for (const hidden of ["40.987", "41.061", "hash", owner, guest]) expect(stranger).not.toContain(hidden);
  });

  it("aynı anda gelenlerden en çok 5 kişi girer", async () => {
    const { id } = await createMeeting(db, ayse);
    const all = await Promise.all(Array.from({ length: 8 }, () => saveMe(db, id, null, can)));
    expect(all.filter((r) => r.status === "ok")).toHaveLength(4);
    expect(all.filter((r) => r.status === "full")).toHaveLength(4);
    expect((await viewMeeting(db, id, null, rank))!.people.map((p) => p.slot)).toEqual([0, 1, 2, 3, 4]);
  });

  it("oy sayılır; öneriden düşen semte verilen oy sayılmaz", async () => {
    const { id, owner, guest } = await pair();
    expect(await vote(db, id, owner, areaKey(area))).toBe(true);
    expect(await vote(db, id, guest, "Bebek|Beşiktaş")).toBe(true);
    expect(await vote(db, id, "yanlış", areaKey(area))).toBe(false);
    expect((await viewMeeting(db, id, null, rank))!.people.map((p) => p.vote)).toEqual([areaKey(area), null]);
  });

  it("misafir başkasını çıkaramaz, kuran çıkarabilir", async () => {
    const { id, owner, guest } = await pair();
    expect(await removePerson(db, id, guest, 0)).toBe(false);
    expect(await removePerson(db, id, owner, 1)).toBe(true);
    expect((await viewMeeting(db, id, guest, rank))!.me).toBeNull();
  });

  it("başka buluşmanın anahtarı işe yaramaz", async () => {
    const first = await pair();
    const second = await pair();
    expect(await removePerson(db, first.id, second.owner, 1)).toBe(false);
    expect((await viewMeeting(db, first.id, second.owner, rank))!.me).toBeNull();
  });

  it("süresi dolan buluşma açılmaz ve sonraki kurulumda silinir", async () => {
    const { id, owner } = await pair();
    await db.query("UPDATE meetings SET expires_at = now() - interval '1 minute' WHERE id = $1", [id]);
    expect(await viewMeeting(db, id, owner, rank)).toBeNull();
    expect((await saveMe(db, id, null, can)).status).toBe("missing");
    expect(await vote(db, id, owner, null)).toBe(false);
    await createMeeting(db, ayse);
    expect((await db.query("SELECT 1 FROM people WHERE meeting_id = $1", [id])).rows).toEqual([]);
  });

  it("yol servisi çalışmazsa kişiler yine görünür", async () => {
    const { id, owner } = await pair();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const view = (await viewMeeting(db, id, owner, () => Promise.reject(new Error("kapalı"))))!;
    quiet.mockRestore();
    expect([view.failed, view.areas, view.people.length]).toEqual([true, [], 2]);
  });
});
